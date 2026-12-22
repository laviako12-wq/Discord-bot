// Server stats: locked voice channels at the top that show member count, humans, bots, boosts and online.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const cfg = id => (store.guild(id).serverstats ||= { categoryId: null, channels: {} });

const COUNTERS = {
  members: { label: '👥 Members', get: g => g.memberCount },
  humans: { label: '🙋 Humans', get: g => g.members.cache.filter(m => !m.user.bot).size },
  bots: { label: '🤖 Bots', get: g => g.members.cache.filter(m => m.user.bot).size },
  boosts: { label: '💎 Boosts', get: g => g.premiumSubscriptionCount || 0 },
  channels: { label: '💬 Channels', get: g => g.channels.cache.filter(c => c.type !== ChannelType.GuildCategory).size },
  roles: { label: '🎭 Roles', get: g => g.roles.cache.size - 1 },
};

const commands = [
  new SlashCommandBuilder().setName('stats').setDescription('Server stats channels').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('setup').setDescription('Create the stats channels')
      .addBooleanOption(o => o.setName('humans').setDescription('Show humans (default yes)'))
      .addBooleanOption(o => o.setName('bots').setDescription('Show bots (default yes)'))
      .addBooleanOption(o => o.setName('boosts').setDescription('Show boosts (default yes)'))
      .addBooleanOption(o => o.setName('channels').setDescription('Show channels (default no)'))
      .addBooleanOption(o => o.setName('roles').setDescription('Show roles (default no)')))
    .addSubcommand(s => s.setName('remove').setDescription('Delete the stats channels')),
].map(c => c.toJSON());

const name = (k, g) => `${COUNTERS[k].label}: ${COUNTERS[k].get(g).toLocaleString('en-US')}`;

async function update(guild) {
  const c = store.db.guilds[guild.id]?.serverstats;
  if (!c?.categoryId) return;
  for (const [k, id] of Object.entries(c.channels)) {
    const ch = guild.channels.cache.get(id);
    const n = name(k, guild);
    if (ch && ch.name !== n) await ch.setName(n).catch(() => {});
  }
}

async function handleCommand(interaction) {
  const guild = interaction.guild;
  const c = cfg(guild.id);
  await interaction.deferReply({ flags: E });
  for (const id of [...Object.values(c.channels), c.categoryId]) await guild.channels.cache.get(id)?.delete().catch(() => {});
  c.channels = {}; c.categoryId = null;
  if (interaction.options.getSubcommand() === 'remove') { store.save(); return interaction.editReply('🗑️ Stats channels removed.'); }
  await guild.members.fetch().catch(() => {});
  const o = interaction.options;
  const want = ['members', ...['humans', 'bots', 'boosts'].filter(k => o.getBoolean(k) ?? true), ...['channels', 'roles'].filter(k => o.getBoolean(k) ?? false)];
  const lockedFor = [{ id: guild.roles.everyone.id, deny: [P.Connect], allow: [P.ViewChannel] }, { id: interaction.client.user.id, allow: [P.ViewChannel, P.ManageChannels, P.Connect] }];
  const cat = await guild.channels.create({ name: '📊 Server Stats', type: ChannelType.GuildCategory, position: 0, permissionOverwrites: lockedFor });
  for (const k of want) {
    const ch = await guild.channels.create({ name: name(k, guild), type: ChannelType.GuildVoice, parent: cat.id, permissionOverwrites: lockedFor });
    c.channels[k] = ch.id;
  }
  c.categoryId = cat.id; store.save();
  await cat.setPosition(0).catch(() => {});
  return interaction.editReply(`📊 Stats channels created at the top of the server. They update every 10 minutes.`);
}

function start(client, enabled) {
  setInterval(() => { for (const g of client.guilds.cache.values()) if (enabled(g)) update(g).catch(() => {}); }, 10 * 6e4);
}

module.exports = {
  key: 'serverstats',
  system: { name: 'Server Stats', emoji: '📊', price: 3, desc: 'Live counter channels at the top of the server: members, humans, bots, boosts, channels and roles.', commands: ['stats'], buttons: [] },
  commands, handleCommand, start,
};
