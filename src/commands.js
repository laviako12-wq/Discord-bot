const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

const commands = [
  new SlashCommandBuilder()
    .setName('ticket-setup')
    .setDescription('הגדרת מערכת הטיקטים ושליחת פאנל פתיחת טיקט')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption(o => o.setName('channel').setDescription('הערוץ שבו יופיע הפאנל').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addRoleOption(o => o.setName('staff_role').setDescription('הרול של הצוות שרואה את הטיקטים').setRequired(true))
    .addChannelOption(o => o.setName('category').setDescription('קטגוריה לטיקטים (לא חובה)').addChannelTypes(ChannelType.GuildCategory))
    .addChannelOption(o => o.setName('log_channel').setDescription('ערוץ לוגים ותמלילים של טיקטים שנסגרו (לא חובה)').addChannelTypes(ChannelType.GuildText))
    .addStringOption(o => o.setName('title').setDescription('כותרת הפאנל'))
    .addStringOption(o => o.setName('message').setDescription('טקסט הפאנל')),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('פעולות על הטיקט הנוכחי')
    .addSubcommand(s => s.setName('add').setDescription('הוספת משתמש לטיקט').addUserOption(o => o.setName('user').setDescription('משתמש').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('הסרת משתמש מהטיקט').addUserOption(o => o.setName('user').setDescription('משתמש').setRequired(true)))
    .addSubcommand(s => s.setName('close').setDescription('סגירת הטיקט')),

  new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('ניהול הגרלות')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('start').setDescription('פתיחת הגרלה חדשה')
      .addStringOption(o => o.setName('prize').setDescription('הפרס').setRequired(true))
      .addStringOption(o => o.setName('duration').setDescription('משך, למשל 30m, 2h, 1d, 1d12h').setRequired(true))
      .addIntegerOption(o => o.setName('winners').setDescription('מספר זוכים (ברירת מחדל 1)').setMinValue(1).setMaxValue(50))
      .addChannelOption(o => o.setName('channel').setDescription('ערוץ ההגרלה (ברירת מחדל: הערוץ הנוכחי)').addChannelTypes(ChannelType.GuildText))
      .addRoleOption(o => o.setName('required_role').setDescription('רק מי שיש לו את הרול הזה יכול להשתתף (לא חובה)')))
    .addSubcommand(s => s.setName('end').setDescription('סיום הגרלה עכשיו').addStringOption(o => o.setName('message_id').setDescription('מזהה ההודעה של ההגרלה').setRequired(true)))
    .addSubcommand(s => s.setName('reroll').setDescription('הגרלת זוכה חדש').addStringOption(o => o.setName('message_id').setDescription('מזהה ההודעה של ההגרלה').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('רשימת ההגרלות הפעילות')),

  new SlashCommandBuilder()
    .setName('help')
    .setDescription('רשימת הפקודות של הבוט'),
];

module.exports = [
  ...commands.map(c => c.toJSON()),
  ...require('./builder').commands,
  ...require('./forms').commands,
  ...require('./moderation').commands,
  ...require('./settings').commands,
  ...require('./extras').commands,
];
