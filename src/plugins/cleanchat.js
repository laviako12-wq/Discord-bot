// Clean Chat & Trust: swear filter with automatic warnings, a "Restricted" role after 3 warnings
// that blocks many things until staff review it, appeals, trust score, trusted role, nickname cleaner and repeat spam filter.
const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const store = require('../storage');
const { sendLog } = require('../util');

const E = MessageFlags.Ephemeral;
const RESTRICTED = '⚠️ Restricted';
const TRUSTED = '🌟 Trusted';
const cfg = id => (store.guild(id).cleanchat ||= {
  swear: true, strikes: 3, decayDays: 30, reviewChannelId: null, roleId: null, trustedRoleId: null,
  trusted: true, nicknames: true, repeat: true, words: [], allowed: [], restricted: {}, appeals: {},
});

// Words are compared after normalizing (lower case, l33t letters, repeats removed), the same way as messages
const BUILT_IN = [
  'fuck', 'fck', 'fuk', 'shit', 'bitch', 'cunt', 'asshole', 'dick', 'pussy', 'bastard', 'whore', 'slut', 'motherfucker', 'wanker', 'twat',
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'kys',
  'זונה', 'שרמוטה', 'שרמוטות', 'כוסאמק', 'כוסאמא', 'כוסעמק', 'כוסעמכ', 'מניאק', 'מזדיין', 'תזדיין', 'זין', 'חרא', 'קוקסינל', 'מפגר', 'בנזונה', 'יבןזונה', 'אחושרמוטה',
];
const SUFFIX = /^(ing|in|er|ers|ed|s|es|y|ty|head|face|hole|ass)?$/;
const HEB_PREFIX = /^[והשבלמכ]{1,2}/;
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const norm = t => String(t).toLowerCase().replace(/[013457@$!]/g, c => LEET[c]).replace(/(.)\1+/gu, '$1');
const tokens = t => norm(t).replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter(Boolean);

function findSwear(text, c) {
  const list = [...(c.swear ? BUILT_IN : []), ...c.words].map(norm).filter(w => !c.allowed.map(norm).includes(w));
  const tk = tokens(text);
  // Runs of single letters, like "f u c k"
  const singles = [];
  let run = '';
  for (const t of [...tk, '  ']) { if (t.length === 1) run += t; else { if (run.length >= 3) singles.push(run); run = ''; } }
  // Two-word Hebrew insults like "כוס אמק" and spaced out words like "f u c k"
  for (const w of list) {
    for (const t of tk) {
      const base = /[\u0590-\u05FF]/.test(t) ? t.replace(HEB_PREFIX, '') : t;
      if (t === w || (w.length >= 4 && base === w)) return w;
      if (/[\u0590-\u05FF]/.test(w) ? w.length >= 4 && base.startsWith(w) : SUFFIX.test(t.slice(w.length)) && t.startsWith(w)) return w; // fucking, שרמוטות
    }
    if (w.length >= 4 && singles.some(run => run.includes(w))) return w; // f u c k
    if (/[\u0590-\u05FF]/.test(w) && w.length >= 5 && tk.length >= 2) {
      for (let i = 0; i < tk.length - 1; i++) if ((tk[i] + tk[i + 1]).replace(HEB_PREFIX, '') === w || tk[i] + tk[i + 1] === w) return w;
    }
  }
  return null;
}

// ---------- Warnings and the Restricted role ----------
function warnsOf(guildId, userId) {
  const g = store.guild(guildId);
  return ((g.warnings ||= {})[userId] ||= []);
}
const activeWarns = (c, guildId, userId) => warnsOf(guildId, userId).filter(w => !c.decayDays || Date.now() - w.at < c.decayDays * 864e5).length;

const DENY = ['AddReactions', 'AttachFiles', 'EmbedLinks', 'UseExternalEmojis', 'UseExternalStickers', 'CreatePublicThreads', 'CreatePrivateThreads',
  'SendMessagesInThreads', 'MentionEveryone', 'Connect', 'Speak', 'Stream', 'SendVoiceMessages', 'SendPolls', 'CreateInstantInvite', 'ChangeNickname', 'UseEmbeddedActivities'];

