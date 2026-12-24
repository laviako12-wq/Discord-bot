// PixelBot Plus and the creator program. Plus only adds extras; everything free stays free.
// Plus belongs to a user and is switched on for one server with /plus activate.
// Creators send a video with /creator submit; the owner rewards it with buttons in the support server.
const {
  SlashCommandBuilder, PermissionFlagsBits: P, EmbedBuilder, MessageFlags, ChannelType, AttachmentBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const store = require('./storage');
const license = require('./license');

const E = MessageFlags.Ephemeral;
const GOLD = 0xffc83d, PINK = 0xff5c8a;
const DAY = 864e5;
const PLUS_ROLE = '⭐ Plus', CREATOR_ROLE = '🎬 Creator';
const REVIEW_CH = '🔒・creator-review', CREATORS_CH = '🎬・creators';
const SITE = process.env.SITE_URL || 'https://website-production-d05c1984.up.railway.app/';
const INVITE = process.env.SUPPORT_INVITE || 'Xbbe2rG8Yp';
let supportId = process.env.SUPPORT_GUILD_ID || null;
let client = null;

// Rewards by views. days 0 = forever.
// Creator missions. A video can finish view missions; "once" missions count one time per creator.
// reward: days of Plus (0 = forever), creator role, and/or codes the creator hands out to viewers.
const MISSIONS = [
  { id: 'first', emoji: '🎬', name: 'First video', goal: 'Post a video that shows PixelBot', views: 0, once: true, reward: { thanks: true, codes: [['p7', 3], ['coins1k', 3]] } },
  { id: 'v500', emoji: '👀', name: '500 views', goal: 'A video with 500+ views', views: 500, once: true, reward: { days: 30, badge: 'rising' } },
  { id: 'pack', emoji: '🎁', name: 'Giveaway pack', goal: 'Every video with 1,000+ views', views: 1000, once: false, reward: { codes: [['p30', 2], ['coins5k', 2], ['xp7', 2]] } },
  { id: 'three', emoji: '📅', name: '3 videos', goal: 'Get 3 videos approved', count: 3, once: true, reward: { days: 30, role: true, codes: [['p7', 5]] } },
  { id: 'v5k', emoji: '🔥', name: '5,000 views', goal: 'A video with 5,000+ views', views: 5000, once: true, reward: { days: 90, creator: true, feature: true, codes: [['p30', 5], ['coins5k', 5]] } },
  { id: 'v25k', emoji: '🏆', name: '25,000 views', goal: 'A video with 25,000+ views', views: 25000, once: true, reward: { days: 0, creator: true, badge: 'og', feature: true, codes: [['p90', 10], ['xp7', 5]] } },
];
const rewardText = r => [
  r.days !== undefined && (r.days === 0 ? 'Plus forever' : `${r.days} days of Plus`),
  r.creator && '🎬 Creator role',
  r.coins && `💰 ${r.coins.toLocaleString('en-US')} coins`,
  r.xp && `⚡ 2x XP for ${r.xp} days`,
  r.role && '🎨 your own role',
  r.badge && `🏅 ${BADGES[r.badge]} badge`,
  r.feature && '📣 your server featured',
  r.thanks && '🙏 your name in /help',
  r.codes && r.codes.map(([t, n]) => `${n} ${REWARDS[t].short} codes`).join(', ') + ' to give away',
].filter(Boolean).join(' + ');

const changelog = require('./changelog');
const data = () => (store.db.plus ||= { users: {}, subs: {}, next: 1, channels: {} });
const users = () => data().users; // userId -> { until (0 = forever), guildId }
const active = u => !!u && (u.until === 0 || u.until > Date.now());

function isPlus(guild) {
  if (!guild) return false;
  if (license.isOwnerGuild(guild)) return true;
  return Object.values(users()).some(u => u.guildId === guild.id && active(u));
}
// Higher limits for Plus servers
const limit = (guildOrId, free, plus) => {
  const g = typeof guildOrId === 'string' ? client?.guilds.cache.get(guildOrId) : guildOrId;
  return isPlus(g) ? plus : free;
};

const until = u => (u.until === 0 ? 'forever' : `until <t:${Math.floor(u.until / 1000)}:D>`);

// Add days of Plus to a user (0 = forever). Returns the user's entry.
function grant(userId, days) {
  const u = users()[userId] ||= { until: Date.now(), guildId: null };
  if (days === 0) u.until = 0;
  else if (u.until !== 0) u.until = Math.max(u.until, Date.now()) + days * DAY;
  store.save();
  return u;
}

// ---------- Support server helpers ----------
const support = () => supportId && client?.guilds.cache.get(supportId);

async function role(g, name, color) {
  let r = g.roles.cache.find(x => x.name === name);
  if (!r) r = await g.roles.create({ name, color, hoist: true, reason: 'PixelBot Plus / creator program' }).catch(e => (console.error(`Role ${name} create failed:`, e.message), null));
  return r;
}

// Make (once) a channel in the support server. Hidden = only admins see it. Else read-only for everyone.
async function room(key, name, hidden, intro) {
  const g = support();
  if (!g) return null;
  let ch = g.channels.cache.get(data().channels[key]) || g.channels.cache.find(c => c.name === name && c.type === ChannelType.GuildText);
  if (!ch) {
    ch = await g.channels.create({
      name, type: ChannelType.GuildText,
      permissionOverwrites: [
        { id: g.roles.everyone.id, deny: hidden ? [P.ViewChannel] : [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] },
        { id: client.user.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks] },
      ],
      reason: 'Creator program room',
    }).catch(e => (console.error(`Room ${name} create failed:`, e.message), null));
    if (!ch) return null;
    if (intro) await ch.send(intro()).catch(() => {});
  } else if (intro) {
    // Keep the room's first message up to date after an update
    const msgs = await ch.messages.fetch({ limit: 50 }).catch(() => null);
    const first = msgs?.filter(m => m.author.id === client.user.id && m.embeds.length).last();
    const want = intro();
    if (first && first.embeds[0]?.description !== want.embeds[0].data.description) await first.edit(want).catch(e => console.error(`Room ${name} intro update failed:`, e.message));
  }
  data().channels[key] = ch.id; store.save();
  return ch;
}

const creatorsIntro = () => ({
  embeds: [new EmbedBuilder().setColor(PINK).setTitle('🎬 PixelBot Creator Program')
    .setDescription([
      'Make a video about **PixelBot** (YouTube, TikTok, Shorts...) and win **PixelBot Plus**!',
      '',
      '**How to join**',
      '1️⃣ Make a video that shows PixelBot',
      '2️⃣ Send it with `/creator submit`',
      `3️⃣ After ${WAIT_DAYS} days the bot checks the views and sends your reward by itself`,
      'Write **PixelBot** in the title or description so the bot finds it.',
      '',
      '**Missions**',
      ...MISSIONS.map(m => `${m.emoji} **${m.name}**: ${m.goal}\n　→ ${rewardText(m.reward)}`),
      '',
      'Codes you win are yours to give to your viewers or use in giveaways. 🎁',
      'See your progress with `/creator missions`. Approved videos are shared here. ⭐',
    ].join('\n'))],
  components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Add PixelBot').setEmoji('➕').setURL(SITE))],
});

