// בניית שרת: /setup (רולים, קטגוריות, ערוצים, אימות, בחירת רולים, טיקטים והגרלות)
const {
  ChannelType,
  PermissionFlagsBits,
  PermissionsBitField,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SlashCommandBuilder,
  GuildSystemChannelFlags,
  MessageFlags,
} = require('discord.js');
const { BASE_ROLES, TEMPLATES, DEFAULT_RULES } = require('./templates');
const tickets = require('./tickets');
const forms = require('./forms');
const store = require('./storage');


// שמות קבועים שלפיהם הבוט מוצא דברים גם אחרי הפעלה מחדש (בלי מסד נתונים).
const MEMBER_ROLE_NAME = BASE_ROLES.find((r) => r.key === 'member').name;
const WELCOME_CHANNEL_MARK = 'ברוכים-הבאים';
const LOG_CHANNEL_MARK = 'לוגים';
const SELF_ROLES_CHANNEL = '🎭・בחירת-רולים';


// הגדרות שממתינות לאישור (לפי מזהה משתמש+שרת). נשמר בזיכרון רק לכמה דקות.
const pending = new Map();

// ---------- פקודות ----------
const commands = [
  new SlashCommandBuilder()
    .setName('setup')
    .setDescription('בונה את השרת: רולים, קטגוריות וערוצים')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addStringOption((o) =>
      o
        .setName('template')
        .setDescription('איזה סוג שרת לבנות')
        .setRequired(true)
        .addChoices(
          ...Object.entries(TEMPLATES).map(([value, t]) => ({ name: t.label, value })),
        ),
    )
    .addStringOption((o) =>
      o.setName('server_name').setDescription('שם חדש לשרת (לא חובה)').setMaxLength(100),
    )
    .addBooleanOption((o) =>
      o
        .setName('verification')
        .setDescription('ערוץ אימות עם כפתור: רק מי שמאמת רואה את השרת (ברירת מחדל: כן)'),
    )
    .addBooleanOption((o) =>
      o
        .setName('self_roles')
        .setDescription('ערוץ שבו כל אחד בוחר לעצמו רולים בכפתורים (ברירת מחדל: כן)'),
    )
    .addBooleanOption((o) =>
      o
        .setName('delete_old')
        .setDescription('למחוק את כל הערוצים והרולים הקיימים לפני הבנייה (ברירת מחדל: לא)'),
    )
    .addStringOption((o) =>
      o
        .setName('accent_color')
        .setDescription('צבע להודעות של הבוט, למשל #5865F2 (לא חובה)')
        .setMaxLength(7),
    )
    .addBooleanOption((o) =>
      o.setName('tickets').setDescription('להקים גם מערכת טיקטים מוכנה (ברירת מחדל: כן)'),
    )
    .addBooleanOption((o) =>
      o.setName('giveaways').setDescription('ליצור ערוץ הגרלות (ברירת מחדל: כן)'),
    )
    .addBooleanOption((o) =>
      o.setName('forms').setDescription('ליצור טופס מועמדות לצוות עם ערוץ הגשות (ברירת מחדל: כן)'),
    )
    .addBooleanOption((o) =>
      o.setName('automod').setDescription('להפעיל סינון אוטומטי: הזמנות וספאם (ברירת מחדל: כן)'),
    ),
].map((c) => c.toJSON());

// ---------- עזרים ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseColor(input, fallback = 0x5865f2) {
  if (!input) return fallback;
  const m = /^#?([0-9a-f]{6})$/i.exec(input.trim());
  return m ? parseInt(m[1], 16) : fallback;
}

function channelTypeFor(guild, type) {
  const community = guild.features.includes('COMMUNITY');
  switch (type) {
    case 'voice':
      return ChannelType.GuildVoice;
    case 'announcement':
      // ערוץ הכרזות אפשרי רק בשרת קהילה. אחרת ערוץ טקסט רגיל.
      return community ? ChannelType.GuildAnnouncement : ChannelType.GuildText;
    case 'stage':
      return community ? ChannelType.GuildStageVoice : ChannelType.GuildVoice;
    case 'forum':
      return ChannelType.GuildForum;
    default:
      return ChannelType.GuildText;
  }
}

const P = PermissionFlagsBits;
const TALK_PERMS = [P.SendMessages, P.SendMessagesInThreads, P.CreatePublicThreads, P.AddReactions, P.Speak];

