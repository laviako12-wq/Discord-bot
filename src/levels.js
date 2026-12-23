// Levels: XP for chatting (once a minute), level up message, rank, leaderboard, reward roles.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('./storage');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder().setName('rank').setDescription('Show your level')
    .addUserOption(o => o.setName('user').setDescription('Another user')),
  new SlashCommandBuilder().setName('levels').setDescription('Top 10 members by level'),
  new SlashCommandBuilder().setName('levelrole').setDescription('Level settings').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('add').setDescription('Give a role when someone reaches a level')
      .addIntegerOption(o => o.setName('level').setDescription('Level').setRequired(true).setMinValue(1).setMaxValue(500))
      .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a level reward')
      .addIntegerOption(o => o.setName('level').setDescription('Level').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('All level rewards'))
    .addSubcommand(s => s.setName('channel').setDescription('Where level up messages go (empty = same channel)')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText))),
].map(c => c.toJSON());

const need = lvl => 5 * lvl * lvl + 50 * lvl + 100; // XP needed to go from lvl to lvl+1

function data(guildId) {
  const g = store.guild(guildId);
  if (!g.levels) g.levels = { users: {}, roles: {}, channelId: null };
  return g.levels;
}
function user(guildId, userId) {
  const d = data(guildId);
  if (!d.users[userId]) d.users[userId] = { xp: 0, level: 0, total: 0, last: 0 };
  return d.users[userId];
}

async function onMessage(msg) {
  if (!msg.guild || msg.author.bot) return;
  const u = user(msg.guild.id, msg.author.id);
  if (Date.now() - u.last < 60000) return;
  u.last = Date.now();
  const gain = (15 + Math.floor(Math.random() * 11)) * (require('./plus').xpBoosted(msg.guild.id) ? 2 : 1);
  u.xp += gain;
  u.total += gain;
  let leveled = false;
  while (u.xp >= need(u.level)) { u.xp -= need(u.level); u.level++; leveled = true; }
  store.save();
  if (!leveled) return;
  const d = data(msg.guild.id);
  const roleId = d.roles[u.level];
  if (roleId) await msg.member.roles.add(roleId, `Reached level ${u.level}`).catch(() => {});
  if (d.silent) return;
  const ch = (d.channelId && msg.guild.channels.cache.get(d.channelId)) || msg.channel;
  await ch.send(`🎉 ${msg.author} reached **level ${u.level}**!${roleId ? ` You got <@&${roleId}>!` : ''}`).catch(() => {});
}

function progressBar(xp, max) {
  const n = Math.round((xp / max) * 12);
  return '🟩'.repeat(n) + '⬜'.repeat(12 - n);
}

async function handleCommand(interaction) {
  const gid = interaction.guildId;
  if (interaction.commandName === 'rank') {
    const t = interaction.options.getUser('user') || interaction.user;
    const u = user(gid, t.id);
    const sorted = Object.entries(data(gid).users).sort((a, b) => b[1].total - a[1].total);
    const pos = sorted.findIndex(([id]) => id === t.id) + 1;
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setAuthor({ name: t.tag, iconURL: t.displayAvatarURL() })
      .setDescription(`**Level ${u.level}** · Rank #${pos || '-'}\n${progressBar(u.xp, need(u.level))}\n${u.xp} / ${need(u.level)} XP${(b => (b.length ? `\n\n🏅 ${b.join(' · ')}` : ''))(require('./plus').badgesOf(t.id))}${require('./plus').xpBoosted(gid) ? '\n⚡ 2x XP is on in this server!' : ''}`)] });
  }
  if (interaction.commandName === 'levels') {
    const top = Object.entries(data(gid).users).sort((a, b) => b[1].total - a[1].total).slice(0, 10);
    const medals = ['🥇', '🥈', '🥉'];
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('📈 Level Leaderboard')
      .setDescription(top.length ? top.map(([id, u], i) => `${medals[i] || `**${i + 1}.**`} <@${id}> · Level ${u.level} (${u.total} XP)`).join('\n') : 'Nobody has XP yet. Start chatting!')] });
  }
  const sub = interaction.options.getSubcommand();
  const d = data(gid);
  if (sub === 'add') { d.roles[interaction.options.getInteger('level')] = interaction.options.getRole('role').id; store.save(); return interaction.reply({ flags: E, content: '✅ Saved.' }); }
  if (sub === 'remove') { delete d.roles[interaction.options.getInteger('level')]; store.save(); return interaction.reply({ flags: E, content: '🗑️ Removed.' }); }
  if (sub === 'channel') { d.channelId = interaction.options.getChannel('channel')?.id || null; store.save(); return interaction.reply({ flags: E, content: '✅ Saved.' }); }
  if (sub === 'list') {
    const list = Object.entries(d.roles).sort((a, b) => a[0] - b[0]);
    return interaction.reply({ flags: E, content: list.length ? list.map(([l, r]) => `Level **${l}** → <@&${r}>`).join('\n') : 'No level rewards yet.' });
  }
}

module.exports = { commands, handleCommand, onMessage, data };
