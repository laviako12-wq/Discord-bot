// Moderation: warn, timeout, kick, ban, purge, slowmode, lock. Every action goes to the log channel.
const { SlashCommandBuilder, PermissionFlagsBits: P, EmbedBuilder, MessageFlags, ChannelType } = require('discord.js');
const store = require('./storage');
const { sendLog, ok, err } = require('./util');

const E = MessageFlags.Ephemeral;
const reasonOpt = o => o.setName('reason').setDescription('Reason').setMaxLength(400);
const userOpt = o => o.setName('user').setDescription('User').setRequired(true);

const commands = [
  new SlashCommandBuilder().setName('warn').setDescription('Warn a user').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt).addStringOption(o => reasonOpt(o).setRequired(true)),
  new SlashCommandBuilder().setName('warnings').setDescription('Show a user\'s warnings').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt),
  new SlashCommandBuilder().setName('clearwarns').setDescription('Clear all of a user\'s warnings').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt),
  new SlashCommandBuilder().setName('timeout').setDescription('Timeout a user').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt)
    .addStringOption(o => o.setName('duration').setDescription('Duration, e.g. 10m, 1h, 1d (max 28d)').setRequired(true))
    .addStringOption(reasonOpt),
  new SlashCommandBuilder().setName('untimeout').setDescription('Remove a timeout').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt),
  new SlashCommandBuilder().setName('kick').setDescription('Kick a user').setDefaultMemberPermissions(P.KickMembers)
    .addUserOption(userOpt).addStringOption(reasonOpt),
  new SlashCommandBuilder().setName('ban').setDescription('Ban a user').setDefaultMemberPermissions(P.BanMembers)
    .addUserOption(userOpt).addStringOption(reasonOpt)
    .addIntegerOption(o => o.setName('delete_days').setDescription('Delete their messages from the last X days (0-7)').setMinValue(0).setMaxValue(7)),
  new SlashCommandBuilder().setName('unban').setDescription('Unban a user').setDefaultMemberPermissions(P.BanMembers)
    .addStringOption(o => o.setName('user_id').setDescription('User ID').setRequired(true)),
  new SlashCommandBuilder().setName('clear').setDescription('Delete messages in this channel').setDefaultMemberPermissions(P.ManageMessages)
    .addIntegerOption(o => o.setName('amount').setDescription('How many messages (1-100)').setMinValue(1).setMaxValue(100).setRequired(true))
    .addUserOption(o => o.setName('user').setDescription('Only messages from this user')),
  new SlashCommandBuilder().setName('slowmode').setDescription('Set slowmode').setDefaultMemberPermissions(P.ManageChannels)
    .addIntegerOption(o => o.setName('seconds').setDescription('Seconds between messages (0 = off)').setMinValue(0).setMaxValue(21600).setRequired(true)),
  new SlashCommandBuilder().setName('lock').setDescription('Lock the channel: only staff can talk').setDefaultMemberPermissions(P.ManageChannels),
  new SlashCommandBuilder().setName('unlock').setDescription('Unlock the channel').setDefaultMemberPermissions(P.ManageChannels),
].map(c => c.toJSON());

function parseDuration(str) {
  const re = /(\d+)\s*(d|h|m|s)/gi;
  const mult = { d: 864e5, h: 36e5, m: 6e4, s: 1e3 };
  let total = 0, m;
  while ((m = re.exec(str || ''))) total += Number(m[1]) * mult[m[2].toLowerCase()];
  return total || null;
}

function warnsOf(guildId, userId) {
  const g = store.guild(guildId);
  if (!g.warnings) g.warnings = {};
  if (!g.warnings[userId]) g.warnings[userId] = [];
  return g.warnings[userId];
}

// Can the moderator (and the bot) act on this member?
function canActOn(interaction, target) {
  if (!target) return null;
  if (target.id === interaction.user.id) return 'You cannot do this to yourself.';
  if (target.id === interaction.guild.ownerId) return 'You cannot do this to the server owner.';
  if (interaction.user.id !== interaction.guild.ownerId && target.roles.highest.position >= interaction.member.roles.highest.position) {
    return 'Their highest role is higher than or equal to yours.';
  }
  if (target.roles.highest.position >= interaction.guild.members.me.roles.highest.position) {
    return 'Their role is higher than the bot\'s role. Drag the bot role higher.';
  }
  return null;
}