// Give or take the Plus and Creator roles in the support server
async function syncRoles(userId) {
  const g = support();
  if (!g) return;
  const m = await g.members.fetch(userId).catch(() => null);
  if (!m || m.user.bot) return;
  const u = users()[userId];
  const plusR = await role(g, PLUS_ROLE, GOLD);
  if (plusR) {
    if (active(u) && !m.roles.cache.has(plusR.id)) await m.roles.add(plusR).catch(() => {});
    if (!active(u) && m.roles.cache.has(plusR.id)) await m.roles.remove(plusR).catch(() => {});
  }
  if (u?.creator) { const cr = await role(g, CREATOR_ROLE, PINK); if (cr && !m.roles.cache.has(cr.id)) await m.roles.add(cr).catch(() => {}); }
}

// ---------- Server backup (Plus) ----------
function snapshot(guild) {
  return {
    at: Date.now(),
    roles: guild.roles.cache.filter(r => !r.managed && r.id !== guild.id).sort((a, b) => b.position - a.position)
      .map(r => ({ name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: r.permissions.bitfield.toString() })),
    channels: guild.channels.cache.filter(c => [ChannelType.GuildCategory, ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildAnnouncement, ChannelType.GuildForum].includes(c.type))
      .sort((a, b) => a.rawPosition - b.rawPosition)
      .map(c => ({ name: c.name, type: c.type, parent: c.parent?.name || null, topic: c.topic || null })),
  };
}

async function backupAll() {
  for (const g of client.guilds.cache.values()) {
    if (!isPlus(g)) continue;
    store.guild(g.id).plusBackup = snapshot(g);
  }
  store.save();
}

// Re-create roles and channels from the backup that are missing now (matched by name). Nothing is deleted.
async function restore(guild) {
  const b = store.guild(guild.id).plusBackup;
  if (!b) return null;
  let roles = 0, chans = 0;
  for (const r of b.roles) {
    if (guild.roles.cache.some(x => x.name === r.name)) continue;
    if (await guild.roles.create({ name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: BigInt(r.permissions), reason: 'Plus backup restore' }).catch(() => null)) roles++;
  }
  const find = (name, type) => guild.channels.cache.find(c => c.name === name && c.type === type);
  for (const c of b.channels.filter(x => x.type === ChannelType.GuildCategory)) {
    if (find(c.name, c.type)) continue;
    if (await guild.channels.create({ name: c.name, type: c.type, reason: 'Plus backup restore' }).catch(() => null)) chans++;
  }
  for (const c of b.channels.filter(x => x.type !== ChannelType.GuildCategory)) {
    if (find(c.name, c.type)) continue;
    const parent = c.parent ? find(c.parent, ChannelType.GuildCategory) : null;
    if (await guild.channels.create({ name: c.name, type: c.type, parent: parent?.id, topic: c.topic || undefined, reason: 'Plus backup restore' }).catch(() => null)) chans++;
  }
  return { roles, chans, at: b.at };
}

// ---------- Gift codes ----------
// What a code can give. days 0 = forever.
const REWARDS = {
  p7: { name: '⭐ Plus for 7 days', short: 'Plus 7 days', days: 7 },
  p30: { name: '⭐ Plus for 1 month', short: 'Plus 1 month', days: 30 },
  p90: { name: '⭐ Plus for 3 months', short: 'Plus 3 months', days: 90 },
  p365: { name: '⭐ Plus for 1 year', short: 'Plus 1 year', days: 365 },
  pinf: { name: '⭐ Plus forever', short: 'Plus forever', days: 0 },
  creator: { name: '🎬 Creator role + 1 month of Plus', short: 'Creator', days: 30, creator: true },
  coins1k: { name: '💰 1,000 coins', short: '1,000 coins', coins: 1000 },
  coins5k: { name: '💰 5,000 coins', short: '5,000 coins', coins: 5000 },
  coins25k: { name: '💰 25,000 coins', short: '25,000 coins', coins: 25000 },
  xp7: { name: '⚡ 2x XP for 7 days (in the server)', short: '2x XP', xp: 7 },
  xp30: { name: '⚡ 2x XP for 30 days (in the server)', short: '2x XP 30 days', xp: 30 },
  role: { name: '🎨 Your own role (name + color)', short: 'own role', role: true },
  og: { name: '🏅 💎 OG badge', short: 'OG badge', badge: 'og' },
  champ: { name: '🏅 🏆 Champion badge', short: 'Champion badge', badge: 'champ' },
  feature: { name: '📣 Your server featured', short: 'featured server', feature: true },
  thanks: { name: '🙏 Your name in /help', short: 'thanks', thanks: true },
};
const BADGES = { og: '💎 OG', champ: '🏆 Champion', rising: '🌱 Rising Creator' };

// Give a reward to a user. guild = where coins and XP go. Returns text lines.
async function give(user, r, guild) {
  const lines = [];
  const u = () => (users()[user.id] ||= { until: Date.now(), guildId: null });
  if (r.days !== undefined) { const x = grant(user.id, r.days); lines.push(`⭐ Plus ${until(x)}${x.guildId ? '' : '. Run `/plus activate` in your server'}`); }
  if (r.creator) { u().creator = true; lines.push('🎬 The Creator role'); }
  if (r.coins) {
    if (guild) { require('./economy').addCoins(guild.id, user.id, r.coins); lines.push(`💰 ${r.coins.toLocaleString('en-US')} coins in **${guild.name}**`); }
    else { u().coins = (u().coins || 0) + r.coins; lines.push(`💰 ${r.coins.toLocaleString('en-US')} coins (use \`/plus claim\` in a server to get them)`); }
  }
  if (r.xp) {
    if (guild) { const b = (data().xpboost ||= {}); b[guild.id] = Math.max(b[guild.id] || 0, Date.now()) + r.xp * DAY; lines.push(`⚡ 2x XP for everyone in **${guild.name}** until <t:${Math.floor(b[guild.id] / 1000)}:D>`); }
    else { u().xpTokens = (u().xpTokens || 0) + r.xp; lines.push(`⚡ ${r.xp} days of 2x XP (use \`/plus claim\` in a server to start it)`); }
  }
  if (r.role) { u().roleToken = true; lines.push('🎨 Your own role: make it with `/plus myrole` (name + color)'); }
  if (r.badge) { const b = (u().badges ||= []); if (!b.includes(r.badge)) b.push(r.badge); lines.push(`🏅 The ${BADGES[r.badge]} badge (shows in \`/rank\`)`); }
  if (r.feature) { u().featureTokens = (u().featureTokens || 0) + 1; lines.push('📣 A server shout-out: run `/plus feature` in your server'); }
  if (r.thanks) { const t = (data().thanks ||= []); if (!t.some(x => x.id === user.id)) t.push({ id: user.id, name: user.username }); lines.push('🙏 Your name in the "Thanks to" list in `/help`'); }
  store.save();
  await syncRoles(user.id);
  return lines;
}

