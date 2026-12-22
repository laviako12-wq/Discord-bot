// Channel tools: auto threads, media only channels, auto delete after X time, auto publish announcements.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, MessageFlags } = require('discord.js');
const store = require('../storage');
const { parseDuration } = require('../giveaways');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).channelTools ||= { autothread: {}, mediaonly: {}, autodelete: {}, autopublish: {} });
const chOpt = o => o.addChannelOption(x => x.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true));
const onOff = o => o.addBooleanOption(x => x.setName('on').setDescription('On or off').setRequired(true));

const commands = [
  new SlashCommandBuilder().setName('channeltools').setDescription('Channel automation').setDefaultMemberPermissions(P.ManageChannels)
    .addSubcommand(s => onOff(chOpt(s.setName('autothread').setDescription('Open a thread on every message'))))
    .addSubcommand(s => onOff(chOpt(s.setName('mediaonly').setDescription('Only images, videos and links allowed'))))
    .addSubcommand(s => chOpt(s.setName('autodelete').setDescription('Delete messages after some time')).addStringOption(o => o.setName('after').setDescription('e.g. 30s, 10m, 1h. "off" to stop').setRequired(true)))
    .addSubcommand(s => onOff(chOpt(s.setName('autopublish').setDescription('Auto publish posts in an announcement channel'))))
    .addSubcommand(s => s.setName('list').setDescription('Show all channel tools')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const c = cfg(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'list') {
    const show = (k, f) => Object.entries(c[k]).map(([id, v]) => `<#${id}>${f ? ` (${f(v)})` : ''}`).join(', ') || 'none';
    return i.reply({ flags: E, content: `🧵 Auto thread: ${show('autothread')}\n🖼️ Media only: ${show('mediaonly')}\n🗑️ Auto delete: ${show('autodelete', v => `${Math.round(v / 1000)}s`)}\n📢 Auto publish: ${show('autopublish')}` });
  }
  const ch = i.options.getChannel('channel');
  if (sub === 'autodelete') {
    const t = i.options.getString('after').trim().toLowerCase();
    if (t === 'off') { delete c.autodelete[ch.id]; store.save(); return i.reply({ flags: E, content: `🗑️ Auto delete off in ${ch}.` }); }
    const ms = parseDuration(t);
    if (!ms || ms < 5000 || ms > 14 * 864e5) return i.reply({ flags: E, content: 'Use a time from 5s to 14d, e.g. 30s, 10m, 1h.' });
    c.autodelete[ch.id] = ms; store.save();
    return i.reply({ flags: E, content: `🗑️ Messages in ${ch} are deleted after ${t} (pinned messages stay).` });
  }
  if (sub === 'autopublish' && ch.type !== ChannelType.GuildAnnouncement) return i.reply({ flags: E, content: 'That only works in an announcement channel.' });
  if (i.options.getBoolean('on')) c[sub][ch.id] = true; else delete c[sub][ch.id];
  store.save();
  return i.reply({ flags: E, content: `✅ ${sub} is ${i.options.getBoolean('on') ? 'on' : 'off'} in ${ch}.` });
}

async function handleMessage(msg, fromBot) {
  const c = cfg(msg.guild.id), id = msg.channelId;
  if (c.autopublish[id] && msg.crosspostable) await msg.crosspost().catch(() => {});
  if (c.autodelete[id]) setTimeout(() => { if (!msg.pinned) msg.delete().catch(() => {}); }, c.autodelete[id]);
  if (fromBot) return;
  if (c.mediaonly[id]) {
    const media = msg.attachments.size || /https?:\/\/\S+/.test(msg.content) || msg.stickers.size;
    const staff = msg.member?.permissions.has(P.ManageMessages);
    if (!media && !staff) {
      await msg.delete().catch(() => {});
      const w = await msg.channel.send(`${msg.author}, this channel is for images, videos and links only. Talk in the thread!`).catch(() => null);
      if (w) setTimeout(() => w.delete().catch(() => {}), 6000);
      return;
    }
  }
  if (c.autothread[id] && !msg.hasThread && msg.channel.threads) {
    await msg.startThread({ name: (msg.content || `${msg.author.username}'s post`).slice(0, 80) || 'Thread', autoArchiveDuration: 1440 }).catch(() => {});
  }
}

module.exports = {
  key: 'channeltools',
  system: { name: 'Channel Tools', emoji: '🧰', price: 3, desc: 'Auto threads on every post, media only channels, auto delete after a set time and auto publish announcements.', commands: ['channeltools'], buttons: [] },
  commands, handleCommand, onMessage: m => handleMessage(m, false), onBotMessage: m => handleMessage(m, true),
};
