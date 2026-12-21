// Games: rock paper scissors, tic tac toe, trivia, guess the number, slots, 8ball, coinflip, dice.
// When the server also has Economy, winners earn coins.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const license = require('./license');
const economy = require('./economy');

const E = MessageFlags.Ephemeral;
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const commands = [
  new SlashCommandBuilder().setName('rps').setDescription('Rock paper scissors against the bot'),
  new SlashCommandBuilder().setName('tictactoe').setDescription('Tic tac toe against a friend')
    .addUserOption(o => o.setName('opponent').setDescription('Who to play against').setRequired(true)),
  new SlashCommandBuilder().setName('trivia').setDescription('Answer a trivia question'),
  new SlashCommandBuilder().setName('guess').setDescription('Guess the number (1-100). Everyone in the channel can play!'),
  new SlashCommandBuilder().setName('slots').setDescription('Spin the slot machine')
    .addIntegerOption(o => o.setName('bet').setDescription('Coins to bet (needs Economy)').setMinValue(1)),
  new SlashCommandBuilder().setName('8ball').setDescription('Ask the magic 8 ball')
    .addStringOption(o => o.setName('question').setDescription('Your question').setRequired(true).setMaxLength(200)),
  new SlashCommandBuilder().setName('coinflip').setDescription('Flip a coin'),
  new SlashCommandBuilder().setName('dice').setDescription('Roll dice')
    .addIntegerOption(o => o.setName('sides').setDescription('Sides (default 6)').setMinValue(2).setMaxValue(1000))
    .addIntegerOption(o => o.setName('count').setDescription('How many dice (default 1)').setMinValue(1).setMaxValue(10)),
].map(c => c.toJSON());

function reward(interaction, userId, n) {
  if (!license.has(interaction.guild, 'economy')) return '';
  economy.addCoins(interaction.guildId, userId, n);
  return ` (+${economy.fmt(n)})`;
}

// ---------- Trivia ----------
const TRIVIA = [
  ['What is the largest planet in our solar system?', 'Jupiter', ['Saturn', 'Earth', 'Mars']],
  ['How many continents are there?', '7', ['5', '6', '8']],
  ['What gas do plants absorb from the air?', 'Carbon dioxide', ['Oxygen', 'Nitrogen', 'Helium']],
  ['Which animal is known as the King of the Jungle?', 'Lion', ['Tiger', 'Elephant', 'Gorilla']],
  ['What is 12 × 12?', '144', ['124', '132', '156']],
  ['Which company makes the PlayStation?', 'Sony', ['Microsoft', 'Nintendo', 'Sega']],
  ['What is the capital of Japan?', 'Tokyo', ['Kyoto', 'Osaka', 'Seoul']],
  ['How many legs does a spider have?', '8', ['6', '10', '12']],
  ['What is the hardest natural material?', 'Diamond', ['Gold', 'Iron', 'Quartz']],
  ['Which ocean is the biggest?', 'Pacific', ['Atlantic', 'Indian', 'Arctic']],
  ['What year did the first iPhone come out?', '2007', ['2005', '2009', '2010']],
  ['In Minecraft, what do you need to make a Nether portal?', 'Obsidian', ['Bedrock', 'Netherrack', 'Diamond']],
  ['How many players are on a soccer team on the field?', '11', ['9', '10', '12']],
  ['What is the fastest land animal?', 'Cheetah', ['Lion', 'Horse', 'Gazelle']],
  ['What color do you get by mixing blue and yellow?', 'Green', ['Purple', 'Orange', 'Brown']],
  ['Which planet is called the Red Planet?', 'Mars', ['Venus', 'Jupiter', 'Mercury']],
  ['How many minutes are in a day?', '1440', ['1240', '1360', '1600']],
  ['What is the main language of Brazil?', 'Portuguese', ['Spanish', 'English', 'French']],
  ['Who painted the Mona Lisa?', 'Leonardo da Vinci', ['Picasso', 'Van Gogh', 'Michelangelo']],
  ['What does CPU stand for?', 'Central Processing Unit', ['Computer Power Unit', 'Central Program Utility', 'Core Processing User']],
];
const triviaGames = new Map(); // messageId -> { answer, userId, done }

