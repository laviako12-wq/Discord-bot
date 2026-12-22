// Anti-Raid: stops join floods, very new accounts and ghost pings. Lockdown with one command.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');
const { sendLog } = require('../util');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).antiraid ||= { joins: 8, seconds: 10, minAgeDays: 0, action: 'kick', ghostPing: true, locked: false });
const recent = new Map(); // guildId -> join timestamps

const commands = [
  new SlashCommandBuilder().setName('antiraid').setDescription('Raid protection').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('config').setDescription('Settings')
      .addIntegerOption(o => o.setName('joins').setDescription('Raid = this many joins... (default 8)').setMinValue(3).setMaxValue(50))
      .addIntegerOption(o => o.setName('seconds').setDescription('...in this many seconds (default 10)').setMinValue(3).setMaxValue(120))
      .addIntegerOption(o => o.setName('min_account_age').setDescription('Kick accounts younger than X days (0 = off)').setMinValue(0).setMaxValue(60))
      .addStringOption(o => o.setName('action').setDescription('What to do with raiders').addChoices({ name: 'Kick', value: 'kick' }, { name: 'Ban', value: 'ban' }, { name: 'Timeout 1 day', value: 'timeout' }))
      .addBooleanOption(o => o.setName('ghost_ping').setDescription('Show who deleted a message with a mention')))
    .addSubcommand(s => s.setName('lockdown').setDescription('Lock every text channel now'))
    .addSubcommand(s => s.setName('unlock').setDescription('End the lockdown'))
    .addSubcommand(s => s.setName('status').setDescription('Current settings')),
].map(c => c.toJSON());

async function lockdown(guild, lock, by) {
  const c = cfg(guild.id);
  let n = 0;
  for (const ch of guild.channels.cache.filter(x => x.type === ChannelType.GuildText).values()) {
    const ok = await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: lock ? false : null }, { reason: `Anti-raid ${lock ? 'lockdown' : 'unlock'} by ${by}` }).then(() => true).catch(() => false);
    if (ok) n++;
  }
  c.locked = lock; store.save();
  await sendLog(guild, new EmbedBuilder().setColor(lock ? 0xe74c3c : 0x2ecc71).setTitle(lock ? '🔒 Server lockdown' : '🔓 Lockdown ended').setDescription(`${n} channels · by ${by}`));
  return n;
}

async function handleCommand(i) {
  const c = cfg(i.guildId), sub = i.options.getSubcommand(), o = i.options;
  if (sub === 'lockdown' || sub === 'unlock') {
    await i.deferReply({ flags: E });
    const n = await lockdown(i.guild, sub === 'lockdown', i.user.tag);
    return i.editReply(sub === 'lockdown' ? `🔒 Locked ${n} channels. Use \`/antiraid\` → **Unlock** when it is safe.` : `🔓 Unlocked ${n} channels.`);
  }
  if (sub === 'config') {
    if (o.getInteger('joins')) c.joins = o.getInteger('joins');
    if (o.getInteger('seconds')) c.seconds = o.getInteger('seconds');
    if (o.getInteger('min_account_age') !== null) c.minAgeDays = o.getInteger('min_account_age');
    if (o.getString('action')) c.action = o.getString('action');
    if (o.getBoolean('ghost_ping') !== null) c.ghostPing = o.getBoolean('ghost_ping');
    store.save();
  }
  return i.reply({ flags: E, content: `🛡️ **Anti-Raid**\nRaid = **${c.joins}** joins in **${c.seconds}s** → auto lockdown and **${c.action}** the raiders\nMin account age: **${c.minAgeDays ? `${c.minAgeDays} days` : 'off'}**\nGhost ping alerts: **${c.ghostPing ? 'on' : 'off'}**\nLockdown now: **${c.locked ? 'yes' : 'no'}**\n\nAlerts go to the log channel (\`/settings logs\`).` });
}

async function punish(member, c, reason) {
  if (c.action === 'ban') return member.ban({ reason }).catch(() => {});
  if (c.action === 'timeout') return member.timeout(864e5, reason).catch(() => {});
  return member.kick(reason).catch(() => {});
}

async function onMemberAdd(member) {
  const c = cfg(member.guild.id);
  const ageDays = (Date.now() - member.user.createdTimestamp) / 864e5;
  if (c.minAgeDays && ageDays < c.minAgeDays && !member.user.bot) {
    await member.send(`Your account is too new to join **${member.guild.name}**. Try again in a few days.`).catch(() => {});
    await punish(member, { action: 'kick' }, `Anti-raid: account younger than ${c.minAgeDays} days`);
    return sendLog(member.guild, new EmbedBuilder().setColor(0xe67e22).setDescription(`🛡️ Kicked ${member.user.tag}: account is ${ageDays.toFixed(1)} days old.`));
  }
  const now = Date.now();
  const list = (recent.get(member.guild.id) || []).filter(t => now - t.at < c.seconds * 1000);
  list.push({ at: now, member });
  recent.set(member.guild.id, list);
  if (list.length >= c.joins) {
    recent.set(member.guild.id, []);
    if (!c.locked) await lockdown(member.guild, true, 'Anti-raid (automatic)');
    for (const x of list) await punish(x.member, c, 'Anti-raid: join flood');
    await sendLog(member.guild, new EmbedBuilder().setColor(0xe74c3c).setTitle('🚨 Raid detected').setDescription(`${list.length} joins in ${c.seconds}s. The server is locked and the raiders got: **${c.action}**.\nUnlock with \`/antiraid\` → **Unlock**.`));
  }
}

// Message with a mention deleted within 1 minute: tell the channel who ghost pinged
async function onMessageDelete(msg) {
  if (!msg.guild || msg.partial || msg.author?.bot || !cfg(msg.guild.id).ghostPing) return;
  const pinged = msg.mentions?.users?.filter(u => u.id !== msg.author.id && !u.bot);
  if (!pinged?.size || Date.now() - msg.createdTimestamp > 60000) return;
  await msg.channel.send({ embeds: [new EmbedBuilder().setColor(0xe67e22).setTitle('👻 Ghost ping')
    .setDescription(`${msg.author} pinged ${pinged.map(u => `${u}`).join(', ')} and deleted the message.\n> ${(msg.content || '').slice(0, 300)}`)], allowedMentions: { parse: [] } }).catch(() => {});
}

module.exports = {
  key: 'antiraid',
  system: { name: 'Anti-Raid', emoji: '🛡️', price: 4, desc: 'Detects join floods and auto locks the server, kicks very new accounts, one command lockdown and ghost ping alerts.', commands: ['antiraid'], buttons: [] },
  commands, handleCommand, cfg, onMemberAdd, onMessageDelete,
};
