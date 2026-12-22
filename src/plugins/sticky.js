// Sticky messages: a message that always stays at the bottom of a channel.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const list = id => (store.guild(id).sticky ||= {});
const timers = new Map();

const commands = [
  new SlashCommandBuilder().setName('sticky').setDescription('Messages that stay at the bottom of a channel').setDefaultMemberPermissions(P.ManageMessages)
    .addSubcommand(s => s.setName('set').setDescription('Set the sticky message')
      .addStringOption(o => o.setName('message').setDescription('Text (use \\n for a new line)').setRequired(true).setMaxLength(2000))
      .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove the sticky message')
      .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('list').setDescription('All sticky messages')),
].map(c => c.toJSON());

const payload = text => ({ embeds: [new EmbedBuilder().setColor(0xfee75c).setTitle('📌 Sticky Message').setDescription(text)] });

async function handleCommand(interaction) {
  const all = list(interaction.guildId);
  const sub = interaction.options.getSubcommand();
  const ch = interaction.options.getChannel('channel') || interaction.channel;
  if (sub === 'list') {
    const e = Object.entries(all);
    return interaction.reply({ flags: E, content: e.map(([id, s]) => `<#${id}> · ${s.text.slice(0, 80)}`).join('\n') || 'No sticky messages.' });
  }
  const old = all[ch.id]?.messageId && await ch.messages.fetch(all[ch.id].messageId).catch(() => null);
  if (old) await old.delete().catch(() => {});
  if (sub === 'remove') { delete all[ch.id]; store.save(); return interaction.reply({ flags: E, content: `🗑️ Sticky removed from ${ch}.` }); }
  const text = interaction.options.getString('message').replace(/\\n/g, '\n');
  const sent = await ch.send(payload(text));
  all[ch.id] = { text, messageId: sent.id }; store.save();
  return interaction.reply({ flags: E, content: `📌 Sticky set in ${ch}.` });
}

// After people talk, wait 5 seconds of quiet, then move the sticky to the bottom.
async function onMessage(msg) {
  const s = list(msg.guild.id)[msg.channelId];
  if (!s) return;
  clearTimeout(timers.get(msg.channelId));
  timers.set(msg.channelId, setTimeout(async () => {
    timers.delete(msg.channelId);
    const cur = list(msg.guild.id)[msg.channelId];
    if (!cur) return;
    if (msg.channel.lastMessageId === cur.messageId) return;
    const old = cur.messageId && await msg.channel.messages.fetch(cur.messageId).catch(() => null);
    if (old) await old.delete().catch(() => {});
    const sent = await msg.channel.send(payload(cur.text)).catch(() => null);
    if (sent) { cur.messageId = sent.id; store.save(); }
  }, 5000));
}

module.exports = {
  key: 'sticky',
  system: { name: 'Sticky Messages', emoji: '📌', price: 2, desc: 'A message that always stays at the bottom of a channel, great for rules or how to order.', commands: ['sticky'], buttons: [] },
  commands, handleCommand, onMessage,
};
