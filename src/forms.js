// Forms: up to 5 questions, a button to fill it, submissions go to a staff channel with accept/deny
const {
  SlashCommandBuilder, PermissionFlagsBits, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, MessageFlags,
} = require('discord.js');
const store = require('./storage');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder()
    .setName('form')
    .setDescription('Manage forms (staff applications, requests, reports and more)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('create').setDescription('Create a new form')
      .addStringOption(o => o.setName('name').setDescription('Short form name, e.g. staff').setRequired(true).setMaxLength(20))
      .addStringOption(o => o.setName('title').setDescription('Form title').setRequired(true).setMaxLength(45))
      .addStringOption(o => o.setName('questions').setDescription('Up to 5 questions separated by |, e.g. How old are you? | Why should we pick you?').setRequired(true))
      .addChannelOption(o => o.setName('review_channel').setDescription('Where submissions are sent').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addRoleOption(o => o.setName('accept_role').setDescription('Role given when accepted (optional)')))
    .addSubcommand(s => s.setName('panel').setDescription('Send a button to fill the form')
      .addStringOption(o => o.setName('name').setDescription('Form name').setRequired(true).setAutocomplete(true))
      .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText))
      .addStringOption(o => o.setName('message').setDescription('Text above the button')))
    .addSubcommand(s => s.setName('list').setDescription('List forms'))
    .addSubcommand(s => s.setName('delete').setDescription('Delete a form')
      .addStringOption(o => o.setName('name').setDescription('Form name').setRequired(true).setAutocomplete(true))),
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
      .setDescription(text || 'Click the button to fill out the form. Your answers go to the staff.')],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`form:open:${name}`).setLabel('Fill Form').setEmoji('📝').setStyle(ButtonStyle.Primary),
    )],
  };
}

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  const all = forms(interaction.guildId);

  if (sub === 'create') {
    const name = interaction.options.getString('name').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const questions = interaction.options.getString('questions').split('|').map(q => q.trim()).filter(Boolean).slice(0, 5);
    if (!name || !questions.length) return interaction.reply({ flags: E, content: 'You need a name and at least one question.' });
    createForm(interaction.guildId, name, {
      title: interaction.options.getString('title'),
      questions: questions.map(q => q.slice(0, 45)),
      reviewChannelId: interaction.options.getChannel('review_channel').id,
      acceptRoleId: interaction.options.getRole('accept_role')?.id || null,
    });
    return interaction.reply({ flags: E, content: `✅ Form **${name}** created with ${questions.length} questions. Now post it with \`/form panel name:${name}\`` });
  }
  if (sub === 'list') {
    const names = Object.keys(all);
    if (!names.length) return interaction.reply({ flags: E, content: 'No forms yet. Create one with `/form create`' });
    return interaction.reply({ flags: E, content: names.map(n => `• **${n}**: ${all[n].title} (${all[n].questions.length} questions) → <#${all[n].reviewChannelId}>`).join('\n') });
  }
  const name = interaction.options.getString('name');
  const form = all[name];
  if (!form) return interaction.reply({ flags: E, content: 'No form with that name.' });
  if (sub === 'delete') {
    delete all[name];
    store.save();
    return interaction.reply({ flags: E, content: `🗑️ Form **${name}** deleted.` });
  }
  if (sub === 'panel') {
    const ch = interaction.options.getChannel('channel') || interaction.channel;
    await ch.send(panelMessage(name, form, interaction.options.getString('message')));
    return interaction.reply({ flags: E, content: `✅ Button sent to ${ch}` });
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
  if (!form) return interaction.reply({ flags: E, content: 'This form no longer exists.' });

  if (action === 'open') {
    const modal = new ModalBuilder().setCustomId(`form:submit:${name}`).setTitle(form.title.slice(0, 45));
    form.questions.forEach((q, i) => modal.addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId(`q${i}`).setLabel(q).setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1000),
    )));
    return interaction.showModal(modal);
  }

  if (action === 'accept' || action === 'reject') {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) {
      return interaction.reply({ flags: E, content: 'Only staff can accept or deny.' });
    }
    const accepted = action === 'accept';
    const member = await interaction.guild.members.fetch(userId).catch(() => null);
    if (accepted && form.acceptRoleId && member) await member.roles.add(form.acceptRoleId).catch(() => {});
    if (member) {
      await member.send(accepted
        ? `✅ Your **${form.title}** form in **${interaction.guild.name}** was accepted!`
        : `❌ Your **${form.title}** form in **${interaction.guild.name}** was denied.`).catch(() => {});
    }
    const embed = EmbedBuilder.from(interaction.message.embeds[0])
      .setColor(accepted ? 0x2ecc71 : 0xe74c3c)
      .addFields({ name: 'Status', value: `${accepted ? '✅ Accepted' : '❌ Denied'} by ${interaction.user}` });
    return interaction.update({ embeds: [embed], components: [] });
  }
}

async function handleModal(interaction) {
  const name = interaction.customId.split(':')[2];
  const form = forms(interaction.guildId)[name];
  if (!form) return interaction.reply({ flags: E, content: 'This form no longer exists.' });
  // Seriousness check: block spam answers, show a quality score to the staff
  const answers = form.questions.map((q, i) => interaction.fields.getTextInputValue(`q${i}`));
  const q = require('./textquality').checkForm(answers, form.questions);
  if (q.verdict === 'spam') {
    return interaction.reply({ flags: E, content: `❌ **Your form was not sent.** The answers don't look serious:\n${q.notes.slice(0, 6).map(n => `• ${n}`).join('\n')}\n\nPlease answer every question in real sentences and try again.` });
  }
  const embed = new EmbedBuilder().setColor(q.verdict === 'good' ? 0xf1c40f : 0xe67e22).setTitle(`📝 ${form.title}`)
    .setAuthor({ name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL() })
    .setDescription(`Submitted by ${interaction.user} (${interaction.user.id})`)
    .addFields(form.questions.map((question, i) => ({ name: question, value: answers[i].slice(0, 1024) })))
    .addFields({ name: `🔎 Seriousness: ${q.score}/100 ${q.verdict === 'good' ? '✅' : '⚠️ low effort'}`, value: q.notes.length ? q.notes.slice(0, 5).join('\n').slice(0, 1024) : 'Looks like real answers.' })
    .setTimestamp();
  const ch = await interaction.guild.channels.fetch(form.reviewChannelId).catch(() => null);
  if (!ch) return interaction.reply({ flags: E, content: 'The submissions channel was not found. Please tell the staff.' });
  await ch.send({
    embeds: [embed],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`form:accept:${name}:${interaction.user.id}`).setLabel('Accept').setEmoji('✅').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`form:reject:${name}:${interaction.user.id}`).setLabel('Deny').setEmoji('❌').setStyle(ButtonStyle.Danger),
    )],
  });
  return interaction.reply({ flags: E, content: '✅ Your form was sent to the staff! You will get a DM when they answer.' });
}

module.exports = { commands, handleCommand, handleButton, handleModal, autocomplete, createForm, panelMessage };
