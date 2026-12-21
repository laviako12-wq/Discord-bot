// טפסים: טופס עם עד 5 שאלות, כפתור למילוי, והגשה לערוץ של הצוות עם אישור/דחייה
const {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags,
} = require('discord.js');
const store = require('./storage');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder()
    .setName('form')
    .setDescription('ניהול טפסים (מועמדות לצוות, בקשות, דיווחים ועוד)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('create').setDescription('יצירת טופס חדש')
      .addStringOption(o => o.setName('name').setDescription('שם קצר לטופס, למשל staff').setRequired(true).setMaxLength(20))
      .addStringOption(o => o.setName('title').setDescription('כותרת הטופס').setRequired(true).setMaxLength(45))
      .addStringOption(o => o.setName('questions').setDescription('עד 5 שאלות מופרדות ב-| למשל: בן כמה אתה? | למה אתה מתאים?').setRequired(true))
      .addChannelOption(o => o.setName('review_channel').setDescription('לאן נשלחות ההגשות').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addRoleOption(o => o.setName('accept_role').setDescription('רול שמקבלים כשהטופס מאושר (לא חובה)')))
    .addSubcommand(s => s.setName('panel').setDescription('שליחת כפתור למילוי טופס')
      .addStringOption(o => o.setName('name').setDescription('שם הטופס').setRequired(true).setAutocomplete(true))
      .addChannelOption(o => o.setName('channel').setDescription('ערוץ (ברירת מחדל: הנוכחי)').addChannelTypes(ChannelType.GuildText))
      .addStringOption(o => o.setName('message').setDescription('טקסט מעל הכפתור')))
    .addSubcommand(s => s.setName('list').setDescription('רשימת הטפסים'))
    .addSubcommand(s => s.setName('delete').setDescription('מחיקת טופס')
      .addStringOption(o => o.setName('name').setDescription('שם הטופס').setRequired(true).setAutocomplete(true))),
].map(c => c.toJSON());

function forms(guildId) {
  const g = store.guild(guildId);
  if (!g.forms) g.forms = {};
  return g.forms;
}

function createForm(guildId, name, def) {
  forms(guildId)[name] = def;
  store.save();
}

function panelMessage(name, form, text) {
  return {
    embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`📝 ${form.title}`)
      .setDescription(text || 'לחצו על הכפתור כדי למלא את הטופס. התשובות יגיעו לצוות.')],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`form:open:${name}`).setLabel('מלא טופס').setEmoji('📝').setStyle(ButtonStyle.Primary),
    )],
  };
}

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  const all = forms(interaction.guildId);

  if (sub === 'create') {
    const name = interaction.options.getString('name').toLowerCase().replace(/[^a-z0-9\u0590-\u05ff_-]/g, '');
    const questions = interaction.options.getString('questions').split('|').map(q => q.trim()).filter(Boolean).slice(0, 5);
    if (!name || !questions.length) return interaction.reply({ flags: E, content: 'צריך שם ולפחות שאלה אחת.' });
    createForm(interaction.guildId, name, {
      title: interaction.options.getString('title'),
      questions: questions.map(q => q.slice(0, 45)),
      reviewChannelId: interaction.options.getChannel('review_channel').id,
      acceptRoleId: interaction.options.getRole('accept_role')?.id || null,
    });
    return interaction.reply({ flags: E, content: `✅ הטופס **${name}** נוצר עם ${questions.length} שאלות. עכשיו שלח אותו עם \`/form panel name:${name}\`` });
  }
  if (sub === 'list') {
    const names = Object.keys(all);
    if (!names.length) return interaction.reply({ flags: E, content: 'אין טפסים עדיין. יוצרים עם `/form create`' });
    return interaction.reply({ flags: E, content: names.map(n => `• **${n}**: ${all[n].title} (${all[n].questions.length} שאלות) ← <#${all[n].reviewChannelId}>`).join('\n') });
  }
  const name = interaction.options.getString('name');
  const form = all[name];
  if (!form) return interaction.reply({ flags: E, content: 'לא מצאתי טופס בשם הזה.' });
  if (sub === 'delete') {
    delete all[name];
    store.save();
    return interaction.reply({ flags: E, content: `🗑️ הטופס **${name}** נמחק.` });
  }
  if (sub === 'panel') {
    const ch = interaction.options.getChannel('channel') || interaction.channel;
    await ch.send(panelMessage(name, form, interaction.options.getString('message')));
    return interaction.reply({ flags: E, content: `✅ הכפתור נשלח ל-${ch}` });
  }
}

