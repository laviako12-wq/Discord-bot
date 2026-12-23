// Licenses: which servers may use the bot and which systems are turned on for each.
const store = require('./storage');
const sysmod = () => require('./systems'); // read lazily: systems loads plugins that load this file

let ownerIds = new Set((process.env.OWNER_IDS || '').split(',').map(s => s.trim()).filter(Boolean));

async function loadOwners(client) {
  try {
    const app = await client.application.fetch();
    if (app.owner?.members) app.owner.members.forEach(m => ownerIds.add(m.id)); // team
    else if (app.owner?.id) ownerIds.add(app.owner.id);
  } catch (e) { console.error('Could not fetch app owner:', e.message); }
  console.log('Bot owners:', [...ownerIds].join(', ') || 'none');
}

const isOwner = userId => ownerIds.has(userId);
// Team accounts get the same bot-owner powers (added at startup by plus.js)
const addOwner = userId => { if (!ownerIds.has(userId)) { ownerIds.add(userId); console.log('Bot owner added:', userId); } };
const ownerIdList = () => [...ownerIds];
// Servers owned by the bot owner get the /owner and /pricing commands. Systems still need a license, like any server.
const isOwnerGuild = guild => !!guild && ownerIds.has(guild.ownerId);

function licenses() {
  if (!store.db.licenses) store.db.licenses = {};
  return store.db.licenses;
}

function get(guildId) {
  const l = licenses()[guildId];
  if (!l) return null;
  if (l.expiresAt && l.expiresAt < Date.now()) return null;
  return l;
}

// Free systems for everyone, plus the Premium systems this server bought, minus what its managers turned off in the dashboard
function enabledSystems(guild) {
  const { FREE, OWNER_ONLY } = sysmod();
  const owner = isOwnerGuild(guild);
  // Owner only systems (the server builder) only ever show up in the bot owner's servers
  const bought = (get(guild.id)?.systems || []).filter(k => owner || !OWNER_ONLY.includes(k));
  const off = store.db.guilds[guild.id]?.off || [];
  return [...new Set([...FREE, ...(owner ? OWNER_ONLY : []), ...bought])].filter(k => !off.includes(k));
}

const has = (guild, system) => enabledSystems(guild).includes(system);
// Every server can use the bot now (free systems). Premium is checked per system with has().
const isLicensed = guild => !!guild;
const isPremium = guild => !!get(guild.id);

function parseSystems(text) {
  if (!text || text.trim().toLowerCase() === 'all') return { systems: [...sysmod().KEYS], bad: [] };
  const wanted = text.split(/[,\s]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
  const bad = wanted.filter(w => !sysmod().SYSTEMS[w]);
  return { systems: wanted.filter(w => sysmod().SYSTEMS[w]), bad };
}

function add(guildId, systems, { days, note, by } = {}) {
  const cur = licenses()[guildId];
  const merged = [...new Set([...(cur && (!cur.expiresAt || cur.expiresAt > Date.now()) ? cur.systems : []), ...systems])];
  licenses()[guildId] = {
    systems: merged,
    addedAt: cur?.addedAt || Date.now(),
    expiresAt: days ? Date.now() + days * 864e5 : (cur?.expiresAt || null),
    note: note || cur?.note || null,
    by: by || cur?.by || null,
  };
  store.save();
  return licenses()[guildId];
}

// Replace a server's systems with exactly this list (used by the license panel).
function set(guildId, systems, { days, note, by } = {}) {
  const cur = licenses()[guildId];
  licenses()[guildId] = {
    systems: [...new Set(systems)],
    addedAt: cur?.addedAt || Date.now(),
    expiresAt: days === 0 ? null : days ? Date.now() + days * 864e5 : (cur?.expiresAt || null),
    note: note ?? cur?.note ?? null,
    by: by || cur?.by || null,
  };
  store.save();
  return licenses()[guildId];
}

function removeSystems(guildId, systems) {
  const cur = licenses()[guildId];
  if (!cur) return null;
  cur.systems = cur.systems.filter(s => !systems.includes(s));
  if (!cur.systems.length) delete licenses()[guildId];
  store.save();
  return licenses()[guildId] || null;
}

function revoke(guildId) {
  const had = !!licenses()[guildId];
  delete licenses()[guildId];
  store.save();
  return had;
}

function price(key) {
  const p = store.db.prices?.[key];
  return p ?? sysmod().SYSTEMS[key]?.price ?? 0;
}

function setPrice(key, value) {
  if (!store.db.prices) store.db.prices = {};
  store.db.prices[key] = value;
  store.save();
}

function currency() { return store.db.currency || '$'; }
function setCurrency(c) { store.db.currency = c; store.save(); }

module.exports = { set,
  loadOwners, isOwner, addOwner, ownerIdList, isOwnerGuild, licenses, get, enabledSystems, has, isLicensed, isPremium,
  parseSystems, add, removeSystems, revoke, price, setPrice, currency, setCurrency,
};