async function restrictedRole(guild) {
  const c = cfg(guild.id);
  let role = c.roleId && guild.roles.cache.get(c.roleId);
  if (!role) role = guild.roles.cache.find(r => r.name === RESTRICTED);
  if (!role) {
    role = await guild.roles.create({ name: RESTRICTED, colors: { primaryColor: 0x7f8c8d }, permissions: [], reason: 'Clean Chat: restricted members',
      position: Math.max(1, guild.members.me.roles.highest.position - 1) }).catch(() => null);
    if (!role) return null;
  }
  c.roleId = role.id; store.save();
  // Make sure every category and channel blocks the extras (re-checked each time someone is restricted)
  const deny = Object.fromEntries(DENY.filter(p => P[p] !== undefined).map(p => [p, false]));
  for (const ch of guild.channels.cache.values()) {
    if (ch.isThread?.() || !ch.permissionOverwrites) continue;
    const cur = ch.permissionOverwrites.cache.get(role.id);
    if (cur && DENY.every(p => P[p] === undefined || cur.deny.has(P[p]))) continue;
    await ch.permissionOverwrites.edit(role, deny, { reason: 'Clean Chat: restricted role' }).catch(() => {});
  }
  return role;
}

async function restrict(member, why) {
  const c = cfg(member.guild.id);
  if (c.restricted[member.id]) return;
  const role = await restrictedRole(member.guild);
  if (!role) return;
  await member.roles.add(role, why).catch(() => {});
  c.restricted[member.id] = { at: Date.now(), why };
  store.save();
  await member.send(`⚠️ **${member.guild.name}:** you got the **Restricted** role because of: ${why}.\nYou can still read and chat, but you can't react, send files, links, join voice, make threads or change your nickname until the staff review it.\nTo explain yourself, use \`/cleanchat\` → **Appeal** in the server.`).catch(() => {});
  await reviewCard(member, why);
}

function reviewButtons(uid) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`cleanchat:lift:${uid}`).setLabel('Lift + clear warnings').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`cleanchat:keep:${uid}`).setLabel('Keep restricted').setEmoji('⏸️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`cleanchat:timeout:${uid}`).setLabel('Timeout 1 day').setEmoji('🔇').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId(`cleanchat:kick:${uid}`).setLabel('Kick').setEmoji('👢').setStyle(ButtonStyle.Danger));
}

async function reviewChannel(guild) {
  const c = cfg(guild.id);
  const id = c.reviewChannelId || store.settings(guild.id).modLogChannelId || store.settings(guild.id).logChannelId;
  return id && guild.channels.cache.get(id);
}

async function reviewCard(member, why, extra) {
  const ch = await reviewChannel(member.guild);
  if (!ch) return;
  const warns = warnsOf(member.guild.id, member.id).slice(-5).reverse();
  await ch.send({ embeds: [new EmbedBuilder().setColor(0xe67e22).setTitle('⚠️ Member restricted · needs review')
    .setThumbnail(member.user.displayAvatarURL())
    .setDescription(`${member} (${member.id})\n**Why:** ${why}${extra ? `\n\n${extra}` : ''}`)
    .addFields({ name: 'Last warnings', value: warns.map(w => `<t:${Math.floor(w.at / 1000)}:R> · ${w.reason}`).join('\n').slice(0, 1024) || 'None' },
      { name: 'Trust score', value: `${trustScore(member).score}/100`, inline: true })
    .setTimestamp()], components: [reviewButtons(member.id)] }).catch(() => {});
}

async function autoWarn(msg, reason) {
  const c = cfg(msg.guild.id);
  warnsOf(msg.guild.id, msg.author.id).push({ reason: `Auto: ${reason}`, by: msg.client.user.id, at: Date.now() });
  store.save();
  const n = activeWarns(c, msg.guild.id, msg.author.id);
  const left = c.strikes - n;
  const note = await msg.channel.send({ content: left > 0
    ? `⚠️ ${msg.author}, ${reason}. Warning **${n}/${c.strikes}**. At ${c.strikes} you get restricted.`
    : `⛔ ${msg.author} reached **${n}** warnings and is now restricted until the staff review it.`, allowedMentions: { users: [msg.author.id] } }).catch(() => null);
  if (note) setTimeout(() => note.delete().catch(() => {}), 8000);
  await sendLog(msg.guild, new EmbedBuilder().setColor(0xf1c40f).setTitle('⚠️ Auto warning').setDescription(`${msg.author} · ${reason} · ${n}/${c.strikes}\n> ${(msg.content || '').slice(0, 200)}`));
  if (n >= c.strikes && msg.member) await restrict(msg.member, `${n} warnings (last: ${reason})`);
}