// בונה את רשימת ההרשאות לערוץ לפי ההגדרות של הקטגוריה והערוץ.
function buildOverwrites({ guild, roles, category, channel, opts }) {
  const everyone = guild.roles.everyone.id;
  const member = roles.member.id;
  const mod = roles.mod.id;
  const muted = roles.muted.id;
  const ow = new Map(); // id -> {allow:Set, deny:Set}
  const add = (id, kind, perms) => {
    if (!ow.has(id)) ow.set(id, { allow: new Set(), deny: new Set() });
    const e = ow.get(id);
    for (const p of perms) {
      e[kind].add(p);
      e[kind === 'allow' ? 'deny' : 'allow'].delete(p);
    }
  };

  // מי רואה את הערוץ
  if (category.staffOnly || channel?.staffOnly) {
    add(everyone, 'deny', [P.ViewChannel]);
    add(member, 'deny', [P.ViewChannel]);
    add(mod, 'allow', [P.ViewChannel, P.SendMessages, P.Connect, P.Speak]);
  } else if (channel?.verify) {
    // ערוץ האימות: רואים אותו רק מי שעוד לא אומת
    add(everyone, 'allow', [P.ViewChannel, P.ReadMessageHistory]);
    add(everyone, 'deny', [P.SendMessages, P.AddReactions, P.CreatePublicThreads]);
    add(member, 'deny', [P.ViewChannel]);
    add(mod, 'allow', [P.ViewChannel]);
  } else if (opts.verification) {
    // השרת נעול: רק מאומתים רואים
    add(everyone, 'deny', [P.ViewChannel]);
    add(member, 'allow', [P.ViewChannel]);
    add(mod, 'allow', [P.ViewChannel]);
  }

  // ערוץ קריאה בלבד
  if (channel?.readOnly && !channel?.verify) {
    add(everyone, 'deny', [P.SendMessages, P.CreatePublicThreads, P.SendMessagesInThreads]);
    add(member, 'deny', [P.SendMessages, P.CreatePublicThreads, P.SendMessagesInThreads]);
    add(mod, 'allow', [P.SendMessages]);
  }

  // מושתקים לא כותבים ולא מדברים בשום מקום
  add(muted, 'deny', TALK_PERMS);

  return [...ow.entries()].map(([id, e]) => ({
    id,
    allow: [...e.allow],
    deny: [...e.deny],
  }));
}

// מוחק ערוצים ורולים קיימים שהבוט יכול לנהל.
async function wipeGuild(guild, log) {
  const me = guild.members.me;
  const channels = [...guild.channels.cache.values()].sort((a, b) =>
    a.type === ChannelType.GuildCategory ? 1 : b.type === ChannelType.GuildCategory ? -1 : 0,
  );
  let ch = 0;
  for (const c of channels) {
    try {
      await c.delete('setup: delete_old');
      ch++;
    } catch (e) {
      log.push(`⚠️ לא הצלחתי למחוק ערוץ ${c.name}: ${e.message}`);
    }
  }
  let rl = 0;
  for (const r of guild.roles.cache.values()) {
    if (r.id === guild.id || r.managed) continue;
    if (r.position >= me.roles.highest.position) continue;
    try {
      await r.delete('setup: delete_old');
      rl++;
    } catch (e) {
      log.push(`⚠️ לא הצלחתי למחוק רול ${r.name}: ${e.message}`);
    }
  }
  log.push(`🗑️ נמחקו ${ch} ערוצים ו-${rl} רולים.`);
}

