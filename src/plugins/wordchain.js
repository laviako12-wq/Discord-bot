// Word chain: in the word chain channel, every word must start with the last letter of the previous word.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).wordchain ||= { channelId: null, last: null, lastUser: null, used: [], chain: 0, best: 0 });

const commands = [
  new SlashCommandBuilder().setName('wordchain').setDescription('Word chain game')
    .addSubcommand(s => s.setName('setup').setDescription('Choose the channel (staff)').addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName('stats').setDescription('Current chain and record')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const c = cfg(i.guildId);
  if (i.options.getSubcommand() === 'stats') return i.reply({ flags: E, content: `🔤 Chain: **${c.chain}** · Record: **${c.best}**${c.last ? ` · Next word starts with **${c.last.slice(-1).toUpperCase()}**` : ''}` });
  if (!i.memberPermissions.has(P.ManageGuild)) return i.reply({ flags: E, content: 'You need Manage Server.' });
  const ch = i.options.getChannel('channel');
  Object.assign(c, { channelId: ch.id, last: null, lastUser: null, used: [], chain: 0 }); store.save();
  await ch.send('🔤 **Word Chain!** Write a word that starts with the last letter of the previous word. No repeats, no going twice in a row. Start with any word!').catch(() => {});
  return i.reply({ flags: E, content: `✅ Word chain is on in ${ch}.` });
}

async function onMessage(msg) {
  const c = cfg(msg.guild.id);
  if (msg.channelId !== c.channelId) return;
  const w = msg.content.trim().toLowerCase();
  if (!/^[a-z]{2,30}$/.test(w)) return;
  const fail = async why => {
    await msg.react('❌').catch(() => {});
    await msg.reply(`❌ ${why} Chain ended at **${c.chain}** (record ${c.best}). Start again with any word!`).catch(() => {});
    Object.assign(c, { last: null, lastUser: null, used: [], chain: 0 }); store.save();
  };
  if (msg.author.id === c.lastUser) return fail('You can\'t go twice in a row.');
  if (c.last && w[0] !== c.last.slice(-1)) return fail(`The word had to start with **${c.last.slice(-1).toUpperCase()}**.`);
  if (c.used.includes(w)) return fail('That word was already used.');
  c.used.push(w); if (c.used.length > 500) c.used.shift();
  c.last = w; c.lastUser = msg.author.id; c.chain++;
  if (c.chain > c.best) c.best = c.chain;
  store.save();
  await msg.react(c.chain % 50 === 0 ? '🔥' : '✅').catch(() => {});
}

module.exports = {
  key: 'wordchain',
  system: { name: 'Word Chain', emoji: '🔤', price: 2, desc: 'A channel game: each word starts with the last letter of the previous one. Records and no repeats.', commands: ['wordchain'], buttons: [] },
  commands, handleCommand, cfg, onMessage,
};
