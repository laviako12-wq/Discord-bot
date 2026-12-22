// Activity stats: messages per member and per day, top chatters and the server's busiest days.
const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const store = require('../storage');

const st = id => (store.guild(id).activity ||= { users: {}, days: {}, channels: {} });
const day = () => new Date().toISOString().slice(0, 10);

const commands = [
  new SlashCommandBuilder().setName('activity').setDescription('Server activity stats')
    .addSubcommand(s => s.setName('server').setDescription('Messages in the last 7 days'))
    .addSubcommand(s => s.setName('top').setDescription('Top chatters').addStringOption(o => o.setName('period').setDescription('Period').addChoices({ name: 'Today', value: 'today' }, { name: 'All time', value: 'all' })))
    .addSubcommand(s => s.setName('me').setDescription('Your stats').addUserOption(o => o.setName('user').setDescription('Member'))),
].map(c => c.toJSON());

function onMessage(msg) {
  const s = st(msg.guild.id), d = day();
  const u = (s.users[msg.author.id] ||= { total: 0, today: 0, day: d });
  if (u.day !== d) { u.today = 0; u.day = d; }
  u.total++; u.today++;
  s.days[d] = (s.days[d] || 0) + 1;
  s.channels[msg.channelId] = (s.channels[msg.channelId] || 0) + 1;
  const keys = Object.keys(s.days).sort();
  while (keys.length > 60) delete s.days[keys.shift()];
  store.save();
}

async function handleCommand(i) {
  const s = st(i.guildId), sub = i.options.getSubcommand(), d = day();
  if (sub === 'server') {
    const last = [...Array(7)].map((_, k) => new Date(Date.now() - (6 - k) * 864e5).toISOString().slice(0, 10));
    const max = Math.max(1, ...last.map(x => s.days[x] || 0));
    const topCh = Object.entries(s.channels).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x3498db).setTitle('📊 Activity · last 7 days')
      .setDescription(last.map(x => `\`${x.slice(5)}\` ${'█'.repeat(Math.round((s.days[x] || 0) / max * 15)) || '▏'} ${s.days[x] || 0}`).join('\n'))
      .addFields({ name: '🔥 Busiest channels', value: topCh.map(([c, n]) => `<#${c}> · ${n}`).join('\n') || 'No data yet' })] });
  }
  if (sub === 'me') {
    const u = i.options.getUser('user') || i.user, x = s.users[u.id];
    const rank = Object.entries(s.users).sort((a, b) => b[1].total - a[1].total).findIndex(([id]) => id === u.id) + 1;
    return i.reply({ content: `💬 ${u}: **${x?.total || 0}** messages · today **${x?.day === d ? x.today : 0}** · rank **#${rank || '-'}**`, allowedMentions: { parse: [] } });
  }
  const today = i.options.getString('period') === 'today';
  const top = Object.entries(s.users).map(([id, x]) => [id, today ? (x.day === d ? x.today : 0) : x.total]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 10);
  return i.reply({ embeds: [new EmbedBuilder().setColor(0x3498db).setTitle(`💬 Top chatters · ${today ? 'today' : 'all time'}`)
    .setDescription(top.map(([id, n], k) => `**${k + 1}.** <@${id}> · ${n}`).join('\n') || 'No messages yet.')], allowedMentions: { parse: [] } });
}

module.exports = {
  key: 'activity',
  system: { name: 'Activity Stats', emoji: '📉', price: 2, desc: 'Message stats: top chatters today and all time, a 7 day graph and the busiest channels.', commands: ['activity'], buttons: [] },
  commands, handleCommand, onMessage,
};
