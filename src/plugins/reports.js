// Reports: members report a user or message to staff, who handle it with buttons.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle, ContextMenuCommandBuilder, ApplicationCommandType } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).reports ||= { channelId: null, roleId: null, count: 0 });

const commands = [
  new SlashCommandBuilder().setName('report').setDescription('Report a member to staff')
    .addSubcommand(s => s.setName('user').setDescription('Report someone')
      .addUserOption(o => o.setName('user').setDescription('Who').setRequired(true))
      .addStringOption(o => o.setName('reason').setDescription('What happened').setRequired(true).setMaxLength(500))
      .addAttachmentOption(o => o.setName('proof').setDescription('Screenshot (optional)')))
    .addSubcommand(s => s.setName('setup').setDescription('Where reports go (staff)')
      .addChannelOption(o => o.setName('channel').setDescription('Staff channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addRoleOption(o => o.setName('ping_role').setDescription('Role to ping'))),
].map(c => c.toJSON());

async function handleCommand(i) {
  const c = cfg(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'setup') {
    if (!i.memberPermissions.has(P.ManageGuild)) return i.reply({ flags: E, content: 'You need Manage Server.' });
    c.channelId = i.options.getChannel('channel').id; c.roleId = i.options.getRole('ping_role')?.id || null; store.save();
    return i.reply({ flags: E, content: `🚩 Reports go to <#${c.channelId}>.` });
  }
  const ch = c.channelId && i.guild.channels.cache.get(c.channelId);
  if (!ch) return i.reply({ flags: E, content: 'Reports are not set up yet. Ask staff to run `/report` → **Setup**.' });
  const u = i.options.getUser('user');
  if (u.id === i.user.id) return i.reply({ flags: E, content: 'You can\'t report yourself.' });
  c.count++; store.save();
  const proof = i.options.getAttachment('proof');
  const e = new EmbedBuilder().setColor(0xe74c3c).setTitle(`🚩 Report #${c.count}`)
    .addFields({ name: 'Reported', value: `${u} (${u.id})`, inline: true }, { name: 'By', value: `${i.user}`, inline: true }, { name: 'Channel', value: `${i.channel}`, inline: true },
      { name: 'Reason', value: i.options.getString('reason') })
    .setTimestamp();
  if (proof?.contentType?.startsWith('image/')) e.setImage(proof.url);
  await ch.send({ content: c.roleId ? `<@&${c.roleId}>` : undefined, allowedMentions: { roles: c.roleId ? [c.roleId] : [] }, embeds: [e],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`report:done:${i.user.id}`).setLabel('Handled').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`report:reject:${i.user.id}`).setLabel('Not a problem').setEmoji('✖️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`report:timeout:${u.id}`).setLabel('Timeout 1h').setEmoji('⏳').setStyle(ButtonStyle.Danger))] });
  return i.reply({ flags: E, content: '✅ Your report was sent to the staff. Thank you!' });
}

async function handleButton(i) {
  if (!i.memberPermissions.has(P.ModerateMembers)) return i.reply({ flags: E, content: 'Staff only.' });
  const [, action, id] = i.customId.split(':');
  const e = EmbedBuilder.from(i.message.embeds[0]);
  if (action === 'timeout') {
    const m = await i.guild.members.fetch(id).catch(() => null);
    const ok = m && await m.timeout(36e5, `Report handled by ${i.user.tag}`).then(() => true).catch(() => false);
    return i.reply({ flags: E, content: ok ? `⏳ ${m} timed out for 1 hour.` : '❌ Could not time out that member.' });
  }
  const done = action === 'done';
  e.setColor(done ? 0x2ecc71 : 0x95a5a6).addFields({ name: done ? '✅ Handled' : '✖️ Closed', value: `by ${i.user}` });
  await i.client.users.fetch(id).then(u => u.send(`🚩 Your report in **${i.guild.name}** was ${done ? 'handled by the staff. Thanks!' : 'reviewed and closed.'}`)).catch(() => {});
  return i.update({ embeds: [e], components: [] });
}

module.exports = {
  key: 'reports',
  system: { name: 'Reports', emoji: '🚩', price: 2, desc: 'Members report users with a reason and screenshot. Staff handle it with buttons and the reporter gets a DM.', commands: ['report'], buttons: ['report'] },
  commands, handleCommand, cfg, handleButton,
};
