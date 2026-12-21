// מודרציה: אזהרות, השתקה, קיק, באן, ניקוי, האטה, נעילה. כל פעולה נרשמת בערוץ הלוגים.
const { SlashCommandBuilder, PermissionFlagsBits: P, EmbedBuilder, MessageFlags, ChannelType } = require('discord.js');
const store = require('./storage');
const { sendLog, ok, err } = require('./util');

const E = MessageFlags.Ephemeral;
const reasonOpt = o => o.setName('reason').setDescription('סיבה').setMaxLength(400);
const userOpt = o => o.setName('user').setDescription('משתמש').setRequired(true);

const commands = [
  new SlashCommandBuilder().setName('warn').setDescription('אזהרה למשתמש').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt).addStringOption(o => reasonOpt(o).setRequired(true)),
  new SlashCommandBuilder().setName('warnings').setDescription('רשימת האזהרות של משתמש').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt),
  new SlashCommandBuilder().setName('clearwarns').setDescription('מחיקת כל האזהרות של משתמש').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt),
  new SlashCommandBuilder().setName('timeout').setDescription('השתקה זמנית (טיימאאוט)').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt)
    .addStringOption(o => o.setName('duration').setDescription('משך, למשל 10m, 1h, 1d (עד 28d)').setRequired(true))
    .addStringOption(reasonOpt),
  new SlashCommandBuilder().setName('untimeout').setDescription('ביטול השתקה').setDefaultMemberPermissions(P.ModerateMembers)
    .addUserOption(userOpt),
  new SlashCommandBuilder().setName('kick').setDescription('העפת משתמש מהשרת').setDefaultMemberPermissions(P.KickMembers)
    .addUserOption(userOpt).addStringOption(reasonOpt),
  new SlashCommandBuilder().setName('ban').setDescription('באן למשתמש').setDefaultMemberPermissions(P.BanMembers)
    .addUserOption(userOpt).addStringOption(reasonOpt)
    .addIntegerOption(o => o.setName('delete_days').setDescription('למחוק הודעות שלו מהימים האחרונים (0-7)').setMinValue(0).setMaxValue(7)),
  new SlashCommandBuilder().setName('unban').setDescription('ביטול באן').setDefaultMemberPermissions(P.BanMembers)
    .addStringOption(o => o.setName('user_id').setDescription('מזהה המשתמש').setRequired(true)),
  new SlashCommandBuilder().setName('clear').setDescription('מחיקת הודעות בערוץ').setDefaultMemberPermissions(P.ManageMessages)
    .addIntegerOption(o => o.setName('amount').setDescription('כמה הודעות (1-100)').setMinValue(1).setMaxValue(100).setRequired(true))
    .addUserOption(o => o.setName('user').setDescription('רק הודעות של משתמש מסוים')),
  new SlashCommandBuilder().setName('slowmode').setDescription('מצב איטי בערוץ').setDefaultMemberPermissions(P.ManageChannels)
    .addIntegerOption(o => o.setName('seconds').setDescription('שניות בין הודעות (0 מבטל)').setMinValue(0).setMaxValue(21600).setRequired(true)),
  new SlashCommandBuilder().setName('lock').setDescription('נעילת הערוץ: רק הצוות כותב').setDefaultMemberPermissions(P.ManageChannels),
  new SlashCommandBuilder().setName('unlock').setDescription('פתיחת הערוץ מחדש').setDefaultMemberPermissions(P.ManageChannels),
].map(c => c.toJSON());

function parseDuration(str) {
  const re = /(\d+)\s*(d|h|m|s)/gi;
  const mult = { d: 864e5, h: 36e5, m: 6e4, s: 1e3 };
  let total = 0, m;
  while ((m = re.exec(str || ''))) total += Number(m[1]) * mult[m[2].toLowerCase()];
  return total || null;
}

function warnsOf(guildId, userId) {
  const g = store.guild(guildId);
  if (!g.warnings) g.warnings = {};
  if (!g.warnings[userId]) g.warnings[userId] = [];
  return g.warnings[userId];
}

