// The official BotForge bot: builds the BotForge Discord server, runs giveaways and code drops,
// links Discord accounts to BotForge accounts, and gives site XP for chatting there.
const crypto = require('crypto');
const { Client, GatewayIntentBits, Partials, EmbedBuilder, ChannelType, PermissionsBitField, ActionRowBuilder, ButtonBuilder, ButtonStyle, REST, Routes } = require('discord.js');

const XP_PER_MSG = 5, COINS_PER_MSG = 1, MSG_COOLDOWN = 60000, DAILY_XP_CAP = 300;
const BLURPLE = 0x5865F2;
const P = PermissionsBitField.Flags;

// The server layout the build command creates.
const LAYOUT = [
  { cat: '📢 INFO', readOnly: true, channels: [
    { key: 'welcome', name: '👋┃welcome' }, { key: 'rules', name: '📜┃rules' }, { key: 'announcements', name: '📣┃announcements' },
    { key: 'website', name: '🌐┃website' }, { key: 'updates', name: '🆕┃updates' } ] },
  { cat: '🎁 REWARDS', readOnly: true, channels: [
    { key: 'giveaways', name: '🎉┃giveaways' }, { key: 'codes', name: '🎟┃codes' }, { key: 'levelups', name: '⭐┃level-ups' } ] },
  { cat: '💬 COMMUNITY', channels: [
    { key: 'general', name: '💬┃general' }, { key: 'showcase', name: '🤖┃show-your-bot' }, { key: 'ideas', name: '💡┃ideas' }, { key: 'link', name: '🔗┃link-account' } ] },
  { cat: '🆘 HELP', channels: [ { key: 'support', name: '🆘┃support' }, { key: 'bugs', name: '🐛┃bug-reports' } ] },
  { cat: '🔊 VOICE', channels: [ { key: 'voice', name: '🔊 Hangout', voice: true } ] },
  { cat: '🛡 STAFF', staffOnly: true, channels: [ { key: 'modlog', name: '🛡┃mod-log' }, { key: 'ticketlogs', name: '🧾┃ticket-logs' }, { key: 'staffchat', name: '💼┃staff-chat' } ] },
];
const ROLES = [
  { key: 'owner', name: '👑 Owner', color: 0xFFC53D, hoist: true }, { key: 'staff', name: '🛡 Staff', color: 0xFF6B6B, hoist: true },
  { key: 'creator', name: '🎬 Creator', color: 0xEB459E, hoist: true }, { key: 'premium', name: '★ Premium', color: 0xFFA53D, hoist: true },
  { key: 'verified', name: '✅ Linked', color: 0x3BD16F }, { key: 'giveaways', name: '🎉 Giveaway pings', color: 0x7983F5 },
];