// ---------- Trust score ----------
function trustScore(member) {
  const g = store.guild(member.guild.id);
  const c = cfg(member.guild.id);
  const parts = [];
  const accDays = (Date.now() - member.user.createdTimestamp) / 864e5;
  const inDays = member.joinedTimestamp ? (Date.now() - member.joinedTimestamp) / 864e5 : 0;
  const msgs = g.activity?.users?.[member.id]?.total ?? g.cleanchatMsgs?.[member.id] ?? 0;
  const rep = g.rep?.users?.[member.id] || 0;
  const warns = activeWarns(c, member.guild.id, member.id);
  const add = (label, n) => { parts.push([label, Math.round(n)]); return n; };
  let s = 20;
  s += add('Account age', Math.min(25, accDays / 365 * 12.5));
  s += add('Time in server', Math.min(20, inDays / 30 * 10));
  s += add('Messages', Math.min(20, msgs / 25));
  s += add('Reputation', Math.min(10, rep * 2));
  s -= add('Warnings', warns * 15);
  if (c.restricted[member.id]) s -= add('Restricted', 30);
  const score = Math.max(0, Math.min(100, Math.round(s)));
  return { score, parts, tier: score >= 75 ? '🟢 Trusted' : score >= 40 ? '🟡 Normal' : '🔴 Risky' };
}

async function maybeTrusted(member) {
  const c = cfg(member.guild.id);
  if (!c.trusted || c.restricted[member.id]) return;
  const t = trustScore(member);
  if (t.score < 75) return;
  let role = c.trustedRoleId && member.guild.roles.cache.get(c.trustedRoleId);
  if (!role) {
    role = member.guild.roles.cache.find(r => r.name === TRUSTED) || await member.guild.roles.create({ name: TRUSTED, colors: { primaryColor: 0xf1c40f }, permissions: [], reason: 'Clean Chat: trusted members' }).catch(() => null);
    if (!role) return;
    c.trustedRoleId = role.id; store.save();
  }
  if (!member.roles.cache.has(role.id)) await member.roles.add(role, `Trust score ${t.score}`).catch(() => {});
}

// ---------- Nicknames ----------
function cleanName(name) {
  let n = String(name).normalize('NFKC').replace(/[\u0300-\u036f\u0489\u1ab0-\u1aff\u20d0-\u20ff\ufe20-\ufe2f]/g, ''); // zalgo
  n = n.replace(/^[^\p{L}\p{N}]+/u, ''); // hoisting with ! . - etc.
  return n.trim();
}
async function fixNickname(member) {
  if (!cfg(member.guild.id).nicknames || !member.manageable || member.user.bot) return;
  const cur = member.displayName;
  let clean = cleanName(cur);
  if (clean.replace(/[^\p{L}\p{N}]/gu, '').length < 2) clean = `Member ${member.id.slice(-4)}`;
  if (clean !== cur) await member.setNickname(clean.slice(0, 32), 'Clean Chat: readable nickname').catch(() => {});
}

