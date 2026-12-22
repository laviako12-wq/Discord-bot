// Mass role: give or remove a role for everyone, only humans, only bots, or members with another role.
const { SlashCommandBuilder, PermissionFlagsBits: P, MessageFlags } = require('discord.js');

const E = MessageFlags.Ephemeral;
const running = new Set();

const commands = [
  new SlashCommandBuilder().setName('massrole').setDescription('Give or remove a role for many members').setDefaultMemberPermissions(P.ManageRoles)
    .addStringOption(o => o.setName('action').setDescription('Give or remove').setRequired(true).addChoices({ name: 'Give', value: 'add' }, { name: 'Remove', value: 'remove' }))
    .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))
    .addStringOption(o => o.setName('who').setDescription('Who (default: humans)').addChoices({ name: 'Everyone', value: 'all' }, { name: 'Humans', value: 'humans' }, { name: 'Bots', value: 'bots' }))
    .addRoleOption(o => o.setName('only_with').setDescription('Only members who have this role')),
].map(c => c.toJSON());

async function handleCommand(i) {
  if (running.has(i.guildId)) return i.reply({ flags: E, content: 'A mass role job is already running here.' });
  const role = i.options.getRole('role'), add = i.options.getString('action') === 'add', who = i.options.getString('who') || 'humans', withRole = i.options.getRole('only_with');
  if (role.managed || role.id === i.guild.id) return i.reply({ flags: E, content: 'That role can\'t be given by hand.' });
  if (role.position >= i.guild.members.me.roles.highest.position) return i.reply({ flags: E, content: '❌ That role is above my role. Move my role higher.' });
  if (role.permissions.has(P.Administrator) && add) return i.reply({ flags: E, content: '❌ For safety I won\'t give an Administrator role to many members.' });
  await i.deferReply({ flags: E });
  running.add(i.guildId);
  try {
    const members = (await i.guild.members.fetch()).filter(m => (who === 'all' || (who === 'bots') === m.user.bot) && (!withRole || m.roles.cache.has(withRole.id)) && m.roles.cache.has(role.id) !== add);
    await i.editReply(`⏳ ${add ? 'Giving' : 'Removing'} ${role} ${add ? 'to' : 'from'} **${members.size}** members. This takes about ${Math.ceil(members.size / 5)}s...`);
    let n = 0;
    for (const m of members.values()) {
      const ok = await (add ? m.roles.add(role, `Mass role by ${i.user.tag}`) : m.roles.remove(role, `Mass role by ${i.user.tag}`)).then(() => true).catch(() => false);
      if (ok) n++;
      await new Promise(r => setTimeout(r, 200));
    }
    return i.editReply(`✅ Done: ${role} ${add ? 'given to' : 'removed from'} **${n}** members.`);
  } finally { running.delete(i.guildId); }
}

module.exports = {
  key: 'massrole',
  system: { name: 'Mass Role', emoji: '👥', price: 2, desc: 'Give or remove a role for everyone, only humans, only bots, or members with another role, safely and slowly.', commands: ['massrole'], buttons: [] },
  commands, handleCommand,
};
