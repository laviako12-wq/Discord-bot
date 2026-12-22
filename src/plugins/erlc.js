// ER:LC integration: connect a private server with its API key, live status, players, logs,
// in-game commands, and sessions (SSU / SSD / vote). Uses the official PRC API (https://apidocs.erlc.gg).
const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const API = 'https://api.erlc.gg';
const cfg = id => (store.guild(id).erlc ||= {
  key: null, statusChannelId: null, statusMessageId: null, sessionsChannelId: null, logsChannelId: null,
  commandRoleId: null, sessionRoleId: null, votesNeeded: 5, last: {}, vote: null, session: null,
});

// ---------- API ----------
const blockedUntil = new Map(); // guildId -> time we can call again after a 429
async function api(guildId, path, { method = 'GET', body } = {}) {
  const c = cfg(guildId);
  if (!c.key) throw new Error('This server is not connected to ER:LC. Use `/erlc` → **Connect**.');
  const wait = (blockedUntil.get(guildId) || 0) - Date.now();
  if (wait > 0) throw new Error(`ER:LC asked us to slow down. Try again in ${Math.ceil(wait / 1000)}s.`);
  const res = await fetch(API + path, {
    method,
    headers: { 'server-key': c.key, 'Content-Type': 'application/json', 'User-Agent': 'discord-bot' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 429) {
    const s = Number(res.headers.get('retry-after')) || 10;
    blockedUntil.set(guildId, Date.now() + s * 1000);
    throw new Error(`ER:LC rate limit. Try again in ${s}s.`);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 403) throw new Error('ER:LC rejected the server key. Make a new one in the game (Settings → ER:LC API) and run `/erlc` → **Connect** again.');
  if (res.status === 422) throw new Error('The private server is offline (no players in it).');
  if (!res.ok) throw new Error(data.message || `ER:LC error ${res.status}`);
  return data;
}

const ALL = 'Players=true&Staff=true&JoinLogs=true&Queue=true&KillLogs=true&CommandLogs=true&ModCalls=true';
const serverInfo = (guildId, extra = '') => api(guildId, `/v2/server${extra ? `?${extra}` : ''}`);
const runCommand = (guildId, command) => api(guildId, '/v2/server/command', { method: 'POST', body: { command } });

const name = p => String(p || 'Unknown').split(':')[0];
const rid = p => String(p || '').split(':')[1];
const profile = p => rid(p) ? `[${name(p)}](https://www.roblox.com/users/${rid(p)}/profile)` : name(p);
const ts = t => `<t:${Math.floor(t)}:R>`;

function statusEmbed(s, guild) {
  const staffCount = s.Staff ? Object.keys(s.Staff.Admins || {}).length + Object.keys(s.Staff.Mods || {}).length + Object.keys(s.Staff.Helpers || {}).length : null;
  const inGameStaff = (s.Players || []).filter(p => p.Permission && p.Permission !== 'Normal').length;
  const teams = {};
  for (const p of s.Players || []) teams[p.Team] = (teams[p.Team] || 0) + 1;
  const e = new EmbedBuilder().setColor(s.CurrentPlayers ? 0x2ecc71 : 0xe74c3c)
    .setTitle(`🚓 ${s.Name}`)
    .addFields(
      { name: '👥 Players', value: `**${s.CurrentPlayers}/${s.MaxPlayers}**`, inline: true },
      { name: '⏳ Queue', value: `${(s.Queue || []).length}`, inline: true },
      { name: '🛡️ Staff in game', value: `${inGameStaff}${staffCount != null ? ` (of ${staffCount})` : ''}`, inline: true },
      { name: '🔑 Join code', value: `\`${s.JoinKey}\``, inline: true },
      { name: '⚖️ Team balance', value: s.TeamBalance ? 'On' : 'Off', inline: true },
      { name: '✅ Verification', value: String(s.AccVerifiedReq || 'Disabled'), inline: true },
    )
    .setFooter({ text: `${guild?.name || ''} · updates every minute` }).setTimestamp();
  if (Object.keys(teams).length) e.addFields({ name: '🚔 Teams', value: Object.entries(teams).map(([t, n]) => `${t}: **${n}**`).join(' · ') });
  return e;
}

// ---------- Commands ----------
const commands = [
  new SlashCommandBuilder().setName('erlc').setDescription('ER:LC private server')
    .addSubcommand(s => s.setName('connect').setDescription('Connect your ER:LC server with its API key (admins)')
      .addStringOption(o => o.setName('key').setDescription('Server key from ER:LC: Settings → ER:LC API').setRequired(true).setMaxLength(200)))
    .addSubcommand(s => s.setName('disconnect').setDescription('Remove the server key (admins)'))
    .addSubcommand(s => s.setName('setup').setDescription('Channels and roles for ER:LC (admins)')
      .addChannelOption(o => o.setName('status_channel').setDescription('Live server status message').addChannelTypes(ChannelType.GuildText))
      .addChannelOption(o => o.setName('logs_channel').setDescription('Joins, kills, commands and mod calls').addChannelTypes(ChannelType.GuildText))
      .addChannelOption(o => o.setName('sessions_channel').setDescription('SSU / SSD / vote messages').addChannelTypes(ChannelType.GuildText))
      .addRoleOption(o => o.setName('command_role').setDescription('Role that can run in-game commands'))
      .addRoleOption(o => o.setName('session_role').setDescription('Role pinged for sessions'))
      .addIntegerOption(o => o.setName('votes').setDescription('Votes needed to start a session (default 5)').setMinValue(1).setMaxValue(50))
      .addBooleanOption(o => o.setName('ping_modcalls').setDescription('Ping the command role when someone calls a mod in game (default yes)')))
    .addSubcommand(s => s.setName('status').setDescription('Server status'))
    .addSubcommand(s => s.setName('players').setDescription('Players in the server'))
    .addSubcommand(s => s.setName('staff').setDescription('Staff in the game right now'))
    .addSubcommand(s => s.setName('logs').setDescription('Recent logs')
      .addStringOption(o => o.setName('type').setDescription('Which logs').setRequired(true).addChoices(
        { name: 'Joins / leaves', value: 'JoinLogs' }, { name: 'Kills', value: 'KillLogs' },
        { name: 'Commands', value: 'CommandLogs' }, { name: 'Mod calls', value: 'ModCalls' })))
    .addSubcommand(s => s.setName('vehicles').setDescription('Spawned vehicles'))
    .addSubcommand(s => s.setName('kick').setDescription('Kick a player from the game')
      .addStringOption(o => o.setName('player').setDescription('Roblox username').setRequired(true).setMaxLength(50))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(200)))
    .addSubcommand(s => s.setName('ban').setDescription('Ban a player from the server')
      .addStringOption(o => o.setName('player').setDescription('Roblox username').setRequired(true).setMaxLength(50))
      .addStringOption(o => o.setName('reason').setDescription('Reason').setMaxLength(200)))
    .addSubcommand(s => s.setName('pm').setDescription('Private message a player in game')
      .addStringOption(o => o.setName('player').setDescription('Roblox username').setRequired(true).setMaxLength(50))
      .addStringOption(o => o.setName('message').setDescription('Message').setRequired(true).setMaxLength(200)))
    .addSubcommand(s => s.setName('announce').setDescription('Announcement to everyone in game')
      .addStringOption(o => o.setName('message').setDescription('Message').setRequired(true).setMaxLength(200))
      .addBooleanOption(o => o.setName('big').setDescription('Big message on screen (:m) instead of hint (:h)')))
    .addSubcommand(s => s.setName('command').setDescription('Run an in-game command, e.g. :h Hello')
      .addStringOption(o => o.setName('command').setDescription('The command, e.g. :h Server restart in 5 minutes').setRequired(true).setMaxLength(300))),
  new SlashCommandBuilder().setName('session').setDescription('ER:LC sessions')
    .addSubcommand(s => s.setName('start').setDescription('Server start up (SSU)'))
    .addSubcommand(s => s.setName('shutdown').setDescription('Server shut down (SSD)'))
    .addSubcommand(s => s.setName('vote').setDescription('Start a session vote'))
    .addSubcommand(s => s.setName('boost').setDescription('Low players: ask people to join')),
].map(c => c.toJSON());

const isAdmin = i => i.memberPermissions.has(P.ManageGuild);
const canCommand = i => isAdmin(i) || (cfg(i.guildId).commandRoleId && i.member.roles.cache.has(cfg(i.guildId).commandRoleId));

async function sendLog(guild, embed) {
  const c = cfg(guild.id);
  const ch = c.logsChannelId && guild.channels.cache.get(c.logsChannelId);
  if (ch) await ch.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => {});
}

