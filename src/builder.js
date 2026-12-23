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
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const { BASE_ROLES, TEMPLATES, DEFAULT_RULES } = require('./templates');
const tickets = require('./tickets');
const forms = require('./forms');
const store = require('./storage');
const license = require('./license');
const welcomeCard = require('./welcomecard');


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
    .setDescription('Build your server step by step: answer a few questions and the bot builds it')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false),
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

  // Fun channels and the level ups channel from the wizard go in their own category, after the main chat
  const funDefs = (opts.fun || []).map(v => FUN.find(f => f.value === v)).filter(f => f && f.name && license.has(guild, f.value));
  if (opts.levels === 'channel' && license.has(guild, 'levels')) funDefs.push({ value: 'levelups', name: '🆙・level-ups', readOnly: true });
  if (funDefs.length) {
    const cats = [...template.categories];
    const gi = cats.findIndex(c => c.channels.some(ch => ch.name.includes('general')));
    cats.splice(gi < 0 ? cats.length : gi + 1, 0, { name: '🎈 Fun', channels: funDefs.map(f => ({ name: f.name, type: 'text', readOnly: !!f.readOnly, fun: f.value })) });
    template.categories = cats;
  }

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
      if (chDef.fun) (created.fun ||= {})[chDef.fun] = ch;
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
      else sc.products.example = { name: 'Example Product', price: 5, description: 'Change me with /shop → Add and /shop → Remove.', emoji: '📦', systems: null };
    }
    store.save();
    if (created.pricing) {
      await post(created.pricing, isOwnerGuild ? { embeds: owner.priceListEmbeds() } : { embeds: shop.panelMessage(guild).embeds });
      log.push(`💰 Price list posted in ${created.pricing}.`);
    }
    if (created.shop && has('shop')) {
      await post(created.shop, shop.panelMessage(guild));
      log.push(`🛒 Store panel in ${created.shop}${created.orders ? `, new orders go to ${created.orders}` : ''}. Set payment info with /shop → Payment.`);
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
    if (opts.welcomeMode === 'none') settings.welcomeOff = true;
    else if (opts.welcomeMode) {
      delete settings.welcomeOff;
      if (opts.welcomeText) {
        settings.welcomeMessage = opts.welcomeText;
        if (created.welcome) settings.welcomeChannelId = created.welcome.id;
      }
    }
    if (opts.automod && opts.strictAutomod) { settings.automod.caps = true; settings.automod.links = true; }
  }
  store.save();
  await applyAnswers(guild, opts, created, log).catch(e => log.push(`⚠️ Some wizard answers could not be applied: ${e.message}`));
  if (created.suggest) log.push(`💡 Suggestions (/utility → Suggest) go to ${created.suggest}.`);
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
      await post(created.erlcStatus, { embeds: [new EmbedBuilder().setColor(color).setTitle('🚓 Server Status').setDescription('The live ER:LC server status shows here once the server is connected.\n\nAdmins: run `/erlc` → **Connect** with the server key from ER:LC (Settings → ER:LC API).')] });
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
  if (created.giveaways) log.push(`🎉 Start giveaways with /giveaway → Start in ${created.giveaways}.`);

  // ---- Server settings ----
  try {
    const edit = {};
    if (created.afk) {
      edit.afkChannel = created.afk;
      edit.afkTimeout = Number(opts.afk) || 900;
    }
    if (created.welcome) {
      edit.systemChannel = created.welcome;
      // The bot sends its own welcome, so turn off Discord's built in join message
      edit.systemChannelFlags = GuildSystemChannelFlags.SuppressJoinNotifications;
    }
    if (opts.notify && !opts.sync) edit.defaultMessageNotifications = opts.notify === 'all' ? 0 : 1;
    const level = { low: 1, medium: 2, high: 3 }[opts.safety];
    if (level && !opts.sync) { edit.verificationLevel = level; edit.explicitContentFilter = level > 1 ? 2 : 1; }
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
          .setDescription(opts.rulesText ? opts.rulesText.split('\n').map(l => l.trim()).filter(Boolean).map((l, i) => /^\d/.test(l) ? l : `**${i + 1}.** ${l}`).join('\n\n').slice(0, 4000) : DEFAULT_RULES.join('\n\n'))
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
    giveaways: opts.giveaways, forms: opts.forms, automod: opts.automod, color: opts.color, fun: opts.fun, levels: opts.levels, at: Date.now(),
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

// Wire the wizard answers into each system's settings
async function applyAnswers(guild, opts, created, log) {
  const has = k => license.has(guild, k);
  const g = store.guild(guild.id);
  const fun = created.fun || {};
  const general = guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.name.includes('general'));
  const wired = [];
  if (fun.counting) { (g.counting ||= { channelId: null, current: 0, lastUser: null, best: 0, counts: {} }).channelId = fun.counting.id; wired.push(`${fun.counting}`); }
  if (fun.wordchain) { (g.wordchain ||= { channelId: null, last: null, lastUser: null, used: [], chain: 0, best: 0 }).channelId = fun.wordchain.id; wired.push(`${fun.wordchain}`); }
  if (fun.starboard) { const c = (g.starboard ||= { channelId: null, threshold: 3, emoji: '⭐', posts: {} }); c.channelId = fun.starboard.id; wired.push(`${fun.starboard}`); }
  if (fun.confessions) { (g.confessions ||= { channelId: null, logId: null, count: 0, banned: [] }).channelId = fun.confessions.id; wired.push(`${fun.confessions} (use /confess → Send a confession)`); }
  if (fun.birthdays) { (g.birthdays ||= { channelId: null, roleId: null, list: {}, wished: {} }).channelId = fun.birthdays.id; wired.push(`${fun.birthdays} (use /birthday → Set)`); }
  if (fun.qotd) {
    const q = require('./plugins/qotd'); const c = q.cfg(guild.id);
    c.channelId = fun.qotd.id;
    if (!opts.sync) { c.lastDay = require('./plugins/util_day').dayKey(); await q.post(guild, c).catch(() => {}); }
    wired.push(`${fun.qotd} (every day at ${c.hour}:00)`);
  }
  if (wired.length) log.push(`🎈 Fun channels ready: ${wired.join(', ')}`);
  if (opts.sync) return store.save();

  if ((opts.fun || []).includes('goals') && has('goals') && general) {
    const n = guild.memberCount, target = [25, 50, 100, 250, 500, 1000, 2500, 5000, 10000].find(x => x > n) || Math.ceil((n + 1) / 10000) * 10000;
    await require('./plugins/goals').createGoal(guild, general, 'members', target).catch(() => {});
    log.push(`🎯 Member goal posted in ${general}: road to ${target}.`);
  }
  if (has('levels') && opts.levels) {
    const d = (g.levels ||= { users: {}, roles: {}, channelId: null });
    d.silent = opts.levels === 'off';
    d.channelId = opts.levels === 'channel' && fun.levelups ? fun.levelups.id : null;
  }
  if (has('economy') && opts.startCoins !== undefined) store.settings(guild.id).startCoins = Number(opts.startCoins) || 0;
  if (has('tempvoice') && opts.tempvoice === 'yes') {
    const c = (g.tempvoice ||= { hubId: null, categoryId: null, channels: {} });
    let cat = guild.channels.cache.get(c.categoryId);
    if (!cat) cat = await guild.channels.create({ name: '🔊 Temp Voice', type: ChannelType.GuildCategory }).catch(() => null);
    let hub = guild.channels.cache.get(c.hubId);
    if (!hub && cat) hub = await guild.channels.create({ name: '➕ Join to Create', type: ChannelType.GuildVoice, parent: cat.id }).catch(() => null);
    if (cat && hub) { c.categoryId = cat.id; c.hubId = hub.id; log.push(`🔊 Join ${hub} to get your own voice room.`); }
  }
  if (general && Number(opts.slowmode) > 0) await general.setRateLimitPerUser(Number(opts.slowmode), 'setup').catch(() => {});
  if (has('cleanchat') && opts.swear) {
    const c = require('./plugins/cleanchat').cfg(guild.id);
    c.swear = opts.swear !== 'off';
    if (c.swear) c.strikes = Number(opts.swear);
  }
  if (has('antiraid') && opts.antiraid) {
    const c = (g.antiraid ||= { joins: 8, seconds: 10, minAgeDays: 0, action: 'kick', ghostPing: true, locked: false });
    c.joins = opts.antiraid === 'off' ? 9999 : opts.antiraid === 'strict' ? 6 : 8;
    c.minAgeDays = opts.antiraid === 'strict' ? 7 : 0;
  }
  if (has('linkguard') && opts.linkguard) require('./plugins/linkguard').cfg(guild.id).mode = opts.linkguard;
  if (has('chatrevive') && opts.revive && general) {
    const c = require('./plugins/chatrevive').cfg(guild.id);
    if (opts.revive === 'off') c.channelId = null; else { c.channelId = general.id; c.minutes = Number(opts.revive); c.lastMsg = Date.now(); }
  }
  store.save();
}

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
  if (welcome && !store.settings(guild.id).welcomeOff) {
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(`👋 Welcome to ${guild.name}!`)
      .setDescription(
        verifyChannel ? `To get started, go to ${verifyChannel} and click "Verify me".` : 'Have fun!',
      )
      .setThumbnail(member.user.displayAvatarURL())
      .setFooter({ text: `You are member #${guild.memberCount}` });
    const files = await welcomeCard.decorate(member, embed);
    await welcome.send({ content: `${member}`, embeds: [embed], files }).catch(() => {});
  }
}

