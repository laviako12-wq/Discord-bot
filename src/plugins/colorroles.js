// Color roles: members pick a name color from a list or any hex color.
const { SlashCommandBuilder, PermissionFlagsBits: P, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const COLORS = { red: 0xe74c3c, orange: 0xe67e22, yellow: 0xf1c40f, green: 0x2ecc71, teal: 0x1abc9c, blue: 0x3498db, purple: 0x9b59b6, pink: 0xff73fa, white: 0xffffff, black: 0x23272a };
const cfg = id => (store.guild(id).colors ||= { custom: false, roles: {} });

const commands = [
  new SlashCommandBuilder().setName('color').setDescription('Your name color')
    .addSubcommand(s => s.setName('pick').setDescription('Pick a color').addStringOption(o => o.setName('color').setDescription('Color').setRequired(true).addChoices(...Object.keys(COLORS).map(k => ({ name: k, value: k })))))
    .addSubcommand(s => s.setName('hex').setDescription('Any color, e.g. #ff8800 (if staff allow it)').addStringOption(o => o.setName('hex').setDescription('Hex color').setRequired(true).setMaxLength(7)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove your color'))
    .addSubcommand(s => s.setName('custom').setDescription('Allow any hex color (staff)').addBooleanOption(o => o.setName('allow').setDescription('Allow').setRequired(true))),
].map(c => c.toJSON());

async function clear(member, c) {
  const ids = new Set(Object.values(c.roles));
  for (const r of member.roles.cache.values()) if (ids.has(r.id) || r.name.startsWith('🎨 #')) await member.roles.remove(r).catch(() => {});
}

async function handleCommand(i) {
  const c = cfg(i.guildId), sub = i.options.getSubcommand(), g = i.guild, m = i.member;
  if (sub === 'custom') {
    if (!i.memberPermissions.has(P.ManageRoles)) return i.reply({ flags: E, content: 'You need Manage Roles.' });
    c.custom = i.options.getBoolean('allow'); store.save();
    return i.reply({ flags: E, content: `🎨 Custom hex colors are ${c.custom ? 'on' : 'off'}.` });
  }
  await i.deferReply({ flags: E });
  await clear(m, c);
  if (sub === 'remove') return i.editReply('🎨 Color removed.');
  let name, color;
  if (sub === 'pick') { name = `🎨 ${i.options.getString('color')}`; color = COLORS[i.options.getString('color')]; }
  else {
    if (!c.custom) return i.editReply('Custom colors are off here. Use `/color` → **Pick**.');
    const hex = i.options.getString('hex').replace('#', '').toLowerCase();
    if (!/^[0-9a-f]{6}$/.test(hex)) return i.editReply('Use a hex color like `#ff8800`.');
    name = `🎨 #${hex}`; color = parseInt(hex, 16);
  }
  let role = (c.roles[name] && g.roles.cache.get(c.roles[name])) || g.roles.cache.find(r => r.name === name);
  if (!role) {
    role = await g.roles.create({ name, colors: { primaryColor: color }, permissions: [], position: Math.max(1, g.members.me.roles.highest.position - 1) }).catch(() => null);
    if (!role) return i.editReply('❌ I could not create the role. Give me Manage Roles and move my role higher.');
    c.roles[name] = role.id; store.save();
  }
  await m.roles.add(role).catch(() => {});
  return i.editReply(`🎨 Your color is now ${role}.`);
}

module.exports = {
  key: 'colorroles',
  system: { name: 'Color Roles', emoji: '🎨', price: 2, desc: 'Members pick their name color from a list, or any hex color if staff allow it.', commands: ['color'], buttons: [] },
  commands, handleCommand, cfg,
};