// Badges a user has: won ones, plus automatic ones
function badgesOf(userId) {
  const u = users()[userId];
  const list = [...(u?.badges || []).map(b => BADGES[b])];
  if (u?.creator) list.unshift('🎬 Creator');
  if (active(u)) list.unshift('⭐ Plus');
  if (license.isOwner(userId)) list.unshift('👑 PixelBot Owner');
  return list;
}
const xpBoosted = guildId => (data().xpboost?.[guildId] || 0) > Date.now();
const thanksList = () => (data().thanks || []).map(x => x.name);

const codes = () => (data().codes ||= {}); // CODE -> { reward, uses, used: [userIds], at, owner? }
const newCode = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', p = () => Array.from({ length: 4 }, () => a[require('crypto').randomInt(a.length)]).join(''); return `PIXEL-${p()}-${p()}`; };

function makeCodes(reward, n, uses, owner) {
  const made = [];
  for (let k = 0; k < n; k++) { let c; do c = newCode(); while (codes()[c]); codes()[c] = { reward, uses, used: [], at: Date.now(), ...(owner ? { owner } : {}) }; made.push(c); }
  store.save();
  return made;
}

// Use a code. Returns the text to show.
const fails = new Map(); // userId -> [times of wrong codes]
async function redeem(user, raw, guild) {
  const now = Date.now(), f = (fails.get(user.id) || []).filter(t => now - t < 15 * 6e4);
  if (f.length >= 5) return `🔒 Too many wrong codes. Try again <t:${Math.ceil((f[0] + 15 * 6e4) / 1000)}:R>.`;
  const code = String(raw || '').trim().toUpperCase(), c = codes()[code];
  if (!c) {
    f.push(now); fails.set(user.id, f);
    if (f.length === 5) { if (guild) require('./security').strike(guild, `code guessing by ${user.tag}`); console.log(`Code guard: ${user.tag} locked after 5 wrong codes`); require('./security').log(`🔒 **Code guard:** ${user.tag} (\`${user.id}\`) typed 5 wrong codes in 15 minutes and was locked for 15 minutes.`); }
    return '❌ That code does not exist. Check the spelling.';
  }
  if (c.used.includes(user.id)) return 'You already used this code.';
  if (c.owner === user.id) return '🎁 This is one of your codes to give away. Give it to a viewer or use it in a giveaway!';
  if (c.used.length >= c.uses) return '❌ This code was already used up.';
  const r = REWARDS[c.reward];
  c.used.push(user.id);
  store.save();
  const lines = await give(user, r, guild);
  console.log(`Code ${code} used by ${user.tag}: ${r.name}`);
  if (c.owner && c.owner !== user.id) client.users.fetch(c.owner).then(o => o.send(`🎁 **${user.username}** used your code \`${code}\`!`)).catch(() => {});
  return `🎁 Code used! You got:\n${lines.map(l => `• ${l}`).join('\n')}`;
}

const websiteIntro = () => ({
  embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('🌐 PixelBot Website')
    .setDescription([
      'Add PixelBot to your server and manage everything from your browser.',
      '',
      '• ➕ Add the bot in one click',
      '• 🖥️ Dashboard: turn systems on and off and change settings',
      '• 📚 See every system and command',
      '',
      SITE,
    ].join('\n'))],
  components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Open the website').setEmoji('🌐').setURL(SITE))],
});

const CODES_CH = '🎁・codes';
const codesIntro = () => ({
  embeds: [new EmbedBuilder().setColor(GOLD).setTitle('🎁 PixelBot Codes')
    .setDescription([
      'Got a code? Press the button below and type it in. You can also use `/plus redeem` in any server.',
      '',
      '**Where do codes come from?**',
      '• Code drops here, so be fast! ⚡',
      '• Giveaways in this server',
      '• Creators who make videos about PixelBot give them to their viewers',
      '',
      '**What can a code give?** ⭐ Plus, 💰 coins, ⚡ 2x XP, 🎨 your own role, 🏅 badges, 📣 a server shout-out and more.',
      '💡 Coins and 2x XP go to the server where you use the code, so use `/plus redeem` in your own server for those.',
    ].join('\n'))],
  components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('creator:redeem').setLabel('Use a code').setEmoji('🎁').setStyle(ButtonStyle.Success))],
});

