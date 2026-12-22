// ModMail: members DM the bot, staff answer in a private thread. Messages go both ways.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');
const license = require('../license');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).modmail ||= { channelId: null, roleId: null, open: {} }); // open: userId -> threadId
const target = () => (store.db.modmailTarget ||= {}); // userId -> guildId they chose

const commands = [
  new SlashCommandBuilder().setName('modmail').setDescription('ModMail')
    .addSubcommand(s => s.setName('setup').setDescription('Channel where ModMail threads open (staff)')
      .addChannelOption(o => o.setName('channel').setDescription('Staff-only text channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addRoleOption(o => o.setName('ping_role').setDescription('Role pinged on new ModMail')))
    .addSubcommand(s => s.setName('contact').setDescription('Send your DMs with the bot to this server\'s staff'))
    .addSubcommand(s => s.setName('close').setDescription('Close this ModMail thread (staff)')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const c = cfg(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'contact') {
    if (!c.channelId) return i.reply({ flags: E, content: 'ModMail is not set up here yet.' });
    target()[i.user.id] = i.guildId; store.save();
    await i.user.send(`📬 You are now talking to the staff of **${i.guild.name}**. Write your message here.`).catch(() => {});
    return i.reply({ flags: E, content: '📬 Done! Send me a DM and the staff will see it.' });
  }
  if (!i.memberPermissions.has(P.ManageMessages)) return i.reply({ flags: E, content: 'Staff only.' });
  if (sub === 'setup') {
    c.channelId = i.options.getChannel('channel').id; c.roleId = i.options.getRole('ping_role')?.id || null; store.save();
    return i.reply({ flags: E, content: `📬 ModMail threads open in <#${c.channelId}>. Members just DM the bot.` });
  }
  const uid = Object.keys(c.open).find(u => c.open[u] === i.channelId);
  if (!uid) return i.reply({ flags: E, content: 'Use this inside a ModMail thread.' });
  delete c.open[uid]; store.save();
  await i.client.users.fetch(uid).then(u => u.send(`📪 Your ModMail with **${i.guild.name}** was closed. DM me again any time.`)).catch(() => {});
  await i.reply({ content: `📪 Closed by ${i.user}.` });
  await i.channel.setArchived(true).catch(() => {});
}

// A DM to the bot: forward it to the right server's thread
async function onDirectMessage(msg, client) {
  const guilds = [];
  for (const g of client.guilds.cache.values()) {
    if (!license.has(g, 'modmail') || !cfg(g.id).channelId) continue;
    if (await g.members.fetch(msg.author.id).catch(() => null)) guilds.push(g);
  }
  if (!guilds.length) return;
  let g = guilds.find(x => x.id === target()[msg.author.id]) || (guilds.length === 1 ? guilds[0] : null);
  if (!g) return msg.reply(`📬 You are in several servers with ModMail. Run \`/modmail\` → **Contact** in the server you want to talk to, then DM me again.\n${guilds.map(x => `• ${x.name}`).join('\n')}`).catch(() => {});
  const c = cfg(g.id);
  const parent = g.channels.cache.get(c.channelId);
  if (!parent) return;
  let thread = c.open[msg.author.id] && await g.channels.fetch(c.open[msg.author.id]).catch(() => null);
  if (thread?.archived) await thread.setArchived(false).catch(() => {});
  if (!thread) {
    thread = await parent.threads.create({ name: `📬 ${msg.author.username}`.slice(0, 90), autoArchiveDuration: 10080 }).catch(() => null);
    if (!thread) return;
    c.open[msg.author.id] = thread.id; store.save();
    await thread.send({ content: c.roleId ? `<@&${c.roleId}>` : undefined, allowedMentions: { roles: c.roleId ? [c.roleId] : [] },
      embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('📬 New ModMail').setDescription(`From ${msg.author} (${msg.author.id})\nAccount created <t:${Math.floor(msg.author.createdTimestamp / 1000)}:R>\n\nReply in this thread and I send it to them. Close with \`/modmail\` → **Close**.`)] });
    await msg.reply(`📬 Your message was sent to the staff of **${g.name}**. They will answer here.`).catch(() => {});
  }
  await thread.send({ embeds: [new EmbedBuilder().setColor(0x99aab5).setAuthor({ name: msg.author.username, iconURL: msg.author.displayAvatarURL() })
    .setDescription(msg.content || '*No text*').setImage(msg.attachments.first()?.url || null)] });
  await msg.react('✅').catch(() => {});
}

// Staff wrote in a ModMail thread: send it to the member
async function onMessage(msg) {
  const c = cfg(msg.guild.id);
  const uid = Object.keys(c.open).find(u => c.open[u] === msg.channelId);
  if (!uid || msg.content.startsWith('!')) return; // messages starting with ! stay staff-only notes
  const u = await msg.client.users.fetch(uid).catch(() => null);
  const sent = u && await u.send({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setAuthor({ name: `${msg.guild.name} staff`, iconURL: msg.guild.iconURL() || undefined })
    .setDescription(msg.content || '*No text*').setImage(msg.attachments.first()?.url || null)] }).catch(() => null);
  await msg.react(sent ? '📨' : '⚠️').catch(() => {});
}

module.exports = {
  key: 'modmail',
  system: { name: 'ModMail', emoji: '📬', price: 4, desc: 'Members DM the bot and staff answer in a private thread. Two way messages, pings and staff notes.', commands: ['modmail'], buttons: [] },
  commands, handleCommand, cfg, onMessage, onDirectMessage,
};
