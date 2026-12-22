// Wordle: guess the 5 letter word in 6 tries. 🟩 right spot, 🟨 wrong spot, ⬛ not in the word.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');
const license = require('../license');
const economy = require('../economy');

const E = MessageFlags.Ephemeral;
const WORDS = ('apple brave chair dance eagle flame grape house image juice knife lemon money night ocean piano queen river snake table uncle voice water youth zebra ' +
  'beach bread cloud dream earth field ghost heart jelly light magic north party quiet robot sugar tiger train watch world blood candy crown frost ' +
  'giant honey laser metal noble paint radio scale shark smile storm sword toast tower virus whale angel badge berry cabin chess crane drink flute ' +
  'glove horse jewel karma lucky mango nurse orbit pearl plant prize rider salad sheep skate spice steam stone sunny topic truck vivid wheel yacht').split(' ');
const games = new Map(); // `${guild}:${user}` -> { word, guesses }

const commands = [
  new SlashCommandBuilder().setName('wordle').setDescription('Guess the 5 letter word')
    .addSubcommand(s => s.setName('start').setDescription('New game'))
    .addSubcommand(s => s.setName('guess').setDescription('Make a guess').addStringOption(o => o.setName('word').setDescription('5 letter word').setRequired(true).setMinLength(5).setMaxLength(5)))
    .addSubcommand(s => s.setName('stats').setDescription('Your wins')),
].map(c => c.toJSON());

function score(guess, word) {
  const res = Array(5).fill('⬛'), left = word.split('');
  for (let k = 0; k < 5; k++) if (guess[k] === word[k]) { res[k] = '🟩'; left[k] = null; }
  for (let k = 0; k < 5; k++) if (res[k] !== '🟩') { const j = left.indexOf(guess[k]); if (j >= 0) { res[k] = '🟨'; left[j] = null; } }
  return res.join('');
}
const board = g => g.guesses.map(x => `${score(x, g.word)} \`${x.toUpperCase()}\``).join('\n') || 'No guesses yet.';

async function handleCommand(i) {
  const key = `${i.guildId}:${i.user.id}`, sub = i.options.getSubcommand();
  const stats = ((store.guild(i.guildId).wordle ||= {})[i.user.id] ||= { wins: 0, played: 0, streak: 0 });
  if (sub === 'stats') return i.reply({ flags: E, content: `🟩 Played **${stats.played}** · Won **${stats.wins}** · Streak **${stats.streak}**` });
  if (sub === 'start') {
    games.set(key, { word: WORDS[Math.floor(Math.random() * WORDS.length)], guesses: [] });
    return i.reply({ flags: E, content: '🟩 New Wordle! Guess with `/wordle` → **Guess**. You have 6 tries.\n🟩 right letter, right spot · 🟨 right letter, wrong spot · ⬛ not in the word' });
  }
  const g = games.get(key);
  if (!g) return i.reply({ flags: E, content: 'Start a game with `/wordle` → **Start**.' });
  const w = i.options.getString('word').toLowerCase();
  if (!/^[a-z]{5}$/.test(w)) return i.reply({ flags: E, content: 'Use 5 letters A-Z.' });
  g.guesses.push(w);
  const won = w === g.word, lost = !won && g.guesses.length >= 6;
  if (!won && !lost) return i.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`🟩 Wordle · ${g.guesses.length}/6`).setDescription(board(g))] });
  games.delete(key);
  stats.played++;
  if (won) { stats.wins++; stats.streak++; } else stats.streak = 0;
  store.save();
  let prize = '';
  if (won && license.has(i.guild, 'economy')) { const n = (7 - g.guesses.length) * 50; economy.addCoins(i.guildId, i.user.id, n); prize = ` +${economy.fmt(n)}`; }
  return i.reply({ embeds: [new EmbedBuilder().setColor(won ? 0x2ecc71 : 0xe74c3c)
    .setTitle(won ? `🎉 ${i.user.username} solved the Wordle in ${g.guesses.length}/6!${prize}` : `😢 ${i.user.username} didn't get it. The word was ${g.word.toUpperCase()}`)
    .setDescription(g.guesses.map(x => score(x, g.word)).join('\n'))] });
}

module.exports = {
  key: 'wordle',
  system: { name: 'Wordle', emoji: '🟩', price: 2, desc: 'Guess the 5 letter word in 6 tries, with streaks and coin prizes when Economy is on.', commands: ['wordle'], buttons: [] },
  commands, handleCommand,
};
