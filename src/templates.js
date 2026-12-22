// Server templates for /setup.
// Channel flags:
//   type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage'
//   readOnly: true  -> only staff can write
//   staffOnly: true -> only staff can see (also works on a category)
//   verify: true    -> the verification channel (only when verification is on)
//   welcome: true   -> the bot welcomes new members here
//   log: true       -> log channel
//   afk: true       -> AFK voice channel
//   pricing / shop / orders / reviews -> used by the store template

// Base roles created in every template. key is used for permissions.
const BASE_ROLES = [
  { key: 'owner', name: '👑 Owner', color: 0xf1c40f, hoist: true, perms: ['Administrator'] },
  { key: 'admin', name: '🛡️ Admin', color: 0xe74c3c, hoist: true, perms: ['Administrator'] },
  {
    key: 'mod', name: '🔨 Moderator', color: 0x3498db, hoist: true, staff: true,
    perms: ['KickMembers', 'BanMembers', 'ModerateMembers', 'ManageMessages', 'ManageNicknames', 'MuteMembers', 'DeafenMembers', 'MoveMembers', 'ViewAuditLog'],
  },
  { key: 'bot', name: '🤖 Bots', color: 0x95a5a6, hoist: true, perms: [] },
  { key: 'vip', name: '💎 VIP', color: 0x9b59b6, hoist: true, perms: [] },
  { key: 'member', name: '✅ Member', color: 0x2ecc71, hoist: false, perms: [] },
  { key: 'muted', name: '🔇 Muted', color: 0x555555, hoist: false, perms: [], muted: true },
];

const staffCategory = (extra = []) => ({
  name: '🛡️ Staff', staffOnly: true,
  channels: [
    { name: '🛡️・staff-chat', type: 'text' },
    ...extra,
    { name: '📋・logs', type: 'text', log: true },
    { name: '🔊 Staff', type: 'voice' },
  ],
});

const info = (extra = []) => ({
  name: '📌 Info',
  channels: [
    { name: '✅・verify', type: 'text', readOnly: true, verify: true },
    { name: '👋・welcome', type: 'text', readOnly: true, welcome: true },
    { name: '📜・rules', type: 'text', readOnly: true },
    { name: '📢・announcements', type: 'announcement', readOnly: true },
    ...extra,
  ],
});

