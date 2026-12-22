// Starboard: messages that get enough ⭐ reactions are reposted to a starboard channel.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).starboard ||= { channelId: null, threshold: 3, emoji: '⭐', posts: {} });

const commands = [
  new SlashCommandBuilder().setName('starboard').setDescription('Starboard: repost popular messages').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('setup').setDescription('Turn on the starboard')
      .addChannelOption(o => o.setName('channel').setDescription('Starboard channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addIntegerOption(o => o.setName('stars').setDescription('Reactions needed (default 3)').setMinValue(1).setMaxValue(50))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji to count (default ⭐)').setMaxLength(60)))
    .addSubcommand(s => s.setName('off').setDescription('Turn off the starboard')),
].map(c => c.toJSON());

async function handleCommand(interaction) {
  const c = cfg(interaction.guildId);
  if (interaction.options.getSubcommand() === 'off') {
    c.channelId = null; store.save();
    return interaction.reply({ flags: E, content: '⭐ Starboard turned off.' });
  }
  const ch = interaction.options.getChannel('channel');
  c.channelId = ch.id;
  c.threshold = interaction.options.getInteger('stars') || c.threshold || 3;
  c.emoji = interaction.options.getString('emoji')?.trim() || c.emoji || '⭐';
  store.save();
  return interaction.reply({ flags: E, content: `⭐ Starboard is on in ${ch}. Messages with **${c.threshold}** ${c.emoji} reactions get posted there.` });
}

const sameEmoji = (r, emoji) => r.emoji.name === emoji || r.emoji.toString() === emoji || r.emoji.id && emoji.includes(r.emoji.id);

async function onReaction(reaction) {
  if (reaction.partial) reaction = await reaction.fetch().catch(() => null);
  if (!reaction) return;
  const msg = reaction.message.partial ? await reaction.message.fetch().catch(() => null) : reaction.message;
  if (!msg?.guild) return;
  const c = cfg(msg.guild.id);
  if (!c.channelId || msg.channelId === c.channelId || !sameEmoji(reaction, c.emoji)) return;
  const users = await reaction.users.fetch().catch(() => null);
  const count = users ? users.filter(u => !u.bot && u.id !== msg.author.id).size : reaction.count;
  const board = msg.guild.channels.cache.get(c.channelId);
  if (!board) return;
  const header = `${c.emoji} **${count}** · ${msg.channel}`;
  const existing = c.posts[msg.id];
  if (existing) {
    const post = await board.messages.fetch(existing).catch(() => null);
    if (!post) return;
    if (count < c.threshold) { await post.delete().catch(() => {}); delete c.posts[msg.id]; store.save(); return; }
    return post.edit({ content: header }).catch(() => {});
  }
  if (count < c.threshold) return;
  const embed = new EmbedBuilder().setColor(0xf1c40f)
    .setAuthor({ name: msg.member?.displayName || msg.author.username, iconURL: msg.author.displayAvatarURL() })
    .setDescription((msg.content || '*No text*').slice(0, 4000))
    .addFields({ name: 'Original', value: `[Jump to message](${msg.url})` })
    .setTimestamp(msg.createdAt);
  const img = msg.attachments.find(a => a.contentType?.startsWith('image/'));
  if (img) embed.setImage(img.url);
  const post = await board.send({ content: header, embeds: [embed] }).catch(() => null);
  if (post) { c.posts[msg.id] = post.id; store.save(); }
}

module.exports = {
  key: 'starboard',
  system: { name: 'Starboard', emoji: '⭐', price: 2, desc: 'Messages that get enough ⭐ reactions are reposted to a hall of fame channel.', commands: ['starboard'], buttons: [] },
  commands, handleCommand, cfg, onReactionAdd: onReaction, onReactionRemove: onReaction,
};
