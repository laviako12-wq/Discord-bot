// Temp voice: join "➕ Join to Create" and the bot makes your own voice channel. It is deleted when empty.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).tempvoice ||= { hubId: null, categoryId: null, channels: {} });

const commands = [
  new SlashCommandBuilder().setName('tempvoice').setDescription('Join to Create voice channels').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('setup').setDescription('Create the "Join to Create" channel'))
    .addSubcommand(s => s.setName('off').setDescription('Turn it off')),
  new SlashCommandBuilder().setName('voice').setDescription('Control your temporary voice channel')
    .addSubcommand(s => s.setName('name').setDescription('Rename your channel').addStringOption(o => o.setName('name').setDescription('New name').setRequired(true).setMaxLength(90)))
    .addSubcommand(s => s.setName('limit').setDescription('User limit (0 = no limit)').addIntegerOption(o => o.setName('users').setDescription('Max users').setRequired(true).setMinValue(0).setMaxValue(99)))
    .addSubcommand(s => s.setName('lock').setDescription('Nobody new can join'))
    .addSubcommand(s => s.setName('unlock').setDescription('Everyone can join again'))
    .addSubcommand(s => s.setName('hide').setDescription('Hide your channel'))
    .addSubcommand(s => s.setName('show').setDescription('Show your channel again'))
    .addSubcommand(s => s.setName('permit').setDescription('Let a user join even when locked').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('kick').setDescription('Kick a user from your channel').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('claim').setDescription('Take over the channel if the owner left')),
].map(c => c.toJSON());

async function handleCommand(interaction) {
  const guild = interaction.guild;
  const c = cfg(guild.id);
  const sub = interaction.options.getSubcommand();
  if (interaction.commandName === 'tempvoice') {
    if (sub === 'off') {
      const hub = guild.channels.cache.get(c.hubId);
      if (hub) await hub.delete().catch(() => {});
      c.hubId = null; store.save();
      return interaction.reply({ flags: E, content: '🔊 Join to Create is off.' });
    }
    await interaction.deferReply({ flags: E });
    let cat = guild.channels.cache.get(c.categoryId);
    if (!cat) cat = await guild.channels.create({ name: '🔊 Temp Voice', type: ChannelType.GuildCategory });
    let hub = guild.channels.cache.get(c.hubId);
    if (!hub) hub = await guild.channels.create({ name: '➕ Join to Create', type: ChannelType.GuildVoice, parent: cat.id, userLimit: 1 });
    c.categoryId = cat.id; c.hubId = hub.id; store.save();
    return interaction.editReply(`🔊 Done. Join ${hub} and you get your own voice channel. Control it with \`/voice\` → **Name**.`);
  }

  const vc = interaction.member.voice.channel;
  const owned = vc && c.channels[vc.id];
  if (!owned) return interaction.reply({ flags: E, content: 'Join your temporary voice channel first.' });
  if (sub === 'claim') {
    if (vc.members.has(owned)) return interaction.reply({ flags: E, content: 'The owner is still in the channel.' });
    c.channels[vc.id] = interaction.user.id; store.save();
    return interaction.reply({ flags: E, content: '👑 The channel is yours now.' });
  }
  if (owned !== interaction.user.id) return interaction.reply({ flags: E, content: 'Only the channel owner can do that. If they left, use `/voice` → **Claim**.' });
  const everyone = guild.roles.everyone;
  const user = interaction.options.getUser('user');
  if (sub === 'name') await vc.setName(interaction.options.getString('name'));
  if (sub === 'limit') await vc.setUserLimit(interaction.options.getInteger('users'));
  if (sub === 'lock') await vc.permissionOverwrites.edit(everyone, { Connect: false });
  if (sub === 'unlock') await vc.permissionOverwrites.edit(everyone, { Connect: null });
  if (sub === 'hide') await vc.permissionOverwrites.edit(everyone, { ViewChannel: false });
  if (sub === 'show') await vc.permissionOverwrites.edit(everyone, { ViewChannel: null });
  if (sub === 'permit') await vc.permissionOverwrites.edit(user, { Connect: true, ViewChannel: true });
  if (sub === 'kick') {
    const m = vc.members.get(user.id);
    if (!m) return interaction.reply({ flags: E, content: 'That user is not in your channel.' });
    await m.voice.disconnect().catch(() => {});
  }
  return interaction.reply({ flags: E, content: '✅ Done.' });
}

async function onVoice(oldState, newState) {
  const guild = newState.guild;
  const c = cfg(guild.id);
  // Joined the hub: create a channel and move the member there
  if (newState.channelId && newState.channelId === c.hubId && newState.member && !newState.member.user.bot) {
    const m = newState.member;
    const ch = await guild.channels.create({
      name: `🔊 ${m.displayName}'s room`.slice(0, 100), type: ChannelType.GuildVoice, parent: c.categoryId || newState.channel.parentId,
      permissionOverwrites: [{ id: m.id, allow: [P.Connect, P.ViewChannel, P.MoveMembers, P.MuteMembers] }],
    }).catch(() => null);
    if (!ch) return;
    c.channels[ch.id] = m.id; store.save();
    await m.voice.setChannel(ch).catch(() => ch.delete().catch(() => {}));
  }
  // Left a temp channel: delete it when empty
  if (oldState.channelId && oldState.channelId !== newState.channelId && c.channels[oldState.channelId]) {
    const ch = oldState.channel || guild.channels.cache.get(oldState.channelId);
    if (!ch || ch.members.filter(x => !x.user.bot).size === 0) {
      if (ch) await ch.delete().catch(() => {});
      delete c.channels[oldState.channelId]; store.save();
    }
  }
}

// On start, clean up temp channels that emptied while the bot was offline
async function start(client) {
  for (const g of client.guilds.cache.values()) {
    const c = store.db.guilds[g.id]?.tempvoice;
    if (!c) continue;
    for (const id of Object.keys(c.channels)) {
      const ch = g.channels.cache.get(id);
      if (!ch) { delete c.channels[id]; continue; }
      if (ch.members.size === 0) { await ch.delete().catch(() => {}); delete c.channels[id]; }
    }
    store.save();
  }
}

module.exports = {
  key: 'tempvoice',
  system: { name: 'Temp Voice', emoji: '🔊', price: 4, desc: 'Join to Create: members get their own voice channel and can rename, lock, hide, limit and kick. Deleted when empty.', commands: ['tempvoice', 'voice'], buttons: [] },
  commands, handleCommand, onVoice, start,
};
