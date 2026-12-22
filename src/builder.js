// Server builder: /setup (roles, categories, channels, verification, self roles, tickets, giveaways, forms, store)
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
const license = require('./license');


// Fixed names the bot uses to find things again after a restart.
const MEMBER_ROLE_NAME = BASE_ROLES.find((r) => r.key === 'member').name;
const WELCOME_CHANNEL_MARK = 'welcome';
const LOG_CHANNEL_MARK = 'logs';
const SELF_ROLES_CHANNEL = '🎭・pick-roles';


// Setups waiting for confirmation (per user+server), kept in memory for a few minutes.
const pending = new Map();

// ---------- Commands ----------
const commands = [
  new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Build the server: roles, categories and channels')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addStringOption((o) =>
      o
        .setName('template')
        .setDescription('What kind of server to build')
        .setRequired(true)
        .addChoices(
          ...Object.entries(TEMPLATES).map(([value, t]) => ({ name: t.label, value })),
        ),
    )
    .addStringOption((o) =>
      o.setName('server_name').setDescription('New server name (optional)').setMaxLength(100),
    )
    .addBooleanOption((o) =>
      o
        .setName('verification')
        .setDescription('Verification button: only verified members see the server (default: yes)'),
    )
    .addBooleanOption((o) =>
      o
        .setName('self_roles')
        .setDescription('Channel where members pick roles with buttons (default: yes)'),
    )
    .addBooleanOption((o) =>
      o
        .setName('delete_old')
        .setDescription('Delete ALL existing channels and roles first (default: no)'),
    )
    .addStringOption((o) =>
      o
        .setName('accent_color')
        .setDescription('Accent color for bot messages, e.g. #5865F2 (optional)')
        .setMaxLength(7),
    )
    .addBooleanOption((o) =>
      o.setName('tickets').setDescription('Also set up a ready ticket system (default: yes)'),
    )
    .addBooleanOption((o) =>
      o.setName('giveaways').setDescription('Create a giveaways channel (default: yes)'),
    )
    .addBooleanOption((o) =>
      o.setName('forms').setDescription('Create a staff application form (default: yes)'),
    )
    .addBooleanOption((o) =>
      o.setName('automod').setDescription('Turn on AutoMod for invites and spam (default: yes)'),
    ),
  new SlashCommandBuilder()
    .setName('update-server')
    .setDescription('Reset channels to the template and add what is missing. Keeps all settings, coins and data')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addStringOption((o) =>
      o.setName('template').setDescription('Template (default: the one used in /setup)')
        .addChoices(...Object.entries(TEMPLATES).map(([value, t]) => ({ name: t.label, value }))),
    )
    .addBooleanOption((o) =>
      o.setName('refresh_panels').setDescription('Re-post bot panels (verify, tickets, store, pricing...) in the new style (default: yes)'),
    )
    .addBooleanOption((o) =>
      o.setName('remove_extra').setDescription('Delete channels that are not in the template (default: no, cannot be undone!)'),
    ),
].map((c) => c.toJSON());

// ---------- Helpers ----------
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
      // Announcement channels only exist in Community servers. Otherwise a normal text channel.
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

// Builds the permission overwrites for a channel from its category and channel flags.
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

  // Who can see the channel
  if (category.staffOnly || channel?.staffOnly) {
    add(everyone, 'deny', [P.ViewChannel]);
    add(member, 'deny', [P.ViewChannel]);
    add(mod, 'allow', [P.ViewChannel, P.SendMessages, P.Connect, P.Speak]);
  } else if (channel?.verify) {
    // Verify channel: only visible to members who are not verified yet
    add(everyone, 'allow', [P.ViewChannel, P.ReadMessageHistory]);
    add(everyone, 'deny', [P.SendMessages, P.AddReactions, P.CreatePublicThreads]);
    add(member, 'deny', [P.ViewChannel]);
    add(mod, 'allow', [P.ViewChannel]);
  } else if (opts.verification) {
    // Server is locked: only verified members see it
    add(everyone, 'deny', [P.ViewChannel]);
    add(member, 'allow', [P.ViewChannel]);
    add(mod, 'allow', [P.ViewChannel]);
  }

  // Read only channel
  if (channel?.readOnly && !channel?.verify) {
    add(everyone, 'deny', [P.SendMessages, P.CreatePublicThreads, P.SendMessagesInThreads]);
    add(member, 'deny', [P.SendMessages, P.CreatePublicThreads, P.SendMessagesInThreads]);
    add(mod, 'allow', [P.SendMessages]);
  }

  // Muted members cannot write or speak anywhere
  add(muted, 'deny', TALK_PERMS);

  return [...ow.entries()].map(([id, e]) => ({
    id,
    allow: [...e.allow],
    deny: [...e.deny],
  }));
}

