// Highlights: get a DM when someone says your word (your name, your game, "giveaway"...).
const { SlashCommandBuilder, EmbedBuilder, MessageFlags, PermissionFlagsBits: P } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const data = id => (store.guild(id).highlight ||= { users: {} });
const lastSeen = new Map(); // guild:channel:user -> time they last talked there
const lastDm = new Map();
const MAX = 10;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const commands = [
  new SlashCommandBuilder().setName('highlight').setDescription('Get a DM when someone says your words')
    .addSubcommand(s => s.setName('add').setDescription('Add a word').addStringOption(o => o.setName('word').setDescription('Word or short phrase').setRequired(true).setMinLength(2).setMaxLength(40)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a word').addStringOption(o => o.setName('word').setDescription('Word').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('Your words'))
    .addSubcommand(s => s.setName('clear').setDescription('Remove all your words')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const d = data(i.guildId), sub = i.options.getSubcommand();
  const list = (d.users[i.user.id] ||= []);
  const w = i.options.getString('word')?.toLowerCase().trim();
  if (sub === 'add') {
    if (list.includes(w)) return i.reply({ flags: E, content: 'You already have that word.' });
    if (list.length >= MAX) return i.reply({ flags: E, content: `You can have up to ${MAX} words.` });
    list.push(w); store.save();
    return i.reply({ flags: E, content: `🔔 Added **${w}**. You get a DM when someone says it (not while you are chatting in that channel).` });
  }
  if (sub === 'remove') { d.users[i.user.id] = list.filter(x => x !== w); store.save(); return i.reply({ flags: E, content: `🗑️ Removed **${w}**.` }); }
  if (sub === 'clear') { delete d.users[i.user.id]; store.save(); return i.reply({ flags: E, content: '🗑️ All your words were removed.' }); }
  return i.reply({ flags: E, content: list.length ? `🔔 Your words: ${list.map(x => `\`${x}\``).join(', ')}` : 'No words yet. Add one with `/highlight` → **Add**.' });
}

async function onMessage(msg) {
  const now = Date.now();
  lastSeen.set(`${msg.guild.id}:${msg.channelId}:${msg.author.id}`, now);
  const text = msg.content.toLowerCase();
  if (!text) return;
  for (const [uid, words] of Object.entries(data(msg.guild.id).users)) {
    if (uid === msg.author.id || !words?.length) continue;
    const hit = words.find(w => new RegExp(`(^|[^\\p{L}\\p{N}])${esc(w)}($|[^\\p{L}\\p{N}])`, 'u').test(text));
    if (!hit) continue;
    if (now - (lastSeen.get(`${msg.guild.id}:${msg.channelId}:${uid}`) || 0) < 5 * 6e4) continue; // they are here already
    if (now - (lastDm.get(`${msg.guild.id}:${uid}`) || 0) < 60e3) continue;
    const member = await msg.guild.members.fetch(uid).catch(() => null);
    if (!member || !msg.channel.permissionsFor(member)?.has(P.ViewChannel)) continue;
    lastDm.set(`${msg.guild.id}:${uid}`, now);
    await member.send({ embeds: [new EmbedBuilder().setColor(0xfee75c).setTitle(`🔔 "${hit}" was mentioned`)
      .setDescription(`**${msg.author.username}** in ${msg.channel} (${msg.guild.name}):\n> ${msg.content.slice(0, 500).replace(/\n/g, '\n> ')}\n\n[Jump to message](${msg.url})`)
      .setFooter({ text: 'Stop with /highlight remove' })] }).catch(() => {});
  }
}

module.exports = {
  key: 'highlight',
  system: { name: 'Highlights', emoji: '🔔', price: 2, desc: 'Members pick words and get a DM with a link when someone says them. Never while they are already in that chat.', commands: ['highlight'], buttons: [] },
  commands, handleCommand, onMessage,
};
