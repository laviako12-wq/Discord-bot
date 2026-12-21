// הגדרות שרת: לוגים, ברוכים הבאים, רול אוטומטי, הצעות, סינון אוטומטי. וגם האירועים שמשתמשים בהן.
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('./storage');
const { sendLog, ok } = require('./util');

const E = MessageFlags.Ephemeral;
const onOff = (o, name, desc) => o.addBooleanOption(x => x.setName(name).setDescription(desc));

const commands = [
  new SlashCommandBuilder().setName('settings').setDescription('הגדרות השרת').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('view').setDescription('הצגת כל ההגדרות'))
    .addSubcommand(s => s.setName('logs').setDescription('ערוצי לוגים')
      .addChannelOption(o => o.setName('channel').setDescription('ערוץ לוגים כללי (הודעות, מצטרפים)').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addChannelOption(o => o.setName('mod_channel').setDescription('ערוץ נפרד לפעולות מודרציה (לא חובה)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('welcome').setDescription('הודעת ברוכים הבאים')
      .addChannelOption(o => o.setName('channel').setDescription('ערוץ').addChannelTypes(ChannelType.GuildText).setRequired(true))
      .addStringOption(o => o.setName('message').setDescription('הטקסט. אפשר {user} {server} {count}').setMaxLength(1000)))
    .addSubcommand(s => s.setName('goodbye').setDescription('הודעה כשמישהו עוזב')
      .addChannelOption(o => o.setName('channel').setDescription('ערוץ (ריק מכבה)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('autorole').setDescription('רול שכל מצטרף מקבל אוטומטית')
      .addRoleOption(o => o.setName('role').setDescription('רול (ריק מכבה)')))
    .addSubcommand(s => s.setName('suggestions').setDescription('ערוץ ההצעות של /suggest')
      .addChannelOption(o => o.setName('channel').setDescription('ערוץ').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => {
      s.setName('automod').setDescription('סינון אוטומטי של הודעות');
      onOff(s, 'invites', 'למחוק הזמנות לשרתים אחרים');
      onOff(s, 'links', 'למחוק כל קישור');
      onOff(s, 'caps', 'למחוק הודעות ארוכות באותיות גדולות');
      onOff(s, 'spam', 'השתקה ל-5 דקות למי ששולח יותר מ-5 הודעות ב-5 שניות');
      s.addStringOption(o => o.setName('bad_words').setDescription('מילים אסורות מופרדות בפסיק. "-" מנקה את הרשימה'));
      return s;
    }),
].map(c => c.toJSON());

const ch = id => (id ? `<#${id}>` : 'לא מוגדר');
const yes = b => (b ? '✅' : '❌');

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  const s = store.settings(interaction.guildId);
  const o = interaction.options;

  if (sub === 'view') {
    const a = s.automod;
    return interaction.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('⚙️ הגדרות השרת').addFields(
      { name: 'לוגים', value: `כללי: ${ch(s.logChannelId)}\nמודרציה: ${ch(s.modLogChannelId || s.logChannelId)}`, inline: true },
      { name: 'ברוכים הבאים', value: `${ch(s.welcomeChannelId)}\n${s.welcomeMessage || 'הודעה רגילה'}`, inline: true },
      { name: 'פרידה', value: ch(s.goodbyeChannelId), inline: true },
      { name: 'רול אוטומטי', value: s.autoRoleId ? `<@&${s.autoRoleId}>` : 'לא מוגדר', inline: true },
      { name: 'הצעות', value: ch(s.suggestChannelId), inline: true },
      { name: 'סינון אוטומטי', value: `${yes(a.invites)} הזמנות · ${yes(a.links)} קישורים · ${yes(a.caps)} אותיות גדולות · ${yes(a.spam)} ספאם\nמילים אסורות: ${a.badWords.length ? a.badWords.join(', ') : 'אין'}` },
    )] });
  }
  if (sub === 'logs') {
    s.logChannelId = o.getChannel('channel').id;
    s.modLogChannelId = o.getChannel('mod_channel')?.id || null;
  }
  if (sub === 'welcome') {
    s.welcomeChannelId = o.getChannel('channel').id;
    s.welcomeMessage = o.getString('message') || null;
  }
  if (sub === 'goodbye') s.goodbyeChannelId = o.getChannel('channel')?.id || null;
  if (sub === 'autorole') s.autoRoleId = o.getRole('role')?.id || null;
  if (sub === 'suggestions') s.suggestChannelId = o.getChannel('channel').id;
  if (sub === 'automod') {
    for (const k of ['invites', 'links', 'caps', 'spam']) if (o.getBoolean(k) !== null) s.automod[k] = o.getBoolean(k);
    const words = o.getString('bad_words');
    if (words === '-') s.automod.badWords = [];
    else if (words) s.automod.badWords = words.split(',').map(w => w.trim().toLowerCase()).filter(Boolean);
  }
  store.save();
  return interaction.reply({ flags: E, embeds: [ok('✅ נשמר. אפשר לראות הכל עם `/settings view`')] });
}

// ---------- Events ----------
function fillTemplate(text, member) {
  return text.replaceAll('{user}', `${member}`).replaceAll('{server}', member.guild.name).replaceAll('{count}', String(member.guild.memberCount));
}

// returns true if it handled the welcome message (so the default one is skipped)
async function onMemberAdd(member) {
  const s = store.settings(member.guild.id);
  if (s.autoRoleId) await member.roles.add(s.autoRoleId, 'auto role').catch(() => {});
  await sendLog(member.guild, new EmbedBuilder().setColor(0x2ecc71).setTitle('📥 הצטרף לשרת')
    .setDescription(`${member} (${member.user.tag})\nהחשבון נוצר <t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`)
    .setThumbnail(member.user.displayAvatarURL()).setTimestamp(), 'general');
  if (!s.welcomeChannelId) return false;
  const ch = member.guild.channels.cache.get(s.welcomeChannelId);
  if (!ch) return false;
  await ch.send({
    content: `${member}`,
    embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`👋 ברוך הבא ל-${member.guild.name}!`)
      .setDescription(fillTemplate(s.welcomeMessage || 'שמחים שהצטרפת! תקרא את החוקים ותהנה.', member))
      .setThumbnail(member.user.displayAvatarURL()).setFooter({ text: `אתה החבר ה-${member.guild.memberCount}` })],
  }).catch(() => {});
  return true;
}

