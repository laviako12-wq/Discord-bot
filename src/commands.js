const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

const commands = [
  new SlashCommandBuilder()
    .setName('ticket-setup')
    .setDescription('Set up the ticket system and send the "open ticket" panel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(o => o.setName('channel').setDescription('Channel for the panel').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addRoleOption(o => o.setName('staff_role').setDescription('Staff role that sees the tickets').setRequired(true))
    .addChannelOption(o => o.setName('category').setDescription('Category for ticket channels (optional)').addChannelTypes(ChannelType.GuildCategory))
    .addChannelOption(o => o.setName('log_channel').setDescription('Channel for closed ticket transcripts (optional)').addChannelTypes(ChannelType.GuildText))
    .addStringOption(o => o.setName('title').setDescription('Panel title'))
    .addStringOption(o => o.setName('message').setDescription('Panel text')),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Actions for the current ticket')
    .addSubcommand(s => s.setName('add').setDescription('Add a user to the ticket').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a user from the ticket').addUserOption(o => o.setName('user').setDescription('User').setRequired(true)))
    .addSubcommand(s => s.setName('close').setDescription('Close the ticket')),

  new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Manage giveaways')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('start').setDescription('Start a new giveaway')
      .addStringOption(o => o.setName('prize').setDescription('The prize').setRequired(true))
      .addStringOption(o => o.setName('duration').setDescription('Duration, e.g. 30m, 2h, 1d, 1d12h').setRequired(true))
      .addIntegerOption(o => o.setName('winners').setDescription('Number of winners (default 1)').setMinValue(1).setMaxValue(50))
      .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText))
      .addRoleOption(o => o.setName('required_role').setDescription('Only members with this role can enter (optional)')))
    .addSubcommand(s => s.setName('end').setDescription('End a giveaway now').addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)))
    .addSubcommand(s => s.setName('reroll').setDescription('Pick new winners').addStringOption(o => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('List active giveaways')),

  new SlashCommandBuilder()
    .setName('help')
    .setDescription('All bot commands'),
];

module.exports = [
  ...commands.map(c => c.toJSON()),
  ...require('./builder').commands,
  ...require('./forms').commands,
  ...require('./moderation').commands,
  ...require('./settings').commands,
  ...require('./extras').commands,
  ...require('./owner').commands,
  ...require('./games').commands,
  ...require('./economy').commands,
  ...require('./levels').commands,
  ...require('./buttonroles').commands,
  ...require('./autoresponder').commands,
  ...require('./reminders').commands,
  ...require('./shop').commands,
  ...require('./plugins').flatMap(p => p.commands),
  ...require('./configcmd').commands,
  ...require('./plus').commands,
  ...require('./security').commands,
];