async function sessionsChannel(interaction) {
  const c = cfg(interaction.guildId);
  return (c.sessionsChannelId && interaction.guild.channels.cache.get(c.sessionsChannelId)) || interaction.channel;
}

async function startSession(guild, channel, by, voters = []) {
  const c = cfg(guild.id);
  let s = null;
  try { s = await serverInfo(guild.id); } catch { /* server may be empty, that's fine */ }
  c.session = { active: true, startedAt: Date.now(), by };
  c.vote = null; store.save();
  const e = new EmbedBuilder().setColor(0x2ecc71).setTitle('🟢 Server Start Up!')
    .setDescription(`The server is **open**! Come join and roleplay.\n\n${s ? `🔑 **Join code:** \`${s.JoinKey}\`\n👥 **Players:** ${s.CurrentPlayers}/${s.MaxPlayers}\n` : ''}🚓 Remember to follow the rules.`)
    .setFooter({ text: `Started by ${by}` }).setTimestamp();
  const ping = [c.sessionRoleId ? `<@&${c.sessionRoleId}>` : '', voters.map(v => `<@${v}>`).join(' ')].join(' ').trim();
  await channel.send({ content: ping || undefined, embeds: [e], allowedMentions: { roles: c.sessionRoleId ? [c.sessionRoleId] : [], users: voters } });
  if (c.key) runCommand(guild.id, ':m Server start up! Welcome everyone, enjoy the roleplay.').catch(() => {});
}

async function handleCommand(interaction) {
  const c = cfg(interaction.guildId);
  const guild = interaction.guild;
  const sub = interaction.options.getSubcommand();

  if (interaction.commandName === 'session') {
    if (!canCommand(interaction)) return interaction.reply({ flags: E, content: 'Only staff can manage sessions.' });
    const ch = await sessionsChannel(interaction);
    if (sub === 'start') { await interaction.deferReply({ flags: E }); await startSession(guild, ch, interaction.user.username); return interaction.editReply(`🟢 Session started in ${ch}.`); }
    if (sub === 'shutdown') {
      c.session = null; store.save();
      await ch.send({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setTitle('🔴 Server Shut Down').setDescription('The server is now **closed**. Thanks to everyone who joined! Watch this channel for the next session.').setTimestamp()] });
      if (c.key) runCommand(guild.id, ':m The server is shutting down. Thanks for playing!').catch(() => {});
      return interaction.reply({ flags: E, content: `🔴 Session ended in ${ch}.` });
    }
    if (sub === 'boost') {
      let s = null; try { s = await serverInfo(guild.id); } catch { /* offline */ }
      await ch.send({ content: c.sessionRoleId ? `<@&${c.sessionRoleId}>` : undefined, allowedMentions: { roles: c.sessionRoleId ? [c.sessionRoleId] : [] },
        embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('📢 Server Boost').setDescription(`We need more players! Join now${s ? ` · **${s.CurrentPlayers}/${s.MaxPlayers}** · code \`${s.JoinKey}\`` : ''}.`)] });
      return interaction.reply({ flags: E, content: '📢 Boost sent.' });
    }
    // vote
    const msg = await ch.send({
      content: c.sessionRoleId ? `<@&${c.sessionRoleId}>` : undefined, allowedMentions: { roles: c.sessionRoleId ? [c.sessionRoleId] : [] },
      embeds: [voteEmbed(c, [])],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('erlc:vote').setLabel('Vote (0)').setEmoji('✅').setStyle(ButtonStyle.Success))],
    });
    c.vote = { messageId: msg.id, channelId: ch.id, users: [], by: interaction.user.username }; store.save();
    return interaction.reply({ flags: E, content: `🗳️ Vote started in ${ch}.` });
  }

  if (['connect', 'disconnect', 'setup'].includes(sub) && !isAdmin(interaction)) return interaction.reply({ flags: E, content: 'You need Manage Server for that.' });

  if (sub === 'connect') {
    await interaction.deferReply({ flags: E });
    const old = c.key;
    c.key = interaction.options.getString('key').trim();
    try {
      const s = await serverInfo(guild.id);
      c.last = { JoinLogs: Date.now() / 1000, KillLogs: Date.now() / 1000, CommandLogs: Date.now() / 1000, ModCalls: Date.now() / 1000 };
      store.save();
      return interaction.editReply({ content: '✅ Connected! The key is saved privately and never shown again. Next: `/erlc` → **Setup** to choose channels.', embeds: [statusEmbed(s, guild)] });
    } catch (e) {
      c.key = old; store.save();
      return interaction.editReply(`❌ Could not connect: ${e.message}`);
    }
  }
  if (sub === 'disconnect') { c.key = null; store.save(); return interaction.reply({ flags: E, content: '🔌 Disconnected. The key was deleted.' }); }
  if (sub === 'setup') {
    const o = interaction.options;
    if (o.getChannel('logs_channel')) c.logsChannelId = o.getChannel('logs_channel').id;
    if (o.getChannel('sessions_channel')) c.sessionsChannelId = o.getChannel('sessions_channel').id;
    if (o.getRole('command_role')) c.commandRoleId = o.getRole('command_role').id;
    if (o.getRole('session_role')) c.sessionRoleId = o.getRole('session_role').id;
    if (o.getInteger('votes')) c.votesNeeded = o.getInteger('votes');
    if (o.getBoolean('ping_modcalls') !== null) c.pingModCalls = o.getBoolean('ping_modcalls');
    if (o.getChannel('status_channel')) { c.statusChannelId = o.getChannel('status_channel').id; c.statusMessageId = null; }
    store.save();
    if (c.statusChannelId && c.key) await updateStatus(guild).catch(() => {});
    return interaction.reply({ flags: E, content: [
      `📊 Status: ${c.statusChannelId ? `<#${c.statusChannelId}>` : 'not set'}`, `📋 Logs: ${c.logsChannelId ? `<#${c.logsChannelId}>` : 'not set'}`,
      `📅 Sessions: ${c.sessionsChannelId ? `<#${c.sessionsChannelId}>` : 'not set'}`, `🎮 Command role: ${c.commandRoleId ? `<@&${c.commandRoleId}>` : 'admins only'}`,
      `🔔 Session ping: ${c.sessionRoleId ? `<@&${c.sessionRoleId}>` : 'none'}`, `🗳️ Votes needed: ${c.votesNeeded}`, `🚨 Ping on mod calls: ${c.pingModCalls === false ? 'off' : 'on'}`,
      c.key ? '🔗 Connected to ER:LC' : '⚠️ Not connected yet: `/erlc` → **Connect**'].join('\n') });
  }

  await interaction.deferReply({ flags: ['command', 'kick', 'ban', 'pm', 'announce'].includes(sub) ? E : undefined });
  try {
    if (sub === 'status') return interaction.editReply({ embeds: [statusEmbed(await serverInfo(guild.id, 'Players=true&Queue=true&Staff=true'), guild)] });
    if (sub === 'players') {
      const s = await serverInfo(guild.id, 'Players=true');
      const byTeam = {};
      for (const p of s.Players || []) (byTeam[p.Team] ||= []).push(`${profile(p.Player)}${p.Callsign ? ` \`${p.Callsign}\`` : ''}${p.Permission && p.Permission !== 'Normal' ? ' 🛡️' : ''}`);
      const e = new EmbedBuilder().setColor(0x3498db).setTitle(`👥 Players ${s.CurrentPlayers}/${s.MaxPlayers}`);
      if (!s.Players?.length) e.setDescription('Nobody is in the server.');
      for (const [t, list] of Object.entries(byTeam)) e.addFields({ name: `${t} (${list.length})`, value: list.join(', ').slice(0, 1024) });
      return interaction.editReply({ embeds: [e] });
    }
    if (sub === 'staff') {
      const s = await serverInfo(guild.id, 'Players=true');
      const staff = (s.Players || []).filter(p => p.Permission && p.Permission !== 'Normal');
      return interaction.editReply({ embeds: [new EmbedBuilder().setColor(0x9b59b6).setTitle(`🛡️ Staff in game (${staff.length})`)
        .setDescription(staff.map(p => `${profile(p.Player)} · ${p.Permission.replace('Server', '')} · ${p.Team}`).join('\n') || 'No staff in game right now.')] });
    }
    if (sub === 'logs') {
      const type = interaction.options.getString('type');
      const s = await serverInfo(guild.id, `${type}=true`);
      const list = (s[type] || []).sort((a, b) => b.Timestamp - a.Timestamp).slice(0, 15);
      return interaction.editReply({ embeds: [new EmbedBuilder().setColor(0x95a5a6).setTitle(`📋 ${{ JoinLogs: 'Join logs', KillLogs: 'Kill logs', CommandLogs: 'Command logs', ModCalls: 'Mod calls' }[type]}`)
        .setDescription(list.map(x => logLine(type, x)).join('\n').slice(0, 4000) || 'Nothing yet.')] });
    }
    if (sub === 'vehicles') {
      const s = await serverInfo(guild.id, 'Vehicles=true');
      const v = s.Vehicles || [];
      return interaction.editReply({ embeds: [new EmbedBuilder().setColor(0x34495e).setTitle(`🚗 Vehicles (${v.length})`)
        .setDescription(v.slice(0, 40).map(x => `**${x.Name}** · ${name(x.Owner)}${x.Plate ? ` · \`${x.Plate}\`` : ''}${x.ColorName ? ` · ${x.ColorName}` : ''}`).join('\n') || 'No vehicles spawned.')] });
    }
    if (['kick', 'ban', 'pm', 'announce', 'command'].includes(sub)) {
      if (!canCommand(interaction)) return interaction.editReply('You need the command role for that.');
      const o = interaction.options;
      const clean = t => String(t || '').replace(/[\r\n]+/g, ' ').trim();
      const player = clean(o.getString('player')).replace(/\s+/g, '');
      const cmd = {
        kick: () => `:kick ${player}${o.getString('reason') ? ` ${clean(o.getString('reason'))}` : ''}`,
        ban: () => `:ban ${player}${o.getString('reason') ? ` ${clean(o.getString('reason'))}` : ''}`,
        pm: () => `:pm ${player} ${clean(o.getString('message'))}`,
        announce: () => `${o.getBoolean('big') ? ':m' : ':h'} ${clean(o.getString('message'))}`,
        command: () => clean(o.getString('command')),
      }[sub]();
      if (!cmd.startsWith(':')) return interaction.editReply('Commands start with `:`, for example `:h Hello everyone`.');
      await runCommand(guild.id, cmd);
      await sendLog(guild, new EmbedBuilder().setColor(0xe67e22).setTitle('🎮 Command from Discord').setDescription(`\`${cmd}\``).setFooter({ text: interaction.user.username }).setTimestamp());
      return interaction.editReply(`✅ Ran \`${cmd}\` in the server.`);
    }
  } catch (e) {
    return interaction.editReply(`❌ ${e.message}`);
  }
}