// ---------- Commands ----------
const commands = [
  new SlashCommandBuilder().setName('cleanchat').setDescription('Clean chat, warnings and trust').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('config').setDescription('Settings')
      .addBooleanOption(o => o.setName('swear_filter').setDescription('Built-in English and Hebrew swear list'))
      .addIntegerOption(o => o.setName('strikes').setDescription('Warnings before Restricted (default 3)').setMinValue(1).setMaxValue(10))
      .addIntegerOption(o => o.setName('forget_after_days').setDescription('Warnings older than this stop counting (0 = never, default 30)').setMinValue(0).setMaxValue(365))
      .addChannelOption(o => o.setName('review_channel').setDescription('Staff channel for review cards and appeals').addChannelTypes(ChannelType.GuildText))
      .addBooleanOption(o => o.setName('trusted_role').setDescription('Give 🌟 Trusted at trust score 75+'))
      .addBooleanOption(o => o.setName('clean_nicknames').setDescription('Remove zalgo and !hoisting from names'))
      .addBooleanOption(o => o.setName('repeat_filter').setDescription('Delete the same message sent 3 times in a row')))
    .addSubcommand(s => s.setName('word').setDescription('Block or allow a word')
      .addStringOption(o => o.setName('action').setDescription('What').setRequired(true).addChoices({ name: 'Block', value: 'block' }, { name: 'Allow (ignore a built-in word)', value: 'allow' }, { name: 'Remove from my lists', value: 'remove' }))
      .addStringOption(o => o.setName('word').setDescription('Word').setRequired(true).setMaxLength(40)))
    .addSubcommand(s => s.setName('restrict').setDescription('Restrict a member now').addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(200)))
    .addSubcommand(s => s.setName('unrestrict').setDescription('Lift the restriction').addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)).addBooleanOption(o => o.setName('clear_warnings').setDescription('Also clear warnings (default yes)')))
    .addSubcommand(s => s.setName('list').setDescription('Restricted members'))
    .addSubcommand(s => s.setName('stats').setDescription('Server overview')),
  new SlashCommandBuilder().setName('trust').setDescription('Trust score of a member').addUserOption(o => o.setName('user').setDescription('Member')),
  new SlashCommandBuilder().setName('appeal').setDescription('Explain yourself if you were restricted')
    .addStringOption(o => o.setName('message').setDescription('What happened and why the staff should lift it').setRequired(true).setMinLength(20).setMaxLength(1000)),
].map(c => c.toJSON());

async function lift(guild, uid, clear, by) {
  const c = cfg(guild.id);
  delete c.restricted[uid]; delete c.appeals[uid];
  if (clear) store.guild(guild.id).warnings[uid] = [];
  store.save();
  const m = await guild.members.fetch(uid).catch(() => null);
  if (m && c.roleId) await m.roles.remove(c.roleId, `Restriction lifted by ${by}`).catch(() => {});
  if (m) await m.send(`✅ **${guild.name}:** your restriction was lifted. Please follow the rules 🙂`).catch(() => {});
  return m;
}

