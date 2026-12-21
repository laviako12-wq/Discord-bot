// Button roles: a panel where members click buttons to get or remove roles.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');

const E = MessageFlags.Ephemeral;

const cmd = new SlashCommandBuilder().setName('rolepanel').setDescription('Create a panel where members pick roles with buttons')
  .setDefaultMemberPermissions(P.ManageRoles)
  .addStringOption(o => o.setName('title').setDescription('Panel title').setRequired(true).setMaxLength(200))
  .addRoleOption(o => o.setName('role1').setDescription('Role').setRequired(true));
for (let i = 2; i <= 10; i++) cmd.addRoleOption(o => o.setName(`role${i}`).setDescription('Role (optional)'));
cmd.addStringOption(o => o.setName('description').setDescription('Text in the panel').setMaxLength(1000))
  .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText));

const commands = [cmd.toJSON()];

async function handleCommand(interaction) {
  const roles = [];
  for (let i = 1; i <= 10; i++) { const r = interaction.options.getRole(`role${i}`); if (r && !roles.find(x => x.id === r.id)) roles.push(r); }
  const me = interaction.guild.members.me.roles.highest.position;
  const bad = roles.filter(r => r.managed || r.position >= me);
  if (bad.length) return interaction.reply({ flags: E, content: `❌ I cannot give these roles (move my role above them): ${bad.join(' ')}` });
  const rows = [];
  for (let i = 0; i < roles.length; i += 5) {
    rows.push(new ActionRowBuilder().addComponents(roles.slice(i, i + 5).map(r =>
      new ButtonBuilder().setCustomId(`rr:${r.id}`).setLabel(r.name.slice(0, 80)).setStyle(ButtonStyle.Secondary))));
  }
  const ch = interaction.options.getChannel('channel') || interaction.channel;
  await ch.send({
    embeds: [new EmbedBuilder().setColor(0x9b59b6).setTitle(interaction.options.getString('title'))
      .setDescription(interaction.options.getString('description') || 'Click a button to get a role. Click again to remove it.')],
    components: rows,
  });
  return interaction.reply({ flags: E, content: `✅ Panel sent to ${ch}` });
}

async function handleButton(interaction) {
  const roleId = interaction.customId.split(':')[1];
  const role = interaction.guild.roles.cache.get(roleId);
  if (!role) return interaction.reply({ flags: E, content: 'That role no longer exists.' });
  try {
    if (interaction.member.roles.cache.has(roleId)) {
      await interaction.member.roles.remove(role);
      return interaction.reply({ flags: E, content: `➖ Removed ${role}` });
    }
    await interaction.member.roles.add(role);
    return interaction.reply({ flags: E, content: `➕ You got ${role}` });
  } catch {
    return interaction.reply({ flags: E, content: 'I could not change that role. Ask an admin to move my role higher.' });
  }
}

module.exports = { commands, handleCommand, handleButton };