function logLine(type, x) {
  if (type === 'JoinLogs') return `${x.Join ? '📥' : '📤'} ${profile(x.Player)} ${x.Join ? 'joined' : 'left'} ${ts(x.Timestamp)}`;
  if (type === 'KillLogs') return `💀 ${profile(x.Killer)} killed ${profile(x.Killed)} ${ts(x.Timestamp)}`;
  if (type === 'CommandLogs') return `🎮 ${profile(x.Player)} · \`${String(x.Command).slice(0, 150)}\` ${ts(x.Timestamp)}`;
  if (type === 'ModCalls') return `🚨 ${profile(x.Caller)} called a mod${x.Moderator ? ` · answered by ${profile(x.Moderator)}` : ' · **not answered**'} ${ts(x.Timestamp)}`;
  return '';
}

function voteEmbed(c, users) {
  return new EmbedBuilder().setColor(0x5865f2).setTitle('🗳️ Session Vote')
    .setDescription(`Want a session? Press **Vote**!\nWhen **${c.votesNeeded}** people vote, the server starts and voters get pinged.\n\n**Votes: ${users.length}/${c.votesNeeded}**`);
}

async function handleButton(interaction) {
  const c = cfg(interaction.guildId);
  if (interaction.customId !== 'erlc:vote') return;
  if (!c.vote || c.vote.messageId !== interaction.message.id) return interaction.reply({ flags: E, content: 'This vote is over.' });
  const u = c.vote.users;
  const i = u.indexOf(interaction.user.id);
  if (i >= 0) u.splice(i, 1); else u.push(interaction.user.id);
  store.save();
  if (u.length >= c.votesNeeded) {
    const voters = [...u];
    await interaction.update({ embeds: [voteEmbed(c, voters).setColor(0x2ecc71).setTitle('🗳️ Vote passed!')], components: [] });
    return startSession(interaction.guild, interaction.channel, `vote (${voters.length})`, voters);
  }
  return interaction.update({ embeds: [voteEmbed(c, u)], components: [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('erlc:vote').setLabel(`Vote (${u.length})`).setEmoji('✅').setStyle(ButtonStyle.Success))] });
}