// ---------- Tic tac toe ----------
const tttGames = new Map(); // messageId -> { board, players:[x,o], turn }
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function tttRows(board, over = false) {
  return [0, 1, 2].map(r => new ActionRowBuilder().addComponents([0, 1, 2].map(c => {
    const i = r * 3 + c;
    const v = board[i];
    return new ButtonBuilder().setCustomId(`game:ttt:${i}`).setLabel(v || '\u200b')
      .setStyle(v === 'X' ? ButtonStyle.Danger : v === 'O' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(over || !!v);
  })));
}
const winner = b => LINES.find(([a, c, d]) => b[a] && b[a] === b[c] && b[a] === b[d]) ? 'win' : b.every(Boolean) ? 'draw' : null;

// ---------- Guess the number ----------
const guessGames = new Set(); // channelIds with a running game

async function handleCommand(interaction) {
  const name = interaction.commandName;

  if (name === 'coinflip') return interaction.reply(`🪙 It landed on **${pick(['Heads', 'Tails'])}**!`);
  if (name === 'dice') {
    const sides = interaction.options.getInteger('sides') || 6;
    const count = interaction.options.getInteger('count') || 1;
    const rolls = Array.from({ length: count }, () => rand(1, sides));
    return interaction.reply(`🎲 ${rolls.map(r => `**${r}**`).join(' + ')}${count > 1 ? ` = **${rolls.reduce((a, b) => a + b, 0)}**` : ''}`);
  }
  if (name === '8ball') {
    const answers = ['Yes, definitely.', 'It is certain.', 'Without a doubt.', 'Most likely.', 'Ask again later.', 'Cannot predict now.', 'Do not count on it.', 'My sources say no.', 'Very doubtful.', 'Outlook good.', 'Better not tell you now.', 'Absolutely not.'];
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x2c3e50).setTitle('🎱 Magic 8 Ball')
      .addFields({ name: 'Question', value: interaction.options.getString('question') }, { name: 'Answer', value: pick(answers) })] });
  }

  if (name === 'rps') {
    return interaction.reply({
      content: 'Rock, paper or scissors?',
      components: [new ActionRowBuilder().addComponents(
        ['🪨 Rock', '📄 Paper', '✂️ Scissors'].map((l, i) => new ButtonBuilder().setCustomId(`game:rps:${i}:${interaction.user.id}`).setLabel(l).setStyle(ButtonStyle.Primary)),
      )],
    });
  }

  if (name === 'slots') {
    const bet = interaction.options.getInteger('bet');
    const useEco = bet && license.has(interaction.guild, 'economy');
    if (bet && !useEco) return interaction.reply({ flags: E, content: 'Betting needs the Economy system. Spin without a bet.' });
    if (useEco && economy.user(interaction.guildId, interaction.user.id).coins < bet) return interaction.reply({ flags: E, content: 'You do not have enough coins.' });
    const icons = ['🍒', '🍋', '🍇', '🔔', '⭐', '💎'];
    const r = [pick(icons), pick(icons), pick(icons)];
    let mult = 0;
    if (r[0] === r[1] && r[1] === r[2]) mult = r[0] === '💎' ? 10 : 5;
    else if (r[0] === r[1] || r[1] === r[2] || r[0] === r[2]) mult = 2;
    let text = mult ? `🎉 You win${mult >= 5 ? ' BIG' : ''}!` : '😢 No luck this time.';
    if (useEco) {
      const change = mult ? bet * (mult - 1) : -bet;
      economy.addCoins(interaction.guildId, interaction.user.id, change);
      text += ` ${change >= 0 ? '+' : ''}${change} 🪙`;
    }
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(mult ? 0x2ecc71 : 0xe74c3c).setTitle('🎰 Slots').setDescription(`**[ ${r.join(' | ')} ]**\n\n${text}`)] });
  }

  if (name === 'trivia') {
    const [q, answer, wrong] = pick(TRIVIA);
    const options = [answer, ...wrong].sort(() => Math.random() - 0.5);
    await interaction.reply({
      embeds: [new EmbedBuilder().setColor(0x3498db).setTitle('❓ Trivia').setDescription(q).setFooter({ text: 'You have 20 seconds' })],
      components: [new ActionRowBuilder().addComponents(options.map((o, i) => new ButtonBuilder().setCustomId(`game:trivia:${i}`).setLabel(o.slice(0, 80)).setStyle(ButtonStyle.Secondary)))],
    });
    const msg = await interaction.fetchReply();
    triviaGames.set(msg.id, { answer, options, userId: interaction.user.id, done: false });
    setTimeout(async () => {
      const g = triviaGames.get(msg.id);
      if (!g || g.done) return;
      triviaGames.delete(msg.id);
      await interaction.editReply({ content: `⏰ Time is up! The answer was **${answer}**.`, components: [] }).catch(() => {});
    }, 20000);
    return;
  }

  if (name === 'tictactoe') {
    const opp = interaction.options.getUser('opponent');
    if (opp.bot || opp.id === interaction.user.id) return interaction.reply({ flags: E, content: 'Pick another member to play against.' });
    const board = Array(9).fill(null);
    await interaction.reply({ content: `❌ ${interaction.user} vs ⭕ ${opp}\nIt is ${interaction.user}'s turn (X)`, components: tttRows(board) });
    const msg = await interaction.fetchReply();
    tttGames.set(msg.id, { board, players: [interaction.user.id, opp.id], turn: 0 });
    setTimeout(() => tttGames.delete(msg.id), 15 * 6e4);
    return;
  }

  if (name === 'guess') {
    if (guessGames.has(interaction.channelId)) return interaction.reply({ flags: E, content: 'A game is already running in this channel.' });
    const n = rand(1, 100);
    guessGames.add(interaction.channelId);
    await interaction.reply({ embeds: [new EmbedBuilder().setColor(0x9b59b6).setTitle('🔢 Guess the Number')
      .setDescription('I picked a number between **1 and 100**. Type your guesses in the chat! You have 60 seconds.')] });
    const collector = interaction.channel.createMessageCollector({ filter: m => !m.author.bot && /^\d{1,3}$/.test(m.content.trim()), time: 60000 });
    let tries = 0;
    collector.on('collect', async m => {
      tries++;
      const g = Number(m.content.trim());
      if (g === n) {
        collector.stop('won');
        await m.reply(`🎉 ${m.author} got it! The number was **${n}** (${tries} guesses)${reward(interaction, m.author.id, 100)}`).catch(() => {});
      } else await m.react(g < n ? '⬆️' : '⬇️').catch(() => {});
    });
    collector.on('end', async (_, reason) => {
      guessGames.delete(interaction.channelId);
      if (reason !== 'won') await interaction.channel.send(`⏰ Time is up! The number was **${n}**.`).catch(() => {});
    });
  }
}

