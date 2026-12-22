// One command per system. Typing it (for example /giveaway) opens a menu of everything the system can do.
// Picking an action runs it right away, or first opens a form for what it needs (members, channels, text...).
// Under the hood each action is one of the old slash commands, so all old handlers keep working.
const {
  ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MessageFlags, ModalBuilder, LabelBuilder,
  TextInputBuilder, TextInputStyle, UserSelectMenuBuilder, RoleSelectMenuBuilder, ChannelSelectMenuBuilder, MentionableSelectMenuBuilder,
  FileUploadBuilder, ApplicationCommandOptionType: T, PermissionsBitField, Collection,
} = require('discord.js');
const { SYSTEMS, MENU_NAMES: NAMES, menuName } = require('./systems');
const license = require('./license');

const E = MessageFlags.Ephemeral;
// The command name for each system. Systems not listed use their key.
const ICONS = { start: '▶️', end: '⏹️', reroll: '🔁', list: '📋', add: '➕', remove: '➖', delete: '🗑️', create: '✨', set: '✏️', view: '👀', clear: '🧹', config: '⚙️', setup: '🛠️', leaderboard: '🏆', top: '🏆', on: '✅', off: '⛔', info: 'ℹ️', play: '🎮', give: '🎁', check: '🔎', close: '🔒', edit: '✏️', status: '📊', claim: '🎁', help: '❓' };

const LABELS = { rps: 'Rock paper scissors', tictactoe: 'Tic tac toe', '8ball': 'Magic 8 ball', coinflip: 'Coin flip', eco: 'Admin', richest: 'Richest members',
  levelrole: 'Level roles', clearwarns: 'Clear warnings', untimeout: 'Remove timeout', serverinfo: 'Server info', userinfo: 'User info', 'ticket-setup': 'Set up tickets',
  'update-server': 'Update server', setup: 'Build server', infract: 'Give infraction', loa: 'Leave of absence', remind: 'New reminder', reminders: 'My reminders',
  confess: 'Send a confession', say: 'Say as bot', trust: 'Trust score', appeal: 'Appeal', bumpreminder: 'Bump reminder' };
let LEGACY = {}; // old command name -> handler
let ACTIONS = null; // key -> [action]
const cmdName = menuName;
const pretty = s => s.replace(/[-_]/g, ' ').replace(/^./, c => c.toUpperCase());

function build() {
  if (ACTIONS) return ACTIONS;
  const all = require('./commands');
  ACTIONS = {};
  for (const [key, s] of Object.entries(SYSTEMS)) {
    if (!s.commands.length) continue;
    const list = [];
    for (const name of s.commands) {
      const c = all.find(x => x.name === name);
      if (!c) continue;
      const perms = c.default_member_permissions ?? null;
      const subs = (c.options || []).filter(o => o.type === T.Subcommand || o.type === T.SubcommandGroup);
      if (!subs.length) { list.push({ cmd: name, label: pretty(name), desc: c.description, options: c.options || [], perms }); continue; }
      for (const o of subs) {
        if (o.type === T.SubcommandGroup) for (const x of o.options || []) list.push({ cmd: name, group: o.name, sub: x.name, label: pretty(`${o.name} ${x.name}`), desc: x.description, options: x.options || [], perms });
        else list.push({ cmd: name, sub: o.name, label: s.commands.length > 1 ? `${pretty(name)}: ${o.name.replace(/[-_]/g, ' ')}` : pretty(o.name), desc: o.description, options: o.options || [], perms });
      }
    }
    // Short labels: just the action, unless two commands of this system share it
    const count = {}; for (const a of list) if (a.sub) count[a.sub] = (count[a.sub] || 0) + 1;
    for (const a of list) {
      if (a.group) continue;
      a.label = a.sub ? (count[a.sub] > 1 ? `${LABELS[a.cmd] || pretty(a.cmd)} ${a.sub.replace(/[-_]/g, ' ')}` : pretty(a.sub)) : (LABELS[a.cmd] || pretty(a.cmd));
    }
    list.forEach((a, i) => { a.i = i; });
    ACTIONS[key] = list;
  }
  return ACTIONS;
}