// ---------- /setup wizard ----------
// Up to 20 questions, one at a time. Questions about systems the server doesn't have are skipped.
const wizards = new Map(); // guild:user -> { i, steps, opts }
const SIZES = {
  small: { label: 'Small (friends, under 50)', emoji: '🏠' },
  medium: { label: 'Medium (50 - 500 members)', emoji: '🏘️' },
  large: { label: 'Large (500+ members, public)', emoji: '🏙️' },
};
const COLORS = {
  '5865f2': ['Blurple', '💙'], 'e74c3c': ['Red', '❤️'], '2ecc71': ['Green', '💚'], 'f1c40f': ['Gold', '💛'],
  '9b59b6': ['Purple', '💜'], 'ff73fa': ['Pink', '🩷'], 'e67e22': ['Orange', '🧡'], '2b2d31': ['Dark', '🖤'],
};
const TEMPLATE_INFO = {
  gaming: 'Game chats, clips, LFG, voice rooms', community: 'Chat, events, media, hangouts', study: 'Subjects, homework help, quiet rooms',
  store: 'Sell products: pricing, shop, orders, reviews', erlc: 'ER:LC roleplay: sessions, departments, staff', basic: 'Simple: chat and voice', testlab: 'Test every bot system (only you)', support: 'Your bot support server: help, tickets, updates, Premium (only you)',
};
const FUN = [
  { value: 'counting', label: 'Counting', emoji: '🔢', desc: 'Count up together, one number each', name: '🔢・counting' },
  { value: 'wordchain', label: 'Word chain', emoji: '🔤', desc: 'Each word starts with the last letter', name: '🔤・word-chain' },
  { value: 'starboard', label: 'Starboard', emoji: '⭐', desc: 'Best messages with 3 ⭐ get posted', name: '⭐・starboard', readOnly: true },
  { value: 'confessions', label: 'Confessions', emoji: '🤫', desc: 'Anonymous confessions', name: '🤫・confessions', readOnly: true },
  { value: 'qotd', label: 'Question of the Day', emoji: '❓', desc: 'A fun question every evening', name: '❓・question-of-the-day' },
  { value: 'birthdays', label: 'Birthdays', emoji: '🎂', desc: 'Birthday wishes every morning', name: '🎂・birthdays' },
  { value: 'goals', label: 'Member goal', emoji: '🎯', desc: 'A live "Road to 100 members" bar', name: null },
];