async function handleButton(interaction) {
  const [, game, a, b] = interaction.customId.split(':');

  if (game === 'rps') {
    if (interaction.user.id !== b) return interaction.reply({ flags: E, content: 'Start your own game with /rps' });
    const names = ['🪨 Rock', '📄 Paper', '✂️ Scissors'];
    const me = Number(a), bot = rand(0, 2);
    const result = me === bot ? 'draw' : (me - bot + 3) % 3 === 1 ? 'win' : 'lose';
    const text = result === 'win' ? `🎉 You win!${reward(interaction, interaction.user.id, 25)}` : result === 'lose' ? '😈 I win!' : '🤝 Draw!';
    return interaction.update({ content: `You: **${names[me]}**\nMe: **${names[bot]}**\n\n${text}`, components: [] });
  }

  if (game === 'trivia') {
    const g = triviaGames.get(interaction.message.id);
    if (!g || g.done) return interaction.reply({ flags: E, content: 'This question is over.' });
    if (interaction.user.id !== g.userId) return interaction.reply({ flags: E, content: 'Start your own question with /trivia' });
    g.done = true;
    triviaGames.delete(interaction.message.id);
    const chosen = g.options[Number(a)];
    const right = chosen === g.answer;
    return interaction.update({
      content: right ? `✅ Correct! **${g.answer}**${reward(interaction, interaction.user.id, 50)}` : `❌ Wrong! The answer was **${g.answer}**.`,
      components: [],
    });
  }

  if (game === 'ttt') {
    const g = tttGames.get(interaction.message.id);
    if (!g) return interaction.reply({ flags: E, content: 'This game is over.' });
    if (!g.players.includes(interaction.user.id)) return interaction.reply({ flags: E, content: 'You are not in this game.' });
    if (g.players[g.turn] !== interaction.user.id) return interaction.reply({ flags: E, content: 'Wait for your turn.' });
    const i = Number(a);
    if (g.board[i]) return interaction.reply({ flags: E, content: 'That square is taken.' });
    g.board[i] = g.turn === 0 ? 'X' : 'O';
    const res = winner(g.board);
    if (res) {
      tttGames.delete(interaction.message.id);
      const text = res === 'win' ? `🏆 <@${interaction.user.id}> wins!${reward(interaction, interaction.user.id, 75)}` : '🤝 It is a draw!';
      return interaction.update({ content: text, components: tttRows(g.board, true) });
    }
    g.turn = 1 - g.turn;
    return interaction.update({ content: `❌ <@${g.players[0]}> vs ⭕ <@${g.players[1]}>\nIt is <@${g.players[g.turn]}>'s turn (${g.turn === 0 ? 'X' : 'O'})`, components: tttRows(g.board) });
  }
}

module.exports = { commands, handleCommand, handleButton };