async function handleCommand(i) {
  const c = cfg(i.guildId), g = i.guild;
  if (i.commandName === 'trust') {
    const m = await g.members.fetch((i.options.getUser('user') || i.user).id).catch(() => null);
    if (!m) return i.reply({ flags: E, content: 'Member not found.' });
    const t = trustScore(m);
    return i.reply({ embeds: [new EmbedBuilder().setColor(t.score >= 75 ? 0x2ecc71 : t.score >= 40 ? 0xf1c40f : 0xe74c3c).setTitle(`🔎 Trust score · ${m.displayName}`)
      .setThumbnail(m.user.displayAvatarURL()).setDescription(`**${t.score}/100** · ${t.tier}`)
      .addFields({ name: 'How it is calculated', value: t.parts.map(([l, n]) => `${l}: ${l === 'Warnings' || l === 'Restricted' ? '-' : '+'}${n}`).join('\n') })] });
  }
  if (i.commandName === 'appeal') {
    if (!c.restricted[i.user.id]) return i.reply({ flags: E, content: 'You are not restricted 🙂' });
    if (c.appeals[i.user.id] && Date.now() - c.appeals[i.user.id] < 864e5) return i.reply({ flags: E, content: 'You already sent an appeal today. The staff will review it.' });
    const ch = await reviewChannel(g);
    if (!ch) return i.reply({ flags: E, content: 'Appeals are not set up here. Ask the staff.' });
    c.appeals[i.user.id] = Date.now(); store.save();
    await ch.send({ embeds: [new EmbedBuilder().setColor(0x3498db).setTitle('📨 Appeal').setDescription(`${i.user} (${i.user.id})\n**Restricted for:** ${c.restricted[i.user.id].why}\n\n${i.options.getString('message')}`).setTimestamp()],
      components: [reviewButtons(i.user.id)] });
    return i.reply({ flags: E, content: '📨 Your appeal was sent to the staff.' });
  }
  const sub = i.options.getSubcommand(), o = i.options;
  if (sub === 'config') {
    const set = (opt, key, fn = x => x) => { const v = typeof o.getBoolean(opt) === 'boolean' ? o.getBoolean(opt) : null; if (v !== null) c[key] = fn(v); };
    set('swear_filter', 'swear'); set('trusted_role', 'trusted'); set('clean_nicknames', 'nicknames'); set('repeat_filter', 'repeat');
    if (o.getInteger('strikes')) c.strikes = o.getInteger('strikes');
    if (o.getInteger('forget_after_days') !== null) c.decayDays = o.getInteger('forget_after_days');
    if (o.getChannel('review_channel')) c.reviewChannelId = o.getChannel('review_channel').id;
    store.save();
    const yes = b => (b ? '✅' : '❌');
    return i.reply({ flags: E, content: `🧼 **Clean Chat**\n${yes(c.swear)} Swear filter (English + Hebrew) + ${c.words.length} own words, ${c.allowed.length} allowed\n⚠️ ${c.strikes} warnings → ${RESTRICTED} (warnings count for ${c.decayDays || '∞'} days)\n📋 Review channel: ${c.reviewChannelId ? `<#${c.reviewChannelId}>` : 'the log channel'}\n${yes(c.trusted)} ${TRUSTED} role at trust 75+\n${yes(c.nicknames)} Clean nicknames\n${yes(c.repeat)} Repeat message filter` });
  }
  if (sub === 'word') {
    const w = o.getString('word').trim().toLowerCase(), a = o.getString('action');
    c.words = c.words.filter(x => x !== w); c.allowed = c.allowed.filter(x => x !== w);
    if (a === 'block') c.words.push(w); if (a === 'allow') c.allowed.push(w);
    store.save();
    return i.reply({ flags: E, content: `✅ \`${w}\` ${a === 'block' ? 'is blocked' : a === 'allow' ? 'is allowed' : 'removed from your lists'}.` });
  }
  if (sub === 'restrict') {
    const m = await g.members.fetch(o.getUser('user').id).catch(() => null);
    if (!m) return i.reply({ flags: E, content: 'Member not found.' });
    await i.deferReply({ flags: E });
    await restrict(m, o.getString('reason') || `Restricted by ${i.user.username}`);
    return i.editReply(`⚠️ ${m} is restricted.`);
  }
  if (sub === 'unrestrict') {
    const m = await lift(g, o.getUser('user').id, o.getBoolean('clear_warnings') ?? true, i.user.tag);
    return i.reply({ flags: E, content: `✅ ${m || 'Member'} is no longer restricted.` });
  }
  if (sub === 'list') {
    const list = Object.entries(c.restricted);
    return i.reply({ flags: E, content: list.map(([u, x]) => `<@${u}> · <t:${Math.floor(x.at / 1000)}:R> · ${x.why}${c.appeals[u] ? ' · 📨 appealed' : ''}`).join('\n').slice(0, 1900) || 'Nobody is restricted.' });
  }
  const warns = Object.values(store.guild(i.guildId).warnings || {}).flat();
  const today = warns.filter(w => Date.now() - w.at < 864e5).length;
  const auto = warns.filter(w => String(w.reason).startsWith('Auto:')).length;
  return i.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('🧼 Clean Chat stats').addFields(
    { name: 'Warnings today', value: String(today), inline: true }, { name: 'Auto warnings (all time)', value: String(auto), inline: true },
    { name: 'Restricted now', value: String(Object.keys(c.restricted).length), inline: true }, { name: 'Open appeals', value: String(Object.keys(c.appeals).length), inline: true })] });
}

