// Pets: adopt a pet, feed it and play with it. It levels up, and gets sad if you forget it.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const TYPES = { dog: '🐶', cat: '🐱', bunny: '🐰', fox: '🦊', panda: '🐼', dragon: '🐲', hamster: '🐹', parrot: '🦜' };
const pets = id => (store.guild(id).pets ||= {});
const H = 36e5;

const commands = [
  new SlashCommandBuilder().setName('pet').setDescription('Your pet')
    .addSubcommand(s => s.setName('adopt').setDescription('Adopt a pet')
      .addStringOption(o => o.setName('type').setDescription('Animal').setRequired(true).addChoices(...Object.keys(TYPES).map(k => ({ name: `${TYPES[k]} ${k}`, value: k }))))
      .addStringOption(o => o.setName('name').setDescription('Name').setRequired(true).setMaxLength(24)))
    .addSubcommand(s => s.setName('feed').setDescription('Feed your pet'))
    .addSubcommand(s => s.setName('play').setDescription('Play with your pet'))
    .addSubcommand(s => s.setName('view').setDescription('See a pet').addUserOption(o => o.setName('user').setDescription('Owner')))
    .addSubcommand(s => s.setName('leaderboard').setDescription('Highest level pets'))
    .addSubcommand(s => s.setName('release').setDescription('Say goodbye to your pet')),
].map(c => c.toJSON());

// Hunger and happiness drop 4 points per hour
function decay(p) {
  const h = (Date.now() - p.updated) / H;
  p.food = Math.max(0, p.food - h * 4); p.fun = Math.max(0, p.fun - h * 4); p.updated = Date.now();
  return p;
}
const bar = n => '🟩'.repeat(Math.round(n / 10)) + '⬛'.repeat(10 - Math.round(n / 10));
const mood = p => (p.food < 20 || p.fun < 20 ? '😢 Sad' : p.food > 70 && p.fun > 70 ? '😄 Very happy' : '🙂 OK');
const need = lvl => 50 + lvl * 25;

function addXp(p, n) {
  p.xp += n;
  let up = false;
  while (p.xp >= need(p.level)) { p.xp -= need(p.level); p.level++; up = true; }
  return up;
}

function card(p, owner) {
  return new EmbedBuilder().setColor(0xff9ff3).setTitle(`${TYPES[p.type]} ${p.name} · level ${p.level}`)
    .setDescription(`Owner: ${owner}\nMood: **${mood(p)}**`)
    .addFields({ name: '🍖 Food', value: `${bar(p.food)} ${Math.round(p.food)}%` }, { name: '🎾 Fun', value: `${bar(p.fun)} ${Math.round(p.fun)}%` },
      { name: '✨ XP', value: `${p.xp}/${need(p.level)}` });
}

async function handleCommand(i) {
  const all = pets(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'leaderboard') {
    const top = Object.entries(all).sort((a, b) => b[1].level - a[1].level || b[1].xp - a[1].xp).slice(0, 10);
    return i.reply({ embeds: [new EmbedBuilder().setColor(0xff9ff3).setTitle('🏆 Top pets').setDescription(top.map(([u, p], k) => `**${k + 1}.** ${TYPES[p.type]} **${p.name}** · lvl ${p.level} · <@${u}>`).join('\n') || 'No pets yet. `/pet` → **Adopt**')], allowedMentions: { parse: [] } });
  }
  if (sub === 'view') {
    const u = i.options.getUser('user') || i.user, p = all[u.id];
    if (!p) return i.reply({ flags: E, content: `${u.id === i.user.id ? 'You have' : `${u.username} has`} no pet. Adopt one with \`/pet\` → **Adopt**.` });
    decay(p); store.save();
    return i.reply({ embeds: [card(p, u)] });
  }
  if (sub === 'adopt') {
    if (all[i.user.id]) return i.reply({ flags: E, content: `You already have ${all[i.user.id].name}. Use \`/pet\` → **Release** first.` });
    all[i.user.id] = { type: i.options.getString('type'), name: i.options.getString('name'), level: 1, xp: 0, food: 80, fun: 80, updated: Date.now(), last: {} };
    store.save();
    return i.reply({ content: `🎉 You adopted ${TYPES[all[i.user.id].type]} **${all[i.user.id].name}**! Feed it and play with it every few hours.` });
  }
  const p = all[i.user.id];
  if (!p) return i.reply({ flags: E, content: 'You have no pet. Adopt one with `/pet` → **Adopt**.' });
  if (sub === 'release') { delete all[i.user.id]; store.save(); return i.reply({ content: `👋 ${p.name} went to live on a farm. Goodbye!` }); }
  decay(p);
  const wait = (p.last[sub] || 0) + 30 * 6e4 - Date.now();
  if (wait > 0) return i.reply({ flags: E, content: `⏳ ${p.name} needs a rest. Try again <t:${Math.floor((Date.now() + wait) / 1000)}:R>.` });
  p.last[sub] = Date.now();
  if (sub === 'feed') p.food = Math.min(100, p.food + 35); else p.fun = Math.min(100, p.fun + 35);
  const up = addXp(p, 15 + Math.floor(Math.random() * 15));
  store.save();
  return i.reply({ content: `${sub === 'feed' ? '🍖' : '🎾'} You ${sub === 'feed' ? 'fed' : 'played with'} **${p.name}**!${up ? ` 🎉 **Level up! ${p.name} is now level ${p.level}!**` : ''}`, embeds: [card(p, i.user)] });
}

module.exports = {
  key: 'pets',
  system: { name: 'Pets', emoji: '🐶', price: 3, desc: 'Adopt a pet, feed it and play with it. It levels up, gets sad if forgotten, and has a leaderboard.', commands: ['pet'], buttons: [] },
  commands, handleCommand,
};
