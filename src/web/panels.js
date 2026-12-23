// The settings each system shows in the dashboard. Systems that already have a /config screen reuse its fields.
// Field types: channel, channels, role, toggle, choice, number, text, list, entry, action.
// `grant: true` marks a role the bot hands out by itself, so the manager and the bot must both be above it.
const { ChannelType: C, PermissionFlagsBits: P } = require('discord.js');
const store = require('../storage');
const plugins = require('../plugins');
const welcomeCard = require('../welcomecard');

const KINDS = {
  text: [C.GuildText, C.GuildAnnouncement],
  category: [C.GuildCategory],
};
const cfgOf = key => plugins.find(p => p.key === key).cfg;
const channel = (id, label, x) => ({ id, type: 'channel', label, ...x });
const role = (id, label, x) => ({ id, type: 'role', label, ...x });
const toggle = (id, label, x) => ({ id, type: 'toggle', label, ...x });
const number = (id, label, min, max, x) => ({ id, type: 'number', label, min, max, ...x });
const settings = id => store.settings(id);

const PANELS = {
  welcome: { cfg: settings, fields: [
    toggle('welcomeOn', 'Welcome message', { get: c => !c.welcomeOff, set: (c, v) => { if (v) delete c.welcomeOff; else c.welcomeOff = true; } }),
    channel('welcomeChannelId', 'Welcome channel'),
    { id: 'welcomeMessage', type: 'text', long: true, max: 1000, label: 'Welcome text', hint: 'You can use {user} {server} {count}' },
    { id: 'welcomeImage', type: 'choice', label: 'Welcome picture', hint: 'Upload your own picture in Discord with /settings welcome-image', choices: welcomeCard.CHOICES,
      get: c => c.welcomeImage || 'off',
      set: (c, v, guild) => {
        c.welcomeImage = v;
        return welcomeCard.isOwn(v) && !welcomeCard.hasOwn(guild.id) ? 'Saved. Now upload your picture in Discord with /settings welcome-image' : undefined;
      } },
    channel('goodbyeChannelId', 'Goodbye channel'),
    role('autoRoleId', 'Role for every new member', { grant: true }),
  ] },
  automod: { cfg: settings, fields: [
    channel('logChannelId', 'Log channel'),
    channel('modLogChannelId', 'Moderation log channel'),
    ...[['invites', 'Delete invites to other servers'], ['links', 'Delete all links'], ['caps', 'Delete ALL CAPS messages'], ['spam', 'Time out spammers']]
      .map(([k, label]) => toggle(k, label, { get: c => c.automod[k], set: (c, v) => { c.automod[k] = v; } })),
    { id: 'badWords', type: 'list', label: 'Blocked words', get: c => c.automod.badWords, set: (c, v) => { c.automod.badWords = v.map(w => w.toLowerCase()); } },
  ] },
  utility: { cfg: settings, fields: [channel('suggestChannelId', 'Suggestions channel')] },
  tickets: {
    // Created by the "Set up tickets" action, which needs a staff role
    cfg: id => store.guild(id).tickets.config || null,
    fields: [role('staffRoleId', 'Staff role', { required: true }), channel('categoryId', 'Ticket category', { kind: 'category' }), channel('logChannelId', 'Transcript channel')],
  },
  levels: { cfg: id => require('../levels').data(id), fields: [
    toggle('announce', 'Announce level ups', { get: c => !c.silent, set: (c, v) => { c.silent = !v; } }),
    channel('channelId', 'Level up channel'),
  ] },
  shop: { cfg: id => require('../shop').shop(id), fields: [
    channel('ordersChannelId', 'Orders channel'),
    { id: 'payment', type: 'text', long: true, max: 1000, label: 'Payment instructions' },
    { id: 'currency', type: 'text', max: 5, label: 'Currency symbol' },
  ] },
  starboard: { cfg: cfgOf('starboard'), fields: [channel('channelId', 'Starboard channel'), number('threshold', 'Stars needed', 1, 50), { id: 'emoji', type: 'text', max: 60, label: 'Emoji', required: true }] },
  counting: { cfg: cfgOf('counting'), fields: [channel('channelId', 'Counting channel', { after: c => { c.current = 0; c.lastUser = null; } })] },
  wordchain: { cfg: cfgOf('wordchain'), fields: [channel('channelId', 'Word Chain channel', { after: c => { Object.assign(c, { last: null, lastUser: null, used: [], chain: 0 }); } })] },
  birthdays: { cfg: cfgOf('birthdays'), fields: [channel('channelId', 'Birthday channel'), role('roleId', 'Birthday role', { grant: true })] },
  invites: { cfg: cfgOf('invites'), fields: [channel('channelId', 'Invite log channel')] },
  confessions: { cfg: cfgOf('confessions'), fields: [channel('channelId', 'Confessions channel'), channel('logId', 'Private log channel')] },
  erlc: { cfg: cfgOf('erlc'), status: c => (c.key ? 'erlc-on' : 'erlc-off'), fields: [
    channel('statusChannelId', 'Live status channel', { after: c => { c.statusMessageId = null; } }), channel('logsChannelId', 'Game logs channel'), channel('sessionsChannelId', 'Sessions channel'),
    role('commandRoleId', 'Role that can run game commands'), role('sessionRoleId', 'Role to ping for sessions'),
    number('votesNeeded', 'Votes to start a session', 1, 50),
    toggle('pingModCalls', 'Ping staff on mod calls', { get: c => c.pingModCalls !== false }),
  ] },
  staff: { cfg: cfgOf('staff'), fields: [
    role('staffRoleId', 'Staff role'), role('dutyRoleId', 'On duty role', { grant: true }), role('loaRoleId', 'Leave of absence role', { grant: true }),
    channel('shiftChannelId', 'Shifts channel'), channel('infractionsChannelId', 'Infractions channel'), channel('promotionsChannelId', 'Promotions channel'), channel('loaChannelId', 'Leave requests channel'),
  ] },
  colorroles: { cfg: cfgOf('colorroles'), fields: [toggle('custom', 'Allow custom hex colors')] },
  modmail: { cfg: cfgOf('modmail'), fields: [channel('channelId', 'ModMail channel'), role('roleId', 'Role to ping')] },
  reports: { cfg: cfgOf('reports'), fields: [channel('channelId', 'Reports channel'), role('roleId', 'Role to ping')] },
  antiraid: { cfg: cfgOf('antiraid'), fields: [
    number('joins', 'Joins that count as a raid', 3, 50), number('seconds', 'Within how many seconds', 3, 120), number('minAgeDays', 'Minimum account age in days (0 = off)', 0, 60),
    { id: 'action', type: 'choice', label: 'What to do with raiders', choices: [{ label: 'Kick', value: 'kick' }, { label: 'Ban', value: 'ban' }, { label: 'Timeout 1 day', value: 'timeout' }] },
    toggle('ghostPing', 'Ghost ping alerts'),
  ] },
  bump: { cfg: cfgOf('bump'), fields: [role('roleId', 'Role to ping')] },
  cleanchat: { cfg: cfgOf('cleanchat'), fields: [
    toggle('swear', 'Swear filter'), toggle('repeat', 'Repeated message filter'), toggle('nicknames', 'Clean nicknames'), toggle('trusted', 'Trusted role for good members'),
    number('strikes', 'Warnings before restriction', 1, 10), number('decayDays', 'Days until warnings expire (0 = never)', 0, 365), channel('reviewChannelId', 'Review channel'),
    { id: 'words', type: 'list', label: 'Extra blocked words', set: (c, v) => { c.words = v.map(w => w.toLowerCase()); } },
    { id: 'allowed', type: 'list', label: 'Allowed words', set: (c, v) => { c.allowed = v.map(w => w.toLowerCase()); } },
  ] },
};