// The slash commands to register: one per system that has actions
function commands() {
  return Object.entries(build()).map(([key, list]) => {
    const s = SYSTEMS[key];
    const p = list.map(a => a.perms);
    // Hide it from members only when every action needs a permission they share
    let perms = null;
    if (p.every(x => x !== null)) { const and = p.map(BigInt).reduce((a, b) => a & b); perms = and ? String(and) : null; }
    return { name: cmdName(key), description: `${s.emoji} ${s.name}: open the menu`.slice(0, 100), dm_permission: false, default_member_permissions: perms, type: 1 };
  });
}
const NAME_TO_KEY = () => Object.fromEntries(Object.keys(build()).map(k => [cmdName(k), k]));

const canUse = (i, a) => !a.perms || i.memberPermissions?.has(BigInt(a.perms));

function menu(i, key) {
  const s = SYSTEMS[key];
  const list = build()[key].filter(a => canUse(i, a));
  const rows = [];
  for (let n = 0; n < list.length && rows.length < 5; n += 25) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`menu:${key}:pick:${n}`).setPlaceholder(rows.length ? 'More...' : 'What do you want to do?')
      .addOptions(list.slice(n, n + 25).map(a => ({ label: a.label.slice(0, 100), value: String(a.i), description: (a.desc || '').slice(0, 100) || undefined, emoji: ICONS[a.sub] || ICONS[a.cmd] || s.emoji })))));
  }
  return {
    flags: E,
    embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`${s.emoji} ${s.name}`).setDescription(`${s.desc}\n\nPick what you want to do from the menu.`)],
    components: rows,
  };
}

async function open(i) {
  const key = NAME_TO_KEY()[i.commandName];
  if (!build()[key]?.some(a => canUse(i, a))) return i.reply({ flags: E, content: 'You don\'t have permission to use this.' });
  return i.reply(menu(i, key));
}

// ---------- Forms for actions with options ----------
const drafts = new Map(); // user:key:idx -> { values, page }
const PAGE = 5;
const pages = a => {
  const sorted = [...a.options.filter(o => o.required), ...a.options.filter(o => !o.required)];
  const out = []; for (let n = 0; n < sorted.length; n += PAGE) out.push(sorted.slice(n, n + PAGE)); return out;
};

function field(o) {
  const id = `o:${o.name}`;
  const l = new LabelBuilder().setLabel(pretty(o.name).slice(0, 45)).setDescription(`${o.description || ''}${o.required ? '' : ' (optional)'}`.slice(0, 100));
  if (o.choices?.length) return l.setStringSelectMenuComponent(new StringSelectMenuBuilder().setCustomId(id).setRequired(!!o.required).setMinValues(o.required ? 1 : 0).setMaxValues(1).addOptions(o.choices.slice(0, 25).map(c => ({ label: String(c.name).slice(0, 100), value: String(c.value) }))));
  if (o.type === T.Boolean) return l.setStringSelectMenuComponent(new StringSelectMenuBuilder().setCustomId(id).setRequired(!!o.required).setMinValues(o.required ? 1 : 0).setMaxValues(1).addOptions({ label: 'Yes', value: 'true' }, { label: 'No', value: 'false' }));
  if (o.type === T.User) return l.setUserSelectMenuComponent(new UserSelectMenuBuilder().setCustomId(id).setRequired(!!o.required).setMinValues(o.required ? 1 : 0).setMaxValues(1));
  if (o.type === T.Role) return l.setRoleSelectMenuComponent(new RoleSelectMenuBuilder().setCustomId(id).setRequired(!!o.required).setMinValues(o.required ? 1 : 0).setMaxValues(1));
  if (o.type === T.Mentionable) return l.setMentionableSelectMenuComponent(new MentionableSelectMenuBuilder().setCustomId(id).setRequired(!!o.required).setMinValues(o.required ? 1 : 0).setMaxValues(1));
  if (o.type === T.Channel) {
    const c = new ChannelSelectMenuBuilder().setCustomId(id).setRequired(!!o.required).setMinValues(o.required ? 1 : 0).setMaxValues(1);
    if (o.channel_types?.length) c.addChannelTypes(...o.channel_types);
    return l.setChannelSelectMenuComponent(c);
  }
  if (o.type === T.Attachment) return l.setFileUploadComponent(new FileUploadBuilder().setCustomId(id).setRequired(!!o.required).setMinValues(o.required ? 1 : 0).setMaxValues(1));
  const t = new TextInputBuilder().setCustomId(id).setRequired(!!o.required).setStyle((o.max_length || 0) > 200 ? TextInputStyle.Paragraph : TextInputStyle.Short);
  if (o.type === T.Integer || o.type === T.Number) t.setPlaceholder(`A number${o.min_value !== undefined ? ` from ${o.min_value}` : ''}${o.max_value !== undefined ? ` to ${o.max_value}` : ''}`.slice(0, 100)).setMaxLength(20);
  else { if (o.max_length) t.setMaxLength(Math.min(4000, o.max_length)); if (o.min_length) t.setMinLength(o.min_length); }
  return l.setTextInputComponent(t);
}