// Deletes existing channels and roles the bot can manage.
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
      log.push(`⚠️ Could not delete channel ${c.name}: ${e.message}`);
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
      log.push(`⚠️ Could not delete role ${r.name}: ${e.message}`);
    }
  }
  log.push(`🗑️ Deleted ${ch} channels and ${rl} roles.`);
}

async function buildServer(interaction, opts) {
  const guild = interaction.guild;
  const template = { ...TEMPLATES[opts.template] }; // copy: Test Lab builds its categories on the fly
  const color = opts.color;
  const log = [];

  // Only build parts of systems this server has
  const has = (k) => license.has(guild, k);
  opts.tickets = opts.tickets && has('tickets');
  opts.giveaways = opts.giveaways && has('giveaways');
  opts.forms = opts.forms && has('forms');
  opts.automod = opts.automod && has('automod');

  if (opts.deleteOld && !opts.sync) await wipeGuild(guild, log);

  // ---- Create or (in update mode) find and fix ----
  const fresh = new Set(); // channels created now
  const keep = new Set();  // channels that belong to the template
  const norm = (n) => n.toLowerCase().replace(/\s+/g, '-');
  const stats = { created: 0, fixed: 0 };
  async function ensure(def, { type, parent, overwrites }) {
    let ch = null;
    if (opts.sync) {
      ch = guild.channels.cache.find((c) => !keep.has(c.id) && c.type === type && (c.name === def.name || norm(c.name) === norm(def.name)))
        || (type !== ChannelType.GuildCategory && guild.channels.cache.find((c) => !keep.has(c.id) && c.type !== ChannelType.GuildCategory && norm(c.name) === norm(def.name)));
    }
    if (ch) {
      if (parent && ch.parentId !== parent.id) await ch.setParent(parent.id, { lockPermissions: false }).catch(() => {});
      await ch.permissionOverwrites.set(overwrites, 'update-server').catch(() => {});
      stats.fixed++;
    } else {
      ch = await guild.channels.create({ name: def.name, type, parent: parent?.id, permissionOverwrites: overwrites, reason: opts.sync ? 'update-server' : 'setup' });
      fresh.add(ch.id);
      stats.created++;
    }
    keep.add(ch.id);
    return ch;
  }
  // Should the bot post its panel/message in this channel? New channels always; old ones only when refreshing (old bot messages are removed first).
  async function shouldPost(ch) {
    if (!ch) return false;
    if (!opts.sync || fresh.has(ch.id)) return true;
    if (!opts.refreshPanels) return false;
    const msgs = await ch.messages?.fetch({ limit: 50 }).catch(() => null);
    if (msgs) for (const m of msgs.values()) if (m.author.id === guild.client.user.id) await m.delete().catch(() => {});
    return true;
  }
  async function post(ch, payload) {
    if (await shouldPost(ch)) await ch.send(payload).catch(() => {});
  }

  if (opts.serverName && !opts.sync) {
    try {
      await guild.setName(opts.serverName, 'setup');
      log.push(`✏️ Server renamed to ${opts.serverName}.`);
    } catch (e) {
      log.push(`⚠️ Could not rename the server: ${e.message}`);
    }
  }

  // ---- Roles ----
  // New roles are created at the bottom, so creating top to bottom keeps the order.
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
      colors: { primaryColor: def.color },
      hoist: !!def.hoist,
      mentionable: !def.muted,
      permissions: new PermissionsBitField((def.perms || []).map((p) => P[p])),
      reason: 'setup',
    });
  }
  log.push(`🎭 Created/found ${allRoles.length} roles.`);

  // Server owner gets 👑, the bot gets 🤖
  try {
    const owner = await guild.fetchOwner();
    if (!owner.roles.cache.has(roles.owner.id)) await owner.roles.add(roles.owner, 'setup');
    await guild.members.me.roles.add(roles.bot, 'setup');
  } catch (e) {
    log.push(`⚠️ Could not give roles to the owner/bot: ${e.message}`);
  }

  // ---- Categories and channels ----
  const created = { verify: null, welcome: null, rules: null, log: null, afk: null, selfRoles: null };
  let channelCount = 0;
  const catOrder = [];
  for (const cat of template.categories) {
    const category = await ensure(cat, { type: ChannelType.GuildCategory, overwrites: buildOverwrites({ guild, roles, category: cat, channel: null, opts }) });
    catOrder.push({ category, channels: [] });

    const channels = [...cat.channels];
    // The self roles channel goes in the info category
    if (opts.selfRoles && template.extraRoles.length && cat === template.categories[0]) {
      channels.push({ name: SELF_ROLES_CHANNEL, type: 'text', readOnly: true, selfRoles: true });
    }
    if (opts.giveaways && cat === template.categories[0]) {
      // Template already has a giveaways channel? Use it. Otherwise add one.
      const existing = template.categories.flatMap((c) => c.channels).find((c) => c.name.includes('giveaways'));
      if (!existing) channels.push({ name: '🎉・giveaways', type: 'text', readOnly: true, giveaways: true });
    }

    if (opts.forms && cat === template.categories[0]) {
      channels.push({ name: '📝・apply', type: 'text', readOnly: true, formPanel: true });
    }
    if (opts.forms && cat.staffOnly) {
      channels.push({ name: '📥・applications', type: 'text', formReview: true });
    }

    for (const chDef of channels) {
      if (chDef.verify && !opts.verification) continue;
      const ch = await ensure(chDef, { type: channelTypeFor(guild, chDef.type), parent: category, overwrites: buildOverwrites({ guild, roles, category: cat, channel: chDef, opts }) });
      catOrder[catOrder.length - 1].channels.push(ch);
      channelCount++;
      if (chDef.verify) created.verify = ch;
      if (chDef.welcome) created.welcome = ch;
      if (chDef.log) created.log = ch;
      if (chDef.afk) created.afk = ch;
      if (chDef.selfRoles) created.selfRoles = ch;
      if (chDef.formPanel) created.formPanel = ch;
      if (chDef.formReview) created.formReview = ch;
      if (chDef.pricing) created.pricing = ch;
      if (chDef.shop) created.shop = ch;
      if (chDef.orders) created.orders = ch;
      if (chDef.faq) created.faq = ch;
      if (chDef.earn) created.earn = ch;
      if (chDef.testFor) (created.tests ||= {})[chDef.testFor] = ch;
      if (chDef.testChecklist) created.testChecklist = ch;
      for (const k of ['erlcStatus', 'erlcSessions', 'erlcLogs', 'staffShifts', 'staffInfractions', 'staffPromotions', 'staffLoa']) if (chDef[k]) created[k] = ch;
      if (chDef.name.includes('suggestions')) created.suggest = ch;
      if (chDef.giveaways || (opts.giveaways && chDef.name.includes('giveaways'))) created.giveaways = ch;
      if (chDef.name.includes('rules')) created.rules = ch;
    }
  }
  log.push(opts.sync
    ? `📁 ${stats.created} channels/categories added, ${stats.fixed} fixed (permissions and category).`
    : `📁 Created ${template.categories.length} categories and ${channelCount} channels.`);

  // ---- Tickets ----
  if (opts.tickets) {
    const supportCat = { name: '🎫 Support', channels: [] };
    const ticketsCat = { name: '📂 Open Tickets', staffOnly: true, channels: [] };
    const panelDef = { name: '🎫・open-ticket', readOnly: true };
    const sCat = await ensure(supportCat, { type: ChannelType.GuildCategory, overwrites: buildOverwrites({ guild, roles, category: supportCat, channel: null, opts }) });
    const panel = await ensure(panelDef, { type: ChannelType.GuildText, parent: sCat, overwrites: buildOverwrites({ guild, roles, category: supportCat, channel: panelDef, opts }) });
    const tCat = await ensure(ticketsCat, { type: ChannelType.GuildCategory, overwrites: buildOverwrites({ guild, roles, category: ticketsCat, channel: null, opts }) });
    created.ticketCat = tCat;
    catOrder.push({ category: sCat, channels: [panel] }, { category: tCat, channels: [] });
    const old = store.guild(guild.id).tickets.config;
    const staffRole = (opts.sync && old?.staffRoleId && guild.roles.cache.get(old.staffRoleId)) || roles.mod;
    const logCh = (opts.sync && old?.logChannelId && guild.channels.cache.get(old.logChannelId)) || created.log;
    await tickets.setup(guild, { channel: panel, staffRole, category: tCat, logChannel: logCh, post: await shouldPost(panel) });
    log.push(`🎫 Ticket system is live in ${panel}. Staff (${roles.mod}) sees the tickets.`);
  }
  // ---- Store template ----
  if (created.shop || created.pricing) {
    const shop = require('./shop');
    const owner = require('./owner');
    const isOwnerGuild = license.isOwnerGuild(guild);
    const sc = shop.shop(guild.id);
    if (created.orders && !(opts.sync && sc.ordersChannelId && guild.channels.cache.get(sc.ordersChannelId))) sc.ordersChannelId = created.orders.id;
    if (!Object.keys(sc.products).length) {
      if (isOwnerGuild) shop.addBotProducts(guild);
      else sc.products.example = { name: 'Example Product', price: 5, description: 'Change me with /shop add and /shop remove.', emoji: '📦', systems: null };
    }
    store.save();
    if (created.pricing) {
      await post(created.pricing, isOwnerGuild ? { embeds: owner.priceListEmbeds() } : { embeds: shop.panelMessage(guild).embeds });
      log.push(`💰 Price list posted in ${created.pricing}.`);
    }
    if (created.shop && has('shop')) {
      await post(created.shop, shop.panelMessage(guild));
      log.push(`🛒 Store panel in ${created.shop}${created.orders ? `, new orders go to ${created.orders}` : ''}. Set payment info with /shop payment.`);
    }
    if (created.earn && has('economy')) {
      await post(created.earn, { embeds: [require('./economy').earnEmbed(guild)] });
    }
    if (created.faq) {
      await post(created.faq, { embeds: [new EmbedBuilder().setColor(color).setTitle('❓ FAQ').addFields(
        { name: 'How do I buy?', value: `Pick a product in ${created.shop || 'the shop channel'}. A private order channel opens with payment details.` },
        { name: 'Can I pay with coins or Robux?', value: `Yes! Earn coins by being active${created.earn ? ` (see ${created.earn})` : ''} and press "Pay with coins" in your order. You can also buy coin packs with Robux.` },
        { name: 'How long does delivery take?', value: 'As soon as the payment is confirmed by the staff.' },
        { name: 'Can I get a refund?', value: 'Open a ticket and the staff will help you.' },
        { name: 'I need help', value: 'Open a support ticket and we will answer soon.' },
      )] }).catch(() => {});
    }
  }

  // ---- Settings, forms, automod ----
  const settings = store.settings(guild.id);
  const alive = (id) => id && guild.channels.cache.has(id);
  // In update mode, keep settings that still point to a real channel
  if (created.log && !(opts.sync && alive(settings.logChannelId))) settings.logChannelId = created.log.id;
  if (created.suggest && !(opts.sync && alive(settings.suggestChannelId))) settings.suggestChannelId = created.suggest.id;
  if (!opts.sync) {
    settings.automod.invites = opts.automod;
    settings.automod.spam = opts.automod;
  }
  store.save();
  if (created.suggest) log.push(`💡 /suggest posts go to ${created.suggest}.`);
  if (opts.automod && !opts.sync) log.push('🤖 AutoMod is on for invites and spam. Change it with /settings automod.');
  if (created.formPanel && created.formReview) {
    const existingForm = store.guild(guild.id).forms?.staff;
    const def = existingForm && opts.sync ? existingForm : {
      title: 'Staff Application',
      questions: ['What is your name and age?', 'How many hours a day are you active?', 'Why should we pick you?', 'Do you have staff experience?'],
      reviewChannelId: created.formReview.id,
      acceptRoleId: null,
    };
    if (!alive(def.reviewChannelId)) def.reviewChannelId = created.formReview.id;
    forms.createForm(guild.id, 'staff', def);
    await post(created.formPanel, forms.panelMessage('staff', def, 'Want to join the staff? Fill out the form and we will get back to you.'));
    log.push(`📝 Staff application in ${created.formPanel}, submissions go to ${created.formReview}. More forms with /form create.`);
  }
  // ---- ER:LC + staff management (only when the server has those systems) ----
  if (has('erlc') && (created.erlcStatus || created.erlcSessions || created.erlcLogs)) {
    const ec = require('./plugins/erlc').cfg(guild.id);
    const keep = (k, ch) => { if (ch && !(opts.sync && alive(ec[k]))) ec[k] = ch.id; };
    keep('statusChannelId', created.erlcStatus); keep('sessionsChannelId', created.erlcSessions); keep('logsChannelId', created.erlcLogs);
    if (!ec.sessionRoleId && roles.erlc_session) ec.sessionRoleId = roles.erlc_session.id;
    if (!ec.commandRoleId && roles.mod) ec.commandRoleId = roles.mod.id;
    if (created.erlcStatus && !(opts.sync && ec.statusMessageId)) ec.statusMessageId = null;
    store.save();
    if (created.erlcStatus && !ec.key) {
      await post(created.erlcStatus, { embeds: [new EmbedBuilder().setColor(color).setTitle('🚓 Server Status').setDescription('The live ER:LC server status shows here once the server is connected.\n\nAdmins: run `/erlc connect` with the server key from ER:LC (Settings → ER:LC API).')] });
    }
    if (created.erlcSessions) {
      await post(created.erlcSessions, { embeds: [new EmbedBuilder().setColor(color).setTitle('📅 Sessions').setDescription(`Server start ups (SSU), shut downs and session votes are posted here.${roles.erlc_session ? `\nGet ${roles.erlc_session} to be pinged.` : ''}`)] });
    }
    log.push(`🚓 ER:LC: status in ${created.erlcStatus || '-'}, sessions in ${created.erlcSessions || '-'}, game logs in ${created.erlcLogs || '-'}. ${ec.key ? 'Connected.' : 'Connect it with /erlc connect.'}`);
  }
  if (has('staff') && (created.staffShifts || created.staffInfractions || created.staffPromotions || created.staffLoa)) {
    const plug = require('./plugins/staff');
    const sc = plug.cfg(guild.id);
    const keep = (k, ch) => { if (ch && !(opts.sync && alive(sc[k]))) sc[k] = ch.id; };
    keep('shiftChannelId', created.staffShifts); keep('infractionsChannelId', created.staffInfractions);
    keep('promotionsChannelId', created.staffPromotions); keep('loaChannelId', created.staffLoa);
    if (!sc.staffRoleId && roles.mod) sc.staffRoleId = roles.mod.id;
    store.save();
    if (created.staffShifts) await post(created.staffShifts, { embeds: [plug.panelEmbed()], components: [plug.shiftButtons()] });
    log.push(`👮 Staff: shift panel in ${created.staffShifts || '-'}, infractions, promotions and leave requests channels are set.`);
  }
  // ---- Test Lab: guides in every system channel, a few systems wired to their channel, and the checklist ----
  if (created.tests) {
    const lab = require('./testlab');
    const all = require('./registry').allCommands();
    const g = store.guild(guild.id);
    const wire = { counting: 'counting', wordchain: 'wordchain', confessions: 'confessions', starboard: 'starboard' };
    for (const [key, ch] of Object.entries(created.tests)) {
      await post(ch, { embeds: [lab.guide(key, has(key), all)] });
      if (wire[key] && has(key)) {
        const cur = g[wire[key]];
        if (key === 'starboard') { g.starboard ||= { threshold: 1, emoji: '⭐', posts: {} }; if (!alive(g.starboard.channelId)) g.starboard.channelId = ch.id; }
        else if (key === 'counting') { if (!cur || !alive(cur.channelId)) g.counting = { channelId: ch.id, current: 0, lastUser: null, best: cur?.best || 0, counts: cur?.counts || {} }; }
        else if (key === 'wordchain') { if (!cur || !alive(cur.channelId)) g.wordchain = { channelId: ch.id, last: null, lastUser: null, used: [], chain: 0, best: cur?.best || 0 }; }
        else if (key === 'confessions') { if (!cur || !alive(cur.channelId)) g.confessions = { channelId: ch.id, logId: created.log?.id || null, count: cur?.count || 0, banned: cur?.banned || [] }; }
      }
    }
    store.save();
    if (created.testChecklist) await post(created.testChecklist, { embeds: lab.checklist(Object.fromEntries(Object.entries(created.tests).map(([k, c]) => [k, c.id])), has) });
    log.push(`🧪 Test Lab: ${Object.keys(created.tests).length} test channels with guides. Start in ${created.testChecklist || 'the checklist channel'}.`);
  }
  if (created.giveaways) log.push(`🎉 Start giveaways with /giveaway start in ${created.giveaways}.`);

  // ---- Server settings ----
  try {
    const edit = {};
    if (created.afk) {
      edit.afkChannel = created.afk;
      edit.afkTimeout = 900;
    }
    if (created.welcome) {
      edit.systemChannel = created.welcome;
      // The bot sends its own welcome, so turn off Discord's built in join message
      edit.systemChannelFlags = GuildSystemChannelFlags.SuppressJoinNotifications;
    }
    if (Object.keys(edit).length) await guild.edit({ ...edit, reason: 'setup' });
  } catch (e) {
    log.push(`⚠️ Could not update server settings: ${e.message}`);
  }

  // ---- Starter messages ----
  if (created.rules) {
    await post(created.rules, {
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`📜 ${guild.name} Rules`)
          .setDescription(DEFAULT_RULES.join('\n\n'))
          .setFooter({ text: 'Breaking the rules can get you a warning, timeout or ban.' }),
      ],
    });
  }

  if (created.verify) {
    await post(created.verify, {
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('✅ Verification')
          .setDescription(
            `Welcome to **${guild.name}**!\nClick the button below to see the server.\nBy clicking you agree to the rules${created.rules ? ` in ${created.rules}` : ''}.`,
          ),
      ],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('verify').setLabel('Verify me').setEmoji('✅').setStyle(ButtonStyle.Success),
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
    await post(created.selfRoles, {
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle('🎭 Pick your roles')
          .setDescription('Click a button to get a role. Click again to remove it.'),
      ],
      components: rows,
    });
  }

  if (created.welcome) {
    await post(created.welcome, {
      embeds: [
        new EmbedBuilder()
          .setColor(color)
          .setTitle(`👋 Welcome to ${guild.name}!`)
          .setDescription('The bot will welcome every new member here.'),
      ],
    });
  }

  // ---- Order: categories and channels in template order ----
  try {
    const positions = [];
    catOrder.forEach(({ category, channels }, i) => {
      positions.push({ channel: category.id, position: i });
      channels.forEach((ch, j) => positions.push({ channel: ch.id, position: j }));
    });
    await guild.channels.setPositions(positions);
  } catch (e) { console.warn('setPositions:', e.message); }

  // ---- Update mode: delete channels that are not in the template ----
  if (opts.sync && opts.removeExtra) {
    const protectedParents = new Set([created.ticketCat?.id, store.guild(guild.id).shop?.categoryId].filter(Boolean));
    const openTickets = new Set(Object.keys(store.guild(guild.id).tickets?.open || {}));
    let removed = 0;
    const extra = [...guild.channels.cache.values()]
      .filter((c) => !keep.has(c.id) && c.id !== interaction.channelId && !protectedParents.has(c.id) && !protectedParents.has(c.parentId) && !openTickets.has(c.id))
      .sort((a, b) => (a.type === ChannelType.GuildCategory) - (b.type === ChannelType.GuildCategory));
    for (const c of extra) {
      if (c.type === ChannelType.GuildCategory && guild.channels.cache.some((x) => x.parentId === c.id && keep.has(x.id))) continue;
      await c.delete('update-server: not in template').then(() => removed++).catch(() => {});
    }
    log.push(`🗑️ Removed ${removed} channels that are not in the template.`);
  }

  // Remember the template for /update-server
  store.guild(guild.id).setup = {
    template: opts.template, verification: opts.verification, selfRoles: opts.selfRoles, tickets: opts.tickets,
    giveaways: opts.giveaways, forms: opts.forms, automod: opts.automod, color: opts.color, at: Date.now(),
  };
  store.save();

  if (!opts.verification && !opts.sync) {
    log.push('ℹ️ No verification: every new member gets ✅ Member automatically.');
  }

  const summary = new EmbedBuilder()
    .setColor(color)
    .setTitle(opts.sync ? `🔄 Server updated! (template: ${template.label})` : `🏗️ Server built! (template: ${template.label})`)
    .setDescription(log.join('\n'))
    .setFooter({
      text: 'Important: in Server Settings > Roles, drag the bot role above all other roles so it can manage them.',
    })
    .setTimestamp();

  if (opts.sync) log.push('✅ All settings, coins, levels, tickets, forms and store data were kept.');
  summary.setDescription(log.join('\n'));
  if (created.log) await created.log.send({ embeds: [summary] }).catch(() => {});
  return summary;
}