function createOfficial({ db, readDoc, writeDoc, token, siteUrl, isPremium, isCreator, isOwnerUid, isBanned, runner }) {
  db.exec(`
  CREATE TABLE IF NOT EXISTS discord_links (uid TEXT PRIMARY KEY, discord_id TEXT UNIQUE NOT NULL, linked INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS link_codes (code TEXT PRIMARY KEY, uid TEXT NOT NULL, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS discord_xp (uid TEXT NOT NULL, day TEXT NOT NULL, xp INTEGER NOT NULL, PRIMARY KEY (uid, day));
  CREATE TABLE IF NOT EXISTS giveaways (id TEXT PRIMARY KEY, channel_id TEXT, message_id TEXT, prize TEXT NOT NULL, winners INTEGER NOT NULL, ends INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, result TEXT NOT NULL DEFAULT '');`);
  const q = {
    linkByUid: db.prepare('SELECT * FROM discord_links WHERE uid = ?'), linkByDiscord: db.prepare('SELECT * FROM discord_links WHERE discord_id = ?'),
    addLink: db.prepare('INSERT OR REPLACE INTO discord_links (uid, discord_id, linked) VALUES (?, ?, ?)'), delLink: db.prepare('DELETE FROM discord_links WHERE uid = ?'),
    allLinks: db.prepare('SELECT * FROM discord_links'),
    addCode: db.prepare('INSERT OR REPLACE INTO link_codes (code, uid, expires) VALUES (?, ?, ?)'), code: db.prepare('SELECT * FROM link_codes WHERE code = ?'),
    delCodesOf: db.prepare('DELETE FROM link_codes WHERE uid = ?'), oldCodes: db.prepare('DELETE FROM link_codes WHERE expires < ?'),
    xpDay: db.prepare('SELECT xp FROM discord_xp WHERE uid = ? AND day = ?'), addXpDay: db.prepare('INSERT INTO discord_xp (uid, day, xp) VALUES (?, ?, ?) ON CONFLICT(uid, day) DO UPDATE SET xp = xp + excluded.xp'),
    addGa: db.prepare('INSERT INTO giveaways (id, channel_id, message_id, prize, winners, ends) VALUES (?, ?, ?, ?, ?, ?)'), openGa: db.prepare('SELECT * FROM giveaways WHERE done = 0'),
    endGa: db.prepare('UPDATE giveaways SET done = 1, result = ? WHERE id = ?'), listGa: db.prepare('SELECT * FROM giveaways ORDER BY ends DESC LIMIT 20'),
  };
  const state = { status: token ? 'starting' : 'off', error: token ? '' : 'Add OFFICIAL_BOT_TOKEN in Railway to turn on the official bot.', tag: '', guilds: [] };
  const lastMsg = new Map();
  const conf = () => (readDoc('config/main') || {});
  const official = () => conf().official || {};
  const saveOfficial = patch => { const c = conf(); writeDoc('config/main', { ...c, official: { ...(c.official || {}), ...patch } }); };
  const today = () => new Date().toISOString().slice(0, 10);
  const embed = (text, title) => { const e = new EmbedBuilder().setColor(BLURPLE).setDescription(String(text).slice(0, 4000)); if (title) e.setTitle(String(title).slice(0, 250)); return e; };
  if (!token) return { state, api: null };

  // The BotForge systems the official server uses.
  const host = (() => { try { return new URL(siteUrl).hostname; } catch (e) { return ''; } })();
  const OFFICIAL_CFG = { name: 'BotForge', color: '#5865F2', prefix: '!', slash: false, modules: {
    ping: { on: true }, help: { on: true, title: 'BotForge commands (use ! or /)' }, rules: { on: true, rules: '1. Be kind\n2. No spam or scams\n3. Never share passwords or tokens\n4. Keep it friendly\n5. Staff decisions are final' },
    moderation: { on: true, logChannel: '🛡┃mod-log' },
    tickets: { on: true, category: '🎫 TICKETS', staffRole: '🛡 Staff', logChannel: '🧾┃ticket-logs', message: 'Thanks for opening a ticket, {user}! Tell us what you need: help with your bot, a bug, a report, or a creator request. Staff will answer soon.', panel: 'Need help with BotForge, found a bug, or want to report someone?\nPress the button to open a private ticket with the staff team.' },
    antispam: { on: true, max: 5 }, antilink: { on: true, allow: [host, 'youtube.com', 'youtu.be', 'roblox.com', 'tiktok.com', 'twitch.tv'].filter(Boolean).join(', ') },
    antiraid: { on: true, joinLimit: 10, minAgeDays: 0 }, suggestions: { on: true, channel: '💡┃ideas' }, polls: { on: true }, eightball: { on: true }, dice: { on: true, sides: 6 },
    userinfo: { on: true }, serverinfo: { on: true }, avatar: { on: true } } };
  let sysEntry = null;
  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessageReactions], partials: [Partials.Message, Partials.Reaction, Partials.User] });
  const guild = () => { const id = official().guildId; return id ? client.guilds.cache.get(id) : client.guilds.cache.first(); };
  const channel = key => { const g = guild(); const id = (official().channels || {})[key]; return g && id ? g.channels.cache.get(id) : null; };

  // ---------- build the server ----------
  async function build() {
    const g = guild(); if (!g) throw new Error('Add the official bot to your Discord server first.');
    const me = g.members.me; if (!me.permissions.has(P.Administrator)) throw new Error('Give the official bot the Administrator permission in your server, then try again.');
    const off = official(); const roleIds = { ...(off.roles || {}) }, chIds = { ...(off.channels || {}) };
    for (const r of ROLES) { let role = roleIds[r.key] && g.roles.cache.get(roleIds[r.key]); if (!role) role = g.roles.cache.find(x => x.name === r.name) || await g.roles.create({ name: r.name, color: r.color, hoist: !!r.hoist, reason: 'BotForge server build' }); roleIds[r.key] = role.id; }
    const everyone = g.roles.everyone.id;
    for (const sec of LAYOUT) {
      let cat = g.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === sec.cat);
      const overwrites = sec.staffOnly ? [{ id: everyone, deny: [P.ViewChannel] }, { id: roleIds.staff, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] }, { id: roleIds.owner, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] }, { id: me.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.AttachFiles] }] : sec.readOnly ? [{ id: everyone, deny: [P.SendMessages], allow: [P.ViewChannel, P.ReadMessageHistory, P.AddReactions] }, { id: roleIds.staff, allow: [P.SendMessages] }, { id: me.id, allow: [P.SendMessages, P.EmbedLinks, P.ManageMessages] }] : [];
      if (!cat) cat = await g.channels.create({ name: sec.cat, type: ChannelType.GuildCategory, permissionOverwrites: overwrites });
      for (const ch of sec.channels) {
        let c = chIds[ch.key] && g.channels.cache.get(chIds[ch.key]);
        if (!c) c = g.channels.cache.find(x => x.name === ch.name) || await g.channels.create({ name: ch.name, type: ch.voice ? ChannelType.GuildVoice : ChannelType.GuildText, parent: cat.id, permissionOverwrites: overwrites });
        chIds[ch.key] = c.id;
      }
    }
    const site = siteUrl || 'https://botforge.example';
    const post = async (key, payload) => { const c = g.channels.cache.get(chIds[key]); if (!c) return; const old = (await c.messages.fetch({ limit: 20 }).catch(() => null)); if (old) for (const m of old.values()) if (m.author.id === client.user.id) await m.delete().catch(() => {}); await c.send(payload).catch(() => {}); };
    const siteBtn = new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Open BotForge').setURL(site).setEmoji('🤖'));
    await post('welcome', { embeds: [embed(`Welcome to the official **BotForge** server! 🤖\n\nBuild your own Discord bot with no code, level up and unlock new systems.\n\n📜 Read <#${chIds.rules}>\n🔗 Link your account in <#${chIds.link}> to earn XP for chatting\n🎉 Watch <#${chIds.giveaways}> and <#${chIds.codes}> for prizes`, 'Welcome!')], components: [siteBtn] });
    await post('rules', { embeds: [embed('1. Be kind. No bullying, hate or threats.\n2. No spam, scams or fake giveaways.\n3. Never share your password, bot token or personal info.\n4. Keep it friendly for everyone.\n5. Staff decisions are final.\n\nBreaking the rules can get you muted or banned here and on the website.', '📜 Rules')] });
    await post('website', { embeds: [embed(`Build your bot here:\n**${site}**\n\nFree · 131 systems · levels, coins and Premium`, '🌐 BotForge website')], components: [siteBtn] });
    await post('link', { embeds: [embed(`Link your BotForge account to earn **XP on the website** every time you chat here.\n\n1. On the website, open ⚙ Profile settings → **Link Discord** and press **Get code**\n2. Type \`/link\` here with your code, or \`!link YOURCODE\`\n3. Done! Chatting now gives you +${XP_PER_MSG} XP (up to ${DAILY_XP_CAP} a day)`, '🔗 Link your account')] });
    if (runner && sysEntry) await post('support', runner.ticketPanel(sysEntry));
    let invite = off.invite;
    if (!invite) { const inv = await g.channels.cache.get(chIds.welcome).createInvite({ maxAge: 0, maxUses: 0, unique: false, reason: 'BotForge website invite' }).catch(() => null); if (inv) invite = inv.url; }
    saveOfficial({ guildId: g.id, guildName: g.name, roles: roleIds, channels: chIds, invite: invite || '', builtAt: Date.now() });
    await registerCommands(g).catch(() => {});
    await syncRoles().catch(() => {});
    return { guild: g.name, invite };
  }

  async function registerCommands(g) {
    const rest = new REST({ version: '10' }).setToken(token);
    await rest.put(Routes.applicationGuildCommands(client.application.id, g.id), { body: [
      { name: 'link', description: 'Link your BotForge account', options: [{ type: 3, name: 'code', description: 'The code from the website', required: true }] },
      { name: 'rank', description: 'See your BotForge level' },
      { name: 'website', description: 'Get the BotForge website link' },
      ...(runner ? runner.commandList(OFFICIAL_CFG).filter(n => !['link', 'rank', 'website'].includes(n)).map(n => ({ name: n, description: (runner.DESCR[n] || n).slice(0, 100),
        options: [{ type: 6, name: 'user', description: 'A member', required: false }, { type: 3, name: 'text', description: 'Extra text', required: false }] })) : []),
    ] });
  }

  // ---------- linking + XP ----------
  function useLinkCode(discordId, code) {
    q.oldCodes.run(Date.now()); const row = q.code.get(String(code || '').trim().toUpperCase());
    if (!row) return { error: 'That code doesn\'t work. Get a new one on the website.' };
    const other = q.linkByDiscord.get(discordId); if (other && other.uid !== row.uid) return { error: 'This Discord account is already linked to another BotForge account.' };
    q.addLink.run(row.uid, discordId, Date.now()); q.delCodesOf.run(row.uid);
    const p = readDoc('profiles/' + row.uid) || {}; return { ok: true, username: p.username || '' };
  }
  function giveXp(uid) {
    const d = today(); const done = (q.xpDay.get(uid, d) || { xp: 0 }).xp; if (done >= DAILY_XP_CAP) return 0;
    const xp = Math.min(XP_PER_MSG, DAILY_XP_CAP - done); const s = readDoc('stats/' + uid); if (!s) return 0;
    const before = levelFor(s.xp || 0);
    writeDoc('stats/' + uid, { ...s, xp: (s.xp || 0) + xp, coins: (s.coins || 0) + COINS_PER_MSG }); q.addXpDay.run(uid, d, xp);
    const after = levelFor((s.xp || 0) + xp); return after > before ? after : -1;
  }
  const LEVELS = n => n <= 1 ? 0 : Math.round(100 * Math.pow(n - 1, 1.7) / 10) * 10;
  function levelFor(xp) { let l = 1; while (l < 35 && xp >= LEVELS(l + 1)) l++; return l; }
  async function syncRoles() {
    const g = guild(); const off = official(); if (!g || !off.roles) return;
    for (const link of q.allLinks.all()) {
      const m = await g.members.fetch(link.discord_id).catch(() => null); if (!m) continue;
      const want = { verified: true, premium: isPremium(link.uid), creator: isCreator(link.uid), owner: isOwnerUid(link.uid) };
      for (const [k, on] of Object.entries(want)) { const rid = off.roles[k]; if (!rid) continue; const has = m.roles.cache.has(rid); if (on && !has) await m.roles.add(rid).catch(() => {}); if (!on && has && k !== 'verified') await m.roles.remove(rid).catch(() => {}); }
    }
  }

  // ---------- giveaways & drops ----------
  async function giveaway({ prize, minutes, winners }) {
    const c = channel('giveaways'); if (!c) throw new Error('Build the server first.');
    const ends = Date.now() + minutes * 60000; const ping = (official().roles || {}).giveaways;
    const msg = await c.send({ content: ping ? `<@&${ping}>` : undefined, embeds: [embed(`**Prize:** ${prize}\n**Winners:** ${winners}\n**Ends:** <t:${Math.floor(ends / 1000)}:R>\n\nReact with 🎉 to enter!`, '🎉 GIVEAWAY')] });
    await msg.react('🎉').catch(() => {});
    const id = crypto.randomBytes(6).toString('hex'); q.addGa.run(id, c.id, msg.id, prize, winners, ends); return { id };
  }
  async function finishGiveaways() {
    for (const ga of q.openGa.all()) {
      if (ga.ends > Date.now()) continue;
      const c = client.channels.cache.get(ga.channel_id); if (!c) { q.endGa.run('Channel missing', ga.id); continue; }
      const msg = await c.messages.fetch(ga.message_id).catch(() => null); if (!msg) { q.endGa.run('Message deleted', ga.id); continue; }
      const react = msg.reactions.cache.get('🎉'); const users = react ? (await react.users.fetch().catch(() => new Map())) : new Map();
      const pool = [...users.values()].filter(u => !u.bot); const picked = [];
      while (pool.length && picked.length < ga.winners) picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
      const text = picked.length ? picked.map(u => `<@${u.id}>`).join(', ') : 'Nobody entered 😢';
      await c.send({ embeds: [embed(`**Prize:** ${ga.prize}\n**Winner${picked.length === 1 ? '' : 's'}:** ${text}`, '🎉 Giveaway ended')] }).catch(() => {});
      q.endGa.run(picked.map(u => u.username).join(', ') || 'No entries', ga.id);
    }
  }
  async function dropCode({ code, reward }) {
    const c = channel('codes'); if (!c) throw new Error('Build the server first.');
    await c.send({ embeds: [embed(`\`\`\`${code}\`\`\`\n**Reward:** ${reward}\n\nRedeem it on the website: Shop → Redeem a code. Be quick!`, '🎟 New code!')] });
  }
  async function announce({ text, where }) {
    const c = channel(where === 'updates' ? 'updates' : 'announcements'); if (!c) throw new Error('Build the server first.');
    await c.send({ embeds: [embed(text, where === 'updates' ? '🆕 Update' : '📣 Announcement')] });
  }

  // ---------- events ----------
  client.once('ready', async () => {
    state.status = 'online'; state.tag = client.user.tag; state.appId = client.application.id;
    client.user.setActivity('Build bots at BotForge');
    const g = guild(); if (g) registerCommands(g).catch(() => {});
    setInterval(() => finishGiveaways().catch(() => {}), 30000).unref();
    setInterval(() => syncRoles().catch(() => {}), 10 * 60000).unref();
  });
  client.on('error', e => { state.error = String(e.message || e).slice(0, 200); });
  client.on('guildMemberAdd', m => {
    const off = official(); if (m.guild.id !== off.guildId) return;
    const c = channel('general'); if (c) c.send({ content: `👋 Welcome <@${m.id}>! Link your account in <#${(off.channels || {}).link}> to earn XP.` }).catch(() => {});
  });
  client.on('messageCreate', async msg => {
    if (!msg.guild || msg.author.bot || msg.guild.id !== official().guildId) return;
    const text = msg.content.trim();
    if (/^!link\s+/i.test(text)) { const r = useLinkCode(msg.author.id, text.split(/\s+/)[1]); await msg.delete().catch(() => {}); msg.channel.send({ content: r.ok ? `✅ <@${msg.author.id}> is now linked to **@${r.username}**!` : `❌ <@${msg.author.id}> ${r.error}` }).catch(() => {}); if (r.ok) syncRoles().catch(() => {}); return; }
    const link = q.linkByDiscord.get(msg.author.id); if (!link || isBanned(link.uid)) return;
    if (Date.now() - (lastMsg.get(msg.author.id) || 0) < MSG_COOLDOWN || text.length < 3) return; lastMsg.set(msg.author.id, Date.now());
    const lv = giveXp(link.uid);
    if (lv > 0) { const c = channel('levelups'); if (c) c.send({ content: `⭐ <@${msg.author.id}> reached **level ${lv}** on BotForge!` }).catch(() => {}); }
  });
  client.on('interactionCreate', async it => {
    if (!it.isChatInputCommand()) return;
    if (it.commandName === 'link') { const r = useLinkCode(it.user.id, it.options.getString('code')); await it.reply({ content: r.ok ? `✅ Linked to **@${r.username}**! Chatting here now gives you XP on the website.` : '❌ ' + r.error, ephemeral: true }).catch(() => {}); if (r.ok) syncRoles().catch(() => {}); return; }
    if (it.commandName === 'website') return it.reply({ content: siteUrl || 'Ask the owner for the link!', ephemeral: true }).catch(() => {});
    if (it.commandName === 'rank') { const link = q.linkByDiscord.get(it.user.id); if (!link) return it.reply({ content: 'Link your account first with /link.', ephemeral: true }).catch(() => {});
      const s = readDoc('stats/' + link.uid) || {}; const p = readDoc('profiles/' + link.uid) || {}; return it.reply({ embeds: [embed(`**@${p.username || '?'}** · level ${levelFor(s.xp || 0)} · ${s.xp || 0} XP · 🔥 ${s.streak || 0} day streak`, '⭐ Your BotForge rank')], ephemeral: true }).catch(() => {}); }
  });
  if (runner) { sysEntry = { bkey: 'official', uid: '__official__', cfg: OFFICIAL_CFG, client, noFooter: true, official: true }; runner.attach(sysEntry); }
  const login = () => client.login(token).catch(e => { state.status = 'error'; state.error = /disallowed intents/i.test(String(e.message)) ? 'Turn on Server Members Intent and Message Content Intent for the official bot in the Discord Developer Portal.' : /invalid token|TokenInvalid/i.test(String(e.message)) ? 'The token in Railway doesn\'t work. Copy a new one from the Discord Developer Portal into OFFICIAL_BOT_TOKEN.' : 'Could not start: ' + String(e.message || e).slice(0, 150); });
  login();
  let readyOnce = false;
  client.on('ready', () => { if (readyOnce) { state.status = 'online'; state.error = ''; } readyOnce = true; });
  async function restart() { state.status = 'starting'; state.error = ''; try { await client.destroy(); } catch (e) {} await new Promise(r => setTimeout(r, 1000)); login(); }

  return {
    state,
    api: {
      status: () => ({ ...state, guild: guild() ? guild().name : '', built: !!official().builtAt, invite: official().invite || '', addUrl: state.appId ? `https://discord.com/oauth2/authorize?client_id=${state.appId}&scope=bot%20applications.commands&permissions=8` : '',
        tickets: runner ? runner.tickets('official').slice(0, 15).map(t => ({ num: t.num, user: t.user, opened: t.opened, closed: t.closed || 0, claimed: !!t.claimed_by })) : [],
        systems: Object.keys(OFFICIAL_CFG.modules),
        giveaways: q.listGa.all().map(g => ({ prize: g.prize, winners: g.winners, ends: g.ends, done: !!g.done, result: g.result })), linked: q.allLinks.all().length }),
      build, giveaway, dropCode, announce, restart,
      newLinkCode(uid) { q.delCodesOf.run(uid); const code = 'BF-' + crypto.randomBytes(3).toString('hex').toUpperCase(); q.addCode.run(code, uid, Date.now() + 15 * 60000); return code; },
      linkStatus(uid) { const l = q.linkByUid.get(uid); const d = today(); return { linked: !!l, xpToday: l ? (q.xpDay.get(uid, d) || { xp: 0 }).xp : 0, cap: DAILY_XP_CAP, invite: official().invite || '' }; },
      unlink(uid) { q.delLink.run(uid); },
      _useLinkCode: useLinkCode, _giveXp: giveXp,
    },
  };
}
module.exports = { createOfficial };
