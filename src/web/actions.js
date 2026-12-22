// Runs the bot's own menu actions from the dashboard. Each action goes to the same handler as in Discord,
// through an object that looks like an interaction, so the rules and permission checks stay in one place.
const crypto = require('crypto');
const { ApplicationCommandOptionType: T, ChannelType: C, MessageFlags } = require('discord.js');
const store = require('../storage');
const menus = require('../menus');
const { bad, canSee } = require('./panels');

// Actions for managers whose command has no default permission (the handler checks it, or everyone may look)
const EXTRA = new Set(['counting/reset', 'counting/stats', 'birthday/upcoming', 'invites/bonus', 'invites/leaderboard', 'invites/who', 'shift/active', 'shift/leaderboard',
  'shift/panel', 'shift/reset', 'loa/list', 'tag/create', 'tag/delete', 'tag/list', 'activity/server', 'activity/top', 'wordchain/stats', 'bumpreminder/top',
  'eco/give', 'eco/take', 'eco/item-add', 'eco/item-remove', 'eco/store', 'richest', 'levels', 'serverinfo', 'userinfo', 'rep/leaderboard', 'quest/leaderboard',
  'achievements/leaderboard', 'trust', 'erlc/connect', 'erlc/disconnect', 'erlc/status', 'erlc/players', 'erlc/staff', 'erlc/logs', 'erlc/vehicles', 'erlc/kick', 'erlc/ban',
  'erlc/pm', 'erlc/announce', 'erlc/command', 'session/start', 'session/shutdown', 'session/vote', 'session/boost']);
// Covered by the settings on the same page, or only useful inside Discord
const HIDE = new Set(['setup', 'update-server', 'shop/bot-products', 'shop/coin-rate', 'shop/payment', 'shop/orders-channel', 'shop/currency', 'levelrole/channel',
  'starboard/setup', 'starboard/off', 'staff/config', 'antiraid/config', 'antiraid/status', 'cleanchat/config', 'cleanchat/word']);
// These work on the channel they are used in, so the dashboard asks which one
const IN_CHANNEL = new Set(['clear', 'slowmode', 'lock', 'unlock', 'poll', 'shift/panel', 'reactionrole/add', 'reactionrole/remove', 'embed/edit', 'sticky/remove', 'sticky/set']);
// The channel option is optional in Discord ("this channel"); here it has to be chosen
const PICK_CHANNEL = new Set(['giveaway/start', 'announce', 'say', 'embed/create', 'rolepanel', 'form/panel', 'shop/panel', 'goal/create']);
// Cannot be undone, or hits many people: the page asks "are you sure?" first
const DANGER = new Set(['ban', 'kick', 'clear', 'clearwarns', 'massrole', 'antiraid/lockdown', 'erlc/ban', 'erlc/kick', 'erlc/disconnect', 'session/shutdown', 'shift/reset', 'counting/reset',
  'form/delete', 'tag/delete', 'goal/delete', 'shop/remove', 'eco/item-remove', 'autoresponse/remove', 'stats/remove', 'tempvoice/off', 'infract', 'eco/take']);
const SECRET = new Set(['erlc/connect.key']);

const idOf = a => (a.sub ? `${a.cmd}/${a.sub}` : a.cmd);

// Existing items a manager can pick from instead of typing a name
const g = id => store.guild(id);
const names = (o, label = n => n) => Object.keys(o || {}).map(n => ({ value: n, name: String(label(n, o[n])).slice(0, 100) }));
const giveaways = (id, ended) => Object.values(store.db.giveaways).filter(x => x.guildId === id && !!x.ended === ended).slice(-25).map(x => ({ value: x.messageId, name: x.prize }));
const ITEMS = {
  'form/panel.name': id => names(g(id).forms, (n, f) => f.title), 'form/delete.name': id => names(g(id).forms, (n, f) => f.title),
  'eco/item-remove.item': id => names(g(id).economy?.items), 'autoresponse/remove.trigger': id => names(g(id).autoresponses),
  'shop/remove.product': id => names(g(id).shop?.products, (n, p) => p.name), 'tag/delete.name': id => names(g(id).tags),
  'levelrole/remove.level': id => names(g(id).levels?.roles), 'goal/delete.id': id => names(g(id).goals?.list, (n, x) => x.title),
  'schedule/remove.number': id => (g(id).scheduled || []).map((j, i) => ({ value: i + 1, name: `${i + 1}. ${j.text.slice(0, 60)}` })),
  'youtube/remove.name': id => (g(id).youtube || []).map(x => ({ value: x.name, name: x.name })),
  'giveaway/end.message_id': id => giveaways(id, false), 'giveaway/reroll.message_id': id => giveaways(id, true),
  'infractions/remove.id': id => (g(id).staff?.infractions || []).slice(-50).reverse().map(x => ({ value: x.id, name: `#${x.id} ${x.type}: ${x.reason}`.slice(0, 100) })),
};

