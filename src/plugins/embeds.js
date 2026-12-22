// Embed builder: staff make nice embed messages with a form, edit them later, or make the bot say something.
const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags,
  ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder().setName('embed').setDescription('Build embed messages').setDefaultMemberPermissions(P.ManageMessages)
    .addSubcommand(s => s.setName('create').setDescription('Create an embed with a form')
      .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addRoleOption(o => o.setName('ping').setDescription('Role to ping with it (optional)')))
    .addSubcommand(s => s.setName('edit').setDescription('Edit an embed the bot sent')
      .addStringOption(o => o.setName('message_id').setDescription('Message ID (in this channel)').setRequired(true))),
  new SlashCommandBuilder().setName('say').setDescription('Make the bot send a message').setDefaultMemberPermissions(P.ManageMessages)
    .addStringOption(o => o.setName('text').setDescription('Text (use \\n for a new line)').setRequired(true).setMaxLength(2000))
    .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
].map(c => c.toJSON());

function modal(customId, e) {
  const d = e?.data || {};
  const field = (id, label, style, value, max, required = false, placeholder) => {
    const t = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setMaxLength(max);
    if (value) t.setValue(String(value).slice(0, max));
    if (placeholder) t.setPlaceholder(placeholder);
    return new ActionRowBuilder().addComponents(t);
  };
  return new ModalBuilder().setCustomId(customId).setTitle('Embed Builder').addComponents(
    field('title', 'Title', TextInputStyle.Short, d.title, 256),
    field('desc', 'Text', TextInputStyle.Paragraph, d.description, 4000, true),
    field('color', 'Color (hex, e.g. #5865F2)', TextInputStyle.Short, d.color != null ? `#${d.color.toString(16).padStart(6, '0')}` : '', 7, false, '#5865F2'),
    field('image', 'Image URL (optional)', TextInputStyle.Short, d.image?.url, 500, false, 'https://...'),
    field('footer', 'Footer (optional)', TextInputStyle.Short, d.footer?.text, 2048),
  );
}

function build(fields) {
  const v = k => fields.getTextInputValue(k).trim();
  const e = new EmbedBuilder().setDescription(v('desc'));
  const color = v('color').replace('#', '');
  e.setColor(/^[0-9a-f]{6}$/i.test(color) ? parseInt(color, 16) : 0x5865f2);
  if (v('title')) e.setTitle(v('title'));
  if (/^https?:\/\/\S+$/.test(v('image'))) e.setImage(v('image'));
  if (v('footer')) e.setFooter({ text: v('footer') });
  return e;
}

async function handleCommand(interaction) {
  if (interaction.commandName === 'say') {
    const ch = interaction.options.getChannel('channel') || interaction.channel;
    await ch.send({ content: interaction.options.getString('text').replace(/\\n/g, '\n'), allowedMentions: { parse: ['users'] } });
    return interaction.reply({ flags: E, content: `✅ Sent in ${ch}.` });
  }
  if (interaction.options.getSubcommand() === 'create') {
    const ch = interaction.options.getChannel('channel') || interaction.channel;
    const ping = interaction.options.getRole('ping');
    return interaction.showModal(modal(`embed:new:${ch.id}:${ping?.id || ''}`));
  }
  const msg = await interaction.channel.messages.fetch(interaction.options.getString('message_id')).catch(() => null);
  if (!msg || msg.author.id !== interaction.client.user.id || !msg.embeds[0]) return interaction.reply({ flags: E, content: '❌ I can only edit my own embed messages in this channel.' });
  return interaction.showModal(modal(`embed:edit:${msg.channelId}:${msg.id}`, msg.embeds[0]));
}

async function handleModal(interaction) {
  const [, kind, channelId, extra] = interaction.customId.split(':');
  const ch = interaction.guild.channels.cache.get(channelId);
  if (!ch) return interaction.reply({ flags: E, content: '❌ Channel not found.' });
  const embed = build(interaction.fields);
  if (kind === 'new') {
    await ch.send({ content: extra ? `<@&${extra}>` : undefined, embeds: [embed], allowedMentions: { roles: extra ? [extra] : [] } });
    return interaction.reply({ flags: E, content: `✅ Embed sent in ${ch}.` });
  }
  const msg = await ch.messages.fetch(extra).catch(() => null);
  if (!msg) return interaction.reply({ flags: E, content: '❌ Message not found.' });
  await msg.edit({ embeds: [embed] });
  return interaction.reply({ flags: E, content: '✅ Embed updated.' });
}

module.exports = {
  key: 'embeds',
  system: { name: 'Embed Builder', emoji: '🖌️', price: 2, desc: 'Create and edit good looking embed messages with a form, ping a role, and /say.', commands: ['embed', 'say'], buttons: ['embed'] },
  commands, handleCommand, handleModal,
};
