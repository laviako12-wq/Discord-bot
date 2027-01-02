// BotForge server: accounts, database, access rules and anti-cheat checks.
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const OWNER_USERNAME = (process.env.OWNER_USERNAME || '').toLowerCase();
const ADSENSE_CLIENT = process.env.ADSENSE_CLIENT || ''; // e.g. ca-pub-1234567890 (optional)
const PROD = process.env.NODE_ENV === 'production';
const SESSION_DAYS = 30;
const SLASH_PRICE = 1000;
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY || '';
const VIDEO_WAIT_DAYS = 7, MIN_VIEWS = 500;
// Rewards by views. The highest tier the video reaches is given.
const VIDEO_TIERS = [
  { views: 500, coins: 1000, xp: 500, premDays: 0 },
  { views: 1000, coins: 2000, xp: 1000, premDays: 0 },
  { views: 5000, coins: 5000, xp: 2500, premDays: 7 },
  { views: 10000, coins: 10000, xp: 5000, premDays: 30 },
  { views: 50000, coins: 25000, xp: 10000, premDays: 30 },
  { views: 100000, coins: 50000, xp: 20000, premDays: 90 },
];
const RUN_BOTS = process.env.RUN_BOTS !== '0';
const OFFICIAL_BOT_TOKEN = process.env.OFFICIAL_BOT_TOKEN || '';
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, 'botforge.db'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, login TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS docs (path TEXT PRIMARY KEY, parent TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS docs_parent ON docs(parent);
CREATE TABLE IF NOT EXISTS videos (id TEXT PRIMARY KEY, uid TEXT NOT NULL, url TEXT NOT NULL UNIQUE, platform TEXT NOT NULL, yt_id TEXT, status TEXT NOT NULL, submitted INTEGER NOT NULL, approved INTEGER, check_at INTEGER, views INTEGER, coins INTEGER, xp INTEGER, prem_days INTEGER, note TEXT);
`);

const q = {
  userByLogin: db.prepare('SELECT * FROM users WHERE login = ?'),
  userById: db.prepare('SELECT * FROM users WHERE id = ?'),
  addUser: db.prepare('INSERT INTO users (id, login, pass, created) VALUES (?, ?, ?, ?)'),
  setPass: db.prepare('UPDATE users SET pass = ? WHERE id = ?'),
  delUser: db.prepare('DELETE FROM users WHERE id = ?'),
  addSession: db.prepare('INSERT INTO sessions (token, user_id, created) VALUES (?, ?, ?)'),
  session: db.prepare('SELECT * FROM sessions WHERE token = ?'),
  delSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  delUserSessions: db.prepare('DELETE FROM sessions WHERE user_id = ?'),
  oldSessions: db.prepare('DELETE FROM sessions WHERE created < ?'),
  getDoc: db.prepare('SELECT data, updated FROM docs WHERE path = ?'),
  listDocs: db.prepare('SELECT path, data, updated FROM docs WHERE parent = ?'),
  putDoc: db.prepare('INSERT INTO docs (path, parent, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT(path) DO UPDATE SET data = excluded.data, updated = excluded.updated'),
  delDoc: db.prepare('DELETE FROM docs WHERE path = ?'),
  delPrefix: db.prepare("DELETE FROM docs WHERE path LIKE ? ESCAPE '\\'"),
};

// ---------- bot runner ----------
function tokenKey() {
  if (/^[0-9a-f]{64}$/i.test(process.env.TOKEN_KEY || '')) return Buffer.from(process.env.TOKEN_KEY, 'hex');
  const f = path.join(DATA_DIR, 'secret.key');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(f, 'utf8').trim(), 'hex');
}
let runner = null, official = null;
const isPremiumUid = uid => { const s = readDoc('stats/' + uid) || {}; const c = readDoc('config/main') || {}; return (s.premiumUntil || 0) > Date.now() || !!((c.grants || {})[uid] || {}).premium; };
function startOfficial() {
  const { createOfficial } = require('./official');
  official = createOfficial({ db, readDoc, writeDoc, token: OFFICIAL_BOT_TOKEN, siteUrl: SITE_URL, isPremium: isPremiumUid, runner,
    isCreator: uid => !!(((readDoc('config/main') || {}).creators || {})[uid]),
    isOwnerUid: uid => { const u = q.userById.get(uid); return !!u && !!OWNER_USERNAME && u.login === OWNER_USERNAME; },
    isBanned: uid => !!((readDoc('config/main') || {}).banned || {})[uid] });
}
function startRunner() {
  const { createRunner } = require('./runner');
  runner = createRunner({ db, readDoc, key: tokenKey(), hosting: RUN_BOTS,
    isPremium: uid => { const s = readDoc('stats/' + uid) || {}; const c = readDoc('config/main') || {}; return (s.premiumUntil || 0) > Date.now() || !!((c.grants || {})[uid] || {}).premium; },
    isBanned: uid => !!((readDoc('config/main') || {}).banned || {})[uid] });
}

// ---------- sessions ----------
function newSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  q.addSession.run(token, userId, Date.now());
  return token;
}
function setCookie(res, token) {
  res.cookie('bf_session', token, { httpOnly: true, sameSite: 'lax', secure: PROD, maxAge: SESSION_DAYS * 86400000, path: '/' });
}
function currentUser(req) {
  const token = req.cookies && req.cookies.bf_session;
  if (!token || typeof token !== 'string') return null;
  const s = q.session.get(token);
  if (!s || s.created < Date.now() - SESSION_DAYS * 86400000) return null;
  const u = q.userById.get(s.user_id);
  return u ? { id: u.id, login: u.login, owner: !!OWNER_USERNAME && u.login === OWNER_USERNAME } : null;
}
setInterval(() => q.oldSessions.run(Date.now() - SESSION_DAYS * 86400000), 3600000).unref();

// ---------- access rules (same as the Claude version) ----------
// level: 'all' = anyone, 'self' = the user whose id is in the path, 'owner' = site owner
const SEG = '[A-Za-z0-9_-]{1,64}';
const RULES = [
  { re: new RegExp(`^(profiles|stats|creatorapp)/(${SEG})$`), read: 'all', write: 'self' },
  { re: /^config\/main$/, read: 'all', write: 'owner' },
  { re: new RegExp(`^codes/(${SEG})$`), read: 'owner', write: 'owner' },
  { re: new RegExp(`^data/users/(${SEG})/lists/bots/(${SEG})$`), read: 'self', write: 'self', private: true },
];
const COLLECTIONS = [
  { re: /^(profiles|stats|creatorapp)$/, read: 'all' },
  { re: /^codes$/, read: 'owner' },
  { re: new RegExp(`^data/users/(${SEG})/lists/bots$`), read: 'self' },
];
function ruleFor(p) { for (const r of RULES) { const m = p.match(r.re); if (m) return { ...r, m }; } return null; }
function ownerOfPath(p) {
  let m = p.match(new RegExp(`^(?:profiles|stats|creatorapp)/(${SEG})`)); if (m) return m[1];
  m = p.match(new RegExp(`^data/users/(${SEG})/`)); if (m) return m[1];
  return null;
}
function allowed(level, user, p) {
  if (level === 'all') return true;
  if (!user) return false;
  if (user.owner) return level !== 'self' || ownerOfPath(p) === user.id || !p.startsWith('data/users/');
  if (level === 'self') return ownerOfPath(p) === user.id;
  return false;
}
const parentOf = p => p.split('/').slice(0, -1).join('/');
const readDoc = p => { const r = q.getDoc.get(p); return r ? JSON.parse(r.data) : null; };
const writeDoc = (p, data) => q.putDoc.run(p, parentOf(p), JSON.stringify(data), Date.now());

// ---------- anti-cheat for stats written by the user themselves ----------
const statWrites = new Map(); // userId -> [timestamps]
function checkStats(user, prev, next) {
  if (user.owner) return null;
  const now = Date.now();
  const list = (statWrites.get(user.id) || []).filter(t => t > now - 60000); list.push(now); statWrites.set(user.id, list);
  if (list.length > 40) return 'Too fast. Slow down.';
  const p = prev || { xp: 0, coins: 0, spent: 0, premiumUntil: 0, redeemed: [] };
  const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
  const conf = readDoc('config/main') || {};
  const codes = conf.codes || {};
  const newCodes = (Array.isArray(next.redeemed) ? next.redeemed : []).filter(h => !(p.redeemed || []).includes(h));
  if (newCodes.length > 1) return 'One code at a time.';
  let codeXp = 0, codeCoins = 0, codePrem = false;
  for (const h of newCodes) {
    const c = codes[h]; if (!c) return 'Unknown code.';
    if (c.exp && now > c.exp) return 'Code expired.';
    if (c.max) { const used = q.listDocs.all('stats').filter(r => (JSON.parse(r.data).redeemed || []).includes(h)).length; if (used >= c.max) return 'Code ran out.'; }
    if (c.type === 'xp') codeXp += num(c.amount); if (c.type === 'coins') codeCoins += num(c.amount); if (c.type === 'premium') codePrem = true;
  }
  if ((p.redeemed || []).some(h => !(next.redeemed || []).includes(h))) return 'Redeemed codes can\'t be removed.';
  const startCoins = (!prev ? num((conf.settings || {}).startCoins || 100) + 200 : 0);
  const se = conf.settings || {}; const ev = conf.event || {};
  const mult = Math.max(1, num(se.dailyMult) || 1) * (ev.until > now ? Math.max(1, num(ev.mult)) : 1) * 3;
  const coinMult = Math.max(1, num(se.dailyMult) || 1, (num(se.adCoins) || 10) / 10);
  if (num(next.xp) - num(p.xp) > 500 * mult + codeXp) return 'Too much XP at once.';
  if (num(next.coins) - num(p.coins) > 300 * coinMult + codeCoins + startCoins) return 'Too many coins at once.';
  if (num(next.spent) < num(p.spent)) return 'Spent coins can\'t go down.';
  if (next.slashUnlocked && !p.slashUnlocked && num(next.spent) - num(p.spent) < SLASH_PRICE) return 'Slash commands must be bought in the shop.';
  if (p.slashUnlocked && !next.slashUnlocked) next.slashUnlocked = true;
  const spentNow = num(next.spent) - num(p.spent);
  const premGain = num(next.premiumUntil) - Math.max(num(p.premiumUntil), now);
  if (premGain > 60000 && !codePrem) {
    const paidDays = spentNow >= 5000 ? 30 : spentNow >= 1500 ? 7 : 0;
    if (premGain > paidDays * 86400000 + 60000) return 'Premium must be bought.';
  }
  if (spentNow > 0) {
    const g = (conf.grants || {})[user.id] || {}; const ev = conf.everyone || {};
    const refs = (conf.creators || {})[user.id] ? q.listDocs.all('profiles').filter(r => JSON.parse(r.data).ref === user.id).length : 0;
    const balance = num(next.coins) + num(g.coins) + num(ev.coins) + refs * 150 - num(next.spent);
    if (balance < 0) return 'Not enough coins.';
  }
  return null;
}

// ---------- app ----------
const app = express();
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://pagead2.googlesyndication.com', 'https://*.googlesyndication.com', 'https://*.google.com', 'https://*.doubleclick.net', 'https://*.gstatic.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'https:'],
      frameSrc: ['https://*.googlesyndication.com', 'https://*.doubleclick.net', 'https://*.google.com'],
      connectSrc: ["'self'", 'https://*.googlesyndication.com', 'https://*.google.com', 'https://*.doubleclick.net'],
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());

const authLimit = rateLimit({ windowMs: 15 * 60000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many tries. Wait 15 minutes.' } });
const apiLimit = rateLimit({ windowMs: 60000, limit: 300, standardHeaders: true, legacyHeaders: false, message: { error: 'Slow down.' } });
app.use('/api', apiLimit);

const LOGIN_RE = /^[a-z0-9_]{3,20}$/;
app.post('/api/register', authLimit, async (req, res) => {
  const login = String(req.body.login || '').trim().toLowerCase(), pass = String(req.body.password || '');
  if (!LOGIN_RE.test(login)) return res.status(400).json({ error: 'Username must be 3–20 letters, numbers or _.' });
  if (pass.length < 8 || pass.length > 100) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (pass.toLowerCase().includes(login)) return res.status(400).json({ error: 'Don\'t put your username in your password.' });
  if (!req.body.agree) return res.status(400).json({ error: 'Please agree to the rules.' });
  if (q.userByLogin.get(login)) return res.status(400).json({ error: 'That username is taken.' });
  const id = crypto.randomBytes(12).toString('hex');
  q.addUser.run(id, login, await bcrypt.hash(pass, 10), Date.now());
  setCookie(res, newSession(id));
  res.json({ ok: true });
});
app.post('/api/login', authLimit, async (req, res) => {
  const login = String(req.body.login || '').trim().toLowerCase(), pass = String(req.body.password || '');
  const u = q.userByLogin.get(login);
  if (!u || !(await bcrypt.compare(pass, u.pass))) return res.status(401).json({ error: 'Wrong username or password.' });
  setCookie(res, newSession(u.id));
  res.json({ ok: true });
});
app.post('/api/logout', (req, res) => { const t = req.cookies.bf_session; if (t) q.delSession.run(String(t)); res.clearCookie('bf_session', { path: '/' }); res.json({ ok: true }); });
app.post('/api/password', authLimit, async (req, res) => {
  const user = currentUser(req); if (!user) return res.status(401).json({ error: 'Log in first.' });
  const u = q.userById.get(user.id); const np = String(req.body.newPassword || '');
  if (!(await bcrypt.compare(String(req.body.oldPassword || ''), u.pass))) return res.status(400).json({ error: 'Your current password is wrong.' });
  if (np.length < 8 || np.length > 100) return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  q.setPass.run(await bcrypt.hash(np, 10), user.id); q.delUserSessions.run(user.id); setCookie(res, newSession(user.id));
  res.json({ ok: true });
});
app.post('/api/delete-account', authLimit, async (req, res) => {
  const user = currentUser(req); if (!user) return res.status(401).json({ error: 'Log in first.' });
  const u = q.userById.get(user.id);
  if (!(await bcrypt.compare(String(req.body.password || ''), u.pass))) return res.status(400).json({ error: 'Wrong password.' });
  db.transaction(() => {
    for (const c of ['profiles', 'stats', 'creatorapp']) q.delDoc.run(`${c}/${user.id}`);
    q.delPrefix.run(`data/users/${user.id}/%`); q.delUserSessions.run(user.id); q.delUser.run(user.id);
  })();
  if (runner) runner.removeUser(user.id);
  if (official && official.api) official.api.unlink(user.id);
  res.clearCookie('bf_session', { path: '/' }); res.json({ ok: true });
});
app.get('/api/me', (req, res) => { const u = currentUser(req); res.json(u ? { id: u.id, login: u.login, owner: u.owner } : { id: null }); });

app.get('/api/doc', (req, res) => {
  const p = String(req.query.path || ''); const r = ruleFor(p); if (!r) return res.status(404).json({ error: 'Not found' });
  if (!allowed(r.read, currentUser(req), p)) return res.status(403).json({ error: 'Not allowed' });
  const row = q.getDoc.get(p); res.json(row ? { exists: true, data: JSON.parse(row.data) } : { exists: false });
});
app.get('/api/col', (req, res) => {
  const p = String(req.query.path || ''); const c = COLLECTIONS.find(x => x.re.test(p)); if (!c) return res.status(404).json({ error: 'Not found' });
  if (!allowed(c.read, currentUser(req), p + '/x')) return res.status(403).json({ error: 'Not allowed' });
  res.json({ docs: q.listDocs.all(p).map(r => ({ id: r.path.split('/').pop(), data: JSON.parse(r.data) })) });
});
app.put('/api/doc', (req, res) => {
  const p = String(req.query.path || ''); const r = ruleFor(p); if (!r) return res.status(404).json({ error: 'Not found' });
  const user = currentUser(req); if (!allowed(r.write, user, p)) return res.status(403).json({ error: 'Not allowed' });
  const data = req.body; if (!data || typeof data !== 'object' || Array.isArray(data)) return res.status(400).json({ error: 'Bad data' });
  if (JSON.stringify(data).length > 150000) return res.status(413).json({ error: 'Too big' });
  const conf = readDoc('config/main') || {};
  if (!user.owner && conf.banned && conf.banned[user.id] && !p.startsWith('profiles/')) return res.status(403).json({ error: 'Banned' });
  if (!user.owner && conf.maint) return res.status(503).json({ error: 'BotForge is being updated.' });
  if (p.startsWith('stats/') && ownerOfPath(p) === user.id) { const prev = readDoc(p); const bad = checkStats(user, prev, data); if (bad) return res.status(400).json({ error: bad });
    if (prev && !user.owner) { data.xp = Math.max(+data.xp || 0, +prev.xp || 0); data.coins = Math.max(+data.coins || 0, +prev.coins || 0); } }
  if (p.startsWith('profiles/') && !user.owner) {
    const prev = readDoc(p);
    if (typeof data.username !== 'string' || data.username !== (prev ? prev.username : user.login)) return res.status(400).json({ error: 'Username must match your login.' });
  }
  if (p.startsWith('data/users/') && q.listDocs.all(parentOf(p)).length >= 6 && !q.getDoc.get(p)) return res.status(400).json({ error: 'Too many bots.' });
  if (p === 'config/main') { const prev = readDoc(p) || {}; if (prev.official) data.official = prev.official; else delete data.official; q.putDoc.run(p, parentOf(p), JSON.stringify(data), Date.now()); return res.json({ ok: true }); }
  q.putDoc.run(p, parentOf(p), JSON.stringify(data), Date.now());
  res.json({ ok: true });
});

// ---------- official BotForge Discord server ----------
function ownerOnly(req, res) { const u = currentUser(req); if (!u || !u.owner) { res.status(403).json({ error: 'Only the owner can do this.' }); return null; } return u; }
const offApi = res => { if (!official || !official.api) { res.status(503).json({ error: 'The official bot isn\'t set up. Add OFFICIAL_BOT_TOKEN in Railway.' }); return null; } return official.api; };
const wrap = fn => async (req, res) => { try { await fn(req, res); } catch (e) { res.status(400).json({ error: String(e.message || e).slice(0, 200) }); } };
app.get('/api/official/status', (req, res) => { if (!ownerOnly(req, res)) return; if (!official || !official.api) return res.json({ status: 'off', error: 'Add OFFICIAL_BOT_TOKEN in Railway to turn on the official bot.', giveaways: [] }); res.json(official.api.status()); });
app.post('/api/official/restart', wrap(async (req, res) => { if (!ownerOnly(req, res)) return; const a = offApi(res); if (!a) return; await a.restart(); res.json({ ok: true }); }));
app.post('/api/official/build', wrap(async (req, res) => { if (!ownerOnly(req, res)) return; const a = offApi(res); if (!a) return; res.json(await a.build()); }));
app.post('/api/official/giveaway', wrap(async (req, res) => { if (!ownerOnly(req, res)) return; const a = offApi(res); if (!a) return;
  const prize = String(req.body.prize || '').trim().slice(0, 200), minutes = Math.max(1, Math.min(43200, +req.body.minutes || 60)), winners = Math.max(1, Math.min(20, +req.body.winners || 1));
  if (!prize) return res.status(400).json({ error: 'What is the prize?' }); res.json(await a.giveaway({ prize, minutes, winners })); }));
app.post('/api/official/drop', wrap(async (req, res) => { if (!ownerOnly(req, res)) return; const a = offApi(res); if (!a) return;
  const h = String(req.body.h || ''); const doc = q.listDocs.all('codes').map(r => JSON.parse(r.data)).find(d => d.h === h); const c = ((readDoc('config/main') || {}).codes || {})[h];
  if (!doc || !c) return res.status(404).json({ error: 'Code not found.' });
  const reward = c.type === 'premium' ? (c.amount ? c.amount + ' days of Premium' : 'Premium forever') : c.amount + (c.type === 'xp' ? ' XP' : ' coins');
  await a.dropCode({ code: doc.code, reward: reward + (c.max ? ' · first ' + c.max + ' people' : '') }); res.json({ ok: true }); }));
app.post('/api/official/announce', wrap(async (req, res) => { if (!ownerOnly(req, res)) return; const a = offApi(res); if (!a) return;
  const text = String(req.body.text || '').trim().slice(0, 2000); if (!text) return res.status(400).json({ error: 'Write something.' }); await a.announce({ text, where: req.body.where }); res.json({ ok: true }); }));
app.post('/api/discord/link-code', authLimit, (req, res) => { const u = currentUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' }); const a = offApi(res); if (!a) return; res.json({ code: a.newLinkCode(u.id) }); });
app.get('/api/discord/status', (req, res) => { const u = currentUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' }); if (!official || !official.api) return res.json({ available: false }); res.json({ available: true, ...official.api.linkStatus(u.id) }); });
app.post('/api/discord/unlink', (req, res) => { const u = currentUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' }); const a = offApi(res); if (!a) return; a.unlink(u.id); res.json({ ok: true }); });
app.delete('/api/doc', (req, res) => {
  const p = String(req.query.path || ''); const r = ruleFor(p); if (!r) return res.status(404).json({ error: 'Not found' });
  if (!allowed(r.write, currentUser(req), p)) return res.status(403).json({ error: 'Not allowed' });
  q.delDoc.run(p);
  const bm = p.match(new RegExp(`^data/users/(${SEG})/lists/bots/(${SEG})$`)); if (bm && runner) runner.removeBot(bm[1], bm[2]);
  res.json({ ok: true });
});

// ---------- running bots ----------
function myBot(req, res) {
  const user = currentUser(req); if (!user) { res.status(401).json({ error: 'Log in first.' }); return null; }
  if (!runner || !RUN_BOTS) { res.status(503).json({ error: 'Bot hosting is turned off on this server.' }); return null; }
  const botId = String(req.params.botId || ''); if (!new RegExp(`^${SEG}$`).test(botId) || !readDoc(`data/users/${user.id}/lists/bots/${botId}`)) { res.status(404).json({ error: 'Bot not found.' }); return null; }
  const conf = readDoc('config/main') || {}; if (!user.owner && (conf.banned || {})[user.id]) { res.status(403).json({ error: 'Banned' }); return null; }
  return { user, botId };
}
const botLimit = rateLimit({ windowMs: 60000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Slow down.' } });
app.get('/api/bots/:botId/status', (req, res) => { const b = myBot(req, res); if (b) res.json(runner.status(b.user.id, b.botId)); });
app.post('/api/bots/:botId/token', botLimit, async (req, res) => {
  const b = myBot(req, res); if (!b) return; const token = String(req.body.token || '').trim();
  if (!/^[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{20,}$/.test(token) || token.length > 120) return res.status(400).json({ error: 'That doesn\'t look like a bot token.' });
  await runner.setToken(b.user.id, b.botId, token); res.json({ ok: true });
});
app.post('/api/bots/:botId/start', botLimit, (req, res) => { const b = myBot(req, res); if (!b) return; if (!runner.startBot(b.user.id, b.botId)) return res.status(400).json({ error: 'Add your bot token first.' }); res.json({ ok: true }); });
app.post('/api/bots/:botId/stop', botLimit, (req, res) => { const b = myBot(req, res); if (!b) return; runner.stopBot(b.user.id, b.botId); res.json({ ok: true }); });
app.delete('/api/bots/:botId/token', botLimit, (req, res) => { const b = myBot(req, res); if (!b) return; runner.removeBot(b.user.id, b.botId); res.json({ ok: true }); });

// ---------- creator videos ----------
const vq = {
  add: db.prepare('INSERT INTO videos (id, uid, url, platform, yt_id, status, submitted) VALUES (?, ?, ?, ?, ?, ?, ?)'),
  byUrl: db.prepare('SELECT id FROM videos WHERE url = ?'),
  get: db.prepare('SELECT * FROM videos WHERE id = ?'),
  mine: db.prepare('SELECT * FROM videos WHERE uid = ? ORDER BY submitted DESC LIMIT 50'),
  all: db.prepare('SELECT * FROM videos ORDER BY submitted DESC LIMIT 200'),
  todayCount: db.prepare('SELECT COUNT(*) AS n FROM videos WHERE uid = ? AND submitted > ?'),
  due: db.prepare("SELECT * FROM videos WHERE status = 'waiting' AND check_at <= ?"),
  set: db.prepare('UPDATE videos SET status = ?, approved = COALESCE(?, approved), check_at = COALESCE(?, check_at), views = COALESCE(?, views), coins = COALESCE(?, coins), xp = COALESCE(?, xp), prem_days = COALESCE(?, prem_days), note = COALESCE(?, note) WHERE id = ?'),
};
function parseVideo(raw) {
  let u; try { u = new URL(String(raw || '').trim()); } catch (e) { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^(www|m)\./, '');
  let yt = null;
  if (host === 'youtu.be') yt = u.pathname.slice(1);
  if (host === 'youtube.com') yt = u.searchParams.get('v') || (u.pathname.match(/^\/(shorts|live)\/([^/?]+)/) || [])[2] || null;
  if (yt && /^[A-Za-z0-9_-]{11}$/.test(yt)) return { platform: 'YouTube', ytId: yt, url: `https://www.youtube.com/watch?v=${yt}` };
  if (host.endsWith('tiktok.com')) return { platform: 'TikTok', ytId: null, url: u.origin + u.pathname };
  if (host === 'instagram.com') return { platform: 'Instagram', ytId: null, url: u.origin + u.pathname };
  if (host === 'twitch.tv') return { platform: 'Twitch', ytId: null, url: u.origin + u.pathname };
  return null;
}
const tierFor = views => VIDEO_TIERS.filter(t => views >= t.views).pop() || null;
function rewardVideo(v, views, by) {
  views = Math.max(0, Math.floor(views));
  if (views < MIN_VIEWS) { vq.set.run('too_few', null, null, views, 0, 0, 0, `Needs at least ${MIN_VIEWS} views`, v.id); return { status: 'too_few', views }; }
  const t = tierFor(views);
  const conf = readDoc('config/main') || {}; const grants = { ...(conf.grants || {}) }; const g = { ...(grants[v.uid] || {}) };
  g.coins = (+g.coins || 0) + t.coins; g.xp = (+g.xp || 0) + t.xp; grants[v.uid] = g;
  const log = [{ t: Date.now(), text: `Video reward for ${(readDoc('profiles/' + v.uid) || {}).username || 'a creator'}: ${views} views → ${t.coins} coins, ${t.xp} XP${t.premDays ? ', ' + t.premDays + ' days Premium' : ''} (${by})` }, ...(conf.log || [])].slice(0, 60);
  writeDoc('config/main', { ...conf, grants, log });
  if (t.premDays) { const s = readDoc('stats/' + v.uid) || {}; writeDoc('stats/' + v.uid, { ...s, premiumUntil: Math.max(Date.now(), +s.premiumUntil || 0) + t.premDays * 86400000 }); }
  vq.set.run('rewarded', null, null, views, t.coins, t.xp, t.premDays, by, v.id);
  return { status: 'rewarded', ...t, views };
}
async function youtubeViews(ytId) {
  if (!YOUTUBE_API_KEY) return null;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(ytId)}&key=${encodeURIComponent(YOUTUBE_API_KEY)}`);
  if (!r.ok) return null; const j = await r.json(); const it = (j.items || [])[0];
  return it && it.statistics ? +it.statistics.viewCount || 0 : null;
}
async function checkVideo(v) {
  if (v.yt_id) { const views = await youtubeViews(v.yt_id).catch(() => null); if (views !== null) return rewardVideo(v, views, 'checked automatically on YouTube'); }
  vq.set.run('needs_views', null, null, null, null, null, null, YOUTUBE_API_KEY || !v.yt_id ? 'Owner enters the views' : 'Add YOUTUBE_API_KEY to check YouTube by itself', v.id);
  return { status: 'needs_views' };
}
setInterval(() => { for (const v of vq.due.all(Date.now())) checkVideo(v).catch(() => {}); }, 30 * 60000).unref();
setTimeout(() => { for (const v of vq.due.all(Date.now())) checkVideo(v).catch(() => {}); }, 15000).unref();
const videoOut = v => ({ id: v.id, url: v.url, platform: v.platform, status: v.status, submitted: v.submitted, checkAt: v.check_at || 0, views: v.views, coins: v.coins || 0, xp: v.xp || 0, premDays: v.prem_days || 0, note: v.note || '' });

app.get('/api/videos/info', (req, res) => res.json({ tiers: VIDEO_TIERS, minViews: MIN_VIEWS, waitDays: VIDEO_WAIT_DAYS, autoYouTube: !!YOUTUBE_API_KEY }));
app.get('/api/videos/mine', (req, res) => { const u = currentUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' }); res.json({ videos: vq.mine.all(u.id).map(videoOut) }); });
app.post('/api/videos', botLimit, (req, res) => {
  const u = currentUser(req); if (!u) return res.status(401).json({ error: 'Log in first.' });
  const conf = readDoc('config/main') || {}; if (!(conf.creators || {})[u.id]) return res.status(403).json({ error: 'Only approved creators can send videos.' });
  if ((conf.banned || {})[u.id]) return res.status(403).json({ error: 'Banned' });
  const p = parseVideo(req.body.url); if (!p) return res.status(400).json({ error: 'Paste a YouTube, TikTok, Instagram or Twitch video link.' });
  if (vq.byUrl.get(p.url)) return res.status(400).json({ error: 'This video was already sent.' });
  if (vq.todayCount.get(u.id, Date.now() - 86400000).n >= 3) return res.status(429).json({ error: 'You can send up to 3 videos a day.' });
  const id = crypto.randomBytes(8).toString('hex'); vq.add.run(id, u.id, p.url, p.platform, p.ytId, 'pending', Date.now()); res.json({ ok: true, id });
});
app.get('/api/videos', (req, res) => { if (!ownerOnly(req, res)) return; res.json({ videos: vq.all.all().map(v => ({ ...videoOut(v), uid: v.uid, username: (readDoc('profiles/' + v.uid) || {}).username || '?' })) }); });
function ownedVideo(req, res) { if (!ownerOnly(req, res)) return null; const v = vq.get.get(String(req.params.id || '')); if (!v) { res.status(404).json({ error: 'Video not found.' }); return null; } return v; }
app.get('/api/videos/:id/peek', wrap(async (req, res) => { const v = ownedVideo(req, res); if (!v) return;
  if (!v.yt_id) return res.json({ error: 'Only YouTube can be checked here. Open the video to see its views.' });
  if (!YOUTUBE_API_KEY) return res.json({ error: 'No YOUTUBE_API_KEY in Railway yet.' });
  let r; try { r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(v.yt_id)}&key=${encodeURIComponent(YOUTUBE_API_KEY)}`); } catch (e) { return res.json({ error: 'Could not reach YouTube. Try again.' }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const reason = (((j.error || {}).errors || [])[0] || {}).reason || ''; return res.json({ error: /keyInvalid|badRequest/i.test(reason) || r.status === 400 ? 'The YouTube key is wrong. Check it in Railway.' : r.status === 403 ? 'YouTube said no. Check that the key allows YouTube Data API v3.' : 'YouTube error ' + r.status + '.' }); }
  const it = (j.items || [])[0]; if (!it) return res.json({ error: 'YouTube can\'t find this video (deleted or private?).' });
  const st = it.statistics || {}; res.json({ views: +st.viewCount || 0, likes: st.likeCount != null ? +st.likeCount : null, comments: st.commentCount != null ? +st.commentCount : null });
}));
app.post('/api/videos/:id/approve', (req, res) => { const v = ownedVideo(req, res); if (!v) return; if (v.status !== 'pending') return res.status(400).json({ error: 'Only new videos can be approved.' });
  const at = Date.now() + VIDEO_WAIT_DAYS * 86400000; vq.set.run('waiting', Date.now(), at, null, null, null, null, null, v.id); res.json({ ok: true, checkAt: at }); });