async function onMemberRemove(member) {
  const s = store.settings(member.guild.id);
  await sendLog(member.guild, new EmbedBuilder().setColor(0xe74c3c).setTitle('📤 עזב את השרת')
    .setDescription(`${member.user.tag} (${member.id})`).setTimestamp(), 'general');
  if (!s.goodbyeChannelId) return;
  const ch = member.guild.channels.cache.get(s.goodbyeChannelId);
  if (ch) await ch.send(`👋 **${member.user.tag}** עזב את השרת. נשארנו ${member.guild.memberCount}.`).catch(() => {});
}

async function onMessageDelete(msg) {
  if (!msg.guild || msg.author?.bot || !msg.content) return;
  await sendLog(msg.guild, new EmbedBuilder().setColor(0xe74c3c).setTitle('🗑️ הודעה נמחקה')
    .setDescription(`**${msg.author}** ב-${msg.channel}\n${msg.content.slice(0, 1800)}`).setTimestamp(), 'general');
}

async function onMessageUpdate(before, after) {
  if (!after.guild || after.author?.bot || !before.content || before.content === after.content) return;
  await sendLog(after.guild, new EmbedBuilder().setColor(0xf1c40f).setTitle('✏️ הודעה נערכה')
    .setDescription(`**${after.author}** ב-${after.channel} · [להודעה](${after.url})`)
    .addFields({ name: 'לפני', value: before.content.slice(0, 1000) }, { name: 'אחרי', value: (after.content || '-').slice(0, 1000) })
    .setTimestamp(), 'general');
}

// ---------- AutoMod ----------
const recent = new Map(); // guild:user -> timestamps

async function onMessage(msg) {
  if (!msg.guild || msg.author.bot || !msg.member) return;
  if (msg.member.permissions.has(P.ManageMessages)) return; // staff is not filtered
  const a = store.settings(msg.guild.id).automod;
  const text = msg.content || '';
  const lower = text.toLowerCase();
  let why = null;

  if (a.invites && /(discord\.gg|discord(app)?\.com\/invite)\/\S+/i.test(text)) why = 'הזמנות לשרתים אחרים אסורות';
  else if (a.links && /https?:\/\/\S+/i.test(text)) why = 'קישורים אסורים כאן';
  else if (a.badWords.length && a.badWords.some(w => lower.includes(w))) why = 'מילה אסורה';
  else if (a.caps && text.length >= 15) {
    const letters = text.replace(/[^a-zA-Z]/g, '');
    if (letters.length >= 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.7) why = 'יותר מדי אותיות גדולות';
  }

  if (why) {
    await msg.delete().catch(() => {});
    const warn = await msg.channel.send(`${msg.author} ⚠️ ${why}.`).catch(() => null);
    if (warn) setTimeout(() => warn.delete().catch(() => {}), 5000);
    await sendLog(msg.guild, new EmbedBuilder().setColor(0xe67e22).setTitle('🤖 סינון אוטומטי')
      .setDescription(`${msg.author} ב-${msg.channel}: ${why}\n${text.slice(0, 1500)}`).setTimestamp());
    return;
  }

  if (a.spam) {
    const key = `${msg.guild.id}:${msg.author.id}`;
    const now = Date.now();
    const list = (recent.get(key) || []).filter(t => now - t < 5000);
    list.push(now);
    recent.set(key, list);
    if (list.length > 5 && msg.member.moderatable) {
      recent.delete(key);
      await msg.member.timeout(5 * 6e4, 'ספאם').catch(() => {});
      await msg.channel.send(`🔇 ${msg.author} הושתק ל-5 דקות בגלל ספאם.`).catch(() => {});
      await sendLog(msg.guild, new EmbedBuilder().setColor(0xe67e22).setTitle('🤖 ספאם').setDescription(`${msg.author} הושתק ל-5 דקות.`).setTimestamp());
    }
  }
}

module.exports = { commands, handleCommand, onMemberAdd, onMemberRemove, onMessage, onMessageDelete, onMessageUpdate };