async function buildServer(interaction, opts) {
  const guild = interaction.guild;
  const template = TEMPLATES[opts.template];
  const color = opts.color;
  const log = [];

  if (opts.deleteOld) await wipeGuild(guild, log);

  if (opts.serverName) {
    try {
      await guild.setName(opts.serverName, 'setup');
      log.push(`✏️ שם השרת שונה ל-${opts.serverName}.`);
    } catch (e) {
      log.push(`⚠️ לא הצלחתי לשנות את שם השרת: ${e.message}`);
    }
  }

  // ---- רולים ----
  // רול חדש נוצר בתחתית, אז יוצרים מהגבוה לנמוך והסדר נשמר.
  const roles = {};
  const allRoles = [...BASE_ROLES, ...template.extraRoles];
  for (const def of allRoles) {
    const existing = guild.roles.cache.find((r) => r.name === def.name);
    if (existing) {
      roles[def.key] = existing;
      continue;
    }
    roles[def.key] = await guild.roles.create({
      name: def.name,
      color: def.color,
      hoist: !!def.hoist,
      mentionable: !def.muted,
      permissions: new PermissionsBitField((def.perms || []).map((p) => P[p])),
      reason: 'setup',
    });
  }
  log.push(`🎭 נוצרו/נמצאו ${allRoles.length} רולים.`);

  // בעל השרת מקבל 👑, הבוט מקבל 🤖
  try {
    const owner = await guild.fetchOwner();
    if (!owner.roles.cache.has(roles.owner.id)) await owner.roles.add(roles.owner, 'setup');
    await guild.members.me.roles.add(roles.bot, 'setup');
  } catch (e) {
    log.push(`⚠️ לא הצלחתי לתת רול לבעלים/לבוט: ${e.message}`);
  }

  // ---- קטגוריות וערוצים ----
  const created = { verify: null, welcome: null, rules: null, log: null, afk: null, selfRoles: null };
  let channelCount = 0;
  for (const cat of template.categories) {
    const category = await guild.channels.create({
      name: cat.name,
      type: ChannelType.GuildCategory,
      permissionOverwrites: buildOverwrites({ guild, roles, category: cat, channel: null, opts }),
      reason: 'setup',
    });

    const channels = [...cat.channels];
    // ערוץ בחירת רולים נכנס לקטגוריית המידע
    if (opts.selfRoles && template.extraRoles.length && cat === template.categories[0]) {
      channels.push({ name: SELF_ROLES_CHANNEL, type: 'text', readOnly: true, selfRoles: true });
    }
    if (opts.giveaways && cat === template.categories[0]) {
      // התבנית כבר כוללת ערוץ הגרלות? משתמשים בו. אחרת מוסיפים אחד.
      const existing = template.categories.flatMap((c) => c.channels).find((c) => c.name.includes('הגרלות'));
      if (!existing) channels.push({ name: '🎉・הגרלות', type: 'text', readOnly: true, giveaways: true });
    }

    if (opts.forms && cat === template.categories[0]) {
      channels.push({ name: '📝・הגשת-מועמדות', type: 'text', readOnly: true, formPanel: true });
    }
    if (opts.forms && cat.staffOnly) {
      channels.push({ name: '📥・מועמדויות', type: 'text', formReview: true });
    }

    for (const chDef of channels) {
      if (chDef.verify && !opts.verification) continue;
      const ch = await guild.channels.create({
        name: chDef.name,
        type: channelTypeFor(guild, chDef.type),
        parent: category.id,
        permissionOverwrites: buildOverwrites({ guild, roles, category: cat, channel: chDef, opts }),
        reason: 'setup',
      });
      channelCount++;
      if (chDef.verify) created.verify = ch;
      if (chDef.welcome) created.welcome = ch;
      if (chDef.log) created.log = ch;
      if (chDef.afk) created.afk = ch;
      if (chDef.selfRoles) created.selfRoles = ch;
      if (chDef.formPanel) created.formPanel = ch;
      if (chDef.formReview) created.formReview = ch;
      if (chDef.name.includes('הצעות')) created.suggest = ch;
      if (chDef.giveaways || (opts.giveaways && chDef.name.includes('הגרלות'))) created.giveaways = ch;
      if (chDef.name.includes('חוקים')) created.rules = ch;
    }
  }
  log.push(`📁 נוצרו ${template.categories.length} קטגוריות ו-${channelCount} ערוצים.`);

  // ---- טיקטים ----
  if (opts.tickets) {
    const supportCat = { name: '🎫 תמיכה', channels: [] };
    const ticketsCat = { name: '📂 טיקטים פתוחים', staffOnly: true, channels: [] };
    const panelDef = { name: '🎫・פתיחת-טיקט', readOnly: true };
    const sCat = await guild.channels.create({
      name: supportCat.name, type: ChannelType.GuildCategory,
      permissionOverwrites: buildOverwrites({ guild, roles, category: supportCat, channel: null, opts }), reason: 'setup',
    });
    const panel = await guild.channels.create({
      name: panelDef.name, type: ChannelType.GuildText, parent: sCat.id,
      permissionOverwrites: buildOverwrites({ guild, roles, category: supportCat, channel: panelDef, opts }), reason: 'setup',
    });
    const tCat = await guild.channels.create({
      name: ticketsCat.name, type: ChannelType.GuildCategory,
      permissionOverwrites: buildOverwrites({ guild, roles, category: ticketsCat, channel: null, opts }), reason: 'setup',
    });
    await tickets.setup(guild, { channel: panel, staffRole: roles.mod, category: tCat, logChannel: created.log });
    log.push(`🎫 מערכת טיקטים פעילה ב-${panel}. הצוות (${roles.mod}) רואה את הטיקטים.`);
  }
  // ---- הגדרות, טפסים, סינון ----
  const settings = store.settings(guild.id);
  if (created.log) settings.logChannelId = created.log.id;
  if (created.suggest) settings.suggestChannelId = created.suggest.id;
  settings.automod.invites = opts.automod;
  settings.automod.spam = opts.automod;
  store.save();
  if (created.suggest) log.push(`💡 הצעות עם /suggest יגיעו ל-${created.suggest}.`);
  if (opts.automod) log.push('🤖 סינון אוטומטי פעיל: הזמנות לשרתים אחרים וספאם. משנים עם /settings automod.');
  if (created.formPanel && created.formReview) {
    const def = {
      title: 'מועמדות לצוות',
      questions: ['איך קוראים לך ובן/בת כמה את/ה?', 'כמה זמן ביום את/ה פעיל/ה בשרת?', 'למה את/ה מתאים/ה לצוות?', 'יש לך ניסיון קודם כצוות?'],
      reviewChannelId: created.formReview.id,
      acceptRoleId: null,
    };
    forms.createForm(guild.id, 'staff', def);
    await created.formPanel.send(forms.panelMessage('staff', def, 'רוצים להצטרף לצוות? מלאו את הטופס והצוות יחזור אליכם.'));
    log.push(`📝 טופס מועמדות לצוות ב-${created.formPanel}, ההגשות מגיעות ל-${created.formReview}. טפסים נוספים עם /form create.`);
  }
  if (created.giveaways) log.push(`🎉 פותחים הגרלה עם /giveaway start ב-${created.giveaways}.`);

  // ---- הגדרות שרת ----
  try {
    const edit = {};
    if (created.afk) {
      edit.afkChannel = created.afk;
      edit.afkTimeout = 900;
    }
    if (created.welcome) {
      edit.systemChannel = created.welcome;
      // הבוט שולח ברוכים הבאים בעצמו, אז מכבים את ההודעה המובנית של דיסקורד
      edit.systemChannelFlags = GuildSystemChannelFlags.SuppressJoinNotifications;
    }
    if (Object.keys(edit).length) await guild.edit({ ...edit, reason: 'setup' });
  } catch (e) {
    log.push(`⚠️ לא הצלחתי לעדכן הגדרות שרת: ${e.message}`);
  }

  // ---- הודעות פתיחה ----
  if (created.rules) {
    await created.rules.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`📜 החוקים של ${guild.name}`)
          .setDescription(DEFAULT_RULES.join('\n\n'))
          .setFooter({ text: 'מי שלא שומר על החוקים יקבל אזהרה, השתקה או באן.' }),
      ],
    });
  }

  if (created.verify) {
    await created.verify.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('✅ אימות')
          .setDescription(
            `ברוך הבא ל-**${guild.name}**!\nכדי לראות את השרת, לחץ על הכפתור למטה.\nבלחיצה אתה מסכים לחוקים${created.rules ? ` ב-${created.rules}` : ''}.`,
          ),
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('verify').setLabel('אמת אותי').setEmoji('✅').setStyle(ButtonStyle.Success),
        ),
      ],
    });
  }

  if (created.selfRoles) {
    const rows = [];
    const extra = template.extraRoles.map((d) => roles[d.key]);
    for (let i = 0; i < extra.length && rows.length < 5; i += 5) {
      rows.push(
        new ActionRowBuilder().addComponents(
          extra.slice(i, i + 5).map((r) =>
            new ButtonBuilder().setCustomId(`selfrole:${r.id}`).setLabel(r.name).setStyle(ButtonStyle.Secondary),
          ),
        ),
      );
    }
    await created.selfRoles.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('🎭 בחירת רולים')
          .setDescription('לחץ על כפתור כדי לקבל רול. לחיצה נוספת מורידה אותו.'),
      ],
      components: rows,
    });
  }

  if (created.welcome) {
    await created.welcome.send({
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`👋 ברוכים הבאים ל-${guild.name}!`)
          .setDescription('כאן הבוט יברך כל מי שמצטרף לשרת.'),
      ],
    });
  }

  if (!opts.verification) {
    log.push('ℹ️ בלי אימות: כל מי שמצטרף מקבל אוטומטית את הרול ✅ חבר.');
  }

  const summary = new EmbedBuilder()
    .setColor(color)
    .setTitle(`🏗️ השרת נבנה! (תבנית: ${template.label})`)
    .setDescription(log.join('\n'))
    .setFooter({
      text: 'חשוב: גרור את הרול של הבוט בהגדרות השרת > Roles מעל כל שאר הרולים כדי שיוכל לנהל אותם.',
    })
    .setTimestamp();

  if (created.log) await created.log.send({ embeds: [summary] }).catch(() => {});
  return summary;
}