// ---------- Events ----------

async function onMemberAdd(member) {
  const guild = member.guild;
  const memberRole = guild.roles.cache.find((r) => r.name === MEMBER_ROLE_NAME);
  const verifyChannel = guild.channels.cache.find((c) => c.name.includes('verify'));

  // No verify channel: give the member role right away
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
            .setTitle(`👋 Welcome to ${guild.name}!`)
            .setDescription(
              verifyChannel ? `To get started, go to ${verifyChannel} and click "Verify me".` : 'Have fun!',
            )
            .setThumbnail(member.user.displayAvatarURL())
            .setFooter({ text: `You are member #${guild.memberCount}` }),
        ],
      })
      .catch(() => {});
  }
}

async function handleInteraction(interaction) {
  try {
    // ---- /update-server ----
    if (interaction.isChatInputCommand() && interaction.commandName === 'update-server') {
      if (!interaction.guild.members.me.permissions.has(P.Administrator)) {
        return interaction.reply({ flags: MessageFlags.Ephemeral, content: '❌ The bot needs **Administrator** to update the server.' });
      }
      const saved = store.guild(interaction.guildId).setup;
      const template = interaction.options.getString('template') || saved?.template;
      if (!template) return interaction.reply({ flags: MessageFlags.Ephemeral, content: 'This server was not built with /setup yet. Pick a `template`.' });
      const opts = {
        verification: true, selfRoles: true, tickets: true, giveaways: true, forms: true, automod: true, color: 0x5865f2,
        ...(saved || {}),
        template, sync: true, deleteOld: false,
        refreshPanels: interaction.options.getBoolean('refresh_panels') ?? true,
        removeExtra: interaction.options.getBoolean('remove_extra') ?? false,
      };
      if (TEMPLATES[template]?.ownerOnly && !(license.isOwner(interaction.user.id) && license.isOwnerGuild(interaction.guild))) {
        return interaction.reply({ flags: MessageFlags.Ephemeral, content: '🔒 That template is only for the bot owner, in their own server.' });
      }
      pending.set(`${interaction.guildId}:${interaction.user.id}`, { opts, at: Date.now() });
      const t = TEMPLATES[template];
      return interaction.reply({
        flags: MessageFlags.Ephemeral,
        embeds: [new EmbedBuilder().setColor(opts.removeExtra ? 0xe74c3c : 0x5865f2).setTitle('🔄 Update the server?')
          .setDescription([
            `**Template:** ${t.label}`,
            '',
            '• Existing channels are moved to the right category and get the right permissions',
            '• Missing channels, categories and roles are added',
            `• Bot panels ${opts.refreshPanels ? 'are re-posted in the new style' : 'stay as they are (new channels still get them)'}`,
            '• Settings, coins, levels, tickets, forms, giveaways and store data are kept',
            opts.removeExtra ? '\n⚠️ **Channels that are not in the template will be deleted and cannot be restored!** Open tickets and orders are kept.' : '• Channels that are not in the template are kept',
          ].join('\n'))],
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('setup:confirm').setLabel('Update server').setStyle(opts.removeExtra ? ButtonStyle.Danger : ButtonStyle.Primary),
          new ButtonBuilder().setCustomId('setup:cancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary),
        )],
      });
    }

    // ---- /setup ----
    if (interaction.isChatInputCommand() && interaction.commandName === 'setup') {
      const me = interaction.guild.members.me;
      if (!me.permissions.has(P.Administrator)) {
        return interaction.reply({
          flags: MessageFlags.Ephemeral,
          content: '❌ The bot needs **Administrator** to build the server. Re-invite it with that permission.',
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
      if (TEMPLATES[opts.template]?.ownerOnly && !(license.isOwner(interaction.user.id) && license.isOwnerGuild(interaction.guild))) {
        return interaction.reply({ flags: MessageFlags.Ephemeral, content: '🔒 The Test Lab template is only for the bot owner, in their own server.' });
      }
      const key = `${interaction.guildId}:${interaction.user.id}`;
      pending.set(key, { opts, at: Date.now() });

      const t = TEMPLATES[opts.template];
      const yes = (b) => (b ? 'Yes' : 'No');
      return interaction.reply({
        flags: MessageFlags.Ephemeral,
        embeds: [
          new EmbedBuilder()
            .setColor(opts.deleteOld ? 0xe74c3c : opts.color)
            .setTitle('🏗️ Build the server?')
            .setDescription(
              [
                `**Template:** ${t.label}`,
                `**New name:** ${opts.serverName || 'No change'}`,
                `**Verification:** ${yes(opts.verification)}`,
                `**Self roles:** ${yes(opts.selfRoles && t.extraRoles.length > 0)}`,
                `**Tickets:** ${yes(opts.tickets)}`,
                `**Giveaways channel:** ${yes(opts.giveaways)}`,
                `**Staff application form:** ${yes(opts.forms)}`,
                `**AutoMod:** ${yes(opts.automod)}`,
                `**Delete existing:** ${yes(opts.deleteOld)}`,
                '',
                `This creates ${BASE_ROLES.length + t.extraRoles.length} roles and ${t.categories.length} categories.`,
                opts.deleteOld
                  ? '\n⚠️ **All existing channels and roles will be deleted and cannot be restored!**'
                  : '',
              ].join('\n'),
            ),
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('setup:confirm').setLabel('Confirm, build it').setStyle(opts.deleteOld ? ButtonStyle.Danger : ButtonStyle.Success),
            new ButtonBuilder().setCustomId('setup:cancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary),
          ),
        ],
      });
    }

    if (!interaction.isButton()) return;

    // ---- Confirm / cancel ----
    if (interaction.customId === 'setup:cancel') {
      pending.delete(`${interaction.guildId}:${interaction.user.id}`);
      return interaction.update({ content: 'Cancelled.', embeds: [], components: [] });
    }

    if (interaction.customId === 'setup:confirm') {
      const key = `${interaction.guildId}:${interaction.user.id}`;
      const p = pending.get(key);
      if (!p || Date.now() - p.at > 10 * 60 * 1000) {
        return interaction.update({ content: 'This expired. Run /setup again.', embeds: [], components: [] });
      }
      pending.delete(key);
      await interaction.update({ content: p.opts.sync ? '⏳ Updating the server...' : '⏳ Building the server... this takes about 30 seconds.', embeds: [], components: [] });
      let summary;
      try {
        summary = await buildServer(interaction, p.opts);
      } catch (e) {
        console.error(e);
        summary = new EmbedBuilder().setColor(0xe74c3c).setTitle('❌ Build stopped').setDescription(`${e.message}`);
      }
      // If the original channel was deleted the reply may not update, so DM it too
      await interaction.editReply({ content: '', embeds: [summary] }).catch(() => {});
      await interaction.user.send({ embeds: [summary] }).catch(() => {});
      return;
    }

    // ---- Verify button ----
    if (interaction.customId === 'verify') {
      const role = interaction.guild.roles.cache.find((r) => r.name === MEMBER_ROLE_NAME);
      if (!role) return interaction.reply({ flags: MessageFlags.Ephemeral, content: 'Member role not found.' });
      if (interaction.member.roles.cache.has(role.id)) {
        return interaction.reply({ flags: MessageFlags.Ephemeral, content: 'You are already verified ✅' });
      }
      await interaction.member.roles.add(role, 'verify');
      return interaction.reply({ flags: MessageFlags.Ephemeral, content: '✅ Verified! You can now see the whole server.' });
    }

    // ---- Self role buttons ----
    if (interaction.customId.startsWith('selfrole:')) {
      const roleId = interaction.customId.split(':')[1];
      const role = interaction.guild.roles.cache.get(roleId);
      if (!role) return interaction.reply({ flags: MessageFlags.Ephemeral, content: 'That role no longer exists.' });
      if (interaction.member.roles.cache.has(roleId)) {
        await interaction.member.roles.remove(role, 'self role');
        return interaction.reply({ flags: MessageFlags.Ephemeral, content: `Removed ${role}.` });
      }
      await interaction.member.roles.add(role, 'self role');
      return interaction.reply({ flags: MessageFlags.Ephemeral, content: `You got ${role} 🎉` });
    }
  } catch (e) {
    console.error('Interaction error:', e);
    const msg = { flags: MessageFlags.Ephemeral, content: `❌ Something went wrong: ${e.message}` };
    if (interaction.isRepliable()) {
      if (interaction.replied || interaction.deferred) await interaction.followUp(msg).catch(() => {});
      else await interaction.reply(msg).catch(() => {});
    }
  }
}

module.exports = { commands, handleInteraction, onMemberAdd };