async function autocomplete(interaction) {
  const q = interaction.options.getFocused().toLowerCase();
  const names = Object.keys(forms(interaction.guildId)).filter(n => n.includes(q)).slice(0, 25);
  return interaction.respond(names.map(n => ({ name: n, value: n })));
}

async function handleButton(interaction) {
  const [, action, name, userId] = interaction.customId.split(':');
  const form = forms(interaction.guildId)[name];
  if (!form) return interaction.reply({ flags: E, content: 'הטופס הזה כבר לא קיים.' });

  if (action === 'open') {
    const modal = new ModalBuilder().setCustomId(`form:submit:${name}`).setTitle(form.title.slice(0, 45));
    form.questions.forEach((q, i) => modal.addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId(`q${i}`).setLabel(q).setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000),
    )));
    return interaction.showModal(modal);
  }

  if (action === 'accept' || action === 'reject') {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) {
      return interaction.reply({ flags: E, content: 'רק הצוות יכול לאשר או לדחות.' });
    }
    const accepted = action === 'accept';
    const member = await interaction.guild.members.fetch(userId).catch(() => null);
    if (accepted && form.acceptRoleId && member) await member.roles.add(form.acceptRoleId).catch(() => {});
    if (member) {
      await member.send(accepted
        ? `✅ הטופס **${form.title}** שלך בשרת **${interaction.guild.name}** אושר!`
        : `❌ הטופס **${form.title}** שלך בשרת **${interaction.guild.name}** נדחה.`).catch(() => {});
    }
    const embed = EmbedBuilder.from(interaction.message.embeds[0])
      .setColor(accepted ? 0x2ecc71 : 0xe74c3c)
      .addFields({ name: 'סטטוס', value: `${accepted ? '✅ אושר' : '❌ נדחה'} על ידי ${interaction.user}` });
    return interaction.update({ embeds: [embed], components: [] });
  }
}

async function handleModal(interaction) {
  const name = interaction.customId.split(':')[2];
  const form = forms(interaction.guildId)[name];
  if (!form) return interaction.reply({ flags: E, content: 'הטופס הזה כבר לא קיים.' });
  const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle(`📝 ${form.title}`)
    .setAuthor({ name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL() })
    .setDescription(`הוגש על ידי ${interaction.user} (${interaction.user.id})`)
    .addFields(form.questions.map((q, i) => ({ name: q, value: interaction.fields.getTextInputValue(`q${i}`).slice(0, 1024) })))
    .setTimestamp();
  const ch = await interaction.guild.channels.fetch(form.reviewChannelId).catch(() => null);
  if (!ch) return interaction.reply({ flags: E, content: 'ערוץ ההגשות לא נמצא. תגיד לצוות.' });
  await ch.send({
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`form:accept:${name}:${interaction.user.id}`).setLabel('אשר').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`form:reject:${name}:${interaction.user.id}`).setLabel('דחה').setEmoji('❌').setStyle(ButtonStyle.Danger),
    )],
  });
  return interaction.reply({ flags: E, content: '✅ הטופס נשלח לצוות! תקבל הודעה בפרטי כשיענו.' });
}

module.exports = { commands, handleCommand, handleButton, handleModal, autocomplete, createForm, panelMessage };