// /config fields: a text field with its own set() adds or removes one entry at a time
const fromPlugin = f => ({ ...f, type: f.modal || (f.type === 'text' && f.set) ? 'entry' : f.type, max: f.type === 'number' ? f.max : 300 });
for (const p of plugins) if (p.settings) PANELS[p.key] = { cfg: p.settings.cfg, fields: p.settings.fields.map(fromPlugin) };

const read = (f, c) => (f.type === 'action' || f.modal ? undefined : f.get ? f.get(c) : c[f.id] ?? (f.type === 'toggle' ? false : f.type === 'list' || f.type === 'channels' ? [] : null));

function view(key, guild) {
  const panel = PANELS[key], c = panel?.cfg(guild.id);
  if (!c) return { fields: [], needsSetup: !!panel };
  return {
    status: panel.status?.(c),
    fields: panel.fields.map(f => ({ id: f.id, type: f.type, label: f.label, hint: f.hint, min: f.min, max: f.max, long: f.long, required: f.required, kind: f.kind || 'text', grant: f.grant, choices: f.choices, value: read(f, c) })),
  };
}

class Bad extends Error {}
const bad = (code, detail) => { throw Object.assign(new Bad(code), { code, detail }); };

const canSee = (member, ch) => ch.permissionsFor(member)?.has(P.ViewChannel);
function checkChannel(guild, member, id, kind) {
  const ch = typeof id === 'string' && guild.channels.cache.get(id);
  if (!ch || !KINDS[kind || 'text'].includes(ch.type) || !canSee(member, ch)) bad('bad-channel');
  return id;
}
// Can this manager let the bot hand out this role?
function grantable(guild, member, r) {
  if (r.managed || r.id === guild.id || r.position >= guild.members.me.roles.highest.position) return false;
  return guild.ownerId === member.id || r.position < member.roles.highest.position;
}

