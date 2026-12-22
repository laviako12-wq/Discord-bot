// Fishing: cast a line, catch fish of different rarity, sell them for coins (with Economy) and collect them.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');
const license = require('../license');
const economy = require('../economy');

const E = MessageFlags.Ephemeral;
const FISH = [
  { id: 'boot', name: 'Old Boot', emoji: '👢', w: 12, price: 1 },
  { id: 'fish', name: 'Fish', emoji: '🐟', w: 40, price: 10 },
  { id: 'tropical', name: 'Tropical Fish', emoji: '🐠', w: 22, price: 25 },
  { id: 'blowfish', name: 'Blowfish', emoji: '🐡', w: 12, price: 45 },
  { id: 'squid', name: 'Squid', emoji: '🦑', w: 7, price: 80 },
  { id: 'shark', name: 'Shark', emoji: '🦈', w: 4, price: 200 },
  { id: 'whale', name: 'Whale', emoji: '🐋', w: 2, price: 500 },
  { id: 'treasure', name: 'Treasure Chest', emoji: '💎', w: 1, price: 1500 },
];
const data = (g, u) => ((store.guild(g).fishing ||= {})[u] ||= { bag: {}, caught: 0, best: null, last: 0 });

const commands = [
  new SlashCommandBuilder().setName('fish').setDescription('Fishing')
    .addSubcommand(s => s.setName('cast').setDescription('Cast your line'))
    .addSubcommand(s => s.setName('bag').setDescription('Your fish').addUserOption(o => o.setName('user').setDescription('Member')))
    .addSubcommand(s => s.setName('sell').setDescription('Sell all your fish for coins'))
    .addSubcommand(s => s.setName('top').setDescription('Best fishers')),
].map(c => c.toJSON());

function roll() {
  const sum = FISH.reduce((a, f) => a + f.w, 0);
  let r = Math.random() * sum;
  for (const f of FISH) if ((r -= f.w) < 0) return f;
  return FISH[0];
}

async function handleCommand(i) {
  const sub = i.options.getSubcommand();
  if (sub === 'top') {
    const all = store.guild(i.guildId).fishing || {};
    const top = Object.entries(all).sort((a, b) => b[1].caught - a[1].caught).slice(0, 10);
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x0984e3).setTitle('🎣 Best fishers').setDescription(top.map(([u, d], k) => `**${k + 1}.** <@${u}> · ${d.caught} caught${d.best ? ` · best ${FISH.find(f => f.id === d.best)?.emoji}` : ''}`).join('\n') || 'Nobody fished yet.')], allowedMentions: { parse: [] } });
  }
  if (sub === 'bag') {
    const u = i.options.getUser('user') || i.user, d = data(i.guildId, u.id);
    const lines = FISH.filter(f => d.bag[f.id]).map(f => `${f.emoji} ${f.name} × **${d.bag[f.id]}** (${f.price} each)`);
    return i.reply({ flags: E, content: `🎒 **${u.username}'s bag** · ${d.caught} caught in total\n${lines.join('\n') || 'Empty. Use `/fish` → **Cast**.'}` });
  }
  const d = data(i.guildId, i.user.id);
  if (sub === 'sell') {
    if (!license.has(i.guild, 'economy')) return i.reply({ flags: E, content: 'Selling fish needs the Economy system in this server.' });
    const value = FISH.reduce((a, f) => a + (d.bag[f.id] || 0) * f.price, 0);
    if (!value) return i.reply({ flags: E, content: 'Your bag is empty.' });
    d.bag = {}; store.save();
    const bal = economy.addCoins(i.guildId, i.user.id, value);
    return i.reply({ content: `💰 You sold your fish for ${economy.fmt(value)}. Balance: ${economy.fmt(bal)}` });
  }
  const wait = d.last + 30000 - Date.now();
  if (wait > 0) return i.reply({ flags: E, content: `⏳ Wait ${Math.ceil(wait / 1000)}s before casting again.` });
  d.last = Date.now();
  const f = roll();
  d.bag[f.id] = (d.bag[f.id] || 0) + 1; d.caught++;
  if (!d.best || FISH.findIndex(x => x.id === f.id) > FISH.findIndex(x => x.id === d.best)) d.best = f.id;
  store.save();
  const rare = f.w <= 4;
  return i.reply({ content: `🎣 You caught ${f.emoji} **${f.name}**!${rare ? ' 🌟 **RARE!**' : ''} (worth ${f.price} coins)` });
}

module.exports = {
  key: 'fishing',
  system: { name: 'Fishing', emoji: '🎣', price: 3, desc: 'Cast a line, catch 8 kinds of fish from boots to treasure, collect them and sell for coins.', commands: ['fish'], buttons: [] },
  commands, handleCommand,
};
