// The dashboard's API. The website forwards /api/* here over Railway's private network, so the bot has no public address.
// Who may do what is decided here on every request, from the bot's own live view of the server.
const http = require('http');
const crypto = require('crypto');
const { PermissionFlagsBits: P } = require('discord.js');
const store = require('../storage');
const license = require('../license');
const registry = require('../registry');
const { SYSTEMS, PREMIUM_KEYS } = require('../systems');
const panels = require('./panels');
const actions = require('./actions');
const { bad, Bad } = panels;

const DISCORD = 'https://discord.com/api/v10';
const COOKIE = '__Host-dash';
const WEEK = 7 * 864e5;
const MAX_BODY = 32 * 1024;

// ---------- Sessions ----------
// Only a hash of the cookie is stored, so the data file can't be used to sign in.
const sessions = () => (store.db.webSessions ||= {});
const hash = t => crypto.createHash('sha256').update(t).digest('hex');

function sessionOf(req) {
  const m = /(?:^|;\s*)__Host-dash=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
  const id = m && hash(m[1]);
  const s = id && Object.hasOwn(sessions(), id) ? sessions()[id] : null;
  return s && s.until > Date.now() ? { ...s, id } : null;
}

function newSession(data) {
  const all = sessions(), now = Date.now();
  for (const [id, s] of Object.entries(all)) if (s.until < now) delete all[id];
  const mine = Object.entries(all).filter(([, s]) => s.userId === data.userId).sort((a, b) => a[1].until - b[1].until);
  for (const [id] of mine.slice(0, Math.max(0, mine.length - 4))) delete all[id]; // at most 5 devices
  const token = crypto.randomBytes(32).toString('hex');
  all[hash(token)] = { ...data, until: now + WEEK };
  store.save();
  return token;
}
const cookie = (token, age) => `${COOKIE}=${token}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

// ---------- Limits ----------
const hits = new Map();
function limit(key, max, ms) {
  const now = Date.now(), h = hits.get(key);
  if (!h || h.until < now) hits.set(key, { n: 1, until: now + ms });
  else if (++h.n > max) bad('too-many');
}
setInterval(() => { for (const [k, h] of hits) if (h.until < Date.now()) hits.delete(k); }, 6e4).unref();

// ---------- Sign in ----------
async function discord(path, token) {
  const r = await fetch(DISCORD + path, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) bad('login-failed');
  return r.json();
}
const manages = g => g.owner || (BigInt(g.permissions || 0) & (P.ManageGuild | P.Administrator)) !== 0n;

// The page gets a short-lived token straight from Discord. We check it was made for this bot, read who it is, and forget it.
async function login(client, body) {
  if (typeof body.token !== 'string' || !/^[\w.-]{10,200}$/.test(body.token)) bad('login-failed');
  const info = await discord('/oauth2/@me', body.token);
  if (info.application?.id !== client.application.id || !info.user?.id) bad('login-failed');
  const guilds = await discord('/users/@me/guilds', body.token);
  return newSession({
    userId: info.user.id, name: info.user.global_name || info.user.username, avatar: info.user.avatar || null,
    guilds: guilds.filter(manages).slice(0, 200).map(g => ({ id: g.id, name: g.name, icon: g.icon || null })),
  });
}

// ---------- Access ----------
// Discord permission is checked live every time, never taken from the sign in
async function access(client, session, guildId) {
  const guild = client.guilds.cache.get(guildId);
  const member = guild && await guild.members.fetch(session.userId).catch(() => null);
  if (!member || !(member.id === guild.ownerId || member.permissions.has(P.ManageGuild)) || member.isCommunicationDisabled()) bad('no-access');
  return { guild, member };
}

function note(guild, member, what, detail) {
  const log = (store.guild(guild.id).webLog ||= []);
  log.unshift({ at: Date.now(), by: member.displayName, what, detail });
  log.length = Math.min(log.length, 30);
  store.save();
}

// Turning systems on or off changes the server's command list. Wait for the clicks to stop, then update it once.
const syncs = new Map();
function syncSoon(guild) {
  clearTimeout(syncs.get(guild.id));
  syncs.set(guild.id, setTimeout(() => { syncs.delete(guild.id); registry.syncGuild(guild); }, 4000));
}

const entry = (key, guild) => {
  const s = SYSTEMS[key], owned = !PREMIUM_KEYS.includes(key) || license.get(guild.id)?.systems.includes(key);
  return { key, name: s.name, emoji: s.emoji, desc: s.desc, paid: PREMIUM_KEYS.includes(key), owned: !!owned, on: license.has(guild, key), price: PREMIUM_KEYS.includes(key) ? license.price(key) : undefined };
};

function overview({ guild, member }) {
  const g = store.guild(guild.id);
  return {
    id: guild.id, name: guild.name, icon: guild.icon,
    stats: {
      members: guild.memberCount,
      tickets: Object.keys(g.tickets.open).filter(id => guild.channels.cache.has(id)).length,
      giveaways: Object.values(store.db.giveaways).filter(x => x.guildId === guild.id && !x.ended).length,
    },
    systems: Object.keys(SYSTEMS).map(k => entry(k, guild)),
    channels: [...guild.channels.cache.values()].filter(c => !c.isThread() && panels.canSee(member, c)).sort((a, b) => a.rawPosition - b.rawPosition).map(c => ({ id: c.id, name: c.name, type: c.type, parent: c.parent?.name })),
    roles: [...guild.roles.cache.values()].filter(r => r.id !== guild.id).sort((a, b) => b.position - a.position)
      .map(r => ({ id: r.id, name: r.name, color: r.hexColor, managed: r.managed, grant: panels.grantable(guild, member, r) })),
    log: g.webLog || [],
  };
}

const system = ({ guild, member }, key) => ({ ...entry(key, guild), ...panels.view(key, guild), actions: actions.list(key, guild, member) });

// ---------- Routes ----------
const welcomeCard = require('../welcomecard');

// How the welcome picture looks for the manager who is asking
async function welcomePreview(member) {
  limit(`preview:${member.id}`, 20, 6e4);
  const pic = await welcomeCard.render(member);
  return { image: pic && `data:image/${pic.name.endsWith('.png') ? 'png' : 'jpeg'};base64,${pic.data.toString('base64')}` };
}

async function guildRoute(ctx, method, parts, body, url) {
  const { guild, member } = ctx, [what, key] = parts;
  if (method === 'GET' && what === 'welcome-picture') return welcomePreview(member);
  if (method === 'GET') {
    if (!what) return overview(ctx);
    if (what === 'system' && Object.hasOwn(SYSTEMS, key)) return system(ctx, key);
    if (what === 'members') {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 32);
      if (!q) return [];
      const found = /^\d{17,20}$/.test(q) ? [await guild.members.fetch(q).catch(() => null)].filter(Boolean) : [...(await guild.members.search({ query: q, limit: 10 })).values()];
      return found.map(m => ({ id: m.id, name: m.displayName, user: m.user.username, avatar: m.user.avatar }));
    }
    return bad('not-found');
  }
  if (!Object.hasOwn(SYSTEMS, body.system || '')) bad('not-found');
  const sys = body.system;
  if (what === 'toggle') {
    if (typeof body.on !== 'boolean') bad('bad-value');
    const g = store.guild(guild.id);
    if (!entry(sys, guild).owned) bad('paid');
    g.off = (g.off || []).filter(k => k !== sys);
    if (!body.on) g.off.push(sys);
    note(guild, member, body.on ? 'on' : 'off', SYSTEMS[sys].name);
    syncSoon(guild);
    return entry(sys, guild);
  }
  if (!license.has(guild, sys)) bad('system-off');
  if (what === 'set') {
    const r = await panels.save(sys, body.field, body.value, guild, member);
    note(guild, member, 'set', `${SYSTEMS[sys].name}: ${r.label}`);
    return { ...r, system: system(ctx, sys) };
  }
  if (what === 'welcome-picture') {
    if (sys !== 'welcome') bad('not-found');
    limit(`picture:${member.id}`, 10, 6e4);
    if (!await welcomeCard.saveJpeg(guild.id, body.image)) bad('bad-picture');
    const s = store.settings(guild.id);
    if (!welcomeCard.isOwn(s.welcomeImage)) s.welcomeImage = 'custom';
    store.save();
    note(guild, member, 'set', `${SYSTEMS[sys].name}: Welcome picture`);
    return { system: system(ctx, sys) };
  }
  if (what === 'run') {
    const r = body.modal
      ? await actions.submit(body.modal, body.fields, ctx)
      : await actions.run(sys, body.action, body, ctx);
    if (!r.modal) note(guild, member, 'run', `${SYSTEMS[sys].name}: ${r.label}`);
    return { ...r, system: system(ctx, sys) };
  }
  return bad('not-found');
}

// The bot owner's page: which servers have the paid systems
function ownerView(client) {
  return {
    paid: PREMIUM_KEYS.map(k => ({ key: k, name: SYSTEMS[k].name, price: license.price(k), currency: license.currency() })),
    servers: [...client.guilds.cache.values()].sort((a, b) => b.memberCount - a.memberCount).map(g => {
      const l = license.get(g.id);
      return { id: g.id, name: g.name, icon: g.icon, members: g.memberCount, paid: PREMIUM_KEYS.filter(k => l?.systems.includes(k)), until: l?.expiresAt || null };
    }),
  };
}
async function ownerSet(client, session, body) {
  const guild = client.guilds.cache.get(body.guild);
  if (!guild || !PREMIUM_KEYS.includes(body.system) || typeof body.on !== 'boolean') bad('bad-value');
  const days = body.days ?? 0;
  if (!Number.isInteger(days) || days < 0 || days > 3650) bad('bad-number', '0-3650');
  if (body.on) license.set(guild.id, [...(license.get(guild.id)?.systems || []), body.system], { days, by: session.userId });
  else license.removeSystems(guild.id, [body.system]);
  syncSoon(guild);
  return ownerView(client);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const parts = []; let size = 0;
    req.on('data', d => { size += d.length; if (size > (req.maxBody || MAX_BODY)) { req.pause(); try { bad('too-long'); } catch (e) { reject(e); } } else parts.push(d); });
    req.on('end', () => {
      try {
        const b = JSON.parse(Buffer.concat(parts).toString() || '{}');
        if (!b || typeof b !== 'object' || Array.isArray(b)) bad('bad-value');
        resolve(b);
      } catch { try { bad('bad-value'); } catch (e) { reject(e); } }
    });
    req.on('error', reject);
  });
}

const STATUS = { 'not-found': 404, 'no-access': 403, 'no-permission': 403, 'signed-out': 401, 'login-failed': 401, 'too-many': 429, starting: 503 };

async function route(req, res, { client, commands, handlers }) {
  const url = new URL(req.url, 'http://bot'), parts = url.pathname.split('/').slice(2).map(decodeURIComponent);
  const method = req.method;
  if (!client.isReady()) bad('starting');
  if (method !== 'GET' && method !== 'POST') bad('not-found');
  // Another site's form can't send this header, so it can't act for a signed-in manager
  if (method === 'POST' && req.headers['x-dashboard'] !== '1') bad('no-access');
  limit(`ip:${req.headers['x-client-ip'] || req.socket.remoteAddress}`, 240, 6e4);
  // Only a signed-in manager may send something as big as a picture
  if (parts[0] === 'guild' && parts[2] === 'welcome-picture' && sessionOf(req)) req.maxBody = 2 * 1024 * 1024;
  const body = method === 'POST' ? await readBody(req) : {};

  if (method === 'POST' && parts[0] === 'login') {
    limit(`login:${req.headers['x-client-ip'] || req.socket.remoteAddress}`, 10, 6e4);
    res.setHeader('Set-Cookie', cookie(await login(client, body), WEEK / 1000));
    return { ok: true };
  }
  const session = sessionOf(req);
  if (!session) bad('signed-out');
  limit(`user:${session.userId}`, 120, 6e4);
  const owner = license.isOwner(session.userId);

  if (method === 'POST' && parts[0] === 'logout') {
    delete sessions()[session.id]; store.save();
    res.setHeader('Set-Cookie', cookie('', 0));
    return { ok: true };
  }
  if (method === 'GET' && parts[0] === 'me') {
    return { id: session.userId, name: session.name, avatar: session.avatar, owner, guilds: session.guilds.map(g => ({ ...g, bot: client.guilds.cache.has(g.id) })) };
  }
  if (parts[0] === 'owner') {
    if (!owner) bad('no-access');
    return method === 'GET' ? ownerView(client) : ownerSet(client, session, body);
  }
  if (parts[0] === 'guild') {
    const ctx = await access(client, session, parts[1]);
    if (method === 'POST') limit(`write:${session.userId}`, 60, 6e4);
    return guildRoute({ ...ctx, commands, handlers }, method, parts.slice(2), body, url);
  }
  return bad('not-found');
}

// commands: command name -> handler. handlers: form prefix -> handler. Both are the bot's own tables from index.js.
function start(options) {
  const server = http.createServer(async (req, res) => {
    let status = 200, out;
    try { out = await route(req, res, options); } catch (e) {
      if (e instanceof Bad) { status = STATUS[e.code] || 400; out = { error: e.code, detail: e.detail }; } else {
        console.error(`Dashboard ${req.method} ${req.url.split('?')[0]}:`, e.message);
        status = 500; out = { error: 'failed', detail: String(e.message).slice(0, 200) };
      }
    }
    if (res.destroyed) return;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(status === 400 && out.error === 'too-long' ? { Connection: 'close' } : {}) });
    res.end(JSON.stringify(out));
  });
  server.on('error', e => console.error('Dashboard API is off:', e.message)); // the bot keeps running without it
  server.requestTimeout = 20000;
  server.listen(Number(process.env.DASHBOARD_PORT) || 8081, () => console.log(`Dashboard API on port ${server.address().port}`));
  return server;
}

module.exports = { start };