function clean(f, v, guild, member) {
  const empty = v === null || v === '';
  if (f.type === 'toggle') return typeof v === 'boolean' ? v : bad('bad-value');
  if (f.type === 'number') return Number.isInteger(v) && v >= f.min && v <= f.max ? v : bad('bad-number', `${f.min}-${f.max}`);
  if (f.type === 'choice') return f.choices.some(c => c.value === v) ? v : bad('bad-value');
  if (f.type === 'channel') return empty && !f.required ? null : checkChannel(guild, member, v, f.kind);
  if (f.type === 'channels') return Array.isArray(v) && v.length <= 10 ? [...new Set(v)].map(x => checkChannel(guild, member, x)) : bad('bad-value');
  if (f.type === 'role') {
    if (empty && !f.required) return null;
    const r = typeof v === 'string' && guild.roles.cache.get(v);
    if (!r || r.id === guild.id) bad('bad-role');
    if (f.grant && !grantable(guild, member, r)) bad('role-too-high');
    return r.id;
  }
  if (f.type === 'list') {
    if (!Array.isArray(v) || v.length > 200 || v.some(x => typeof x !== 'string' || x.length > 100)) bad('bad-value');
    return [...new Set(v.map(x => x.trim()).filter(Boolean))];
  }
  if (typeof v !== 'string' && v !== null) bad('bad-value');
  const s = (v || '').trim();
  if (s.length > (f.max || 300)) bad('too-long', String(f.max || 300));
  if (!s && (f.required || f.type === 'entry')) bad('required');
  return s || null;
}

async function save(key, id, value, guild, member) {
  const panel = PANELS[key], c = panel?.cfg(guild.id), f = panel?.fields.find(x => x.id === id);
  if (!c || !f) bad('not-found');
  let note;
  if (f.type === 'action') note = await f.run(c, guild);
  else {
    const v = clean(f, value, guild, member);
    if (f.set) note = await f.set(c, v, guild); else c[f.id] = v;
  }
  if (f.after) await f.after(c, guild);
  store.save();
  return { value: read(f, c), note: typeof note === 'string' ? note : undefined, label: f.label };
}

module.exports = { Bad, view, save, bad, canSee, grantable };
