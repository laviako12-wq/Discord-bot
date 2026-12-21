// תוספות: הצעות עם הצבעה, סקרים, הכרזות, מידע על השרת ועל משתמשים
const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags,
  ActionRowBuilder, ButtonBuilder, ButtonStyle,
} = require('discord.js');
const store = require('./storage');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder().setName('suggest').setDescription('שליחת הצעה לשרת')
    .addStringOption(o => o.setName('text').setDescription('ההצעה').setRequired(true).setMaxLength(1500)),
  new SlashCommandBuilder().setName('poll').setDescription('סקר עם כפתורים').setDefaultMemberPermissions(P.ManageMessages)
    .addStringOption(o => o.setName('question').setDescription('השאלה').setRequired(true).setMaxLength(250))
    .addStringOption(o => o.setName('options').setDescription('2-5 תשובות מופרדות ב-| למשל: כן | לא | אולי').setRequired(true)),
  new SlashCommandBuilder().setName('announce').setDescription('הכרזה מעוצבת').setDefaultMemberPermissions(P.ManageMessages)
    .addStringOption(o => o.setName('title').setDescription('כותרת').setRequired(true).setMaxLength(250))
    .addStringOption(o => o.setName('text').setDescription('תוכן. \\n לשורה חדשה').setRequired(true).setMaxLength(3500))
    .addChannelOption(o => o.setName('channel').setDescription('ערוץ (ברירת מחדל: הנוכחי)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addBooleanOption(o => o.setName('ping').setDescription('לתייג את @everyone'))
    .addStringOption(o => o.setName('color').setDescription('צבע, למשל #ff0000').setMaxLength(7)),
  new SlashCommandBuilder().setName('serverinfo').setDescription('מידע על השרת'),
  new SlashCommandBuilder().setName('userinfo').setDescription('מידע על משתמש')
    .addUserOption(o => o.setName('user').setDescription('משתמש (ברירת מחדל: אתה)')),
].map(c => c.toJSON());

function votes(messageId) {
  const db = store.db;
  if (!db.votes) db.votes = {};
  if (!db.votes[messageId]) db.votes[messageId] = {};
  return db.votes[messageId]; // userId -> option index
}

function counts(v, n) {
  const c = Array(n).fill(0);
  Object.values(v).forEach(i => { if (i < n) c[i]++; });
  return c;
}

function bar(n, total) {
  const pct = total ? Math.round((n / total) * 100) : 0;
  return `${'█'.repeat(Math.round(pct / 10))}${'░'.repeat(10 - Math.round(pct / 10))} ${pct}% (${n})`;
}

function suggestionEmbed(base, v) {
  const [up, down] = counts(v, 2);
  return EmbedBuilder.from(base).setFields({ name: '👍 בעד', value: String(up), inline: true }, { name: '👎 נגד', value: String(down), inline: true });
}

function pollEmbed(base, options, v) {
  const c = counts(v, options.length);
  const total = c.reduce((a, b) => a + b, 0);
  return EmbedBuilder.from(base).setDescription(options.map((o, i) => `**${i + 1}. ${o}**\n${bar(c[i], total)}`).join('\n\n'))
    .setFooter({ text: `${total} הצבעות · לחיצה נוספת על תשובה אחרת משנה את ההצבעה` });
}

async function handleCommand(interaction) {
  const o = interaction.options;
  const guild = interaction.guild;

  if (interaction.commandName === 'suggest') {
    const s = store.settings(guild.id);
    const ch = s.suggestChannelId && await guild.channels.fetch(s.suggestChannelId).catch(() => null);
    if (!ch) return interaction.reply({ flags: E, content: 'עוד לא הוגדר ערוץ הצעות. מנהל צריך להריץ `/settings suggestions`' });
    const embed = new EmbedBuilder().setColor(0x5865f2).setTitle('💡 הצעה חדשה')
      .setAuthor({ name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL() })
      .setDescription(o.getString('text')).setTimestamp();
    const msg = await ch.send({
      embeds: [suggestionEmbed(embed, {})],
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('vote:s:0').setEmoji('👍').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('vote:s:1').setEmoji('👎').setStyle(ButtonStyle.Danger),
      )],
    });
    await msg.startThread({ name: 'דיון על ההצעה' }).catch(() => {});
    return interaction.reply({ flags: E, content: `✅ ההצעה נשלחה ל-${ch}` });
  }

  if (interaction.commandName === 'poll') {
    const options = o.getString('options').split('|').map(x => x.trim()).filter(Boolean).slice(0, 5);
    if (options.length < 2) return interaction.reply({ flags: E, content: 'צריך לפחות 2 תשובות, מופרדות ב-|' });
    const base = new EmbedBuilder().setColor(0x9b59b6).setTitle(`📊 ${o.getString('question')}`)
      .setAuthor({ name: interaction.user.tag, iconURL: interaction.user.displayAvatarURL() });
    await interaction.reply({
      embeds: [pollEmbed(base, options, {})],
      components: [new ActionRowBuilder().addComponents(options.map((opt, i) =>
        new ButtonBuilder().setCustomId(`vote:p:${i}`).setLabel(`${i + 1}. ${opt}`.slice(0, 80)).setStyle(ButtonStyle.Secondary)))],
    });
    return;
  }

  if (interaction.commandName === 'announce') {
    const ch = o.getChannel('channel') || interaction.channel;
    const color = /^#?[0-9a-f]{6}$/i.test(o.getString('color') || '') ? parseInt(o.getString('color').replace('#', ''), 16) : 0x5865f2;
    await ch.send({
      content: o.getBoolean('ping') ? '@everyone' : undefined,
      embeds: [new EmbedBuilder().setColor(color).setTitle(o.getString('title'))
        .setDescription(o.getString('text').replaceAll('\\n', '\n'))
        .setFooter({ text: `הוכרז על ידי ${interaction.user.tag}` }).setTimestamp()],
    });
    return interaction.reply({ flags: E, content: `✅ ההכרזה נשלחה ל-${ch}` });
  }

  if (interaction.commandName === 'serverinfo') {
    const owner = await guild.fetchOwner().catch(() => null);
    const chans = guild.channels.cache;
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(guild.name).setThumbnail(guild.iconURL())
      .addFields(
        { name: '👑 בעלים', value: owner ? `${owner}` : '?', inline: true },
        { name: '👥 חברים', value: String(guild.memberCount), inline: true },
        { name: '🎭 רולים', value: String(guild.roles.cache.size - 1), inline: true },
        { name: '💬 ערוצי טקסט', value: String(chans.filter(c => c.type === ChannelType.GuildText).size), inline: true },
        { name: '🔊 ערוצי קול', value: String(chans.filter(c => c.type === ChannelType.GuildVoice).size), inline: true },
        { name: '🚀 בוסטים', value: String(guild.premiumSubscriptionCount || 0), inline: true },
        { name: '📅 נוצר', value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>`, inline: true },
      )] });
  }

  if (interaction.commandName === 'userinfo') {
    const user = o.getUser('user') || interaction.user;
    const member = await guild.members.fetch(user.id).catch(() => null);
    const warns = store.guild(guild.id).warnings?.[user.id]?.length || 0;
    const e = new EmbedBuilder().setColor(member?.displayColor || 0x5865f2).setTitle(user.tag).setThumbnail(user.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: '🆔 מזהה', value: user.id, inline: true },
        { name: '📅 חשבון נוצר', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true },
        { name: '⚠️ אזהרות', value: String(warns), inline: true },
      );
    if (member) e.addFields(
      { name: '📥 הצטרף לשרת', value: `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>`, inline: true },
      { name: '🎭 רולים', value: member.roles.cache.filter(r => r.id !== guild.id).map(r => `${r}`).slice(0, 20).join(' ') || 'אין' },
    );
    return interaction.reply({ embeds: [e] });
  }
}

async function handleButton(interaction) {
  const [, kind, idx] = interaction.customId.split(':');
  const v = votes(interaction.message.id);
  const i = Number(idx);
  let text;
  if (v[interaction.user.id] === i) { delete v[interaction.user.id]; text = 'ההצבעה שלך בוטלה.'; }
  else { v[interaction.user.id] = i; text = '✅ ההצבעה נקלטה.'; }
  store.save();
  const base = interaction.message.embeds[0];
  if (kind === 's') await interaction.update({ embeds: [suggestionEmbed(base, v)] });
  else {
    const options = interaction.message.components[0].components.map(b => b.label.replace(/^\d+\.\s/, ''));
    await interaction.update({ embeds: [pollEmbed(base, options, v)] });
  }
  await interaction.followUp({ flags: E, content: text });
}

const NAMES = commands.map(c => c.name);
module.exports = { commands, NAMES, handleCommand, handleButton };