function logEmbed(action, color, interaction, user, reason, extra) {
  const e = new EmbedBuilder().setColor(color).setTitle(action)
    .addFields(
      { name: 'User', value: `${user} (${user.id})`, inline: true },
      { name: 'By', value: `${interaction.user}`, inline: true },
    ).setTimestamp();
  if (reason) e.addFields({ name: 'Reason', value: reason });
  if (extra) e.addFields(extra);
  return e;
}

async function dm(user, guild, text) {
  await user.send(`**${guild.name}:** ${text}`).catch(() => {});
}

async function warnUser(guild, user, moderatorId, reason) {
  const list = warnsOf(guild.id, user.id);
  list.push({ reason, by: moderatorId, at: Date.now() });
  store.save();
  return list.length;
}

async function handleCommand(interaction) {
  const name = interaction.commandName;
  const o = interaction.options;
  const guild = interaction.guild;
  const reason = o.getString('reason') || null;

  if (['warn', 'timeout', 'untimeout', 'kick', 'ban'].includes(name)) {
    const user = o.getUser('user');
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (name !== 'ban' && !member) return interaction.reply({ flags: E, embeds: [err('That user is not in this server.')] });
    const problem = member && name !== 'untimeout' ? canActOn(interaction, member) : null;
    if (problem) return interaction.reply({ flags: E, embeds: [err(`❌ ${problem}`)] });

    if (name === 'warn') {
      const count = await warnUser(guild, user, interaction.user.id, reason);
      await dm(user, guild, `You were warned: ${reason} (warning #${count})`);
      await sendLog(guild, logEmbed('⚠️ Warning', 0xf1c40f, interaction, user, reason, { name: 'Total warnings', value: String(count) }));
      // Clean Chat system: enough warnings = Restricted role (instead of the 1 hour timeout)
      if (require('./license').has(guild, 'cleanchat')) {
        await require('./plugins/cleanchat').afterManualWarn(guild, user);
        return interaction.reply({ embeds: [ok(`⚠️ ${user} was warned: ${reason} (warning #${count})`)] });
      }
      // Automatic punishment: 3 warnings = 1 hour timeout
      if (count % 3 === 0 && member.moderatable) {
        await member.timeout(36e5, '3 warnings').catch(() => {});
        return interaction.reply({ embeds: [ok(`⚠️ ${user} was warned (${count}). 3 warnings = 1 hour timeout.`)] });
      }
      return interaction.reply({ embeds: [ok(`⚠️ ${user} was warned: ${reason} (warning #${count})`)] });
    }
    if (name === 'timeout') {
      const ms = parseDuration(o.getString('duration'));
      if (!ms || ms > 28 * 864e5) return interaction.reply({ flags: E, embeds: [err('Invalid duration. Examples: 10m, 2h, 1d. Max 28d.')] });
      await member.timeout(ms, reason || undefined);
      await dm(user, guild, `You were timed out until <t:${Math.floor((Date.now() + ms) / 1000)}:f>${reason ? `. Reason: ${reason}` : ''}`);
      await sendLog(guild, logEmbed('🔇 Timeout', 0xe67e22, interaction, user, reason, { name: 'Until', value: `<t:${Math.floor((Date.now() + ms) / 1000)}:R>` }));
      return interaction.reply({ embeds: [ok(`🔇 ${user} is timed out until <t:${Math.floor((Date.now() + ms) / 1000)}:R>`)] });
    }
    if (name === 'untimeout') {
      await member.timeout(null);
      await sendLog(guild, logEmbed('🔊 Timeout removed', 0x2ecc71, interaction, user));
      return interaction.reply({ embeds: [ok(`🔊 Removed the timeout of ${user}.`)] });
    }
    if (name === 'kick') {
      await dm(user, guild, `You were kicked${reason ? `. Reason: ${reason}` : ''}`);
      await member.kick(reason || undefined);
      await sendLog(guild, logEmbed('👢 Kick', 0xe74c3c, interaction, user, reason));
      return interaction.reply({ embeds: [ok(`👢 ${user.tag} was kicked.`)] });
    }
    if (name === 'ban') {
      await dm(user, guild, `You were banned${reason ? `. Reason: ${reason}` : ''}`);
      await guild.members.ban(user.id, { reason: reason || undefined, deleteMessageSeconds: (o.getInteger('delete_days') || 0) * 86400 });
      await sendLog(guild, logEmbed('🔨 Ban', 0x992d22, interaction, user, reason));
      return interaction.reply({ embeds: [ok(`🔨 ${user.tag} was banned.`)] });
    }
  }

  if (name === 'warnings') {
    const user = o.getUser('user');
    const list = warnsOf(guild.id, user.id);
    if (!list.length) return interaction.reply({ flags: E, embeds: [ok(`${user} has no warnings.`)] });
    return interaction.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle(`⚠️ Warnings of ${user.tag} (${list.length})`)
      .setDescription(list.slice(-15).map((w, i) => `**${i + 1}.** ${w.reason} · <@${w.by}> · <t:${Math.floor(w.at / 1000)}:d>`).join('\n'))] });
  }
  if (name === 'clearwarns') {
    const user = o.getUser('user');
    store.guild(guild.id).warnings[user.id] = [];
    store.save();
    await sendLog(guild, logEmbed('🧽 Warnings cleared', 0x95a5a6, interaction, user));
    return interaction.reply({ flags: E, embeds: [ok(`All warnings of ${user} were cleared.`)] });
  }
  if (name === 'unban') {
    const id = o.getString('user_id').trim();
    try { await guild.members.unban(id); } catch { return interaction.reply({ flags: E, embeds: [err('No ban found for that ID.')] }); }
    await sendLog(guild, logEmbed('✅ Unban', 0x2ecc71, interaction, { id, toString: () => `<@${id}>` }));
    return interaction.reply({ embeds: [ok(`✅ <@${id}> was unbanned.`)] });
  }
  if (name === 'clear') {
    const amount = o.getInteger('amount');
    const user = o.getUser('user');
    let msgs = await interaction.channel.messages.fetch({ limit: 100 });
    if (user) msgs = msgs.filter(m => m.author.id === user.id);
    const toDelete = [...msgs.values()].slice(0, amount);
    const deleted = await interaction.channel.bulkDelete(toDelete, true);
    await sendLog(guild, new EmbedBuilder().setColor(0x95a5a6).setTitle('🧹 Messages purged')
      .setDescription(`${interaction.user} deleted ${deleted.size} messages in ${interaction.channel}${user ? ` from ${user}` : ''}`).setTimestamp());
    return interaction.reply({ flags: E, embeds: [ok(`🧹 Deleted ${deleted.size} messages. (Discord does not allow bulk deleting messages older than 14 days)`)] });
  }
  if (name === 'slowmode') {
    const sec = o.getInteger('seconds');
    await interaction.channel.setRateLimitPerUser(sec);
    return interaction.reply({ embeds: [ok(sec ? `🐢 Slowmode: one message every ${sec} seconds.` : '🐇 Slowmode is off.')] });
  }
  if (name === 'lock' || name === 'unlock') {
    const locked = name === 'lock';
    await interaction.channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: locked ? false : null });
    const member = guild.roles.cache.find(r => r.name === '✅ Member');
    if (member) await interaction.channel.permissionOverwrites.edit(member, { SendMessages: locked ? false : null }).catch(() => {});
    const mod = guild.roles.cache.find(r => r.name === '🔨 Moderator');
    if (mod) await interaction.channel.permissionOverwrites.edit(mod, { SendMessages: locked ? true : null }).catch(() => {});
    await sendLog(guild, new EmbedBuilder().setColor(locked ? 0xe74c3c : 0x2ecc71).setTitle(locked ? '🔒 Channel locked' : '🔓 Channel unlocked')
      .setDescription(`${interaction.channel} by ${interaction.user}`).setTimestamp());
    return interaction.reply({ embeds: [ok(locked ? '🔒 Channel locked. Only staff can talk.' : '🔓 Channel unlocked.')] });
  }
}

const NAMES = commands.map(c => c.name);
module.exports = { commands, NAMES, handleCommand, warnUser };
