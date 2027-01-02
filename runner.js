// BotForge bot runner: logs users' bots into Discord and runs the systems they turned on.
const crypto = require('crypto');
const { Client, GatewayIntentBits, Partials, EmbedBuilder, PermissionsBitField, REST, Routes, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder } = require('discord.js');

const MAX_RUNNING = +(process.env.MAX_RUNNING_BOTS || 50);
const FOOTER = '⚡ Powered by BotForge';
const EIGHTBALL = ['Yes!', 'No.', 'Maybe…', 'Definitely!', 'Ask again later.', 'Signs point to yes.', 'I don\'t think so.', 'Without a doubt.'];
const LINK_RE = /(https?:\/\/|www\.)\S+|discord\.gg\/\S+/i;

// Commands each system adds. The builder shows the same names.
const SYSTEM_CMDS = {
  ping: ['ping'], help: ['help'], rules: ['rules'],
  moderation: ['ban', 'kick', 'mute', 'unmute', 'clear'],
  leveling: ['rank'], economy: ['daily', 'balance', 'pay'],
  polls: ['poll'], eightball: ['8ball'], dice: ['roll', 'coinflip'],
  avatar: ['avatar'], userinfo: ['userinfo'], serverinfo: ['serverinfo'],
  tickets: ['ticket', 'close', 'ticketpanel'], suggestions: ['suggest'],
};
const DESCR = { ping: 'Check if the bot is awake', help: 'List all commands', rules: 'Show the server rules', ban: 'Ban a member', kick: 'Kick a member', mute: 'Time out a member for 10 minutes',
  unmute: 'Remove a time out', clear: 'Delete recent messages', rank: 'See your level', daily: 'Get your daily reward', balance: 'See your money', pay: 'Give money to someone',
  poll: 'Start a poll: question | option | option', '8ball': 'Ask the magic 8-ball', roll: 'Roll a dice', coinflip: 'Flip a coin', avatar: 'Show someone\'s avatar',
  userinfo: 'Info about a member', serverinfo: 'Info about this server', ticket: 'Open a support ticket', close: 'Close this ticket', ticketpanel: 'Post the ticket button (staff)', suggest: 'Suggest an idea' };

// ---------- token encryption ----------
function makeCrypto(key) {
  return {
    encrypt(text) { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', key, iv); const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64'); },
    decrypt(b64) { const b = Buffer.from(b64, 'base64'); const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); },
  };
}