// Can the moderator (and the bot) act on this member?
function canActOn(interaction, target) {
  if (!target) return null;
  if (target.id === interaction.user.id) return 'אי אפשר על עצמך.';
  if (target.id === interaction.guild.ownerId) return 'אי אפשר על בעל השרת.';
  if (interaction.user.id !== interaction.guild.ownerId && target.roles.highest.position >= interaction.member.roles.highest.position) {
    return 'הרול של המשתמש גבוה או שווה לשלך.';
  }
  if (target.roles.highest.position >= interaction.guild.members.me.roles.highest.position) {
    return 'הרול של המשתמש גבוה מהרול של הבוט. תגרור את הרול של הבוט למעלה.';
  }
  return null;
}

function logEmbed(action, color, interaction, user, reason, extra) {
  const e = new EmbedBuilder().setColor(color).setTitle(action)
    .addFields(
      { name: 'משתמש', value: `${user} (${user.id})`, inline: true },
      { name: 'על ידי', value: `${interaction.user}`, inline: true },
    ).setTimestamp();
  if (reason) e.addFields({ name: 'סיבה', value: reason });
  if (extra) e.addFields(extra);
  return e;
}

async function dm(user, guild, text) {
  await user.send(`**${guild.name}:** ${text}`).catch(() => {});
}

async function warnUser(guild, user, moderatorId, reason) {
  const list = warnsOf(guild.id, user.id);
  list.push({ reason, by: moderatorId, at: Date.now() });
  store.save();
  return list.length;
}