// ---------- אירועים ----------

async function onMemberAdd(member) {
  const guild = member.guild;
  const memberRole = guild.roles.cache.find((r) => r.name === MEMBER_ROLE_NAME);
  const verifyChannel = guild.channels.cache.find((c) => c.name.includes('אימות'));

  // בלי ערוץ אימות: נותנים את רול החבר מיד
  if (memberRole && !verifyChannel) {
    await member.roles.add(memberRole, 'auto role').catch(() => {});
  }

  const welcome = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildText && c.name.includes(WELCOME_CHANNEL_MARK),
  );
  if (welcome) {
    await welcome
      .send({
        content: `${member}`,
        embeds: [
          new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle(`👋 ברוך הבא ל-${guild.name}!`)
            .setDescription(
              verifyChannel ? `כדי להתחיל, עבור ל-${verifyChannel} ולחץ על "אמת אותי".` : 'תהנה בשרת!',
            )
            .setThumbnail(member.user.displayAvatarURL())
            .setFooter({ text: `אתה החבר ה-${guild.memberCount} בשרת` }),
        ],
      })
      .catch(() => {});
  }
}

async function handleInteraction(interaction) {
  try {
    // ---- /setup ----
    if (interaction.isChatInputCommand() && interaction.commandName === 'setup') {
      const me = interaction.guild.members.me;
      if (!me.permissions.has(P.Administrator)) {
        return interaction.reply({
          flags: MessageFlags.Ephemeral,
          content: '❌ הבוט צריך הרשאת **Administrator** כדי לבנות את השרת. הזמן אותו מחדש עם ההרשאה הזאת.',
        });
      }
      const opts = {
        template: interaction.options.getString('template', true),
        serverName: interaction.options.getString('server_name'),
        verification: interaction.options.getBoolean('verification') ?? true,
        selfRoles: interaction.options.getBoolean('self_roles') ?? true,
        deleteOld: interaction.options.getBoolean('delete_old') ?? false,
        color: parseColor(interaction.options.getString('accent_color')),
        tickets: interaction.options.getBoolean('tickets') ?? true,
        giveaways: interaction.options.getBoolean('giveaways') ?? true,
        forms: interaction.options.getBoolean('forms') ?? true,
        automod: interaction.options.getBoolean('automod') ?? true,
      };
      const key = `${interaction.guildId}:${interaction.user.id}`;
      pending.set(key, { opts, at: Date.now() });

      const t = TEMPLATES[opts.template];
      const yes = (b) => (b ? 'כן' : 'לא');
      return interaction.reply({
        flags: MessageFlags.Ephemeral,
        embeds: [
          new EmbedBuilder()
            .setColor(opts.deleteOld ? 0xe74c3c : opts.color)
            .setTitle('🏗️ לבנות את השרת?')
            .setDescription(
              [
                `**תבנית:** ${t.label}`,
                `**שם חדש:** ${opts.serverName || 'בלי שינוי'}`,
                `**אימות:** ${yes(opts.verification)}`,
                `**בחירת רולים:** ${yes(opts.selfRoles && t.extraRoles.length > 0)}`,
                `**טיקטים:** ${yes(opts.tickets)}`,
                `**ערוץ הגרלות:** ${yes(opts.giveaways)}`,
                `**טופס מועמדות לצוות:** ${yes(opts.forms)}`,
                `**סינון אוטומטי:** ${yes(opts.automod)}`,
                `**מחיקת הקיים:** ${yes(opts.deleteOld)}`,
                '',
                `ייווצרו ${BASE_ROLES.length + t.extraRoles.length} רולים ו-${t.categories.length} קטגוריות.`,
                opts.deleteOld
                  ? '\n⚠️ **כל הערוצים והרולים הקיימים יימחקו ואי אפשר לשחזר אותם!**'
                  : '',
              ].join('\n'),
            ),
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('setup:confirm').setLabel('אישור, תבנה').setStyle(opts.deleteOld ? ButtonStyle.Danger : ButtonStyle.Success),
            new ButtonBuilder().setCustomId('setup:cancel').setLabel('ביטול').setStyle(ButtonStyle.Secondary),
          ),
        ],
      });
    }

    if (!interaction.isButton()) return;

    // ---- אישור / ביטול בנייה ----
    if (interaction.customId === 'setup:cancel') {
      pending.delete(`${interaction.guildId}:${interaction.user.id}`);
      return interaction.update({ content: 'בוטל.', embeds: [], components: [] });
    }

    if (interaction.customId === 'setup:confirm') {
      const key = `${interaction.guildId}:${interaction.user.id}`;
      const p = pending.get(key);
      if (!p || Date.now() - p.at > 10 * 60 * 1000) {
        return interaction.update({ content: 'פג התוקף. הרץ שוב /setup.', embeds: [], components: [] });
      }
      pending.delete(key);
      await interaction.update({ content: '⏳ בונה את השרת... זה לוקח כחצי דקה.', embeds: [], components: [] });
      let summary;
      try {
        summary = await buildServer(interaction, p.opts);
      } catch (e) {
        console.error(e);
        summary = new EmbedBuilder().setColor(0xe74c3c).setTitle('❌ הבנייה נעצרה').setDescription(`${e.message}`);
      }
      // אם הערוץ המקורי נמחק, ההודעה הזמנית אולי לא תתעדכן, אז שולחים גם בפרטי
      await interaction.editReply({ content: '', embeds: [summary] }).catch(() => {});
      await interaction.user.send({ embeds: [summary] }).catch(() => {});
      return;
    }

    // ---- כפתור אימות ----
    if (interaction.customId === 'verify') {
      const role = interaction.guild.roles.cache.find((r) => r.name === MEMBER_ROLE_NAME);
      if (!role) return interaction.reply({ flags: MessageFlags.Ephemeral, content: 'לא מצאתי את רול החבר.' });
      if (interaction.member.roles.cache.has(role.id)) {
        return interaction.reply({ flags: MessageFlags.Ephemeral, content: 'אתה כבר מאומת ✅' });
      }
      await interaction.member.roles.add(role, 'verify');
      return interaction.reply({ flags: MessageFlags.Ephemeral, content: '✅ אומתת! עכשיו אתה רואה את כל השרת.' });
    }

    // ---- כפתורי בחירת רולים ----
    if (interaction.customId.startsWith('selfrole:')) {
      const roleId = interaction.customId.split(':')[1];
      const role = interaction.guild.roles.cache.get(roleId);
      if (!role) return interaction.reply({ flags: MessageFlags.Ephemeral, content: 'הרול הזה כבר לא קיים.' });
      if (interaction.member.roles.cache.has(roleId)) {
        await interaction.member.roles.remove(role, 'self role');
        return interaction.reply({ flags: MessageFlags.Ephemeral, content: `הורדתי לך את ${role}.` });
      }
      await interaction.member.roles.add(role, 'self role');
      return interaction.reply({ flags: MessageFlags.Ephemeral, content: `קיבלת את ${role} 🎉` });
    }
  } catch (e) {
    console.error('שגיאה באינטראקציה:', e);
    const msg = { flags: MessageFlags.Ephemeral, content: `❌ משהו השתבש: ${e.message}` };
    if (interaction.isRepliable()) {
      if (interaction.replied || interaction.deferred) await interaction.followUp(msg).catch(() => {});
      else await interaction.reply(msg).catch(() => {});
    }
  }
}

module.exports = { commands, handleInteraction, onMemberAdd };