// Simple questions: one answer with buttons. "when" = only if the server has that system.
const QUESTIONS = {
  levels: { sys: 'levels', title: 'Level up messages', text: 'Members get XP for chatting. Where should "You reached level 5!" go?', options: [
    { value: 'chat', label: 'In the chat', emoji: '💬' }, { value: 'channel', label: 'Own channel', emoji: '🆙' }, { value: 'off', label: 'No messages', emoji: '🔕' }], def: o => (o.size === 'large' ? 'channel' : 'chat') },
  startCoins: { sys: 'economy', title: 'Coins for new members', text: 'How many coins does every new member start with?', options: [
    { value: '0', label: 'None', emoji: '0️⃣' }, { value: '100', label: '100 coins', emoji: '🪙' }, { value: '250', label: '250 coins', emoji: '💰' }, { value: '500', label: '500 coins', emoji: '💎' }], def: () => '100' },
  tempvoice: { sys: 'tempvoice', title: 'Join to Create voice', text: 'Members join "➕ Join to Create" and get their own voice room that disappears when empty.', options: [
    { value: 'yes', label: 'Yes, add it', emoji: '🔊' }, { value: 'no', label: 'No', emoji: '✖️' }], def: o => (o.size === 'small' ? 'no' : 'yes') },
  afk: { title: 'AFK voice timeout', text: 'After how long are silent people in voice moved to the AFK channel?', options: [
    { value: '300', label: '5 minutes', emoji: '⏱️' }, { value: '900', label: '15 minutes', emoji: '⏲️' }, { value: '1800', label: '30 minutes', emoji: '🕧' }, { value: '3600', label: '1 hour', emoji: '🕐' }], def: () => '900' },
  notify: { title: 'Notifications', text: 'What do members get notified about by default?\nBig servers should use "Only mentions" so nobody gets spammed.', options: [
    { value: 'all', label: 'All messages', emoji: '🔔' }, { value: 'mentions', label: 'Only mentions', emoji: '🔕' }], def: o => (o.size === 'small' ? 'all' : 'mentions') },
  slowmode: { title: 'Slowmode in the main chat', text: 'How long must members wait between messages in 💬・general?', options: [
    { value: '0', label: 'Off', emoji: '⚡' }, { value: '3', label: '3 seconds', emoji: '🐇' }, { value: '10', label: '10 seconds', emoji: '🐢' }, { value: '30', label: '30 seconds', emoji: '🐌' }], def: o => (o.size === 'large' ? '3' : '0') },
  swear: { sys: 'cleanchat', title: 'Swear filter', text: 'Swearing (English and Hebrew) deletes the message and gives a warning. After enough warnings the member gets ⚠️ Restricted until staff check.', options: [
    { value: '3', label: 'On, restrict after 3', emoji: '🧼' }, { value: '5', label: 'On, restrict after 5', emoji: '🧽' }, { value: 'off', label: 'Off', emoji: '✖️' }], def: () => '3' },
  antiraid: { sys: 'antiraid', title: 'Raid protection', text: 'What happens when many accounts join at once?\n**Normal:** lockdown on a join flood\n**Strict:** also kicks accounts younger than 7 days', options: [
    { value: 'normal', label: 'Normal', emoji: '🛡️' }, { value: 'strict', label: 'Strict', emoji: '🔒' }, { value: 'off', label: 'Off', emoji: '✖️' }], def: o => (o.size === 'large' ? 'strict' : 'normal') },
  linkguard: { sys: 'linkguard', title: 'Scam link protection', text: 'Fake Discord/Steam sites, free nitro scams and IP loggers are deleted and the sender is muted for 10 minutes.', options: [
    { value: 'scam', label: 'Block scam links', emoji: '🛡️' }, { value: 'new', label: '+ no links from new', emoji: '🔐' }, { value: 'off', label: 'Off', emoji: '✖️' }], def: o => (o.size === 'large' ? 'new' : 'scam') },
  revive: { sys: 'chatrevive', title: 'Chat Revive', text: 'When 💬・general is quiet for a while, the bot posts a fun topic to get people talking.', options: [
    { value: '60', label: 'After 1 hour', emoji: '⏰' }, { value: '180', label: 'After 3 hours', emoji: '🕒' }, { value: 'off', label: 'Off', emoji: '✖️' }], def: o => (o.size === 'small' ? 'off' : '180') },
};