// ---------- Commands ----------
const commands = [
  new SlashCommandBuilder().setName('plus').setDescription('⭐ PixelBot Plus')
    .addSubcommand(s => s.setName('status').setDescription('What Plus gives and who has it here'))
    .addSubcommand(s => s.setName('activate').setDescription('Use your Plus in this server'))
    .addSubcommand(s => s.setName('branding').setDescription('Give the bot its own name and picture in this server (Plus)')
      .addStringOption(o => o.setName('name').setDescription('Bot name in this server').setMaxLength(32))
      .addAttachmentOption(o => o.setName('avatar').setDescription('Bot picture in this server'))
      .addAttachmentOption(o => o.setName('banner').setDescription('Bot banner in this server'))
      .addBooleanOption(o => o.setName('reset').setDescription('Back to the normal PixelBot look')))
    .addSubcommand(s => s.setName('backup').setDescription('Daily backup of roles and channels (Plus)')
      .addStringOption(o => o.setName('action').setDescription('What to do').setRequired(true).addChoices(
        { name: 'Save a backup now', value: 'now' }, { name: 'Get the backup file', value: 'file' }, { name: 'Bring back missing roles and channels', value: 'restore' })))
    .addSubcommand(s => s.setName('claim').setDescription('Use your saved coins or 2x XP in this server'))
    .addSubcommand(s => s.setName('myrole').setDescription('Make or change your own role in the support server')
      .addStringOption(o => o.setName('name').setDescription('Role name').setRequired(true).setMaxLength(40))
      .addStringOption(o => o.setName('color').setDescription('Color, like #ff5c8a').setRequired(true).setMaxLength(7)))
    .addSubcommand(s => s.setName('feature').setDescription('Get this server featured in the PixelBot support server'))
    .addSubcommand(s => s.setName('redeem').setDescription('Use a gift code')
      .addStringOption(o => o.setName('code').setDescription('The code, like PIXEL-AB12-CD34').setRequired(true).setMaxLength(40)))
    .addSubcommand(s => s.setName('codes').setDescription('Owner: make, list or delete gift codes')
      .addStringOption(o => o.setName('action').setDescription('What to do').setRequired(true).addChoices(
        { name: 'Make codes', value: 'make' }, { name: 'Drop codes in the codes room', value: 'drop' }, { name: 'List codes', value: 'list' }, { name: 'Delete a code', value: 'delete' }))
      .addStringOption(o => o.setName('reward').setDescription('What the code gives (for Make)').addChoices(...Object.entries(REWARDS).map(([v, r]) => ({ name: r.name, value: v }))))
      .addIntegerOption(o => o.setName('amount').setDescription('How many codes to make (default 1)').setMinValue(1).setMaxValue(25))
      .addIntegerOption(o => o.setName('uses').setDescription('How many people can use each code (default 1)').setMinValue(1).setMaxValue(1000))
      .addStringOption(o => o.setName('code').setDescription('Code to delete (for Delete)').setMaxLength(40)))
    .addSubcommand(s => s.setName('give').setDescription('Owner: give or remove Plus')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
      .addStringOption(o => o.setName('time').setDescription('How long').setRequired(true).addChoices(
        { name: '1 month', value: '30' }, { name: '3 months', value: '90' }, { name: '1 year', value: '365' }, { name: 'Forever', value: '0' }, { name: 'Remove', value: 'remove' }))),
  new SlashCommandBuilder().setName('updates').setDescription('📢 PixelBot news and updates')
    .addSubcommand(s => s.setName('follow').setDescription('Get PixelBot updates in a channel of this server')
      .addChannelOption(o => o.setName('channel').setDescription('Where updates are posted').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName('post').setDescription('Owner: post an update to every server that follows')
      .addStringOption(o => o.setName('title').setDescription('Title').setRequired(true).setMaxLength(200))
      .addStringOption(o => o.setName('message').setDescription('Text, \\n for a new line').setRequired(true).setMaxLength(3500))
      .addAttachmentOption(o => o.setName('image').setDescription('Picture (optional)'))),
  new SlashCommandBuilder().setName('creator').setDescription('🎬 Creator program: make a video, win Plus')
    .addSubcommand(s => s.setName('info').setDescription('How the creator program works'))
    .addSubcommand(s => s.setName('submit').setDescription('Send your video about PixelBot')
      .addStringOption(o => o.setName('link').setDescription('Link to your video').setRequired(true).setMaxLength(300))
      .addStringOption(o => o.setName('note').setDescription('Anything to add (optional)').setMaxLength(300)))
    .addSubcommand(s => s.setName('missions').setDescription('Your missions and progress'))
    .addSubcommand(s => s.setName('codes').setDescription('The codes you won to give away')),
].map(c => c.toJSON());

const PERKS = [
  '🎨 **Your own bot look**: a name, picture and banner for the bot in your server (`/plus branding`)',
  '📈 **Higher limits**: 25 YouTube channels, 150 auto responses, 500 tags',
  '💾 **Daily backup** of roles and channels, and bring back what was deleted (`/plus backup`)',
  '🚀 **New systems first** and faster support',
  `⭐ **The ${PLUS_ROLE} role** in the support server`,
].join('\n');

// The updates room: an Announcement channel in the support server that other servers follow
async function updatesRoom() {
  const g = support();
  if (!g) return null;
  let ch = g.channels.cache.get(data().channels.updates);
  if (ch) return ch;
  ch = g.channels.cache.find(c => c.type === ChannelType.GuildAnnouncement && /update/i.test(c.name));
  if (!ch) {
    const opts = { name: '📢・pixelbot-updates', topic: 'PixelBot news. Get these in your server with /updates follow', permissionOverwrites: [
      { id: g.roles.everyone.id, deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] },
      { id: client.user.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ManageMessages] }], reason: 'PixelBot updates room' };
    ch = await g.channels.create({ ...opts, type: ChannelType.GuildAnnouncement }).catch(() => null)
      || await g.channels.create({ ...opts, type: ChannelType.GuildText }).catch(e => (console.error('Updates room create failed:', e.message), null));
    if (ch) await ch.send({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('📢 PixelBot Updates')
      .setDescription('New systems, fixes and news about PixelBot are posted here.\n\n**Get them in your own server:** run `/updates follow` and pick a channel.' + (ch.type === ChannelType.GuildAnnouncement ? ' You can also press **Follow** above.' : ''))] }).catch(() => {});
  }
  if (ch) { data().channels.updates = ch.id; store.save(); console.log(`Updates room: #${ch.name} (${ch.type === ChannelType.GuildAnnouncement ? 'announcement' : 'text'})`); }
  return ch;
}

const updateEmbed = (title, text) => new EmbedBuilder().setColor(0x5865f2).setTitle(`📢 ${title}`).setDescription(text).setFooter({ text: 'PixelBot updates' }).setTimestamp();

// Post in the updates room and in every server that follows it. Returns how many servers got it straight from the bot.
async function postUpdate(src, emb) {
  const msg = await src.send({ embeds: [emb] });
  let sent = 0;
  if (src.type === ChannelType.GuildAnnouncement) await msg.crosspost().catch(e => console.error('Crosspost failed:', e.message));
  for (const [gid, cid] of Object.entries(data().followers || {})) {
    const ch = client.channels.cache.get(cid);
    if (ch && await ch.send({ embeds: [emb] }).catch(() => null)) sent++;
    else if (!client.guilds.cache.has(gid)) delete data().followers[gid];
  }
  store.save();
  return sent;
}

// After every bot update: post what's new, once
async function postNews() {
  const posted = data().posted ||= [];
  const news = changelog.filter(x => !posted.includes(x.id));
  const src = news.length ? await updatesRoom() : null;
  if (!src) return;
  for (const x of news) {
    try { await postUpdate(src, updateEmbed(x.title, x.text)); } catch (e) { console.error(`Update post ${x.id} failed:`, e.message); return; } // tried again on the next start
    posted.push(x.id);
    store.flush();
    console.log(`Update posted: ${x.id}`);
  }
}