function form(key, a, page) {
  const ps = pages(a);
  return new ModalBuilder().setCustomId(`menu:${key}:form:${a.i}:${page}`).setTitle(`${a.label}${ps.length > 1 ? ` (${page + 1}/${ps.length})` : ''}`.slice(0, 45))
    .addLabelComponents(...ps[page].map(field));
}

// Read a form page into plain values. Returns an error string if something is wrong.
function readPage(i, opts, values) {
  for (const o of opts) {
    const id = `o:${o.name}`;
    let v = null;
    try {
      if (o.choices?.length || o.type === T.Boolean) { const x = i.fields.getStringSelectValues(id)[0]; v = x === undefined ? null : o.type === T.Boolean ? x === 'true' : o.type === T.Integer || o.type === T.Number ? Number(x) : x; }
      else if (o.type === T.User) v = i.fields.getSelectedUsers(id)?.first() || null;
      else if (o.type === T.Role) v = i.fields.getSelectedRoles(id)?.first() || null;
      else if (o.type === T.Channel) v = i.fields.getSelectedChannels(id)?.first() || null;
      else if (o.type === T.Mentionable) { const m = i.fields.getSelectedMentionables(id); v = m?.users?.first() || m?.roles?.first() || null; }
      else if (o.type === T.Attachment) v = i.fields.getUploadedFiles(id)?.first() || null;
      else { const raw = i.fields.getTextInputValue(id).trim(); v = raw === '' ? null : raw; }
    } catch { v = null; }
    if (v !== null && (o.type === T.Integer || o.type === T.Number) && typeof v === 'string') {
      const n = Number(v.replace(/,/g, ''));
      if (!Number.isFinite(n) || (o.type === T.Integer && !Number.isInteger(n))) return `**${pretty(o.name)}** must be a ${o.type === T.Integer ? 'whole ' : ''}number.`;
      if (o.min_value !== undefined && n < o.min_value) return `**${pretty(o.name)}** must be at least ${o.min_value}.`;
      if (o.max_value !== undefined && n > o.max_value) return `**${pretty(o.name)}** can be at most ${o.max_value}.`;
      v = n;
    }
    if (v === null && o.required) return `**${pretty(o.name)}** is needed.`;
    if (v !== null) values[o.name] = v;
  }
  return null;
}

// ---------- Running an old command handler from a menu ----------
const modals = new Map(); // token -> modal (when a handler wants a form after our form)
function shim(real, a, values) {
  const get = (n, req) => { const v = values[n] ?? null; if (v === null && req) throw new Error(`Missing ${n}`); return v; };
  const options = {
    getSubcommand: () => a.sub || null, getSubcommandGroup: () => a.group || null,
    getString: get, getInteger: get, getNumber: get, getBoolean: get, getUser: get, getRole: get, getChannel: get, getAttachment: get,
    getMentionable: get, getMember: n => { const u = values[n]; return u ? real.guild.members.cache.get(u.id) || null : null; },
    getFocused: () => '', get: n => (values[n] === undefined ? null : { name: n, value: values[n]?.id ?? values[n] }),
    data: Object.entries(values).map(([name, value]) => ({ name, value: value?.id ?? value })),
  };
  const over = {
    commandName: a.cmd, options, customId: undefined, values: undefined,
    isChatInputCommand: () => true, isCommand: () => true, isRepliable: () => true,
    isButton: () => false, isStringSelectMenu: () => false, isAnySelectMenu: () => false, isModalSubmit: () => false, isAutocomplete: () => false, isMessageComponent: () => false,
  };
  if (real.isModalSubmit?.()) {
    over.showModal = async m => {
      const t = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      modals.set(t, m); setTimeout(() => modals.delete(t), 15 * 6e4);
      return real.reply({ flags: E, content: 'One more step:', components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`menu:x:modal:${t}`).setLabel('Open the form').setEmoji('📝').setStyle(ButtonStyle.Primary))] });
    };
  }
  return new Proxy(real, {
    get(t, p) { if (p in over) return over[p]; const v = Reflect.get(t, p, t); return typeof v === 'function' ? v.bind(t) : v; },
  });
}

