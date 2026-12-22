// Reputation: thank helpful members with +rep (once per 12h per giver).
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const rep = id => (store.guild(id).rep ||= { users: {}, last: {} });

const commands = [
  new SlashCommandBuilder().setName('rep').setDescription('Reputation')
    .addSubcommand(s => s.setName('give').setDescription('Give +1 rep').addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)).addStringOption(o => o.setName('reason').setDescription('Why').setMaxLength(150)))
    .addSubcommand(s => s.setName('check').setDescription('See rep').addUserOption(o => o.setName('user').setDescription('Member')))
    .addSubcommand(s => s.setName('leaderboard').setDescription('Most rep')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const r = rep(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'give') {
    const u = i.options.getUser('user');
    if (u.id === i.user.id || u.bot) return i.reply({ flags: E, content: 'You can\'t give rep to yourself or bots.' });
    const wait = (r.last[i.user.id] || 0) + 12 * 36e5 - Date.now();
    if (wait > 0) return i.reply({ flags: E, content: `⏳ You can give rep again <t:${Math.floor((Date.now() + wait) / 1000)}:R>.` });
    r.last[i.user.id] = Date.now(); r.users[u.id] = (r.users[u.id] || 0) + 1; store.save();
    const reason = i.options.getString('reason');
    return i.reply({ content: `⭐ ${i.user} gave **+1 rep** to ${u}${reason ? `: ${reason}` : ''}. They now have **${r.users[u.id]}** rep.` });
  }
  if (sub === 'check') { const u = i.options.getUser('user') || i.user; return i.reply({ flags: E, content: `⭐ ${u} has **${r.users[u.id] || 0}** rep.` }); }
  const top = Object.entries(r.users).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return i.reply({ embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('⭐ Reputation leaderboard').setDescription(top.map(([u, n], k) => `**${k + 1}.** <@${u}> · ${n}`).join('\n') || 'No rep yet.')], allowedMentions: { parse: [] } });
}

module.exports = {
  key: 'reputation',
  system: { name: 'Reputation', emoji: '⭐', price: 2, desc: 'Members thank helpful people with +rep. Cooldown, reasons and a leaderboard.', commands: ['rep'], buttons: [] },
  commands, handleCommand,
};