const TEMPLATES = {
  gaming: {
    label: 'Gaming',
    extraRoles: [
      { key: 'g_minecraft', name: '⛏️ Minecraft', color: 0x7cb342 },
      { key: 'g_fortnite', name: '🎯 Fortnite', color: 0x00bcd4 },
      { key: 'g_roblox', name: '🧱 Roblox', color: 0xff5252 },
      { key: 'g_valorant', name: '🔫 Valorant', color: 0xff4655 },
    ],
    categories: [
      info([{ name: '🎁・giveaways', type: 'text', readOnly: true }]),
      { name: '💬 Chat', channels: [
        { name: '💬・general', type: 'text' },
        { name: '😂・memes', type: 'text' },
        { name: '📸・clips-and-pics', type: 'text' },
        { name: '💡・suggestions', type: 'text', readOnly: true },
        { name: '🤖・bot-commands', type: 'text' },
        { name: '🎲・games', type: 'text' },
      ] },
      { name: '🎮 Games', channels: [
        { name: '🔎・looking-for-group', type: 'text' },
        { name: '⛏️・minecraft', type: 'text' },
        { name: '🎯・fortnite', type: 'text' },
        { name: '🧱・roblox', type: 'text' },
      ] },
      { name: '🔊 Voice', channels: [
        { name: '🔊 Lobby', type: 'voice' },
        { name: '🎮 Squad 1', type: 'voice' },
        { name: '🎮 Squad 2', type: 'voice' },
        { name: '🎵 Music', type: 'voice' },
        { name: '💤 AFK', type: 'voice', afk: true },
      ] },
      staffCategory(),
    ],
  },
  community: {
    label: 'Community',
    extraRoles: [
      { key: 'c_active', name: '🔥 Active', color: 0xe67e22 },
      { key: 'c_events', name: '🎉 Events', color: 0x1abc9c },
    ],
    categories: [
      info([{ name: '🎉・events', type: 'text', readOnly: true }]),
      { name: '💬 Community', channels: [
        { name: '💬・general', type: 'text' },
        { name: '🙋・introductions', type: 'text' },
        { name: '💡・suggestions', type: 'text', readOnly: true },
        { name: '📸・media', type: 'text' },
        { name: '🎲・games', type: 'text' },
        { name: '🤖・bot-commands', type: 'text' },
      ] },
      { name: '🔊 Voice', channels: [
        { name: '🔊 Lobby', type: 'voice' },
        { name: '☕ Hangout', type: 'voice' },
        { name: '🎵 Music', type: 'voice' },
        { name: '💤 AFK', type: 'voice', afk: true },
      ] },
      staffCategory(),
    ],
  },
  study: {
    label: 'Study',
    extraRoles: [
      { key: 's_math', name: '📐 Math', color: 0x3f51b5 },
      { key: 's_english', name: '🇬🇧 English', color: 0x009688 },
      { key: 's_science', name: '🔬 Science', color: 0x8bc34a },
    ],
    categories: [
      info(),
      { name: '📚 Study', channels: [
        { name: '💬・general', type: 'text' },
        { name: '❓・questions', type: 'text' },
        { name: '📐・math', type: 'text' },
        { name: '🇬🇧・english', type: 'text' },
        { name: '🔬・science', type: 'text' },
        { name: '📎・notes', type: 'text' },
      ] },
      { name: '🔊 Study Rooms', channels: [
        { name: '📖 Study Room 1', type: 'voice' },
        { name: '📖 Study Room 2', type: 'voice' },
        { name: '🤫 Quiet', type: 'voice' },
      ] },
      staffCategory(),
    ],
  },
  store: {
    label: 'Store (sell products)',
    extraRoles: [
      { key: 'st_customer', name: '🛍️ Customer', color: 0x00b894 },
      { key: 'st_news', name: '🔔 Store News', color: 0xfdcb6e },
    ],
    categories: [
      info([{ name: '❓・faq', type: 'text', readOnly: true, faq: true }]),
      { name: '🛒 Store', channels: [
        { name: '💰・pricing', type: 'text', readOnly: true, pricing: true },
        { name: '🛒・shop', type: 'text', readOnly: true, shop: true },
        { name: '🪙・earn-coins', type: 'text', readOnly: true, earn: true },
        { name: '🖼️・showcase', type: 'text', readOnly: true },
        { name: '⭐・reviews', type: 'text', reviews: true },
        { name: '🎁・giveaways', type: 'text', readOnly: true },
      ] },
      { name: '💬 Community', channels: [
        { name: '💬・general', type: 'text' },
        { name: '💡・suggestions', type: 'text', readOnly: true },
        { name: '🤖・bot-commands', type: 'text' },
      ] },
      { name: '🔊 Voice', channels: [
        { name: '🔊 Lobby', type: 'voice' },
        { name: '📞 Support', type: 'voice' },
      ] },
      staffCategory([{ name: '📦・orders', type: 'text', orders: true }]),
    ],
  },
  erlc: {
    label: 'ER:LC Roleplay',
    extraRoles: [
      { key: 'erlc_session', name: '🔔 Session Ping', color: 0x2ecc71 },
      { key: 'erlc_police', name: '🚓 Police', color: 0x1e3799 },
      { key: 'erlc_sheriff', name: '⭐ Sheriff', color: 0x8d6e63 },
      { key: 'erlc_fire', name: '🚒 Fire & EMS', color: 0xe55039 },
      { key: 'erlc_dot', name: '🚧 DOT', color: 0xf6b93b },
      { key: 'erlc_civ', name: '🧑 Civilian', color: 0x78e08f },
    ],
    categories: [
      info([{ name: '🎮・server-status', type: 'text', readOnly: true, erlcStatus: true }]),
      { name: '🚓 Sessions', channels: [
        { name: '📅・sessions', type: 'text', readOnly: true, erlcSessions: true },
        { name: '📸・roleplay-media', type: 'text' },
        { name: '🎁・giveaways', type: 'text', readOnly: true },
      ] },
      { name: '🚔 Departments', channels: [
        { name: '🚓・police', type: 'text' },
        { name: '⭐・sheriff', type: 'text' },
        { name: '🚒・fire-ems', type: 'text' },
        { name: '🚧・dot', type: 'text' },
        { name: '🧑・civilian', type: 'text' },
      ] },
      { name: '💬 Community', channels: [
        { name: '💬・general', type: 'text' },
        { name: '💡・suggestions', type: 'text', readOnly: true },
        { name: '🤖・bot-commands', type: 'text' },
      ] },
      { name: '🔊 Voice', channels: [
        { name: '🔊 Lobby', type: 'voice' },
        { name: '📻 Dispatch', type: 'voice' },
        { name: '🚓 Patrol 1', type: 'voice' },
        { name: '🚓 Patrol 2', type: 'voice' },
        { name: '🚒 Fire & EMS', type: 'voice' },
      ] },
      staffCategory([
        { name: '⏱️・shifts', type: 'text', staffShifts: true },
        { name: '🎮・game-logs', type: 'text', erlcLogs: true },
        { name: '⚠️・infractions', type: 'text', staffInfractions: true },
        { name: '📈・promotions', type: 'text', staffPromotions: true },
        { name: '🏖️・leave-requests', type: 'text', staffLoa: true },
      ]),
    ],
  },
  // Only the bot owner can use this one (in their own server)
  testlab: {
    label: '🧪 Test Lab (bot owner only)',
    ownerOnly: true,
    extraRoles: [{ key: 'test_role', name: '🧪 Test Role', color: 0x00cec9 }],
    get categories() {
      const lab = require('./testlab');
      return [
        { name: '🧪 Test Lab', channels: [
          { name: '📋・test-checklist', type: 'text', readOnly: true, testChecklist: true },
          { name: '✅・verify', type: 'text', readOnly: true, verify: true },
          { name: '👋・welcome', type: 'text', readOnly: true, welcome: true },
          { name: '📜・rules', type: 'text', readOnly: true },
          { name: '💬・general', type: 'text' },
        ] },
        ...lab.groups().map(([name, keys]) => ({ name, channels: keys.map(k => ({ name: lab.channelName(k), type: 'text', testFor: k })) })),
        { name: '🔊 Voice Tests', channels: [{ name: '🔊 Voice Test', type: 'voice' }, { name: '💤 AFK', type: 'voice', afk: true }] },
        staffCategory(),
      ];
    },
  },
  // The bot's own support server: help, tickets, updates, Premium sales. Bot owner only.
  support: {
    label: '🛟 Bot Support Server (bot owner only)',
    ownerOnly: true,
    extraRoles: [
      { key: 'sp_premium', name: '💎 Premium', color: 0xf1c40f },
      { key: 'sp_updates', name: '🔔 Bot Updates', color: 0x5865f2 },
      { key: 'sp_status', name: '📡 Status Alerts', color: 0xe67e22 },
      { key: 'sp_beta', name: '🧪 Beta Tester', color: 0x00cec9 },
      { key: 'sp_partner', name: '🤝 Partner', color: 0x1abc9c },
    ],
    categories: [
      info([
        { name: '🆕・bot-updates', type: 'announcement', readOnly: true },
        { name: '📡・status', type: 'text', readOnly: true },
        { name: '❓・faq', type: 'text', readOnly: true, faq: true },
        { name: '🎁・giveaways', type: 'text', readOnly: true },
      ]),
      { name: '🛟 Support', channels: [
        { name: '📖・how-to-use', type: 'text', readOnly: true },
        { name: '🙋・help', type: 'text' },
        { name: '🐛・bug-reports', type: 'text' },
        { name: '💡・suggestions', type: 'text', readOnly: true },
      ] },
      { name: '💎 Premium', channels: [
        { name: '💰・pricing', type: 'text', readOnly: true, pricing: true },
        { name: '🛒・get-premium', type: 'text', readOnly: true, shop: true },
        { name: '⭐・reviews', type: 'text', reviews: true },
        { name: '💎・premium-chat', type: 'text' },
      ] },
      { name: '💬 Community', channels: [
        { name: '💬・general', type: 'text' },
        { name: '🖼️・showcase', type: 'text' },
        { name: '🤖・bot-commands', type: 'text' },
      ] },
      { name: '🔊 Voice', channels: [
        { name: '🔊 Lounge', type: 'voice' },
        { name: '📞 Voice Support', type: 'voice' },
        { name: '💤 AFK', type: 'voice', afk: true },
      ] },
      staffCategory([{ name: '📦・orders', type: 'text', orders: true }, { name: '🐞・bug-triage', type: 'text' }]),
    ],
  },
  basic: {
    label: 'Basic',
    extraRoles: [],
    categories: [
      info(),
      { name: '💬 Chat', channels: [
        { name: '💬・general', type: 'text' },
        { name: '🤖・bot-commands', type: 'text' },
      ] },
      { name: '🔊 Voice', channels: [
        { name: '🔊 General', type: 'voice' },
        { name: '💤 AFK', type: 'voice', afk: true },
      ] },
      staffCategory(),
    ],
  },
};

const DEFAULT_RULES = [
  '1️⃣ Be respectful. No insults, harassment or racism.',
  '2️⃣ No spam and no advertising without staff permission.',
  '3️⃣ No NSFW or inappropriate content.',
  '4️⃣ Keep every channel on its topic.',
  '5️⃣ Listen to the staff. If you disagree, DM them politely.',
  '6️⃣ Follow the Discord Terms of Service: https://discord.com/terms',
];

module.exports = { BASE_ROLES, TEMPLATES, DEFAULT_RULES };