function featureList(guild) {
  const has = k => license.has(guild, k);
  return [
    { value: 'verification', label: 'Verification', emoji: '✅', desc: 'New members press a button before they see the server', ok: has('builder') },
    { value: 'selfRoles', label: 'Self roles', emoji: '🎭', desc: 'Members pick roles with buttons', ok: has('builder') },
    { value: 'tickets', label: 'Ticket system', emoji: '🎫', desc: 'Support tickets with a button', ok: has('tickets') },
    { value: 'giveaways', label: 'Giveaways channel', emoji: '🎉', desc: 'A channel for giveaways', ok: has('giveaways') },
    { value: 'forms', label: 'Staff application form', emoji: '📝', desc: 'Apply for staff, accept or deny', ok: has('forms') },
    { value: 'automod', label: 'AutoMod', emoji: '🤖', desc: 'Block invites and spam', ok: has('automod') },
  ].filter(f => f.ok);
}
const funList = guild => FUN.filter(f => license.has(guild, f.value));

function stepsFor(guild) {
  const has = k => !k || license.has(guild, k);
  return [
    'template', 'size', ...(featureList(guild).length ? ['features'] : []), 'color', 'name', 'welcome', 'rules', 'safety',
    ...['levels', 'startCoins'].filter(k => has(QUESTIONS[k].sys)),
    ...(funList(guild).length ? ['fun'] : []),
    ...['tempvoice', 'afk', 'notify', 'slowmode', 'swear', 'antiraid', 'linkguard', 'revive'].filter(k => has(QUESTIONS[k].sys)),
    'channels',
  ];
}