function all(key) {
  return (menus.build()[key] || []).filter(a => !HIDE.has(idOf(a)) && (a.perms || EXTRA.has(idOf(a))));
}
const permitted = (a, perms) => !a.perms || perms.has(BigInt(a.perms));

function list(key, guild, member) {
  return all(key).filter(a => permitted(a, member.permissions)).map(a => {
    const id = idOf(a);
    return {
      id, label: a.label, desc: a.desc, inChannel: IN_CHANNEL.has(id), danger: DANGER.has(id),
      options: a.options.filter(o => !(IN_CHANNEL.has(id) && o.name === 'channel')).map(o => ({
        name: o.name, type: T[o.type], desc: o.description, required: !!o.required || (o.name === 'channel' && PICK_CHANNEL.has(id)),
        min: o.min_value, max: o.max_value, maxLength: o.max_length, kinds: o.channel_types,
        choices: ITEMS[`${id}.${o.name}`]?.(guild.id) || o.choices?.map(c => ({ value: c.value, name: c.name })), item: !!ITEMS[`${id}.${o.name}`], secret: SECRET.has(`${id}.${o.name}`),
      })),
    };
  });
}

// Turn what the page sent into what the handler expects, with the limits Discord itself would enforce
async function readOption(o, v, { id, guild, member }) {
  if (v === undefined || v === null || v === '') {
    if (o.required || (o.name === 'channel' && PICK_CHANNEL.has(id))) bad('required', o.name);
    return null;
  }
  const fail = () => bad('bad-option', o.name);
  if (o.type === T.Boolean) return typeof v === 'boolean' ? v : fail();
  if (o.type === T.Integer || o.type === T.Number) {
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 2 ** 53 || (o.type === T.Integer && !Number.isInteger(v))) fail();
    if (v < (o.min_value ?? -Infinity) || v > (o.max_value ?? Infinity) || (o.choices?.length && !o.choices.some(c => c.value === v))) fail();
    return v;
  }
  if (typeof v !== 'string') fail();
  if (o.type === T.String) {
    if (v.length > (o.max_length ?? 4000) || v.length < (o.min_length ?? 0) || (o.choices?.length && !o.choices.some(c => c.value === v))) fail();
    return v;
  }
  if (!/^\d{17,20}$/.test(v)) fail();
  if (o.type === T.Channel) {
    const ch = guild.channels.cache.get(v);
    if (!ch || !canSee(member, ch) || (o.channel_types?.length && !o.channel_types.includes(ch.type))) fail();
    if (!o.channel_types?.length && o.name === 'channel' && !ch.isTextBased()) fail();
    return ch;
  }
  if (o.type === T.Role) return guild.roles.cache.get(v) || fail();
  if (o.type === T.User) return guild.client.users.fetch(v).catch(fail);
  return fail();
}