async function updates(i, sub) {
  if (sub === 'follow') {
    if (!i.memberPermissions.has(P.ManageGuild)) return i.reply({ flags: E, content: 'You need Manage Server.' });
    const target = i.options.getChannel('channel');
    const src = await updatesRoom();
    if (!src) return i.reply({ flags: E, content: 'The updates room is not ready right now. Try again later.' });
    if (src.type === ChannelType.GuildAnnouncement) {
      const ok = await src.addFollower(target, `Followed by ${i.user.tag}`).then(() => true).catch(e => (console.error('Follow failed:', e.message), false));
      if (!ok) return i.reply({ flags: E, content: `I could not follow in ${target}. Give me the **Manage Webhooks** permission there and try again.` });
    } else {
      (data().followers ||= {})[i.guildId] = target.id; store.save();
    }
    return i.reply({ flags: E, content: `📢 Done! PixelBot updates will be posted in ${target}.` });
  }
  if (!license.isOwner(i.user.id)) return i.reply({ flags: E, content: 'Only the bot owner can post updates.' });
  const src = await updatesRoom();
  if (!src) return i.reply({ flags: E, content: 'Could not find or make the updates room in the support server.' });
  await i.deferReply({ flags: E });
  const img = i.options.getAttachment('image');
  const emb = updateEmbed(i.options.getString('title'), i.options.getString('message').replace(/\\n/g, '\n'));
  if (img && /^image\//.test(img.contentType || '')) emb.setImage(img.url);
  const sent = await postUpdate(src, emb);
  return i.editReply(`📢 Posted in ${src}${src.type === ChannelType.GuildAnnouncement ? ' and sent to every server that follows it' : ''}.${sent ? ` Also sent to ${sent} server${sent > 1 ? 's' : ''}.` : ''}`);
}

async function handleCommand(i) {
  const sub = i.options.getSubcommand();
  if (i.commandName === 'updates') return updates(i, sub);
  if (i.commandName === 'creator') return creator(i, sub);
  const me = users()[i.user.id];

  if (sub === 'status') {
    const holder = Object.entries(users()).find(([, u]) => u.guildId === i.guildId && active(u));
    const here = license.isOwnerGuild(i.guild) ? '✅ This server has Plus (owner server).' : holder ? `✅ This server has Plus from <@${holder[0]}>, ${until(holder[1])}.` : '❌ This server does not have Plus.';
    const mine = active(me) ? `You have Plus ${until(me)}${me.guildId ? `, used in **${client.guilds.cache.get(me.guildId)?.name || 'a server'}**` : ', not used yet. Run `/plus activate` in your server.'}` : 'You do not have Plus. Get it free with the creator program: `/creator info`';
    return i.reply({ flags: E, embeds: [new EmbedBuilder().setColor(GOLD).setTitle('⭐ PixelBot Plus').setDescription(`Everything in PixelBot stays free. Plus adds extras:\n\n${PERKS}\n\n${here}\n${mine}`)], allowedMentions: { parse: [] } });
  }

  if (sub === 'activate') {
    if (!active(me)) return i.reply({ flags: E, content: 'You do not have Plus yet. Get it with the creator program: `/creator info`' });
    if (!i.memberPermissions.has(P.ManageGuild)) return i.reply({ flags: E, content: 'You need Manage Server here to use your Plus in this server.' });
    const old = me.guildId && me.guildId !== i.guildId ? client.guilds.cache.get(me.guildId) : null;
    me.guildId = i.guildId; store.save();
    store.guild(i.guildId).plusBackup = snapshot(i.guild); store.save();
    return i.reply({ flags: E, content: `⭐ Plus is on in **${i.guild.name}** ${until(me)}!${old ? ` (moved from **${old.name}**)` : ''}\nTry \`/plus branding\` to give the bot its own look here.` });
  }

  if (sub === 'claim') {
    const u = users()[i.user.id];
    if (!u?.coins && !u?.xpTokens) return i.reply({ flags: E, content: 'You have no saved coins or 2x XP. Win them in creator missions or with codes.' });
    const lines = await give(i.user, { ...(u.coins ? { coins: u.coins } : {}), ...(u.xpTokens ? { xp: u.xpTokens } : {}) }, i.guild);
    u.coins = 0; u.xpTokens = 0; store.save();
    return i.reply({ flags: E, content: `✅ Used here:\n${lines.map(l => `• ${l}`).join('\n')}` });
  }

  if (sub === 'myrole') {
    const u = users()[i.user.id];
    if (!u?.roleToken) return i.reply({ flags: E, content: 'You did not win your own role yet. It is a reward in creator missions and codes.' });
    const g = support();
    const member = g && await g.members.fetch(i.user.id).catch(() => null);
    if (!member) return i.reply({ flags: E, content: 'Join the PixelBot support server first: https://discord.gg/' + INVITE });
    const color = i.options.getString('color').trim();
    if (!/^#?[0-9a-f]{6}$/i.test(color)) return i.reply({ flags: E, content: 'Color must look like #ff5c8a.' });
    const name = i.options.getString('name').trim();
    if (/@everyone|@here|admin|mod|staff|owner|pixelbot/i.test(name)) return i.reply({ flags: E, content: 'Pick another name for the role.' });
    let r = u.roleId && g.roles.cache.get(u.roleId);
    const hex = parseInt(color.replace('#', ''), 16);
    if (r) await r.edit({ name, color: hex }).catch(() => {});
    else { r = await g.roles.create({ name, color: hex, reason: `Own role reward for ${i.user.tag}` }).catch(() => null); if (r) { u.roleId = r.id; store.save(); } }
    if (!r) return i.reply({ flags: E, content: 'Could not make the role. Try again later.' });
    await member.roles.add(r).catch(() => {});
    return i.reply({ flags: E, content: `🎨 Your role **${name}** is ready in the support server! Run this again any time to change it.` });
  }

  if (sub === 'feature') {
    const u = users()[i.user.id];
    if (!u?.featureTokens) return i.reply({ flags: E, content: 'You did not win a server shout-out yet. It is a reward in creator missions and codes.' });
    if (!i.memberPermissions.has(P.ManageGuild)) return i.reply({ flags: E, content: 'You need Manage Server to feature this server.' });
    const ch = await room('featured', '🌟・featured', false);
    if (!ch) return i.reply({ flags: E, content: 'The featured room is not ready right now. Try again later.' });
    const target = i.guild.systemChannel || i.guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.permissionsFor(i.guild.members.me)?.has(P.CreateInstantInvite));
    const inv = target && await i.guild.invites.create(target, { maxAge: 0, reason: 'PixelBot featured server' }).catch(() => null);
    if (!inv) return i.reply({ flags: E, content: 'I could not make an invite for this server. Give me the Create Invite permission and try again.' });
    u.featureTokens--; store.save();
    await ch.send({ embeds: [new EmbedBuilder().setColor(GOLD).setTitle(`🌟 Featured: ${i.guild.name}`).setThumbnail(i.guild.iconURL())
      .setDescription(`${i.guild.description || 'A great server that uses PixelBot!'}\n\n👥 **${i.guild.memberCount}** members\n🔗 ${inv.url}\n\nFeatured by ${i.user}`)], allowedMentions: { parse: [] } });
    return i.reply({ flags: E, content: `📣 **${i.guild.name}** is now featured in ${ch}!` });
  }

  if (sub === 'redeem') return i.reply({ flags: E, content: await redeem(i.user, i.options.getString('code'), i.guild) });

  if (sub === 'codes') {
    if (!license.isOwner(i.user.id)) return i.reply({ flags: E, content: 'Only the bot owner can manage codes.' });
    const a = i.options.getString('action');
    if (a === 'make') {
      const reward = i.options.getString('reward');
      if (!reward) return i.reply({ flags: E, content: 'Pick a **reward** for the codes.' });
      const n = i.options.getInteger('amount') || 1, uses = i.options.getInteger('uses') || 1;
      const made = makeCodes(reward, n, uses);
      return i.reply({ flags: E, content: `🎁 ${n} code${n > 1 ? 's' : ''} for **${REWARDS[reward].name}**, ${uses} use${uses > 1 ? 's' : ''} each:\n\`\`\`\n${made.join('\n')}\n\`\`\`People use them with \`/plus redeem\`.` });
    }
    if (a === 'drop') {
      const reward = i.options.getString('reward');
      if (!reward) return i.reply({ flags: E, content: 'Pick a **reward** for the drop.' });
      const n = i.options.getInteger('amount') || 1, uses = i.options.getInteger('uses') || 1;
      const ch = await room('codes', CODES_CH, false, codesIntro);
      if (!ch) return i.reply({ flags: E, content: 'Could not find or make the codes room in the support server.' });
      const made = makeCodes(reward, n, uses);
      await ch.send({
        content: '@here',
        embeds: [new EmbedBuilder().setColor(GOLD).setTitle('⚡ Code drop!').setDescription(`**${REWARDS[reward].name}**\n${uses > 1 ? `Each code works for the first **${uses}** people.` : 'First to use it wins!'}\n\n${made.map(c => `\`${c}\``).join('\n')}\n\nPress **Use a code** above, or \`/plus redeem\`.`).setTimestamp()],
        allowedMentions: { parse: ['everyone'] },
      });
      return i.reply({ flags: E, content: `⚡ Dropped ${n} code${n > 1 ? 's' : ''} in ${ch}.` });
    }
    if (a === 'delete') {
      const c = (i.options.getString('code') || '').trim().toUpperCase();
      if (!codes()[c]) return i.reply({ flags: E, content: 'No such code. Put it in the **code** option.' });
      delete codes()[c]; store.save();
      return i.reply({ flags: E, content: `🗑️ Deleted \`${c}\`.` });
    }
    const list = Object.entries(codes()).sort((x, y) => y[1].at - x[1].at).slice(0, 40)
      .map(([c, v]) => `\`${c}\` · ${REWARDS[v.reward]?.name || v.reward} · ${v.used.length}/${v.uses} used`);
    return i.reply({ flags: E, embeds: [new EmbedBuilder().setColor(GOLD).setTitle(`🎁 Gift codes (${Object.keys(codes()).length})`).setDescription(list.join('\n') || 'No codes yet. Use **Make codes**.')] });
  }

  if (sub === 'give') {
    if (!license.isOwner(i.user.id)) return i.reply({ flags: E, content: 'Only the bot owner can give Plus.' });
    const user = i.options.getUser('user'), t = i.options.getString('time');
    if (t === 'remove') { if (users()[user.id]) users()[user.id].until = 1; store.save(); await syncRoles(user.id); return i.reply({ flags: E, content: `Removed Plus from ${user}.`, allowedMentions: { parse: [] } }); }
    const u = grant(user.id, Number(t));
    await syncRoles(user.id);
    user.send(`⭐ You got **PixelBot Plus** ${until(u)}! Run \`/plus activate\` in your server to use it.`).catch(() => {});
    return i.reply({ flags: E, content: `⭐ ${user} has Plus ${until(u)}.`, allowedMentions: { parse: [] } });
  }

  // Plus-only from here
  if (!isPlus(i.guild)) return i.reply({ flags: E, content: '⭐ This is a Plus feature. See `/plus status`.' });
  if (!i.memberPermissions.has(P.ManageGuild)) return i.reply({ flags: E, content: 'You need Manage Server.' });

  if (sub === 'branding') {
    const reset = i.options.getBoolean('reset');
    const name = i.options.getString('name'), av = i.options.getAttachment('avatar'), bn = i.options.getAttachment('banner');
    const img = a => a && /^image\//.test(a.contentType || '') ? a.url : null;
    if (!reset && !name && !av && !bn) return i.reply({ flags: E, content: 'Give a name, an avatar or a banner (or reset).' });
    if ((av && !img(av)) || (bn && !img(bn))) return i.reply({ flags: E, content: 'Avatar and banner must be pictures.' });
    await i.deferReply({ flags: E });
    const opts = reset ? { nick: null, avatar: null, banner: null } : { ...(name ? { nick: name } : {}), ...(av ? { avatar: img(av) } : {}), ...(bn ? { banner: img(bn) } : {}) };
    try {
      await i.guild.members.editMe({ ...opts, reason: `Plus branding by ${i.user.tag}` });
      return i.editReply(reset ? '✅ Back to the normal PixelBot look.' : '🎨 Done! The bot has its new look in this server. (Discord can take a minute to show it.)');
    } catch (e) {
      return i.editReply(`Could not change it: ${e.message}`);
    }
  }

  if (sub === 'backup') {
    const a = i.options.getString('action');
    if (a === 'now') { store.guild(i.guildId).plusBackup = snapshot(i.guild); store.save(); const b = store.guild(i.guildId).plusBackup; return i.reply({ flags: E, content: `💾 Saved: ${b.roles.length} roles and ${b.channels.length} channels. A new backup is also saved every day.` }); }
    const b = store.guild(i.guildId).plusBackup;
    if (!b) return i.reply({ flags: E, content: 'No backup yet. Use **Save a backup now**.' });
    if (a === 'file') return i.reply({ flags: E, content: `💾 Backup from <t:${Math.floor(b.at / 1000)}:f>`, files: [new AttachmentBuilder(Buffer.from(JSON.stringify(b, null, 1)), { name: `server-backup_${i.guild.name.replace(/[^\w-]+/g, '_')}.json` })] });
    await i.deferReply({ flags: E });
    const r = await restore(i.guild);
    return i.editReply(`♻️ Brought back ${r.roles} roles and ${r.chans} channels from the backup of <t:${Math.floor(r.at / 1000)}:f>. Nothing was deleted.`);
  }
}

