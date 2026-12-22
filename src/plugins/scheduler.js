// Scheduled messages: post a message once at a time, or repeat every X hours/days.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');
const { parseDuration } = require('../giveaways');

const E = MessageFlags.Ephemeral;
const jobs = id => (store.guild(id).scheduled ||= []);

const commands = [
  new SlashCommandBuilder().setName('schedule').setDescription('Scheduled messages').setDefaultMemberPermissions(P.ManageMessages)
    .addSubcommand(s => s.setName('add').setDescription('Schedule a message')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
      .addStringOption(o => o.setName('message').setDescription('Text (use \\n for new lines)').setRequired(true).setMaxLength(2000))
      .addStringOption(o => o.setName('in').setDescription('First post in, e.g. 10m, 2h, 1d').setRequired(true))
      .addStringOption(o => o.setName('repeat').setDescription('Repeat every, e.g. 1d, 12h (empty = once)'))
      .addBooleanOption(o => o.setName('embed').setDescription('Post as an embed')))
    .addSubcommand(s => s.setName('list').setDescription('Scheduled messages'))
    .addSubcommand(s => s.setName('remove').setDescription('Delete one').addIntegerOption(o => o.setName('number').setDescription('Number from the list').setRequired(true).setMinValue(1))),
].map(c => c.toJSON());

async function handleCommand(i) {
  const list = jobs(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'list') return i.reply({ flags: E, content: list.map((j, k) => `**${k + 1}.** <#${j.channelId}> · next <t:${Math.floor(j.next / 1000)}:R>${j.every ? ` · every ${Math.round(j.every / 36e5)}h` : ''}\n${j.text.slice(0, 80)}`).join('\n') || 'Nothing scheduled.' });
  if (sub === 'remove') {
    const n = i.options.getInteger('number');
    if (!list[n - 1]) return i.reply({ flags: E, content: 'No message with that number.' });
    list.splice(n - 1, 1); store.save();
    return i.reply({ flags: E, content: '🗑️ Removed.' });
  }
  if (list.length >= 25) return i.reply({ flags: E, content: 'Max 25 scheduled messages.' });
  const first = parseDuration(i.options.getString('in')), rep = i.options.getString('repeat');
  const every = rep ? parseDuration(rep) : null;
  if (!first) return i.reply({ flags: E, content: 'Invalid time for "in". Examples: 10m, 2h, 1d.' });
  if (rep && (!every || every < 30 * 6e4)) return i.reply({ flags: E, content: 'Repeat must be at least 30m.' });
  list.push({ channelId: i.options.getChannel('channel').id, text: i.options.getString('message').replace(/\\n/g, '\n'), next: Date.now() + first, every, embed: !!i.options.getBoolean('embed') });
  store.save();
  return i.reply({ flags: E, content: `⏰ Scheduled in ${i.options.getChannel('channel')} <t:${Math.floor((Date.now() + first) / 1000)}:R>${every ? `, then every ${rep}` : ''}.` });
}

function start(client, enabled) {
  setInterval(async () => {
    for (const g of client.guilds.cache.values()) {
      if (!enabled(g)) continue;
      const list = store.db.guilds[g.id]?.scheduled;
      if (!list?.length) continue;
      for (const j of [...list]) {
        if (j.next > Date.now()) continue;
        const ch = g.channels.cache.get(j.channelId);
        await ch?.send(j.embed ? { embeds: [new EmbedBuilder().setColor(0x5865f2).setDescription(j.text)] } : { content: j.text, allowedMentions: { parse: ['roles', 'users'] } }).catch(() => {});
        if (j.every) j.next += Math.ceil((Date.now() - j.next) / j.every) * j.every || j.every;
        else list.splice(list.indexOf(j), 1);
      }
      store.save();
    }
  }, 30000);
}

module.exports = {
  key: 'scheduler',
  system: { name: 'Scheduled Messages', emoji: '🗓️', price: 2, desc: 'Post messages at a set time, once or repeating every few hours or days, as text or embed.', commands: ['schedule'], buttons: [] },
  commands, handleCommand, start,
};