// Bot replies use Discord mentions; the page has no access to Discord, so swap in names
function plain(text, guild) {
  return String(text ?? '')
    .replace(/<#(\d+)>/g, (m, id) => `#${guild.channels.cache.get(id)?.name || id}`)
    .replace(/<@&(\d+)>/g, (m, id) => `@${guild.roles.cache.get(id)?.name || id}`)
    .replace(/<@!?(\d+)>/g, (m, id) => `@${guild.members.cache.get(id)?.displayName || guild.client.users.cache.get(id)?.username || id}`)
    .replace(/<a?(:\w+:)\d+>/g, '$1');
}
function output(p, guild) {
  if (typeof p === 'string') return { text: plain(p, guild), embeds: [] };
  return {
    text: plain(p.content, guild),
    embeds: (p.embeds || []).map(e => e.data || e).map(e => ({
      title: plain(e.title, guild), text: plain(e.description, guild), fields: (e.fields || []).map(f => ({ name: plain(f.name, guild), value: plain(f.value, guild) })),
    })),
  };
}

const isPrivate = p => typeof p === 'object' && (p.ephemeral || (Number(p.flags) & MessageFlags.Ephemeral) !== 0);

function interaction({ guild, member, channel, extra }) {
  const state = { out: null, modal: null, sent: null };
  const say = async (p, hidden) => {
    // Public messages with buttons (a poll) belong in the channel. Everything else is shown on the page.
    if (typeof p === 'object' && p.components?.length && !hidden && channel) {
      const { flags, ephemeral, ...message } = p;
      state.sent = await channel.send(message);
      state.out = { text: '', embeds: [], posted: true };
    } else state.out = output(p, guild);
    return state.sent;
  };
  const i = {
    guild, guildId: guild.id, member, user: member.user, client: guild.client, channel, channelId: channel?.id ?? null,
    memberPermissions: channel ? channel.permissionsFor(member) : member.permissions,
    replied: false, deferred: false, createdTimestamp: Date.now(),
    inGuild: () => true, isRepliable: () => true, isAutocomplete: () => false, isStringSelectMenu: () => false, isButton: () => false,
    reply: async p => { i.replied = true; return say(p, isPrivate(p)); },
    deferReply: async p => { i.deferred = true; i.hidden = isPrivate(p || {}); },
    editReply: async p => { i.replied = true; return say(p, i.hidden); },
    followUp: async p => say(p, isPrivate(p)),
    fetchReply: async () => state.sent,
    showModal: async m => { state.modal = m.toJSON(); },
    ...extra,
  };
  return { i, state };
}

// Long jobs (mass role) keep going in the bot; the page gets the last message after a few seconds
async function finish(job, state) {
  let timer;
  const slow = new Promise(r => { timer = setTimeout(r, 12000, 'slow'); });
  try {
    const r = await Promise.race([job.then(() => 'done'), slow]);
    return { ...(state.out || { text: '', embeds: [] }), running: r === 'slow' };
  } finally { clearTimeout(timer); }
}

const modals = new Map(); // one-time token -> the form a handler asked for

async function run(key, id, body, { guild, member, commands }) {
  const a = all(key).find(x => idOf(x) === id);
  if (!a || !commands[a.cmd]) bad('not-found');
  let channel = null;
  if (IN_CHANNEL.has(id)) {
    channel = typeof body.channel === 'string' ? guild.channels.cache.get(body.channel) : null;
    if (!channel || !channel.isTextBased() || !canSee(member, channel)) bad('bad-channel');
  }
  // Same as Discord: channel overwrites count when the action happens in a channel
  if (!permitted(a, member.permissions) || (channel && !permitted(a, channel.permissionsFor(member)))) bad('no-permission');
  const values = Object.create(null), sent = body.options && typeof body.options === 'object' ? body.options : {};
  for (const o of a.options) {
    if (channel && o.name === 'channel') { values.channel = channel; continue; }
    const v = await readOption(o, Object.hasOwn(sent, o.name) ? sent[o.name] : null, { id, guild, member });
    if (v !== null) values[o.name] = v;
  }
  if (a.cmd === 'session' && !guild.channels.cache.has(store.guild(guild.id).erlc?.sessionsChannelId)) bad('need-sessions-channel');
  const get = n => values[n] ?? null;
  const options = {
    getSubcommand: () => a.sub || null, getSubcommandGroup: () => a.group || null,
    getString: get, getInteger: get, getNumber: get, getBoolean: get, getUser: get, getRole: get, getChannel: get, getMentionable: get, getAttachment: get,
    getMember: n => (values[n] ? guild.members.cache.get(values[n].id) || null : null),
  };
  const { i, state } = interaction({ guild, member, channel, extra: { commandName: a.cmd, options, isChatInputCommand: () => true, isModalSubmit: () => false } });
  const result = await finish(commands[a.cmd](i), state);
  if (!state.modal) return { ...result, label: a.label };
  const token = crypto.randomBytes(16).toString('hex');
  if (modals.size > 500) modals.delete(modals.keys().next().value);
  modals.set(token, { customId: state.modal.custom_id, guildId: guild.id, userId: member.id, key, id, channel, at: Date.now() });
  return {
    label: a.label,
    modal: { token, title: state.modal.title, fields: state.modal.components.flatMap(r => r.components || []).map(c => ({ name: c.custom_id, label: c.label, long: c.style === 2, required: c.required !== false, maxLength: c.max_length, value: c.value || '', hint: c.placeholder })) },
  };
}

async function submit(token, fields, { guild, member, handlers }) {
  const m = modals.get(token);
  if (!m || m.guildId !== guild.id || m.userId !== member.id || Date.now() - m.at > 30 * 6e4) bad('expired');
  const a = all(m.key).find(x => idOf(x) === m.id);
  if (!a || !permitted(a, member.permissions)) bad('no-permission');
  const fn = handlers[m.customId.split(':')[0]];
  if (!fn) bad('not-found');
  const get = n => { const v = fields && Object.hasOwn(fields, n) ? fields[n] : ''; return typeof v === 'string' ? v.slice(0, 4000) : ''; };
  const { i, state } = interaction({ guild, member, channel: m.channel, extra: { customId: m.customId, fields: { getTextInputValue: get }, isChatInputCommand: () => false, isModalSubmit: () => true } });
  const result = await finish(fn(i), state);
  modals.delete(token);
  return { ...result, key: m.key, label: a.label };
}

module.exports = { list, run, submit };