// ---------- Reading video views ----------
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'Accept-Language': 'en-US,en;q=0.9', Cookie: 'CONSENT=YES+1; SOCS=CAI' };
const ytId = link => (link.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/) || [])[1];
const unjson = t => { try { return JSON.parse(`"${t}"`); } catch { return t; } };

// { views, title, text } or null when the views can't be read
async function videoInfo(link) {
  const id = ytId(link);
  try {
    if (id) {
      // 1) YouTube's own player API, 2) the watch page, 3) the Return YouTube Dislike API (has view counts)
      const tries = [];
      const player = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'com.google.android.youtube/19.09.37 (Linux; U; Android 14) gzip' }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ videoId: id, context: { client: { clientName: 'ANDROID', clientVersion: '19.09.37', androidSdkVersion: 34, hl: 'en' } } }),
      }).then(r => r.json()).catch(e => (tries.push(`player ${e.message}`), null));
      const vd = player?.videoDetails;
      if (vd?.viewCount) return { views: Number(vd.viewCount), title: vd.title || '', text: `${vd.title || ''}\n${vd.shortDescription || ''}` };
      if (player) tries.push(`player ${player.playabilityStatus?.status || 'no details'}`);
      const html = await (await fetch(`https://www.youtube.com/watch?v=${id}&hl=en`, { headers: UA, signal: AbortSignal.timeout(15000) })).text();
      const views = html.match(/"videoDetails":\{.*?"viewCount":"(\d+)"/s)?.[1] || html.match(/"viewCount":"(\d+)"/)?.[1];
      if (!views) {
        tries.push(`page ${/consent|Sign in to confirm/i.test(html) ? 'blocked' : 'no views'}`);
        const ryd = await fetch(`https://returnyoutubedislikeapi.com/votes?videoId=${id}`, { signal: AbortSignal.timeout(15000) }).then(r => r.json()).catch(() => null);
        if (ryd?.viewCount) {
          const o = await fetch(`https://www.youtube.com/oembed?format=json&url=https://youtu.be/${id}`, { signal: AbortSignal.timeout(15000) }).then(r => r.json()).catch(() => null);
          return { views: Number(ryd.viewCount), title: o?.title || '', text: o?.title || '' };
        }
        console.error(`Video views: could not read ${id} (${tries.join(', ')}, dislike api ${ryd ? 'no views' : 'failed'})`);
        return null;
      }
      const title = unjson(html.match(/"videoDetails":\{.*?"title":"((?:[^"\\]|\\.)*)"/s)?.[1] || '');
      const desc = unjson(html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1] || '');
      return { views: Number(views), title, text: `${title}\n${desc}` };
    }
    if (/tiktok\.com/i.test(link)) {
      const html = await (await fetch(link, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(15000) })).text();
      const views = html.match(/"playCount":(\d+)/)?.[1];
      if (!views) return null;
      const desc = unjson(html.match(/"desc":"((?:[^"\\]|\\.)*)"/)?.[1] || '');
      return { views: Number(views), title: desc.slice(0, 100), text: desc };
    }
  } catch (e) { console.error('Video views error:', e.message); }
  return null;
}
const mentionsBot = info => /pixel\s*bot/i.test(info?.text || '');
const WAIT_DAYS = Number(process.env.CREATOR_WAIT_DAYS || 7);
const prog = id => (data().creators ||= {})[id] ||= { done: [], approved: 0 }; // missions done, approved videos

