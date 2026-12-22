// Counting: members count up one number at a time. Same person twice or a wrong number resets it.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).counting ||= { channelId: null, current: 0, lastUser: null, best: 0, counts: {} });

const commands = [
  new SlashCommandBuilder().setName('counting').setDescription('Counting game')
    .addSubcommand(s => s.setName('setup').setDescription('Choose the counting channel')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName('stats').setDescription('Current number, record and top counters'))
    .addSubcommand(s => s.setName('reset').setDescription('Start again from 0 (staff)')),
].map(c => c.toJSON());

async function handleCommand(interaction) {
  const c = cfg(interaction.guildId);
  const sub = interaction.options.getSubcommand();
  const staff = interaction.memberPermissions.has(P.ManageGuild);
  if (sub !== 'stats' && !staff) return interaction.reply({ flags: E, content: 'You need Manage Server for that.' });
  if (sub === 'setup') {
    const ch = interaction.options.getChannel('channel');
    c.channelId = ch.id; c.current = 0; c.lastUser = null; store.save();
    await ch.send('🔢 **Counting starts here!** Type `1` to begin. One number per person in a row, a mistake resets the count.').catch(() => {});
    return interaction.reply({ flags: E, content: `✅ Counting is on in ${ch}.` });
  }
  if (sub === 'reset') {
    c.current = 0; c.lastUser = null; store.save();
    return interaction.reply({ content: '🔢 The count was reset. Next number is **1**.' });
  }
  const top = Object.entries(c.counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return interaction.reply({ flags: E, content: `🔢 Current: **${c.current}** · Record: **${c.best}**${c.channelId ? ` · Channel: <#${c.channelId}>` : ''}\n\n${top.map(([u, n], i) => `**${i + 1}.** <@${u}> · ${n}`).join('\n') || 'Nobody counted yet.'}` });
}

async function onMessage(msg) {
  const c = cfg(msg.guild.id);
  if (!c.channelId || msg.channelId !== c.channelId) return false;
  const text = msg.content.trim();
  if (!/^\d+$/.test(text)) return true; // chatting in the counting channel is allowed, just ignored
  const n = parseInt(text, 10);
  if (msg.author.id === c.lastUser) {
    await msg.react('❌').catch(() => {});
    await msg.reply(`❌ You can't count twice in a row! The count is reset. Next number is **1**. (Record: ${c.best})`).catch(() => {});
    c.current = 0; c.lastUser = null; store.save(); return true;
  }
  if (n !== c.current + 1) {
    await msg.react('❌').catch(() => {});
    await msg.reply(`❌ Wrong number, it was **${c.current + 1}**. The count is reset. Next number is **1**. (Record: ${c.best})`).catch(() => {});
    c.current = 0; c.lastUser = null; store.save(); return true;
  }
  c.current = n; c.lastUser = msg.author.id; c.counts[msg.author.id] = (c.counts[msg.author.id] || 0) + 1;
  const record = n > c.best;
  if (record) c.best = n;
  store.save();
  await msg.react(n % 100 === 0 ? '💯' : record && n > 10 ? '🏆' : '✅').catch(() => {});
  return true;
}

module.exports = {
  key: 'counting',
  system: { name: 'Counting', emoji: '🔢', price: 2, desc: 'A counting channel game with records, mistake resets and a top counters list.', commands: ['counting'], buttons: [] },
  commands, handleCommand, cfg, onMessage,
};