function createRunner({ db, readDoc, key, isPremium, isBanned, hosting = true }) {
  const { encrypt, decrypt } = makeCrypto(key);
  db.exec(`
  CREATE TABLE IF NOT EXISTS bot_tokens (bkey TEXT PRIMARY KEY, uid TEXT NOT NULL, bot_id TEXT NOT NULL, token TEXT NOT NULL, enabled INTEGER NOT NULL, updated INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS bot_members (bkey TEXT NOT NULL, guild TEXT NOT NULL, user TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0, money INTEGER NOT NULL DEFAULT 0, last_msg INTEGER NOT NULL DEFAULT 0, last_daily TEXT NOT NULL DEFAULT '', PRIMARY KEY (bkey, guild, user));
  CREATE TABLE IF NOT EXISTS bot_tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, bkey TEXT NOT NULL, guild TEXT NOT NULL, channel_id TEXT NOT NULL, user TEXT NOT NULL, num INTEGER NOT NULL, opened INTEGER NOT NULL, claimed_by TEXT, closed INTEGER, closed_by TEXT);`);
  const q = {
    setToken: db.prepare('INSERT INTO bot_tokens (bkey, uid, bot_id, token, enabled, updated) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(bkey) DO UPDATE SET token = excluded.token, enabled = 1, updated = excluded.updated'),
    enable: db.prepare('UPDATE bot_tokens SET enabled = ?, updated = ? WHERE bkey = ?'),
    get: db.prepare('SELECT * FROM bot_tokens WHERE bkey = ?'),
    del: db.prepare('DELETE FROM bot_tokens WHERE bkey = ?'),
    delUser: db.prepare('DELETE FROM bot_tokens WHERE uid = ?'),
    enabled: db.prepare('SELECT * FROM bot_tokens WHERE enabled = 1 ORDER BY updated'),
    member: db.prepare('SELECT * FROM bot_members WHERE bkey = ? AND guild = ? AND user = ?'),
    upMember: db.prepare('INSERT INTO bot_members (bkey, guild, user, xp, money, last_msg, last_daily) VALUES (@bkey, @guild, @user, @xp, @money, @last_msg, @last_daily) ON CONFLICT(bkey, guild, user) DO UPDATE SET xp = @xp, money = @money, last_msg = @last_msg, last_daily = @last_daily'),
    delMembers: db.prepare('DELETE FROM bot_members WHERE bkey = ?'),
    addTicket: db.prepare('INSERT INTO bot_tickets (bkey, guild, channel_id, user, num, opened) VALUES (?, ?, ?, ?, ?, ?)'),
    openTicket: db.prepare('SELECT * FROM bot_tickets WHERE bkey = ? AND guild = ? AND user = ? AND closed IS NULL ORDER BY id DESC'),
    ticketByChannel: db.prepare('SELECT * FROM bot_tickets WHERE bkey = ? AND channel_id = ?'),
    ticketCount: db.prepare('SELECT COUNT(*) AS n FROM bot_tickets WHERE bkey = ? AND guild = ?'),
    closeTicket: db.prepare('UPDATE bot_tickets SET closed = ?, closed_by = ? WHERE id = ?'),
    claimTicket: db.prepare('UPDATE bot_tickets SET claimed_by = ? WHERE id = ?'),
    listTickets: db.prepare('SELECT * FROM bot_tickets WHERE bkey = ? ORDER BY id DESC LIMIT 30'),
  };
  const running = new Map(); // bkey -> { client, cfg, status, error, tag, appId, cmdHash }
  const bkeyOf = (uid, botId) => `${uid}/${botId}`;
  const cfgOf = (uid, botId) => readDoc(`data/users/${uid}/lists/bots/${botId}`);

  // ---------- helpers ----------
  // 'prefix' (!help), 'both' (!help and /help) or 'slash' (/help only). Slash needs the shop item, except for the official bot.
  function styleOf(entry) {
    const c = entry.cfg; const want = c.cmdStyle || (c.slash ? 'slash' : 'prefix');
    if (want === 'prefix' || entry.official) return entry.official ? 'both' : want;
    const s = readDoc('stats/' + entry.uid) || {}; return s.slashUnlocked ? want : 'prefix';
  }
  const mod = (cfg, id) => (cfg.modules && cfg.modules[id] && cfg.modules[id].on) ? cfg.modules[id] : null;
  const levelOf = xp => Math.floor(Math.sqrt(xp / 100)) + 1;
  function getMember(bkey, guild, user) { return q.member.get(bkey, guild, user) || { bkey, guild, user, xp: 0, money: 0, last_msg: 0, last_daily: '' }; }
  function fill(text, { member, guild, level }) {
    return String(text || '').replace(/\{user\}/g, member ? `<@${member.id}>` : 'someone').replace(/\{server\}/g, guild ? guild.name : '')
      .replace(/\{count\}/g, guild ? String(guild.memberCount) : '').replace(/\{level\}/g, level != null ? String(level) : '');
  }
  function embed(entry, text, title) {
    const e = new EmbedBuilder().setColor(/^#[0-9a-f]{6}$/i.test(entry.cfg.color || '') ? entry.cfg.color : '#5865F2').setDescription(String(text).slice(0, 4000));
    if (title) e.setTitle(String(title).slice(0, 250));
    if (!entry.noFooter && !isPremium(entry.uid)) e.setFooter({ text: FOOTER });
    return e;
  }
  const findChannel = (guild, name) => guild.channels.cache.find(c => c.type === ChannelType.GuildText && (c.name === String(name || '').replace(/^#/, '') || c.id === name));
  const findRole = (guild, name) => guild.roles.cache.find(r => r.name.toLowerCase() === String(name || '').toLowerCase() || r.id === name);
  const can = (member, perm) => member && member.permissions && member.permissions.has(PermissionsBitField.Flags[perm]);

  function commandList(cfg) {
    const out = [];
    for (const [id, cmds] of Object.entries(SYSTEM_CMDS)) if (mod(cfg, id)) out.push(...cmds);
    const custom = (mod(cfg, 'commands') && Array.isArray(cfg.modules.commands.list)) ? cfg.modules.commands.list : [];
    for (const c of custom) if (/^[a-z0-9_-]{1,32}$/.test(c.cmd) && !out.includes(c.cmd)) out.push(c.cmd);
    return out.slice(0, 100);
  }

  // ---------- one command, for both !prefix and /slash ----------
  async function runCommand(entry, name, ctx) {
    const cfg = entry.cfg; const { guild, member, reply, args, target } = ctx;
    const custom = mod(cfg, 'commands') && (cfg.modules.commands.list || []).find(c => c.cmd === name);
    if (custom) return reply({ content: fill(custom.reply, { member, guild }).slice(0, 2000) });
    const need = Object.entries(SYSTEM_CMDS).find(([, list]) => list.includes(name)); if (!need || !mod(cfg, need[0])) return;
    const p = styleOf(entry) === 'slash' ? '/' : (cfg.prefix || '!');
    switch (name) {
      case 'ping': return reply({ content: `🏓 Pong! ${Math.round(entry.client.ws.ping)}ms` });
      case 'help': return reply({ embeds: [embed(entry, commandList(cfg).map(c => `\`${p}${c}\``).join('  '), (cfg.modules.help && cfg.modules.help.title) || 'Help menu')] });
      case 'rules': return reply({ embeds: [embed(entry, (cfg.modules.rules.rules || 'Be nice!'), '📜 Server rules')] });
      case 'ban': case 'kick': case 'mute': case 'unmute': {
        const perm = { ban: 'BanMembers', kick: 'KickMembers', mute: 'ModerateMembers', unmute: 'ModerateMembers' }[name];
        if (!can(member, perm)) return reply({ content: 'You don\'t have permission to do that.', ephemeral: true });
        if (!target) return reply({ content: `Who? Use ${p}${name} @member`, ephemeral: true });
        const reason = (args.join(' ') || 'No reason').slice(0, 400);
        try {
          if (name === 'ban') await guild.members.ban(target.id, { reason });
          if (name === 'kick') await target.kick(reason);
          if (name === 'mute') await target.timeout(10 * 60000, reason);
          if (name === 'unmute') await target.timeout(null);
        } catch (e) { return reply({ content: 'I couldn\'t do that. My role must be above theirs and I need the permission.', ephemeral: true }); }
        const word = { ban: 'banned', kick: 'kicked', mute: 'timed out for 10 minutes', unmute: 'un-muted' }[name];
        const log = findChannel(guild, cfg.modules.moderation.logChannel);
        if (log) log.send({ embeds: [embed(entry, `🔨 ${target.user.tag} was ${word} by ${member.user.tag}\nReason: ${reason}`)] }).catch(() => {});
        return reply({ embeds: [embed(entry, `🔨 ${target.user.tag} was ${word}.\nReason: ${reason}`)] });
      }
      case 'clear': {
        if (!can(member, 'ManageMessages')) return reply({ content: 'You don\'t have permission to do that.', ephemeral: true });
        const n = Math.max(1, Math.min(100, parseInt(args[0], 10) || 10));
        try { const del = await ctx.channel.bulkDelete(n, true); return reply({ content: `🧹 Deleted ${del.size} messages.`, ephemeral: true }); } catch (e) { return reply({ content: 'I need the Manage Messages permission.', ephemeral: true }); }
      }
      case 'rank': { const who = target || member; const m = getMember(entry.bkey, guild.id, who.id); return reply({ embeds: [embed(entry, `⭐ ${who.displayName} · level ${levelOf(m.xp)} · ${m.xp} XP`)] }); }
      case 'daily': {
        const m = getMember(entry.bkey, guild.id, member.id); const today = new Date().toISOString().slice(0, 10); const e = cfg.modules.economy;
        if (m.last_daily === today) return reply({ content: 'You already got your daily reward. Come back tomorrow!', ephemeral: true });
        const amount = Math.max(1, Math.min(1e6, +e.daily || 100)); m.money += amount; m.last_daily = today; q.upMember.run(m);
        return reply({ embeds: [embed(entry, `💰 You got ${amount} ${e.currency || 'coins'}!\nCome back tomorrow for more.`)] });
      }
      case 'balance': { const who = target || member; const m = getMember(entry.bkey, guild.id, who.id); return reply({ embeds: [embed(entry, `💰 ${who.displayName} has ${m.money} ${cfg.modules.economy.currency || 'coins'}`)] }); }
      case 'pay': {
        const amount = parseInt(args.find(a => /^\d+$/.test(a)), 10);
        if (!target || !amount || amount < 1) return reply({ content: `Use ${p}pay @member amount`, ephemeral: true });
        if (target.id === member.id) return reply({ content: 'You can\'t pay yourself.', ephemeral: true });
        const a = getMember(entry.bkey, guild.id, member.id); if (a.money < amount) return reply({ content: 'You don\'t have enough.', ephemeral: true });
        const b = getMember(entry.bkey, guild.id, target.id); a.money -= amount; b.money += amount; q.upMember.run(a); q.upMember.run(b);
        return reply({ content: `💸 You gave ${amount} to ${target.displayName}.` });
      }
      case 'poll': {
        const parts = args.join(' ').split('|').map(s => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
        if (parts.length < 3) return reply({ content: `Use ${p}poll question | option 1 | option 2`, ephemeral: true });
        const nums = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
        const opts = parts.slice(1, 10);
        const msg = await reply({ embeds: [embed(entry, opts.map((o, i) => `${nums[i]} ${o}`).join('\n'), '📊 ' + parts[0])], fetchReply: true });
        if (msg && msg.react) for (let i = 0; i < opts.length; i++) await msg.react(nums[i]).catch(() => {});
        return;
      }
      case '8ball': return reply({ content: '🎱 ' + EIGHTBALL[Math.floor(Math.random() * EIGHTBALL.length)] });
      case 'roll': { const sides = Math.max(2, Math.min(1000, +cfg.modules.dice.sides || 6)); return reply({ content: `🎲 You rolled ${1 + Math.floor(Math.random() * sides)} (1–${sides})` }); }
      case 'coinflip': return reply({ content: Math.random() < 0.5 ? '🪙 Heads!' : '🪙 Tails!' });
      case 'avatar': { const who = target || member; return reply({ embeds: [embed(entry, `🖼 ${who.displayName}`).setImage(who.displayAvatarURL({ size: 512 }))] }); }
      case 'userinfo': { const who = target || member; return reply({ embeds: [embed(entry, `🪪 **${who.user.tag}**\nJoined: <t:${Math.floor(who.joinedTimestamp / 1000)}:R>\nRoles: ${who.roles.cache.filter(r => r.name !== '@everyone').map(r => r.name).slice(0, 15).join(', ') || 'none'}`)] }); }
      case 'ticket': { const r = await openTicket(entry, guild, member); return reply({ content: r.error || `🎫 Your ticket is open: <#${r.channel.id}>`, ephemeral: true }); }
      case 'close': { const r = await closeTicket(entry, ctx.channel, member); if (r.error) return reply({ content: r.error, ephemeral: true }); return; }
      case 'ticketpanel': { if (!can(member, 'ManageGuild')) return reply({ content: 'Only admins can post the ticket panel.', ephemeral: true }); await ctx.channel.send(ticketPanel(entry)).catch(() => {}); return reply({ content: '✅ Ticket panel posted.', ephemeral: true }); }
      case 'suggest': { const text = args.join(' ').trim(); if (!text) return reply({ content: `Use ${p}suggest your idea`, ephemeral: true });
        const ch = findChannel(guild, cfg.modules.suggestions.channel) || ctx.channel; const m = await ch.send({ embeds: [embed(entry, text.slice(0, 1500), `💡 Idea from ${member.displayName}`)] }).catch(() => null);
        if (m) { await m.react('👍').catch(() => {}); await m.react('👎').catch(() => {}); } return reply({ content: `💡 Thanks! Your idea is in <#${ch.id}>.`, ephemeral: true }); }
      case 'serverinfo': return reply({ embeds: [embed(entry, `🏠 **${guild.name}**\nMembers: ${guild.memberCount}\nBoosts: ${guild.premiumSubscriptionCount || 0}\nCreated: <t:${Math.floor(guild.createdTimestamp / 1000)}:D>`)] });
    }
  }


  // ---------- tickets ----------
  async function openTicket(entry, guild, member) {
    const t = mod(entry.cfg, 'tickets'); if (!t) return { error: 'Tickets are off.' };
    const open = q.openTicket.get(entry.bkey, guild.id, member.id);
    if (open && guild.channels.cache.get(open.channel_id)) return { error: `You already have a ticket: <#${open.channel_id}>` };
    const staff = findRole(guild, t.staffRole || 'Staff');
    let cat = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === (t.category || 'Tickets'));
    if (!cat) cat = await guild.channels.create({ name: t.category || 'Tickets', type: ChannelType.GuildCategory, permissionOverwrites: [{ id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] }] }).catch(() => null);
    if (!cat) return { error: 'I need the Manage Channels permission.' };
    const num = (q.ticketCount.get(entry.bkey, guild.id).n || 0) + 1;
    const ow = [{ id: guild.roles.everyone.id, deny: [PermissionsBitField.Flags.ViewChannel] },
      { id: member.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory, PermissionsBitField.Flags.AttachFiles] },
      { id: guild.members.me.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ManageChannels, PermissionsBitField.Flags.ReadMessageHistory] }];
    if (staff) ow.push({ id: staff.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ReadMessageHistory] });
    const ch = await guild.channels.create({ name: `ticket-${String(num).padStart(4, '0')}`, type: ChannelType.GuildText, parent: cat.id, permissionOverwrites: ow, topic: `Ticket for ${member.user.tag}` }).catch(() => null);
    if (!ch) return { error: 'I couldn\'t make the ticket channel. I need the Manage Channels permission.' };
    q.addTicket.run(entry.bkey, guild.id, ch.id, member.id, num, Date.now());
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('bf_ticket_claim').setLabel('Claim').setEmoji('🙋').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('bf_ticket_close').setLabel('Close').setEmoji('🔒').setStyle(ButtonStyle.Danger));
    await ch.send({ content: `<@${member.id}>${staff ? ` <@&${staff.id}>` : ''}`, embeds: [embed(entry, fill(t.message || 'Thanks for opening a ticket! Staff will help you soon.', { member, guild }), `🎫 Ticket #${String(num).padStart(4, '0')}`)], components: [row] }).catch(() => {});
    return { channel: ch };
  }
  async function closeTicket(entry, channel, by) {
    const tk = q.ticketByChannel.get(entry.bkey, channel.id); if (!tk || tk.closed) return { error: 'This isn\'t an open ticket.' };
    const t = mod(entry.cfg, 'tickets') || {}; const staff = findRole(channel.guild, t.staffRole || 'Staff');
    const isStaff = can(by, 'ManageChannels') || (staff && by.roles.cache.has(staff.id));
    if (by.id !== tk.user && !isStaff) return { error: 'Only the person who opened it or staff can close it.' };
    q.closeTicket.run(Date.now(), by.id, tk.id);
    const msgs = await channel.messages.fetch({ limit: 100 }).catch(() => null);
    const lines = msgs ? [...msgs.values()].reverse().map(m => `[${new Date(m.createdTimestamp).toISOString().slice(0, 16).replace('T', ' ')}] ${m.author.tag}: ${m.content || (m.embeds[0] && m.embeds[0].description) || ''}`) : [];
    const log = findChannel(channel.guild, t.logChannel || 'ticket-logs');
    if (log) log.send({ embeds: [embed(entry, `🎫 ${channel.name} closed by ${by.user.tag}\nOpened by <@${tk.user}>${tk.claimed_by ? `\nClaimed by <@${tk.claimed_by}>` : ''}\n${lines.length} messages`)], files: [new AttachmentBuilder(Buffer.from(lines.join('\n') || '(empty)', 'utf8'), { name: `${channel.name}.txt` })] }).catch(() => {});
    await channel.send({ embeds: [embed(entry, '🔒 This ticket is closed and will be deleted in 5 seconds.')] }).catch(() => {});
    setTimeout(() => channel.delete('Ticket closed').catch(() => {}), 5000);
    return { ok: true };
  }
  function ticketPanel(entry) {
    const t = mod(entry.cfg, 'tickets') || {};
    return { embeds: [embed(entry, t.panel || 'Need help? Press the button below to open a private ticket with the staff team.', '🎫 Support tickets')],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('bf_ticket_open').setLabel('Open ticket').setEmoji('🎫').setStyle(ButtonStyle.Primary))] };
  }

  // ---------- all the event handlers for one bot ----------
  function attach(entry) {
    const client = entry.client; const spam = new Map(); const joins = [];
    const modLog = (guild, text) => { const m = mod(entry.cfg, 'moderation'); const ch = m && findChannel(guild, m.logChannel); if (ch) ch.send({ embeds: [embed(entry, text)] }).catch(() => {}); };
    client.on('guildMemberAdd', async member => {
      const c = entry.cfg; const w = mod(c, 'welcome'); const a = mod(c, 'autorole'); const ar = mod(c, 'antiraid');
      if (ar) {
        const now = Date.now(); joins.push(now); while (joins.length && joins[0] < now - 10000) joins.shift();
        const minAge = +ar.minAgeDays || 0;
        if (minAge > 0 && Date.now() - member.user.createdTimestamp < minAge * 86400000) { await member.kick('Account too new (anti-raid)').catch(() => {}); modLog(member.guild, `🚨 Kicked ${member.user.tag}: account is younger than ${minAge} days.`); return; }
        if (joins.length >= (+ar.joinLimit || 10)) { if (!entry.raidUntil || entry.raidUntil < now) modLog(member.guild, `🚨 Raid detected! ${joins.length} joins in 10 seconds. New members are kicked for 10 minutes.`); entry.raidUntil = now + 600000; }
        if (entry.raidUntil > now) { await member.kick('Raid protection').catch(() => {}); return; }
      }
      if (w) { const ch = findChannel(member.guild, w.channel) || member.guild.systemChannel; if (ch) ch.send({ embeds: [embed(entry, fill(w.message, { member, guild: member.guild }))] }).catch(() => {}); }
      if (a) { const role = findRole(member.guild, a.role); if (role) member.roles.add(role).catch(() => {}); }
    });
    client.on('guildMemberRemove', member => {
      const g = mod(entry.cfg, 'goodbye'); if (!g) return;
      const ch = findChannel(member.guild, g.channel) || member.guild.systemChannel; if (ch) ch.send({ content: fill(g.message, { member, guild: member.guild }).replace(`<@${member.id}>`, member.user ? member.user.username : 'Someone').slice(0, 2000) }).catch(() => {});
    });
    client.on('messageReactionAdd', async (reaction, user) => {
      const sb = mod(entry.cfg, 'starboard'); if (!sb || user.bot) return;
      if (reaction.partial) await reaction.fetch().catch(() => {}); if (reaction.emoji.name !== '⭐' || !reaction.message.guild) return;
      if (reaction.count < Math.max(1, +sb.stars || 3) || entry.starred && entry.starred.has(reaction.message.id)) return;
      (entry.starred = entry.starred || new Set()).add(reaction.message.id);
      const ch = findChannel(reaction.message.guild, sb.channel); const m = reaction.message;
      if (ch && ch.id !== m.channel.id) ch.send({ embeds: [embed(entry, `${m.content || '(no text)'}\n\n[Jump to message](${m.url})`, `⭐ ${reaction.count} · ${m.author ? m.author.username : ''}`)] }).catch(() => {});
    });
    client.on('messageCreate', async msg => {
      if (!msg.guild || msg.author.bot) return; const c = entry.cfg; const member = msg.member; if (!member) return;
      const staffish = can(member, 'ManageMessages');
      // anti-spam
      const as = mod(c, 'antispam');
      if (as && !staffish) { const now = Date.now(); const list = (spam.get(msg.author.id) || []).filter(t => t > now - 5000); list.push(now); spam.set(msg.author.id, list);
        if (list.length > Math.max(3, +as.max || 5)) { spam.set(msg.author.id, []); await member.timeout(5 * 60000, 'Spamming').catch(() => {}); msg.channel.send({ content: `🧹 <@${msg.author.id}> was muted for 5 minutes for spamming.` }).catch(() => {}); modLog(msg.guild, `🧹 ${msg.author.tag} was muted for spamming in <#${msg.channel.id}>.`); return; } }
      // anti-link
      const al = mod(c, 'antilink');
      if (al && LINK_RE.test(msg.content) && !staffish) {
        const allow = String(al.allow || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        if (!allow.some(a => msg.content.toLowerCase().includes(a))) { await msg.delete().catch(() => {}); msg.channel.send({ content: `🔗 <@${msg.author.id}>, links aren't allowed here.` }).catch(() => {}); return; }
      }
      // leveling
      const lv = mod(c, 'leveling');
      if (lv) { const m = getMember(entry.bkey, msg.guild.id, msg.author.id); if (Date.now() - m.last_msg > 30000) { const before = levelOf(m.xp); m.xp += Math.max(1, Math.min(100, +lv.xpPerMsg || 15)); m.last_msg = Date.now(); q.upMember.run(m);
        const after = levelOf(m.xp); if (after > before) msg.channel.send({ content: fill(lv.announce || 'GG {user}, you reached level {level}!', { member, guild: msg.guild, level: after }).slice(0, 2000) }).catch(() => {}); } }
      // auto responder
      const ar = mod(c, 'autoresponder');
      if (ar && ar.trigger && msg.content.toLowerCase().includes(String(ar.trigger).toLowerCase())) msg.reply({ content: fill(ar.reply, { member, guild: msg.guild }).slice(0, 2000), allowedMentions: { repliedUser: false } }).catch(() => {});
      // prefix commands
      if (styleOf(entry) === 'slash') return; const prefix = c.prefix || '!'; if (!msg.content.startsWith(prefix)) return;
      const [raw, ...args] = msg.content.slice(prefix.length).trim().split(/\s+/); const name = (raw || '').toLowerCase(); if (!name) return;
      const target = msg.mentions.members && msg.mentions.members.first();
      const cleanArgs = args.filter(a => !/^<@!?\d+>$/.test(a));
      await runCommand(entry, name, { guild: msg.guild, member, channel: msg.channel, args: cleanArgs, target,
        reply: o => msg.reply({ ...o, ephemeral: undefined, fetchReply: undefined, allowedMentions: { repliedUser: false } }).catch(() => null) }).catch(() => {});
    });
    client.on('interactionCreate', async it => {
      if (!it.guild) return;
      if (it.isButton() && it.customId.startsWith('bf_ticket_')) {
        if (it.customId === 'bf_ticket_open') { await it.deferReply({ ephemeral: true }).catch(() => {}); const r = await openTicket(entry, it.guild, it.member); return it.editReply({ content: r.error || `🎫 Your ticket is open: <#${r.channel.id}>` }).catch(() => {}); }
        if (it.customId === 'bf_ticket_close') { const r = await closeTicket(entry, it.channel, it.member); if (r.error) return it.reply({ content: r.error, ephemeral: true }).catch(() => {}); return it.deferUpdate().catch(() => {}); }
        if (it.customId === 'bf_ticket_claim') { const t = mod(entry.cfg, 'tickets') || {}; const staff = findRole(it.guild, t.staffRole || 'Staff');
          if (!(can(it.member, 'ManageChannels') || (staff && it.member.roles.cache.has(staff.id)))) return it.reply({ content: 'Only staff can claim tickets.', ephemeral: true }).catch(() => {});
          const tk = q.ticketByChannel.get(entry.bkey, it.channel.id); if (tk) q.claimTicket.run(it.member.id, tk.id);
          return it.reply({ embeds: [embed(entry, `🙋 <@${it.member.id}> is helping you now.`)] }).catch(() => {}); }
        return;
      }
      if (!it.isChatInputCommand()) return;
      const text = it.options.getString('text') || ''; const target = it.options.getMember('user') || null;
      await runCommand(entry, it.commandName, { guild: it.guild, member: it.member, channel: it.channel, args: text.split(/\s+/).filter(Boolean), target,
        reply: o => (it.replied || it.deferred ? it.followUp(o) : it.reply(o)).catch(() => null) }).catch(() => {});
    });
  }

  // ---------- start / stop ----------
  async function start(row) {
    const bkey = row.bkey; if (running.has(bkey)) return;
    const cfg = cfgOf(row.uid, row.bot_id); if (!cfg) { q.del.run(bkey); return; }
    if (isBanned(row.uid)) return;
    if ([...running.values()].filter(e => e.status !== 'error').length >= MAX_RUNNING) { running.set(bkey, { bkey, uid: row.uid, cfg, status: 'error', error: 'BotForge is full right now. Try again later.' }); return; }
    const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessageReactions], partials: [Partials.GuildMember, Partials.Message, Partials.Reaction, Partials.User] });
    const entry = { bkey, uid: row.uid, botId: row.bot_id, client, cfg, status: 'starting', error: '', tag: '', appId: '', cmdHash: '' };
    running.set(bkey, entry);

    client.once('ready', async () => {
      entry.status = 'online'; entry.tag = client.user.tag; entry.appId = client.application.id;
      const status = isPremium(entry.uid) && entry.cfg.status ? String(entry.cfg.status).slice(0, 100) : 'Built with BotForge';
      client.user.setActivity(status);
      await registerSlash(entry).catch(() => {});
    });
    client.on('error', e => { entry.error = String(e.message || e).slice(0, 200); });

    attach(entry);

    try { await client.login(decrypt(row.token)); }
    catch (e) {
      const m = String(e.message || e);
      entry.status = 'error';
      entry.error = /disallowed intents/i.test(m) ? 'Turn on "Server Members Intent" and "Message Content Intent" for your bot in the Discord Developer Portal, then press Start again.'
        : /invalid token|TokenInvalid|An invalid token/i.test(m) ? 'That token doesn\'t work. Copy a new one from the Discord Developer Portal.' : 'Could not start: ' + m.slice(0, 150);
      client.destroy().catch(() => {});
    }
  }
  async function registerSlash(entry) {
    if (!entry.appId || entry.official) return;
    const style = styleOf(entry);
    if (style === 'prefix') { if (entry.cmdHash) { entry.cmdHash = ''; await new REST({ version: '10' }).setToken(entry.client.token).put(Routes.applicationCommands(entry.appId), { body: [] }); } return; }
    const names = commandList(entry.cfg); const hash = names.join(','); if (hash === entry.cmdHash) return; entry.cmdHash = hash;
    const custom = (entry.cfg.modules.commands && entry.cfg.modules.commands.list) || [];
    const body = names.map(n => ({ name: n, description: (DESCR[n] || (custom.find(c => c.cmd === n) ? 'Custom command' : n)).slice(0, 100),
      options: [{ type: 6, name: 'user', description: 'A member', required: false }, { type: 3, name: 'text', description: 'Extra text', required: false }] }));
    const rest = new REST({ version: '10' }).setToken(entry.client.token);
    await rest.put(Routes.applicationCommands(entry.appId), { body });
  }
  function stop(bkey) { const e = running.get(bkey); if (e && e.client) e.client.destroy().catch(() => {}); running.delete(bkey); }

  // Re-read settings every 20 seconds, so changes in the builder reach the bot.
  async function sync() {
    const rows = q.enabled.all(); const want = new Set(rows.map(r => r.bkey));
    for (const bkey of [...running.keys()]) if (!want.has(bkey)) stop(bkey);
    for (const row of rows) {
      const e = running.get(row.bkey);
      if (!e) { await start(row); continue; }
      if (isBanned(row.uid)) { stop(row.bkey); continue; }
      const cfg = cfgOf(row.uid, row.bot_id); if (!cfg) { stop(row.bkey); q.del.run(row.bkey); continue; }
      e.cfg = cfg; if (e.status === 'online') registerSlash(e).catch(() => {});
    }
  }
  if (hosting) { const timer = setInterval(() => sync().catch(() => {}), 20000); timer.unref(); setTimeout(() => sync().catch(() => {}), 1000); }

  return {
    setToken(uid, botId, token) { const bkey = bkeyOf(uid, botId); stop(bkey); q.setToken.run(bkey, uid, botId, encrypt(token), Date.now()); return sync(); },
    startBot(uid, botId) { const bkey = bkeyOf(uid, botId); if (!q.get.get(bkey)) return false; stop(bkey); q.enable.run(1, Date.now(), bkey); sync(); return true; },
    stopBot(uid, botId) { const bkey = bkeyOf(uid, botId); q.enable.run(0, Date.now(), bkey); stop(bkey); },
    removeBot(uid, botId) { const bkey = bkeyOf(uid, botId); stop(bkey); q.del.run(bkey); q.delMembers.run(bkey); },
    removeUser(uid) { for (const bkey of [...running.keys()]) if (bkey.startsWith(uid + '/')) stop(bkey); q.delUser.run(uid); },
    status(uid, botId) {
      const bkey = bkeyOf(uid, botId); const row = q.get.get(bkey); const e = running.get(bkey);
      const invite = e && e.appId ? `https://discord.com/oauth2/authorize?client_id=${e.appId}&scope=bot%20applications.commands&permissions=1101927672902` : '';
      return { hasToken: !!row, enabled: !!(row && row.enabled), status: e ? e.status : (row && row.enabled ? 'starting' : 'off'), error: e ? e.error : '', tag: e ? e.tag : '', invite, servers: e && e.client && e.status === 'online' ? e.client.guilds.cache.size : 0 };
    },
    attach, ticketPanel, commandList, DESCR, tickets: bkey => q.listTickets.all(bkey),
    _runCommand: runCommand, _commandList: commandList,
  };
}
module.exports = { createRunner, makeCrypto };