// ---------- Creator program ----------
function missionList(userId) {
  const p = prog(userId);
  return MISSIONS.map(m => {
    const ok = m.once && p.done.includes(m.id);
    const extra = m.count ? ` (${Math.min(p.approved, m.count)}/${m.count})` : !m.once ? ` (done ${p.done.filter(x => x === m.id).length}×)` : '';
    return `${ok ? '✅' : m.emoji} **${m.name}**${extra}: ${m.goal}\n　→ ${rewardText(m.reward)}`;
  }).join('\n');
}

async function creator(i, sub) {
  if (sub === 'info') return i.reply({ flags: E, ...creatorsIntro() });
  if (sub === 'missions') return i.reply({ flags: E, embeds: [new EmbedBuilder().setColor(PINK).setTitle('🎬 Your creator missions').setDescription(`${missionList(i.user.id)}\n\nSend a video with \`/creator submit\`. After ${WAIT_DAYS} days the bot checks the views by itself.`)] });
  if (sub === 'codes') {
    const mine = Object.entries(codes()).filter(([, c]) => c.owner === i.user.id).sort((a, b) => b[1].at - a[1].at).slice(0, 40);
    return i.reply({ flags: E, embeds: [new EmbedBuilder().setColor(GOLD).setTitle('🎁 Your codes to give away')
      .setDescription(mine.length ? `${mine.map(([c, v]) => `\`${c}\` · ${REWARDS[v.reward].name} · ${v.used.length >= v.uses ? '✅ used' : 'not used yet'}`).join('\n')}\n\nGive them to your viewers or use them in giveaways. People use them with \`/plus redeem\`.` : 'No codes yet. Finish missions to win codes: `/creator missions`')] });
  }
  const link = i.options.getString('link').trim(), note = i.options.getString('note') || '';
  if (!/^https?:\/\/\S+$/i.test(link)) return i.reply({ flags: E, content: 'That does not look like a link. Paste the full video link (https://...).' });
  const subs = data().subs;
  if (Object.values(subs).filter(s => s.userId === i.user.id && s.status === 'pending').length >= 3) return i.reply({ flags: E, content: '⏳ You already have 3 videos waiting. Send more after they are checked.' });
  if (Object.values(subs).some(s => s.link === link && s.status !== 'denied')) return i.reply({ flags: E, content: 'This video was already sent.' });
  const ch = await room('review', REVIEW_CH, true);
  if (!ch) return i.reply({ flags: E, content: 'The creator program is not ready right now. Try again later.' });
  await i.deferReply({ flags: E });
  const id = String(data().next++);
  subs[id] = { userId: i.user.id, link, note, status: 'pending', at: Date.now(), guildId: i.guildId };
  store.save();
  const info = await videoInfo(link);
  const msg = await ch.send({
    content: link,
    embeds: [new EmbedBuilder().setColor(PINK).setTitle(`🎬 New creator video #${id}`)
      .setDescription(`**From:** ${i.user} (${i.user.tag})\n**Server:** ${i.guild.name}\n**Link:** ${link}${note ? `\n**Note:** ${note}` : ''}\n**Views now:** ${info ? info.views.toLocaleString('en-US') : 'could not read'}${info && !mentionsBot(info) ? '\n⚠️ PixelBot is not in the title or description' : ''}\n\n🤖 I check it by myself <t:${Math.floor((Date.now() + WAIT_DAYS * DAY) / 1000)}:R> and give the mission rewards.\n**Approve now** checks the views right now. **Deny** if it is not about PixelBot.`)
      .setTimestamp()],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`creator:ok:${id}`).setLabel('Approve now').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`creator:deny:${id}`).setLabel('Deny').setStyle(ButtonStyle.Danger))],
    allowedMentions: { parse: [] },
  });
  subs[id].msg = [msg.channelId, msg.id]; store.save();
  return i.editReply(`✅ Thanks! Your video was sent. In ${WAIT_DAYS} days I check the views and give your mission rewards in a DM.\nSee your missions: \`/creator missions\`\nTip: write **PixelBot** in the title or description.`);
}

// Approve a video: give every mission it finishes. views can be null when the owner approves and views can't be read.
async function approve(id, views, why) {
  const s = data().subs[id];
  if (!s || s.status !== 'pending') return null;
  const p = prog(s.userId);
  p.approved++;
  const won = MISSIONS.filter(m => !(m.once && p.done.includes(m.id)) && (m.count ? p.approved >= m.count : (views ?? 0) >= m.views));
  const user = await client.users.fetch(s.userId).catch(() => null);
  const gotCodes = [], gotLines = [];
  for (const m of won) {
    p.done.push(m.id);
    if (user) gotLines.push(...await give(user, m.reward, null));
    for (const [t, n] of m.reward.codes || []) gotCodes.push(...makeCodes(t, n, 1, s.userId).map(c => [c, t]));
  }
  s.status = `approved${views != null ? ` (${views} views)` : ''}`; store.save();
  await syncRoles(s.userId);
  const ch = await room('creators', CREATORS_CH, false, creatorsIntro);
  if (ch) await ch.send({ content: `🎬 New video from <@${s.userId}>!${won.length ? ` Missions done: ${won.map(m => `${m.emoji} ${m.name}`).join(', ')}` : ''} ⭐\n${s.link}`, allowedMentions: { users: [s.userId] } }).catch(() => {});
  if (user) {
    const lines = won.length ? won.map(m => `${m.emoji} **${m.name}** → ${rewardText(m.reward)}`).join('\n') : 'No new missions this time, but it counts toward the 📅 3 videos mission!';
    const codeText = gotCodes.length ? `\n\n🎁 **Your codes to give to viewers or use in giveaways:**\n\`\`\`\n${gotCodes.map(([c, r]) => `${c}  (${REWARDS[r].short})`).join('\n')}\n\`\`\`See them any time with \`/creator codes\`.` : '';
    const plusText = gotLines.length ? `\n\n**What you got:**\n${gotLines.map(l => `• ${l}`).join('\n')}` : '';
    user.send(`🎉 Your video about PixelBot was approved!\n${lines}${codeText}${plusText}`.slice(0, 2000)).catch(() => {});
  }
  console.log(`Creator video #${id} approved by ${why}: ${views ?? '?'} views, missions ${won.map(m => m.id).join(',') || 'none'}`);
  return { color: 0x2ecc71, footer: `Approved by ${why}${views != null ? ` · ${views.toLocaleString('en-US')} views` : ''} · ${won.map(m => m.name).join(', ') || 'no new missions'}` };
}

