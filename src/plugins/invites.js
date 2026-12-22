// Invite tracker: who invited each new member, invite counts, leaderboard and a join message.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const cache = new Map(); // guildId -> Map(code -> uses)
const cfg = id => (store.guild(id).invites ||= { channelId: null, users: {}, joinedBy: {} });
const stats = (c, id) => (c.users[id] ||= { joins: 0, left: 0, fake: 0, bonus: 0 });
const total = s => s.joins - s.left - s.fake + s.bonus;

const commands = [
  new SlashCommandBuilder().setName('invites').setDescription('Invite tracker')
    .addSubcommand(s => s.setName('check').setDescription('How many people someone invited').addUserOption(o => o.setName('user').setDescription('User')))
    .addSubcommand(s => s.setName('leaderboard').setDescription('Top inviters'))
    .addSubcommand(s => s.setName('who').setDescription('Who invited a member').addUserOption(o => o.setName('user').setDescription('Member').setRequired(true)))
    .addSubcommand(s => s.setName('setup').setDescription('Channel for "X joined, invited by Y" messages (staff)')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName('bonus').setDescription('Add or remove bonus invites (staff)')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
      .addIntegerOption(o => o.setName('amount').setDescription('Amount, negative to remove').setRequired(true))),
].map(c => c.toJSON());

async function fetchInvites(guild) {
  const list = await guild.invites.fetch().catch(() => null);
  if (!list) return null;
  const m = new Map(list.map(i => [i.code, i.uses || 0]));
  if (guild.vanityURLCode) {
    const v = await guild.fetchVanityData().catch(() => null);
    if (v) m.set('vanity', v.uses);
  }
  return m;
}

async function handleCommand(interaction) {
  const c = cfg(interaction.guildId);
  const sub = interaction.options.getSubcommand();
  if (sub === 'check') {
    const u = interaction.options.getUser('user') || interaction.user;
    const s = stats(c, u.id);
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`📨 ${u.username}'s invites`)
      .setDescription(`**${total(s)}** invites\n✅ ${s.joins} joined · 👋 ${s.left} left · ⚠️ ${s.fake} fake · 🎁 ${s.bonus} bonus`)] });
  }
  if (sub === 'leaderboard') {
    const top = Object.entries(c.users).sort((a, b) => total(b[1]) - total(a[1])).slice(0, 10);
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('🏆 Top inviters')
      .setDescription(top.map(([u, s], i) => `**${i + 1}.** <@${u}> · **${total(s)}** invites`).join('\n') || 'No invites tracked yet.')] });
  }
  if (sub === 'who') {
    const u = interaction.options.getUser('user');
    const by = c.joinedBy[u.id];
    return interaction.reply({ flags: E, content: by ? `${u} was invited by ${by === 'vanity' ? 'the vanity link' : `<@${by}>`}.` : `I don't know who invited ${u}.` });
  }
  if (!interaction.memberPermissions.has(P.ManageGuild)) return interaction.reply({ flags: E, content: 'You need Manage Server for that.' });
  if (sub === 'setup') {
    c.channelId = interaction.options.getChannel('channel').id; store.save();
    return interaction.reply({ flags: E, content: `✅ Join messages with the inviter go to <#${c.channelId}>.` });
  }
  const u = interaction.options.getUser('user');
  stats(c, u.id).bonus += interaction.options.getInteger('amount'); store.save();
  return interaction.reply({ flags: E, content: `✅ ${u} now has **${total(stats(c, u.id))}** invites.` });
}

async function onMemberAdd(member) {
  const guild = member.guild;
  const before = cache.get(guild.id);
  const after = await fetchInvites(guild);
  if (after) cache.set(guild.id, after);
  if (!before || !after) return;
  let code = null;
  for (const [k, uses] of after) if (uses > (before.get(k) || 0)) { code = k; break; }
  const c = cfg(guild.id);
  let inviter = null;
  if (code === 'vanity') inviter = 'vanity';
  else if (code) inviter = (await guild.invites.fetch(code).catch(() => null))?.inviter?.id || null;
  if (inviter) {
    c.joinedBy[member.id] = inviter;
    if (inviter !== 'vanity') {
      const s = stats(c, inviter);
      if (Date.now() - member.user.createdTimestamp < 7 * 864e5) s.fake++; else s.joins++;
    }
    store.save();
  }
  const ch = c.channelId && guild.channels.cache.get(c.channelId);
  if (ch) {
    const text = !inviter ? `📥 ${member} joined. I couldn't tell who invited them.`
      : inviter === 'vanity' ? `📥 ${member} joined using the vanity link.`
        : `📥 ${member} joined, invited by <@${inviter}> (now **${total(stats(c, inviter))}** invites).`;
    await ch.send({ content: text, allowedMentions: { users: [member.id] } }).catch(() => {});
  }
}

async function onMemberRemove(member) {
  const c = cfg(member.guild.id);
  const by = c.joinedBy[member.id];
  if (by && by !== 'vanity') { stats(c, by).left++; store.save(); }
}

async function onInviteChange(invite) {
  if (!invite.guild) return;
  const g = invite.client.guilds.cache.get(invite.guild.id);
  if (g) { const m = await fetchInvites(g); if (m) cache.set(g.id, m); }
}

async function start(client, enabled) {
  for (const g of client.guilds.cache.values()) {
    if (!enabled(g)) continue;
    const m = await fetchInvites(g);
    if (m) cache.set(g.id, m);
  }
}

module.exports = {
  key: 'invites',
  system: { name: 'Invite Tracker', emoji: '📨', price: 4, desc: 'Tracks who invited each member, counts real, left and fake invites, leaderboard and join messages.', commands: ['invites'], buttons: [] },
  commands, handleCommand, cfg, onMemberAdd, onMemberRemove, onInviteCreate: onInviteChange, onInviteDelete: onInviteChange, start,
};
