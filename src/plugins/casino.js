// Casino: blackjack, roulette, coin double or nothing and crash, betting server coins.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const economy = require('../economy');
const license = require('../license');

const E = MessageFlags.Ephemeral;
const games = new Map(); // userId -> blackjack state
const bet = o => o.addIntegerOption(x => x.setName('bet').setDescription('Coins to bet').setRequired(true).setMinValue(10).setMaxValue(100000));

const commands = [
  new SlashCommandBuilder().setName('casino').setDescription('Bet your server coins')
    .addSubcommand(s => bet(s.setName('blackjack').setDescription('Beat the dealer to 21')))
    .addSubcommand(s => bet(s.setName('roulette').setDescription('Red, black, green or a number'))
      .addStringOption(o => o.setName('on').setDescription('red, black, green, even, odd or a number 0-36').setRequired(true).setMaxLength(5)))
    .addSubcommand(s => bet(s.setName('double').setDescription('50/50: double or nothing')))
    .addSubcommand(s => bet(s.setName('crash').setDescription('Pick a multiplier, win if the rocket goes higher'))
      .addNumberOption(o => o.setName('cashout').setDescription('Cash out at, e.g. 2 = x2').setRequired(true).setMinValue(1.1).setMaxValue(50))),
].map(c => c.toJSON());

const card = () => { const v = [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 10, 10, 11][Math.floor(Math.random() * 13)]; return v; };
const total = h => { let t = h.reduce((a, b) => a + b, 0), aces = h.filter(x => x === 11).length; while (t > 21 && aces--) t -= 10; return t; };
const show = h => h.map(x => (x === 11 ? 'A' : x)).join(' ');

function take(i, amount) {
  const u = economy.user(i.guildId, i.user.id);
  if (u.coins < amount) return false;
  economy.addCoins(i.guildId, i.user.id, -amount);
  return true;
}

async function handleCommand(i) {
  if (!license.has(i.guild, 'economy')) return i.reply({ flags: E, content: 'The casino uses server coins, so the server needs the Economy system.' });
  const sub = i.options.getSubcommand(), b = i.options.getInteger('bet');
  if (sub === 'blackjack' && games.has(i.user.id)) return i.reply({ flags: E, content: 'Finish your current blackjack game first.' });
  if (!take(i, b)) return i.reply({ flags: E, content: `You don't have ${economy.fmt(b)}. Check \`/economy\` → **Balance**.` });
  const win = n => { economy.addCoins(i.guildId, i.user.id, n); return economy.user(i.guildId, i.user.id).coins; };

  if (sub === 'double') {
    const ok = Math.random() < 0.48;
    const bal = ok ? win(b * 2) : economy.user(i.guildId, i.user.id).coins;
    return i.reply({ content: `🪙 ${ok ? `**You won ${economy.fmt(b * 2)}!**` : `You lost ${economy.fmt(b)}.`} Balance: ${economy.fmt(bal)}` });
  }
  if (sub === 'crash') {
    const target = i.options.getNumber('cashout');
    const crash = Math.max(1, Math.floor((0.97 / (1 - Math.random())) * 100) / 100);
    const ok = crash >= target;
    const bal = ok ? win(Math.floor(b * target)) : economy.user(i.guildId, i.user.id).coins;
    return i.reply({ content: `🚀 The rocket crashed at **x${crash.toFixed(2)}**. ${ok ? `You cashed out at x${target} and won ${economy.fmt(Math.floor(b * target))}!` : `You needed x${target}. Lost ${economy.fmt(b)}.`} Balance: ${economy.fmt(bal)}` });
  }
  if (sub === 'roulette') {
    const on = i.options.getString('on').toLowerCase().trim();
    const n = Math.floor(Math.random() * 37);
    const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
    const color = n === 0 ? 'green' : RED.includes(n) ? 'red' : 'black';
    let mult = 0;
    if (/^\d+$/.test(on)) { if (Number(on) > 36) { win(b); return i.reply({ flags: E, content: 'Numbers are 0-36. Bet returned.' }); } mult = Number(on) === n ? 36 : 0; }
    else if (['red', 'black'].includes(on)) mult = on === color ? 2 : 0;
    else if (on === 'green') mult = n === 0 ? 14 : 0;
    else if (on === 'even' || on === 'odd') mult = n !== 0 && (n % 2 === 0) === (on === 'even') ? 2 : 0;
    else { win(b); return i.reply({ flags: E, content: 'Bet on red, black, green, even, odd or a number. Bet returned.' }); }
    const bal = mult ? win(b * mult) : economy.user(i.guildId, i.user.id).coins;
    return i.reply({ content: `🎡 The ball landed on **${n} ${color === 'red' ? '🔴' : color === 'black' ? '⚫' : '🟢'}**. ${mult ? `You won ${economy.fmt(b * mult)}!` : `You lost ${economy.fmt(b)}.`} Balance: ${economy.fmt(bal)}` });
  }
  // blackjack
  const g = { bet: b, player: [card(), card()], dealer: [card(), card()], guildId: i.guildId };
  games.set(i.user.id, g);
  setTimeout(() => games.delete(i.user.id), 5 * 6e4);
  if (total(g.player) === 21) return finish(i, g, 'reply');
  return i.reply(bjMessage(g, i.user.id));
}