function wizardPage(interaction) {
  const w = wizards.get(`${interaction.guildId}:${interaction.user.id}`);
  const o = w.opts, id = w.steps[w.i];
  const head = (title, text) => new EmbedBuilder().setColor(o.color).setTitle(`🏗️ Server setup · question ${w.i + 1}/${w.steps.length}`)
    .setDescription(`**${title}**\n${text}`).setFooter({ text: `${'▰'.repeat(w.i + 1)}${'▱'.repeat(w.steps.length - w.i - 1)}  Nothing changes until you confirm at the end.` });
  const row = (...c) => new ActionRowBuilder().addComponents(...c);
  const btn = (bid, label, emoji, style) => new ButtonBuilder().setCustomId(`setup:w:${bid}`).setLabel(label).setEmoji(emoji).setStyle(style);
  const back = btn('back', 'Back', '⬅️', ButtonStyle.Secondary);
  const cancel = new ButtonBuilder().setCustomId('setup:cancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary);
  const nav = w.i ? row(back, cancel) : row(cancel);
  const owner = license.isOwner(interaction.user.id) && license.isOwnerGuild(interaction.guild);

  if (QUESTIONS[id]) {
    const q = QUESTIONS[id], cur = o[id] ?? q.def(o);
    return { embeds: [head(q.title, `${q.text}\n\n✨ Recommended for you is marked green.`)],
      components: [row(...q.options.map(x => btn(`q:${id}:${x.value}`, x.label, x.emoji, x.value === cur ? ButtonStyle.Success : ButtonStyle.Secondary))), nav] };
  }
  if (id === 'template') {
    return { embeds: [head('What is your server about?', 'Pick the kind of server. The bot creates the right categories, channels and roles for it.')],
      components: [row(new StringSelectMenuBuilder().setCustomId('setup:w:template').setPlaceholder('Choose a server type')
        .addOptions(Object.entries(TEMPLATES).filter(([, t]) => !t.ownerOnly || owner).map(([value, t]) => ({ label: t.label.slice(0, 100), value, description: (TEMPLATE_INFO[value] || '').slice(0, 100) || undefined, default: o.template === value })))), nav] };
  }
  if (id === 'size') {
    return { embeds: [head('How big is your community?', 'This sets the recommended answer for the next questions (bigger servers get stronger protection).')],
      components: [row(...Object.entries(SIZES).map(([v, x]) => btn(`size:${v}`, x.label.split(' (')[0], x.emoji, o.size === v ? ButtonStyle.Success : ButtonStyle.Primary))), nav] };
  }
  if (id === 'features') {
    const list = featureList(interaction.guild);
    return { embeds: [head('Which extras do you want?', 'The recommended ones are already selected. Change them in the menu, then press Next.')],
      components: [row(new StringSelectMenuBuilder().setCustomId('setup:w:features').setPlaceholder('Choose extras').setMinValues(0).setMaxValues(list.length)
        .addOptions(list.map(f => ({ label: f.label, value: f.value, emoji: f.emoji, description: f.desc, default: !!o[f.value] })))),
      row(back, btn('next', 'Next', '➡️', ButtonStyle.Primary), cancel)] };
  }
  if (id === 'fun') {
    const list = funList(interaction.guild);
    return { embeds: [head('Fun channels', 'The bot makes a **🎈 Fun** category with these channels and sets them up. Change them in the menu, then press Next.')],
      components: [row(new StringSelectMenuBuilder().setCustomId('setup:w:fun').setPlaceholder('Choose fun channels').setMinValues(0).setMaxValues(list.length)
        .addOptions(list.map(f => ({ label: f.label, value: f.value, emoji: f.emoji, description: f.desc, default: (o.fun || []).includes(f.value) })))),
      row(back, btn('next', 'Next', '➡️', ButtonStyle.Primary), cancel)] };
  }
  if (id === 'color') {
    return { embeds: [head('Pick a color', 'Used for the bot messages and panels in your server.')],
      components: [row(new StringSelectMenuBuilder().setCustomId('setup:w:color').setPlaceholder('Choose a color')
        .addOptions(Object.entries(COLORS).map(([hex, [label, emoji]]) => ({ label, value: hex, emoji, default: o.color === parseInt(hex, 16) })))), nav] };
  }
  if (id === 'name') {
    return { embeds: [head('Server name', `Right now it is **${interaction.guild.name}**${o.serverName ? `, it will be **${o.serverName}**` : ''}.`)],
      components: [row(btn('keepname', o.serverName ? `Use "${o.serverName.slice(0, 40)}"` : 'Keep the name', '👍', ButtonStyle.Success), btn('setname', 'Choose a new name', '✏️', ButtonStyle.Primary)), nav] };
  }
  if (id === 'welcome') {
    const cur = o.welcomeMode === 'none' ? 'No welcome message' : o.welcomeText ? `"${o.welcomeText.slice(0, 200)}"` : 'the default message';
    return { embeds: [head('Welcome message', `What should the bot say when someone joins?\nRight now: ${cur}\nYou can use {user}, {server} and {count} in your own message.`)],
      components: [row(btn('wdefault', 'Default message', '👋', ButtonStyle.Success), btn('wcustom', 'Write my own', '✏️', ButtonStyle.Primary), btn('wnone', 'No welcome', '🔕', ButtonStyle.Secondary)), nav] };
  }
  if (id === 'rules') {
    return { embeds: [head('Server rules', `Use the ready rules, or write your own (one rule per line).${o.rulesText ? `\nYour rules: ${o.rulesText.split('\n').length} lines` : ''}`)],
      components: [row(btn('rdefault', 'Ready rules', '📜', ButtonStyle.Success), btn('rcustom', 'Write my own', '✏️', ButtonStyle.Primary)), nav] };
  }
  if (id === 'safety') {
    const lv = [['low', 'Low', '🟢'], ['medium', 'Medium', '🟡'], ['high', 'High', '🔴']];
    return { embeds: [head('How strict for new members?', 'Discord checks new members before they can talk, and filters bad images.\n🟢 **Low:** verified email\n🟡 **Medium:** email + account older than 5 minutes\n🔴 **High:** also in the server for 10 minutes')],
      components: [row(...lv.map(([v, l, e]) => btn(`safety:${v}`, l, e, o.safety === v ? ButtonStyle.Success : ButtonStyle.Secondary))), nav] };
  }
  return { embeds: [head('Last one: what about the channels you already have?', 'Keep them and add the new ones, or start clean.\n⚠️ Starting clean deletes **all** channels and roles and can\'t be undone.')],
    components: [row(btn('keep', 'Keep my channels', '📁', ButtonStyle.Success), btn('clean', 'Delete everything first', '🗑️', ButtonStyle.Danger)), nav] };
}

// Recommended answers for the chosen size
function recommend(o, guild) {
  const big = o.size !== 'small';
  for (const f of featureList(guild)) o[f.value] = f.value === 'verification' || f.value === 'forms' ? big : true;
  if (o.template === 'store' || o.template === 'support') o.giveaways = true;
  o.strictAutomod = o.size === 'large';
  o.safety = { small: 'low', medium: 'medium', large: 'high' }[o.size];
  o.fun = funList(guild).map(f => f.value).filter(v => (o.size === 'small' ? ['counting', 'qotd', 'birthdays'] : ['counting', 'starboard', 'qotd', 'birthdays', 'goals', 'wordchain']).includes(v));
  for (const [k, q] of Object.entries(QUESTIONS)) o[k] = q.def(o);
}

function confirmPayload(opts, guild) {
  const t = TEMPLATES[opts.template];
  const yes = (b) => (b ? '✅' : '❌');
  const has = k => license.has(guild, k);
  const extra = [
    has('levels') && `🆙 Level ups: ${{ chat: 'in chat', channel: 'own channel', off: 'off' }[opts.levels]}`,
    has('economy') && `🪙 Start coins: ${opts.startCoins}`,
    opts.fun?.length && `🎈 Fun: ${opts.fun.map(v => FUN.find(f => f.value === v).emoji).join(' ')}`,
    has('tempvoice') && `🔊 Join to Create: ${opts.tempvoice}`,
    `💤 AFK: ${opts.afk / 60} min`, `🔔 Notify: ${opts.notify}`, `🐢 Slowmode: ${opts.slowmode}s`,
    has('cleanchat') && `🧼 Swear filter: ${opts.swear === 'off' ? 'off' : `${opts.swear} strikes`}`,
    has('antiraid') && `🛡️ Raids: ${opts.antiraid}`, has('linkguard') && `🔗 Links: ${opts.linkguard}`,
    has('chatrevive') && `💬 Revive: ${opts.revive === 'off' ? 'off' : `${opts.revive} min`}`,
  ].filter(Boolean);
  return {
    content: '',
    embeds: [new EmbedBuilder().setColor(opts.deleteOld ? 0xe74c3c : opts.color).setTitle('🏗️ Ready to build your server!')
      .setDescription([
        `**Type:** ${t.label}${opts.size ? ` · ${SIZES[opts.size].label}` : ''}`,
        `**Name:** ${opts.serverName || 'No change'}`,
        `${yes(opts.verification)} Verification · ${yes(opts.selfRoles && t.extraRoles.length > 0)} Self roles · ${yes(opts.tickets)} Tickets`,
        `${yes(opts.giveaways)} Giveaways · ${yes(opts.forms)} Staff form · ${yes(opts.automod)} AutoMod${opts.strictAutomod ? ' (strict)' : ''}`,
        `**Welcome:** ${opts.welcomeMode === 'none' ? 'off' : opts.welcomeText ? 'your message' : 'default'} · **Rules:** ${opts.rulesText ? 'your rules' : 'ready rules'} · **Safety:** ${{ low: '🟢 Low', medium: '🟡 Medium', high: '🔴 High' }[opts.safety] || 'no change'}`,
        extra.join(' · '),
        `**Existing channels:** ${opts.deleteOld ? '🗑️ delete everything first' : '📁 keep them'}`,
        '',
        `This creates ${BASE_ROLES.length + t.extraRoles.length} roles and ${t.categories.length + (opts.fun?.length || opts.levels === 'channel' ? 1 : 0)} categories.`,
        opts.deleteOld ? '\n⚠️ **All existing channels and roles will be deleted and cannot be restored!**' : '',
      ].join('\n'))],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('setup:w:back').setLabel('Back').setEmoji('⬅️').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('setup:confirm').setLabel('Build it!').setEmoji('🚀').setStyle(opts.deleteOld ? ButtonStyle.Danger : ButtonStyle.Success),
      new ButtonBuilder().setCustomId('setup:cancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary))],
  };
}

function startWizard(interaction) {
  const o = { color: 0x5865f2, deleteOld: false, serverName: null, size: 'medium' };
  recommend(o, interaction.guild);
  delete o.size;
  wizards.set(`${interaction.guildId}:${interaction.user.id}`, { i: 0, steps: stepsFor(interaction.guild), at: Date.now(), opts: o });
}

async function handleWizard(interaction) {
  const key = `${interaction.guildId}:${interaction.user.id}`;
  const w = wizards.get(key);
  if (!w || Date.now() - w.at > 30 * 6e4) return interaction.update({ content: 'This setup expired. Run `/setup` → **Build server** again.', embeds: [], components: [] });
  w.at = Date.now();
  const o = w.opts;
  const [, , action, a1, a2] = interaction.customId.split(':');
  const next = () => { w.i++; };

  if (action === 'template') {
    if (TEMPLATES[interaction.values[0]]?.ownerOnly && !(license.isOwner(interaction.user.id) && license.isOwnerGuild(interaction.guild))) return interaction.reply({ flags: MessageFlags.Ephemeral, content: '🔒 Only the bot owner can use that one.' });
    o.template = interaction.values[0]; next();
  } else if (action === 'size') { o.size = a1; recommend(o, interaction.guild); next(); }
  else if (action === 'features') { for (const f of featureList(interaction.guild)) o[f.value] = interaction.values.includes(f.value); return interaction.deferUpdate(); }
  else if (action === 'fun') { o.fun = [...interaction.values]; return interaction.deferUpdate(); }
  else if (action === 'next') next();
  else if (action === 'color') { o.color = parseInt(interaction.values[0], 16); next(); }
  else if (action === 'q') { o[a1] = a2; next(); }
  else if (action === 'keepname') next();
  else if (action === 'setname') {
    return interaction.showModal(new ModalBuilder().setCustomId('setup:w:namemodal').setTitle('Server name').addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('name').setLabel('New server name').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(2).setMaxLength(100).setValue(o.serverName || interaction.guild.name))));
  } else if (action === 'namemodal') { o.serverName = interaction.fields.getTextInputValue('name').trim(); next(); }
  else if (action === 'wdefault' || action === 'wnone') { o.welcomeMode = action === 'wnone' ? 'none' : 'default'; o.welcomeText = null; next(); }
  else if (action === 'wcustom' || action === 'rcustom') {
    const welcome = action === 'wcustom';
    return interaction.showModal(new ModalBuilder().setCustomId(welcome ? 'setup:w:wmodal' : 'setup:w:rmodal').setTitle(welcome ? 'Welcome message' : 'Server rules').addComponents(new ActionRowBuilder().addComponents(
      new TextInputBuilder().setCustomId('text').setLabel(welcome ? 'Message ({user} {server} {count})' : 'One rule per line').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(welcome ? 1000 : 3000)
        .setValue((welcome ? o.welcomeText || 'Hey {user}, welcome to {server}! Read the rules and have fun.' : o.rulesText || DEFAULT_RULES.join('\n')).slice(0, welcome ? 1000 : 3000)))));
  }
  else if (action === 'wmodal') { o.welcomeMode = 'custom'; o.welcomeText = interaction.fields.getTextInputValue('text').trim(); next(); }
  else if (action === 'rdefault') { o.rulesText = null; next(); }
  else if (action === 'rmodal') { o.rulesText = interaction.fields.getTextInputValue('text').trim(); next(); }
  else if (action === 'safety') { o.safety = a1; next(); }
  else if (action === 'keep' || action === 'clean') { o.deleteOld = action === 'clean'; next(); }
  else if (action === 'back') w.i = Math.max(0, Math.min(w.i, w.steps.length) - 1);

  // Done: hand over to the normal confirm step
  if (w.i >= w.steps.length) {
    w.i = w.steps.length;
    const opts = { verification: false, selfRoles: false, tickets: false, giveaways: false, forms: false, automod: false, ...o };
    pending.set(key, { opts, at: Date.now() });
    return interaction.update(confirmPayload(opts, interaction.guild));
  }
  return interaction.update({ content: '', ...wizardPage(interaction) });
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

    // ---- /setup: a step by step wizard ----
    if (interaction.isChatInputCommand() && interaction.commandName === 'setup') {
      if (!interaction.guild.members.me.permissions.has(P.Administrator)) {
        return interaction.reply({ flags: MessageFlags.Ephemeral, content: '❌ The bot needs **Administrator** to build the server. Re-invite it with that permission.' });
      }
      startWizard(interaction);
      return interaction.reply({ flags: MessageFlags.Ephemeral, ...wizardPage(interaction) });
    }
    if (interaction.customId?.startsWith('setup:w:')) return handleWizard(interaction);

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