async function deny(id, why, reason) {
  const s = data().subs[id];
  if (!s || s.status !== 'pending') return null;
  s.status = 'denied'; store.save();
  client.users.fetch(s.userId).then(u => u.send(`🎬 Thanks for your video about PixelBot! This time it did not count${reason ? ` (${reason})` : ''}.\n${s.link}\nKeep going, you can send another one with \`/creator submit\`.`)).catch(() => {});
  return { color: 0x777777, footer: `Denied by ${why}${reason ? `: ${reason}` : ''}` };
}

async function markReview(s, res) {
  const [cid, mid] = s.msg || [];
  const m = cid && await client.channels.cache.get(cid)?.messages.fetch(mid).catch(() => null);
  if (m) await m.edit({ embeds: [EmbedBuilder.from(m.embeds[0]).setColor(res.color).setFooter({ text: res.footer })], components: [] }).catch(() => {});
}

async function handleButton(i) {
  const [, what, id] = i.customId.split(':');
  if (what === 'redeem') {
    return i.showModal(new ModalBuilder().setCustomId('creator:redeemmodal').setTitle('🎁 Use a code').addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('code').setLabel('Your code').setPlaceholder('PIXEL-AB12-CD34').setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40))));
  }
  if (!license.isOwner(i.user.id)) return i.reply({ flags: E, content: 'Only the bot owner can review videos.' });
  const s = data().subs[id];
  if (!s) return i.reply({ flags: E, content: 'This video is not in the list anymore.' });
  if (s.status !== 'pending') return i.reply({ flags: E, content: `Already checked (${s.status}).` });
  await i.deferUpdate();
  const res = what === 'deny' ? await deny(id, i.user.tag) : await approve(id, (await videoInfo(s.link))?.views ?? null, i.user.tag);
  if (res) await i.editReply({ embeds: [EmbedBuilder.from(i.message.embeds[0]).setColor(res.color).setFooter({ text: res.footer })], components: [] });
}

async function handleModal(i) {
  if (i.customId === 'creator:redeemmodal') return i.reply({ flags: E, content: await redeem(i.user, i.fields.getTextInputValue('code'), i.guild) });
}

// After WAIT_DAYS the bot reads the views and gives the mission rewards by itself.
// If it can't read the views or PixelBot is not mentioned, it leaves the video for the owner.
async function autoReview() {
  for (const [id, s] of Object.entries(data().subs)) {
    if (s.status !== 'pending' || s.autoTried || Date.now() - s.at < WAIT_DAYS * DAY) continue;
    s.autoTried = true; store.save();
    const info = await videoInfo(s.link);
    const [cid] = s.msg || [];
    const note = text => cid && client.channels.cache.get(cid)?.send({ content: `🤖 Video #${id}: ${text} Please check it with the buttons.`, allowedMentions: { parse: [] } }).catch(() => {});
    if (!info) { await note('I could not read the views.'); continue; }
    if (!mentionsBot(info)) { await note(`${info.views.toLocaleString('en-US')} views, but PixelBot is not in the title or description.`); continue; }
    const res = await approve(id, info.views, 'PixelBot (auto)');
    if (res) await markReview(s, res);
    await new Promise(r => setTimeout(r, 2000));
  }
}

// ---------- Start ----------
async function start(c) {
  client = c;
  if (!supportId) supportId = (await c.fetchInvite(INVITE).catch(() => null))?.guild?.id || null;
  if (support()) await require('./status').start(support());
  if (support()) { await room('creators', CREATORS_CH, false, creatorsIntro); await room('review', REVIEW_CH, true); await room('codes', CODES_CH, false, codesIntro); await room('website', '🌐・website', false, websiteIntro); await updatesRoom(); await postNews(); await teamCheck().catch(e => console.error('Team check error:', e)); await securityLog(`✅ PixelBot started. In ${client.guilds.cache.size} servers. Owners: ${license.ownerIdList().length}.`); }
  console.log(`Plus on: ${Object.values(users()).filter(active).length} users with Plus`);
  await backupAll().catch(e => console.error('Plus backup error:', e));
  setInterval(() => backupAll().catch(e => console.error('Plus backup error:', e)), DAY);
  videoInfo('https://youtu.be/jNQXAC9IVRw').then(v => console.log(`Creator views check: ${v ? `works (${v.views} views)` : 'could not read YouTube views'}`));
  setTimeout(() => autoReview().catch(e => console.error('Creator auto review error:', e)), 60e3);
  setInterval(() => autoReview().catch(e => console.error('Creator auto review error:', e)), 36e5);
  // Expired Plus loses its support role
  setInterval(async () => { for (const id of Object.keys(users())) await syncRoles(id).catch(() => {}); }, 6 * 36e5);
}

// Team accounts (by username) get an admin role in the support server
const TEAM = (process.env.TEAM_USERNAMES || 'pixelbot.team').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
const TEAM_ROLE = '👑 PixelBot Team';
async function teamRole(member) {
  if (!member || member.guild.id !== supportId || !TEAM.includes(member.user.username.toLowerCase())) return;
  // Lock each team name to the first account that had it, so a new account with that name later gets nothing
  const ids = (data().teamIds ||= {}), name = member.user.username.toLowerCase();
  if (ids[name] && ids[name] !== member.id) { securityLog(`🚨 **${member.user.tag}** (\`${member.id}\`) has the team name **${name}** but is not the real team account. No access given.`); return; }
  if (!ids[name]) { ids[name] = member.id; store.save(); }
  license.addOwner(member.id); // same bot-owner powers as the owner
  let r = member.guild.roles.cache.find(x => x.name === TEAM_ROLE);
  if (!r) r = await member.guild.roles.create({ name: TEAM_ROLE, colors: { primaryColor: 0xf1c40f }, hoist: true, permissions: [P.Administrator], reason: 'PixelBot team account' }).catch(e => (console.error('Team role create failed:', e.message), null));
  if (r && !member.roles.cache.has(r.id)) await member.roles.add(r, 'PixelBot team account').then(() => console.log(`Team role given to ${member.user.tag}`)).catch(e => console.error('Team role add failed:', e.message));
}
async function teamCheck() {
  const g = support();
  if (!g) return;
  for (const name of TEAM) {
    const found = await g.members.fetch({ query: name, limit: 5 }).catch(() => null);
    const m = found?.find(x => x.user.username.toLowerCase() === name);
    if (m) await teamRole(m); else console.log(`Team account ${name} is not in the support server yet`);
  }
}

// Private security log in the support server (only admins see it)
async function securityLog(text, components) {
  const ch = await room('security', '🔒・bot-security', true).catch(() => null);
  if (ch) await ch.send({ content: `${text.slice(0, 1900)} · <t:${Math.floor(Date.now() / 1000)}:t>`, ...(components ? { components } : {}), allowedMentions: { parse: [] } }).catch(() => {});
}

const onMemberAdd = m => { teamRole(m).catch(() => {}); return m.guild.id === supportId && users()[m.id] ? syncRoles(m.id) : null; };

module.exports = { supportGuildId: () => supportId, securityLog, badgesOf, xpBoosted, thanksList, videoInfo, commands, handleCommand, handleButton, handleModal, start, onMemberAdd, isPlus, limit, PERKS };