// ---------- Live status + log feed (one API call per server per minute) ----------
async function updateStatus(guild, s) {
  const c = cfg(guild.id);
  const ch = c.statusChannelId && guild.channels.cache.get(c.statusChannelId);
  if (!ch) return;
  s ||= await serverInfo(guild.id, 'Players=true&Queue=true&Staff=true');
  const payload = { embeds: [statusEmbed(s, guild)] };
  const msg = c.statusMessageId && await ch.messages.fetch(c.statusMessageId).catch(() => null);
  if (msg) return msg.edit(payload).catch(() => {});
  const sent = await ch.send(payload).catch(() => null);
  if (sent) { c.statusMessageId = sent.id; store.save(); }
}

async function tick(guild) {
  const c = store.db.guilds[guild.id]?.erlc;
  if (!c?.key || (!c.statusChannelId && !c.logsChannelId)) return;
  const s = await serverInfo(guild.id, ALL);
  if (c.statusChannelId) await updateStatus(guild, s);
  if (!c.logsChannelId) return;
  const colors = { JoinLogs: 0x2ecc71, KillLogs: 0xe74c3c, CommandLogs: 0xe67e22, ModCalls: 0xf1c40f };
  for (const type of ['JoinLogs', 'KillLogs', 'CommandLogs', 'ModCalls']) {
    const since = c.last[type] || 0;
    const fresh = (s[type] || []).filter(x => x.Timestamp > since).sort((a, b) => a.Timestamp - b.Timestamp);
    if (!fresh.length) continue;
    c.last[type] = fresh[fresh.length - 1].Timestamp;
    // Someone needs a mod in game and nobody answered yet: ping the staff
    const open = type === 'ModCalls' ? fresh.filter(x => !x.Moderator) : [];
    if (open.length && c.pingModCalls !== false && c.commandRoleId) {
      const ch = guild.channels.cache.get(c.logsChannelId);
      await ch?.send({ content: `<@&${c.commandRoleId}> 🚨 **${open.length}** mod call${open.length > 1 ? 's' : ''} in game: ${open.map(x => name(x.Caller)).join(', ')}`,
        allowedMentions: { roles: [c.commandRoleId] } }).catch(() => {});
    }
    for (let i = 0; i < fresh.length; i += 15) {
      const e = new EmbedBuilder().setColor(colors[type]).setDescription(fresh.slice(i, i + 15).map(x => logLine(type, x)).join('\n').slice(0, 4000));
      await sendLog(guild, e);
    }
  }
  store.save();
}

function start(client, enabled) {
  setInterval(async () => {
    for (const g of client.guilds.cache.values()) {
      if (!enabled(g)) continue;
      await tick(g).catch(e => { if (!/offline/.test(e.message)) console.error(`erlc tick ${g.name}:`, e.message); });
    }
  }, 60000);
}

module.exports = {
  key: 'erlc',
  system: { name: 'ER:LC Integration', emoji: '🚓', price: 8, desc: 'Connect your ER:LC server with its API key: live status, players, staff, logs feed, mod calls, in-game commands, SSU/SSD and session votes.', commands: ['erlc', 'session'], buttons: ['erlc'] },
  commands, handleCommand, handleButton, start, updateStatus, cfg, tick, statusEmbed,
};
