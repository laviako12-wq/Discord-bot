// Anonymous confessions: members post without their name. Staff can see the author in a private log.
const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags,
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).confessions ||= { channelId: null, logId: null, count: 0, banned: [] });
const cooldown = new Map();

const commands = [
  new SlashCommandBuilder().setName('confess').setDescription('Post an anonymous confession')
    .addStringOption(o => o.setName('text').setDescription('Your confession').setRequired(true).setMaxLength(2000)),
  new SlashCommandBuilder().setName('confessions').setDescription('Confessions settings').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('setup').setDescription('Choose the confessions channel')
      .addChannelOption(o => o.setName('channel').setDescription('Public channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addChannelOption(o => o.setName('log_channel').setDescription('Private staff channel that shows who wrote it (optional)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('ban').setDescription('Stop someone from confessing').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('unban').setDescription('Allow someone again').addUserOption(o => o.setName('user').setDescription('User').setRequired(true))),
].map(c => c.toJSON());

const button = () => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('confess:new').setLabel('Confess').setEmoji('🤫').setStyle(ButtonStyle.Secondary));

async function post(interaction, text) {
  const c = cfg(interaction.guildId);
  if (!c.channelId) return interaction.reply({ flags: E, content: 'Confessions are not set up yet. Staff can use `/confess` → **Setup**.' });
  if (c.banned.includes(interaction.user.id)) return interaction.reply({ flags: E, content: '🚫 You can\'t post confessions in this server.' });
  const last = cooldown.get(interaction.user.id) || 0;
  if (Date.now() - last < 60000) return interaction.reply({ flags: E, content: '⏳ Wait a minute before the next confession.' });
  const ch = interaction.guild.channels.cache.get(c.channelId);
  if (!ch) return interaction.reply({ flags: E, content: 'The confessions channel was deleted. Staff can set it again with `/confess` → **Setup**.' });
  cooldown.set(interaction.user.id, Date.now());
  c.count++; store.save();
  const embed = new EmbedBuilder().setColor(0x2b2d31).setTitle(`🤫 Confession #${c.count}`).setDescription(text).setTimestamp();
  const sent = await ch.send({ embeds: [embed], components: [button()], allowedMentions: { parse: [] } });
  const log = c.logId && interaction.guild.channels.cache.get(c.logId);
  if (log) await log.send({ embeds: [new EmbedBuilder().setColor(0x99aab5).setTitle(`Confession #${c.count}`).setDescription(text.slice(0, 1500))
    .addFields({ name: 'Author', value: `${interaction.user} (${interaction.user.id})` }, { name: 'Message', value: `[Jump](${sent.url})` })] }).catch(() => {});
  return interaction.reply({ flags: E, content: `✅ Your confession was posted anonymously in ${ch}.` });
}

async function handleCommand(interaction) {
  if (interaction.commandName === 'confess') return post(interaction, interaction.options.getString('text'));
  const c = cfg(interaction.guildId);
  const sub = interaction.options.getSubcommand();
  if (sub === 'setup') {
    const ch = interaction.options.getChannel('channel');
    c.channelId = ch.id; c.logId = interaction.options.getChannel('log_channel')?.id || null; store.save();
    await ch.send({ embeds: [new EmbedBuilder().setColor(0x2b2d31).setTitle('🤫 Anonymous Confessions').setDescription('Press the button or use `/confess` → **Send a confession** to post without your name.')], components: [button()] }).catch(() => {});
    return interaction.reply({ flags: E, content: `✅ Confessions go to ${ch}.` });
  }
  const u = interaction.options.getUser('user');
  c.banned = c.banned.filter(x => x !== u.id);
  if (sub === 'ban') c.banned.push(u.id);
  store.save();
  return interaction.reply({ flags: E, content: sub === 'ban' ? `🚫 ${u} can no longer confess.` : `✅ ${u} can confess again.` });
}

async function handleButton(interaction) {
  const m = new ModalBuilder().setCustomId('confess:modal').setTitle('Anonymous Confession');
  m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('text').setLabel('Your confession (nobody sees your name)')
    .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(2000)));
  return interaction.showModal(m);
}

const handleModal = interaction => post(interaction, interaction.fields.getTextInputValue('text'));

module.exports = {
  key: 'confessions',
  system: { name: 'Confessions', emoji: '🤫', price: 2, desc: 'Anonymous confessions with a button, numbering, cooldown, bans and a private staff log.', commands: ['confess', 'confessions'], buttons: ['confess'] },
  commands, handleCommand, cfg, handleButton, handleModal,
};