app.post('/api/videos/:id/reject', (req, res) => { const v = ownedVideo(req, res); if (!v) return; if (!['pending', 'waiting', 'needs_views'].includes(v.status)) return res.status(400).json({ error: 'This video is already done.' });
  vq.set.run('rejected', null, null, null, null, null, null, String(req.body.reason || 'Not approved').slice(0, 120), v.id); res.json({ ok: true }); });
app.post('/api/videos/:id/check-now', wrap(async (req, res) => { const v = ownedVideo(req, res); if (!v) return; if (!['waiting', 'needs_views'].includes(v.status)) return res.status(400).json({ error: 'Approve the video first.' }); res.json(await checkVideo(v)); }));
app.post('/api/videos/:id/views', (req, res) => { const v = ownedVideo(req, res); if (!v) return; if (!['waiting', 'needs_views'].includes(v.status)) return res.status(400).json({ error: 'This video is already done.' });
  const views = Math.floor(+req.body.views); if (!(views >= 0) || views > 1e9) return res.status(400).json({ error: 'Type the number of views.' }); res.json(rewardVideo(v, views, 'views entered by the owner')); });

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// ---------- the site ----------
const indexHtml = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
function page() {
  let html = indexHtml;
  if (ADSENSE_CLIENT && /^ca-pub-\d{10,20}$/.test(ADSENSE_CLIENT)) {
    html = html.replace('</head>', `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}" crossorigin="anonymous"></script>\n<script>window.BF_ADSENSE="${ADSENSE_CLIENT}";</script>\n</head>`);
  }
  return html;
}
app.use(express.static(path.join(__dirname, 'public'), { index: false, maxAge: '1h' }));
app.get('/ads.txt', (req, res) => { if (!ADSENSE_CLIENT) return res.status(404).end(); res.type('text/plain').send(`google.com, ${ADSENSE_CLIENT.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`); });
app.get('*', (req, res) => res.type('html').send(page()));

startRunner();
startOfficial();
app.listen(PORT, () => console.log(`BotForge running on port ${PORT}${OWNER_USERNAME ? ' · owner: ' + OWNER_USERNAME : ' · set OWNER_USERNAME to pick the owner'}`));