async function handleButton(i) {
  if (!i.memberPermissions.has(P.ModerateMembers)) return i.reply({ flags: E, content: 'Staff only.' });
  const [, action, uid] = i.customId.split(':');
  const e = EmbedBuilder.from(i.message.embeds[0]);
  let text;
  if (action === 'lift') { await lift(i.guild, uid, true, i.user.tag); text = `✅ Lifted and warnings cleared by ${i.user}`; }
  if (action === 'keep') { text = `⏸️ Kept restricted by ${i.user}`; delete cfg(i.guildId).appeals[uid]; store.save(); }
  if (action === 'timeout' || action === 'kick') {
    const m = await i.guild.members.fetch(uid).catch(() => null);
    const ok = m && await (action === 'kick' ? m.kick(`Clean Chat review by ${i.user.tag}`) : m.timeout(864e5, `Clean Chat review by ${i.user.tag}`)).then(() => true).catch(() => false);
    if (!ok) return i.reply({ flags: E, content: '❌ I could not do that (role too high, or the member left).' });
    text = `${action === 'kick' ? '👢 Kicked' : '🔇 Timed out 1 day'} by ${i.user}`;
  }
  e.setColor(action === 'lift' ? 0x2ecc71 : 0x95a5a6).addFields({ name: 'Decision', value: text });
  return i.update({ embeds: [e], components: [] });
}

// ---------- Events ----------
const lastMsgs = new Map(); // guild:user -> [{text, at, msg}]
const trustCheck = new Map(); // guild:user -> last check

// Runs before levels/economy. Returns true when the message was removed.
async function onMessageFilter(msg) {
  if (!msg.member || msg.member.permissions.has(P.ManageMessages)) return false;
  const c = cfg(msg.guild.id);
  const g = store.guild(msg.guild.id);
  if (!g.activity) { (g.cleanchatMsgs ||= {})[msg.author.id] = (g.cleanchatMsgs[msg.author.id] || 0) + 1; }
  const bad = msg.content && findSwear(msg.content, c);
  if (bad) {
    await msg.delete().catch(() => {});
    await autoWarn(msg, 'no swearing');
    return true;
  }
  if (c.repeat && msg.content && msg.content.length >= 3) {
    const key = `${msg.guild.id}:${msg.author.id}`;
    const list = (lastMsgs.get(key) || []).filter(x => Date.now() - x.at < 60000);
    list.push({ text: msg.content.trim().toLowerCase(), at: Date.now(), msg });
    lastMsgs.set(key, list.slice(-5));
    const same = list.filter(x => x.text === list[list.length - 1].text);
    if (same.length >= 3) {
      for (const x of same) await x.msg.delete().catch(() => {});
      lastMsgs.set(key, []);
      await autoWarn(msg, 'don\'t spam the same message');
      return true;
    }
  }
  const tk = `${msg.guild.id}:${msg.author.id}`;
  if (Date.now() - (trustCheck.get(tk) || 0) > 36e5) { trustCheck.set(tk, Date.now()); maybeTrusted(msg.member).catch(() => {}); }
  return false;
}

async function onMemberAdd(member) {
  const c = cfg(member.guild.id);
  await fixNickname(member);
  // Left and came back to get rid of the role? Give it back.
  if (c.restricted[member.id] && c.roleId) await member.roles.add(c.roleId, 'Still restricted').catch(() => {});
  const days = (Date.now() - member.user.createdTimestamp) / 864e5;
  if (days < 3 && !member.user.bot) {
    const ch = await reviewChannel(member.guild);
    await ch?.send({ embeds: [new EmbedBuilder().setColor(0xe67e22).setDescription(`🆕 ${member} joined with a **very new account** (created <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>). Keep an eye on them.`)] }).catch(() => {});
  }
}

async function onMemberUpdate(oldM, newM) {
  if (oldM.displayName !== newM.displayName) await fixNickname(newM);
  // Someone removed the Restricted role by hand without the review: note it
}

// /warn from the Moderation system also counts toward the Restricted role
async function afterManualWarn(guild, user) {
  const c = cfg(guild.id);
  if (activeWarns(c, guild.id, user.id) < c.strikes) return;
  const m = await guild.members.fetch(user.id).catch(() => null);
  if (m) await restrict(m, `${activeWarns(c, guild.id, user.id)} warnings`);
}

module.exports = {
  key: 'cleanchat',
  system: { name: 'Clean Chat & Trust', emoji: '🧼', price: 5, desc: 'Swear filter (English + Hebrew) with auto warnings, a Restricted role after 3 that blocks extras until staff review, appeals, trust score and Trusted role.', commands: ['cleanchat', 'trust', 'appeal'], buttons: ['cleanchat'] },
  commands, handleCommand, handleButton, onMessageFilter, onMemberAdd, onMemberUpdate, afterManualWarn, findSwear, trustScore, cfg, cleanName,
};
