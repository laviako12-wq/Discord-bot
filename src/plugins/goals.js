// Server Goals: a live progress bar for members, boosts or messages ("500 members!"). Celebrates when reached.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags, PermissionFlagsBits: P, ChannelType } = require('discord.js');
const store = require('../storage');
const { bar } = require('./util_day');

const E = MessageFlags.Ephemeral;
const data = id => (store.guild(id).goals ||= { next: 1, list: {} });
const TYPES = { members: '👥 Members', boosts: '🚀 Boosts', messages: '💬 Messages' };

function current(guild, g) {
  if (g.type === 'members') return guild.memberCount;
  if (g.type === 'boosts') return guild.premiumSubscriptionCount || 0;
  return g.count || 0;
}
function embed(guild, g) {
  const cur = current(guild, g), done = cur >= g.target;
  return new EmbedBuilder().setColor(done ? 0x57f287 : 0x5865f2).setTitle(`🎯 ${g.title}`)
    .setDescription(`${TYPES[g.type]}: **${cur.toLocaleString()} / ${g.target.toLocaleString()}**\n${bar(cur, g.target, 15)} ${Math.min(100, Math.floor((cur / g.target) * 100))}%${done ? '\n\n🎉 **Goal reached! Thank you all!**' : ''}`)
    .setFooter({ text: `Goal #${g.id} · updates every 5 minutes` }).setTimestamp();
}
async function update(guild, g) {
  const ch = guild.channels.cache.get(g.channelId);
  const m = ch && await ch.messages.fetch(g.messageId).catch(() => null);
  if (m) await m.edit({ embeds: [embed(guild, g)] }).catch(() => {});
  if (!g.done && current(guild, g) >= g.target) {
    g.done = true; store.save();
    await ch?.send({ content: '@here', embeds: [new EmbedBuilder().setColor(0x57f287).setTitle('🎉 Goal reached!').setDescription(`We hit **${g.target.toLocaleString()} ${g.type}**: ${g.title}. Thank you everyone! 🥳`)], allowedMentions: { parse: ['everyone'] } }).catch(() => {});
  }
}

const commands = [
  new SlashCommandBuilder().setName('goal').setDescription('Server goals with a live progress bar').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('create').setDescription('New goal')
      .addStringOption(o => o.setName('type').setDescription('What to count').setRequired(true).addChoices(...Object.entries(TYPES).map(([value, name]) => ({ name, value }))))
      .addIntegerOption(o => o.setName('target').setDescription('Number to reach').setRequired(true).setMinValue(1))
      .addStringOption(o => o.setName('title').setDescription('Title, e.g. Road to 1000!').setMaxLength(100))
      .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand(s => s.setName('list').setDescription('All goals'))
    .addSubcommand(s => s.setName('delete').setDescription('Delete a goal').addIntegerOption(o => o.setName('id').setDescription('Goal number').setRequired(true))),
].map(c => c.toJSON());

async function handleCommand(i) {
  const d = data(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'list') return i.reply({ flags: E, content: Object.values(d.list).map(g => `**#${g.id}** ${g.title} · ${current(i.guild, g)}/${g.target} ${g.type}${g.done ? ' ✅' : ''} · <#${g.channelId}>`).join('\n') || 'No goals. Make one with `/goal` → **Create**.' });
  if (sub === 'delete') {
    const g = d.list[i.options.getInteger('id')];
    if (!g) return i.reply({ flags: E, content: 'No goal with that number.' });
    const m = await i.guild.channels.cache.get(g.channelId)?.messages.fetch(g.messageId).catch(() => null);
    if (m) await m.delete().catch(() => {});
    delete d.list[g.id]; store.save();
    return i.reply({ flags: E, content: `🗑️ Goal #${g.id} deleted.` });
  }
  const ch = i.options.getChannel('channel') || i.channel;
  const g = await createGoal(i.guild, ch, i.options.getString('type'), i.options.getInteger('target'), i.options.getString('title'));
  if (!g) return i.reply({ flags: E, content: `❌ I can't send messages in ${ch}.` });
  return i.reply({ flags: E, content: `🎯 Goal #${g.id} posted in ${ch}.` });
}

async function createGoal(guild, ch, type, target, title) {
  const d = data(guild.id);
  const g = { id: d.next, type, target, title: title || `Road to ${target.toLocaleString()} ${type}!`, channelId: ch.id, count: 0, done: false };
  const sent = await ch.send({ embeds: [embed(guild, g)] }).catch(() => null);
  if (!sent) return null;
  d.next++; g.messageId = sent.id; d.list[g.id] = g; store.save();
  return g;
}

async function onMessage(msg) {
  const list = store.db.guilds[msg.guild.id]?.goals?.list;
  if (!list) return;
  for (const g of Object.values(list)) if (g.type === 'messages' && !g.done) g.count++;
}
async function onMemberAdd(m) { for (const g of Object.values(data(m.guild.id).list)) if (g.type === 'members' && !g.done && m.guild.memberCount >= g.target) await update(m.guild, g); }

function start(client, enabled) {
  setInterval(async () => {
    for (const guild of client.guilds.cache.values()) {
      if (!enabled(guild)) continue;
      const list = store.db.guilds[guild.id]?.goals?.list;
      for (const g of Object.values(list || {})) await update(guild, g).catch(() => {});
    }
    store.save();
  }, 5 * 6e4);
}

module.exports = {
  key: 'goals',
  system: { name: 'Server Goals', emoji: '🎯', price: 2, desc: 'Live progress bars for member, boost or message goals ("Road to 1000!"). Updates by itself and celebrates when the goal is reached.', commands: ['goal'], buttons: [] },
  commands, handleCommand, onMessage, onMemberAdd, start, createGoal,
};