function bjMessage(g, uid, result) {
  const e = new EmbedBuilder().setColor(result ? (result.win ? 0x2ecc71 : result.push ? 0x95a5a6 : 0xe74c3c) : 0x5865f2).setTitle('🃏 Blackjack')
    .addFields({ name: `You (${total(g.player)})`, value: show(g.player), inline: true },
      { name: `Dealer (${result ? total(g.dealer) : '?'})`, value: result ? show(g.dealer) : `${show([g.dealer[0]])} ?`, inline: true });
  if (result) e.setDescription(result.text);
  return { embeds: [e], components: result ? [] : [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`casino:hit:${uid}`).setLabel('Hit').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`casino:stand:${uid}`).setLabel('Stand').setStyle(ButtonStyle.Secondary))] };
}

async function finish(i, g, how) {
  games.delete(i.user.id);
  while (total(g.dealer) < 17) g.dealer.push(card());
  const p = total(g.player), d = total(g.dealer);
  let pay = 0, text;
  if (p > 21) text = `Bust! You lost ${economy.fmt(g.bet)}.`;
  else if (p === 21 && g.player.length === 2) { pay = Math.floor(g.bet * 2.5); text = `Blackjack! You won ${economy.fmt(pay)}.`; }
  else if (d > 21 || p > d) { pay = g.bet * 2; text = `You win ${economy.fmt(pay)}!`; }
  else if (p === d) { pay = g.bet; text = 'Push, your bet is returned.'; }
  else text = `Dealer wins. You lost ${economy.fmt(g.bet)}.`;
  if (pay) economy.addCoins(g.guildId, i.user.id, pay);
  const msg = bjMessage(g, i.user.id, { win: pay > g.bet, push: pay === g.bet, text: `${text} Balance: ${economy.fmt(economy.user(g.guildId, i.user.id).coins)}` });
  return how === 'reply' ? i.reply(msg) : i.update(msg);
}

async function handleButton(i) {
  const [, action, uid] = i.customId.split(':');
  if (i.user.id !== uid) return i.reply({ flags: E, content: 'This is not your game.' });
  const g = games.get(uid);
  if (!g) return i.update({ components: [] });
  if (action === 'hit') {
    g.player.push(card());
    if (total(g.player) >= 21) return finish(i, g, 'update');
    return i.update(bjMessage(g, uid));
  }
  return finish(i, g, 'update');
}

module.exports = {
  key: 'casino',
  system: { name: 'Casino', emoji: '🎰', price: 4, desc: 'Blackjack, roulette, crash and double or nothing with server coins (needs Economy).', commands: ['casino'], buttons: ['casino'] },
  commands, handleCommand, handleButton,
};