async function run(i, key, a, values) {
  const fn = LEGACY[a.cmd];
  if (!fn) return i.reply({ flags: E, content: 'This action is not available.' });
  try {
    return await fn(shim(i, a, values));
  } catch (e) {
    console.error(`menu ${a.cmd} ${a.sub || ''} error:`, e);
    const msg = { flags: E, content: `❌ Something went wrong: ${e.message}` };
    return i.replied || i.deferred ? i.followUp(msg).catch(() => {}) : i.reply(msg).catch(() => {});
  }
}

// Every interaction whose id starts with menu:
async function handle(i) {
  const [, key, kind, a1, a2] = i.customId.split(':');
  if (kind === 'modal') { const m = modals.get(a1); return m ? i.showModal(m) : i.reply({ flags: E, content: 'This expired. Open the menu again.' }); }
  if (!license.has(i.guild, key)) return i.reply({ flags: E, content: 'This system is not active in this server.' });
  const a = build()[key]?.[Number(kind === 'pick' ? i.values?.[0] : a1)];
  if (!a) return i.reply({ flags: E, content: 'This expired. Open the menu again.' });
  if (!canUse(i, a)) return i.reply({ flags: E, content: 'You don\'t have permission for that.' });
  const dkey = `${i.user.id}:${key}:${a.i}`;
  if (kind === 'pick') {
    // No options, or only "which member" (defaults to you): run right away
    if (!a.options.length || (a.options.length === 1 && !a.options[0].required && a.options[0].type === T.User)) return run(i, key, a, {});
    drafts.set(dkey, { values: {}, at: Date.now() });
    return i.showModal(form(key, a, 0));
  }
  if (kind === 'next') return i.showModal(form(key, a, Number(a2)));
  if (kind === 'run') { const d = drafts.get(dkey); drafts.delete(dkey); return run(i, key, a, d?.values || {}); }
  if (kind === 'form') {
    const page = Number(a2), ps = pages(a);
    const d = drafts.get(dkey) || { values: {} };
    const err = readPage(i, ps[page], d.values);
    if (err) return i.reply({ flags: E, content: `❌ ${err} Pick the action again from the menu.` });
    drafts.set(dkey, d);
    if (page + 1 < ps.length) {
      const needMore = ps.slice(page + 1).flat().some(o => o.required);
      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`menu:${key}:next:${a.i}:${page + 1}`).setLabel(`More options (${page + 2}/${ps.length})`).setEmoji('➡️').setStyle(ButtonStyle.Primary));
      if (!needMore) row.addComponents(new ButtonBuilder().setCustomId(`menu:${key}:run:${a.i}`).setLabel('Done, run it').setEmoji('✅').setStyle(ButtonStyle.Success));
      return i.reply({ flags: E, content: `✅ Saved part ${page + 1} of ${ps.length}.`, components: [row] });
    }
    drafts.delete(dkey);
    return run(i, key, a, d.values);
  }
}

// Help text for a system: its command and the actions in its menu
function helpLines(key) {
  const list = build()[key];
  if (!list) return null;
  return `**/${cmdName(key)}** opens a menu with:\n${list.map(a => `\u2003${ICONS[a.sub] || '•'} ${a.label} · ${a.desc}`).join('\n')}`;
}

function init(legacy) { LEGACY = legacy; }

module.exports = { init, commands, open, handle, helpLines, cmdName, NAME_TO_KEY, build, NAMES };
