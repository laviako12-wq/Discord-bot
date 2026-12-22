// Temp roles: give a role for a set time. The bot removes it when the time is up.
const { SlashCommandBuilder, PermissionFlagsBits: P, MessageFlags } = require('discord.js');
const store = require('../storage');
const { parseDuration } = require('../giveaways');

const E = MessageFlags.Ephemeral;
const list = () => (store.db.tempRoles ||= []);

const commands = [
  new SlashCommandBuilder().setName('temprole').setDescription('Roles that expire').setDefaultMemberPermissions(P.ManageRoles)
    .addSubcommand(s => s.setName('give').setDescription('Give a role for some time')
      .addUserOption(o => o.setName('user').setDescription('Member').setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true))
      .addStringOption(o => o.setName('time').setDescription('How long, e.g. 1h, 7d').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('Active temp roles')),
].map(c => c.toJSON());

async function handleCommand(i) {
  if (i.options.getSubcommand() === 'list') {
    const mine = list().filter(x => x.guildId === i.guildId).sort((a, b) => a.until - b.until).slice(0, 25);
    return i.reply({ flags: E, content: mine.map(x => `<@${x.userId}> · <@&${x.roleId}> · ends <t:${Math.floor(x.until / 1000)}:R>`).join('\n') || 'No temp roles.' });
  }
  const u = i.options.getUser('user'), role = i.options.getRole('role'), ms = parseDuration(i.options.getString('time'));
  if (!ms || ms > 365 * 864e5) return i.reply({ flags: E, content: 'Invalid time. Examples: 30m, 2h, 7d.' });
  if (role.position >= i.guild.members.me.roles.highest.position || role.managed) return i.reply({ flags: E, content: '❌ I can\'t give that role. Move my role higher.' });
  const m = await i.guild.members.fetch(u.id).catch(() => null);
  if (!m) return i.reply({ flags: E, content: 'That user is not in the server.' });
  await m.roles.add(role, `Temp role by ${i.user.tag}`);
  store.db.tempRoles = list().filter(x => !(x.guildId === i.guildId && x.userId === u.id && x.roleId === role.id));
  list().push({ guildId: i.guildId, userId: u.id, roleId: role.id, until: Date.now() + ms });
  store.save();
  return i.reply({ flags: E, content: `✅ ${u} has ${role} until <t:${Math.floor((Date.now() + ms) / 1000)}:F>.` });
}

function start(client) {
  setInterval(async () => {
    const due = list().filter(x => x.until <= Date.now());
    if (!due.length) return;
    store.db.tempRoles = list().filter(x => x.until > Date.now()); store.save();
    for (const x of due) {
      const g = client.guilds.cache.get(x.guildId);
      const m = g && await g.members.fetch(x.userId).catch(() => null);
      if (m) await m.roles.remove(x.roleId, 'Temp role expired').catch(() => {});
    }
  }, 60000);
}

module.exports = {
  key: 'temproles',
  system: { name: 'Temp Roles', emoji: '⌛', price: 2, desc: 'Give a role for 1 hour, 7 days or any time. The bot removes it automatically when it ends.', commands: ['temprole'], buttons: [] },
  commands, handleCommand, start,
};