async function handleCommand(interaction) {
  const name = interaction.commandName;
  const o = interaction.options;
  const guild = interaction.guild;
  const reason = o.getString('reason') || null;

  if (['warn', 'timeout', 'untimeout', 'kick', 'ban'].includes(name)) {
    const user = o.getUser('user');
    const member = await guild.members.fetch(user.id).catch(() => null);
    if (name !== 'ban' && !member) return interaction.reply({ flags: E, embeds: [err('המשתמש לא נמצא בשרת.')] });
    const problem = member && name !== 'untimeout' ? canActOn(interaction, member) : null;
    if (problem) return interaction.reply({ flags: E, embeds: [err(`❌ ${problem}`)] });

    if (name === 'warn') {
      const count = await warnUser(guild, user, interaction.user.id, reason);
      await dm(user, guild, `קיבלת אזהרה: ${reason} (אזהרה מספר ${count})`);
      await sendLog(guild, logEmbed('⚠️ אזהרה', 0xf1c40f, interaction, user, reason, { name: 'סה״כ אזהרות', value: String(count) }));
      // Automatic punishment: 3 warnings = 1 hour timeout
      if (count % 3 === 0 && member.moderatable) {
        await member.timeout(36e5, '3 אזהרות').catch(() => {});
        return interaction.reply({ embeds: [ok(`⚠️ ${user} קיבל אזהרה (${count}). בגלל 3 אזהרות הוא הושתק לשעה.`)] });
      }
      return interaction.reply({ embeds: [ok(`⚠️ ${user} קיבל אזהרה: ${reason} (אזהרה מספר ${count})`)] });
    }
    if (name === 'timeout') {
      const ms = parseDuration(o.getString('duration'));
      if (!ms || ms > 28 * 864e5) return interaction.reply({ flags: E, embeds: [err('משך לא תקין. דוגמאות: 10m, 2h, 1d. מקסימום 28d.')] });
      await member.timeout(ms, reason || undefined);
      await dm(user, guild, `הושתקת עד <t:${Math.floor((Date.now() + ms) / 1000)}:f>${reason ? `. סיבה: ${reason}` : ''}`);
      await sendLog(guild, logEmbed('🔇 השתקה', 0xe67e22, interaction, user, reason, { name: 'עד', value: `<t:${Math.floor((Date.now() + ms) / 1000)}:R>` }));
      return interaction.reply({ embeds: [ok(`🔇 ${user} הושתק עד <t:${Math.floor((Date.now() + ms) / 1000)}:R>`)] });
    }
    if (name === 'untimeout') {
      await member.timeout(null);
      await sendLog(guild, logEmbed('🔊 ביטול השתקה', 0x2ecc71, interaction, user));
      return interaction.reply({ embeds: [ok(`🔊 ההשתקה של ${user} בוטלה.`)] });
    }
    if (name === 'kick') {
      await dm(user, guild, `הועפת מהשרת${reason ? `. סיבה: ${reason}` : ''}`);
      await member.kick(reason || undefined);
      await sendLog(guild, logEmbed('👢 קיק', 0xe74c3c, interaction, user, reason));
      return interaction.reply({ embeds: [ok(`👢 ${user.tag} הועף מהשרת.`)] });
    }
    if (name === 'ban') {
      await dm(user, guild, `קיבלת באן${reason ? `. סיבה: ${reason}` : ''}`);
      await guild.members.ban(user.id, { reason: reason || undefined, deleteMessageSeconds: (o.getInteger('delete_days') || 0) * 86400 });
      await sendLog(guild, logEmbed('🔨 באן', 0x992d22, interaction, user, reason));
      return interaction.reply({ embeds: [ok(`🔨 ${user.tag} קיבל באן.`)] });
    }
  }

  if (name === 'warnings') {
    const user = o.getUser('user');
    const list = warnsOf(guild.id, user.id);
    if (!list.length) return interaction.reply({ flags: E, embeds: [ok(`ל-${user} אין אזהרות.`)] });
    return interaction.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle(`⚠️ האזהרות של ${user.tag} (${list.length})`)
      .setDescription(list.slice(-15).map((w, i) => `**${i + 1}.** ${w.reason} · <@${w.by}> · <t:${Math.floor(w.at / 1000)}:d>`).join('\n'))] });
  }
  if (name === 'clearwarns') {
    const user = o.getUser('user');
    store.guild(guild.id).warnings[user.id] = [];
    store.save();
    await sendLog(guild, logEmbed('🧽 ניקוי אזהרות', 0x95a5a6, interaction, user));
    return interaction.reply({ flags: E, embeds: [ok(`כל האזהרות של ${user} נמחקו.`)] });
  }
  if (name === 'unban') {
    const id = o.getString('user_id').trim();
    try { await guild.members.unban(id); } catch { return interaction.reply({ flags: E, embeds: [err('לא מצאתי באן למזהה הזה.')] }); }
    await sendLog(guild, logEmbed('✅ ביטול באן', 0x2ecc71, interaction, { id, toString: () => `<@${id}>` }));
    return interaction.reply({ embeds: [ok(`✅ הבאן של <@${id}> בוטל.`)] });
  }
  if (name === 'clear') {
    const amount = o.getInteger('amount');
    const user = o.getUser('user');
    let msgs = await interaction.channel.messages.fetch({ limit: 100 });
    if (user) msgs = msgs.filter(m => m.author.id === user.id);
    const toDelete = [...msgs.values()].slice(0, amount);
    const deleted = await interaction.channel.bulkDelete(toDelete, true);
    await sendLog(guild, new EmbedBuilder().setColor(0x95a5a6).setTitle('🧹 ניקוי הודעות')
      .setDescription(`${interaction.user} מחק ${deleted.size} הודעות ב-${interaction.channel}${user ? ` של ${user}` : ''}`).setTimestamp());
    return interaction.reply({ flags: E, embeds: [ok(`🧹 נמחקו ${deleted.size} הודעות. (הודעות בנות יותר מ-14 יום דיסקורד לא נותן למחוק בבת אחת)`)] });
  }
  if (name === 'slowmode') {
    const sec = o.getInteger('seconds');
    await interaction.channel.setRateLimitPerUser(sec);
    return interaction.reply({ embeds: [ok(sec ? `🐢 מצב איטי: הודעה כל ${sec} שניות.` : '🐇 המצב האיטי בוטל.')] });
  }
  if (name === 'lock' || name === 'unlock') {
    const locked = name === 'lock';
    await interaction.channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: locked ? false : null });
    const member = guild.roles.cache.find(r => r.name === '✅ חבר');
    if (member) await interaction.channel.permissionOverwrites.edit(member, { SendMessages: locked ? false : null }).catch(() => {});
    const mod = guild.roles.cache.find(r => r.name === '🔨 מודרטור');
    if (mod) await interaction.channel.permissionOverwrites.edit(mod, { SendMessages: locked ? true : null }).catch(() => {});
    await sendLog(guild, new EmbedBuilder().setColor(locked ? 0xe74c3c : 0x2ecc71).setTitle(locked ? '🔒 ערוץ ננעל' : '🔓 ערוץ נפתח')
      .setDescription(`${interaction.channel} על ידי ${interaction.user}`).setTimestamp());
    return interaction.reply({ embeds: [ok(locked ? '🔒 הערוץ ננעל. רק הצוות יכול לכתוב.' : '🔓 הערוץ נפתח.')] });
  }
}

const NAMES = commands.map(c => c.name);
module.exports = { commands, NAMES, handleCommand, warnUser };
