// תבניות לבניית שרת.
// כל תבנית מגדירה רולים וקטגוריות. לכל ערוץ אפשר לתת:
//   type: 'text' | 'voice' | 'announcement' | 'forum' | 'stage'
//   readOnly: true  -> רק צוות יכול לכתוב
//   staffOnly: true -> רק צוות רואה (מוגדר גם ברמת קטגוריה)
//   verify: true    -> ערוץ האימות (מופיע רק כשמפעילים אימות)
//   welcome: true   -> ערוץ שבו הבוט שולח הודעת ברוכים הבאים

// רולים בסיסיים שנוצרים בכל תבנית. key משמש לקישור הרשאות.
const BASE_ROLES = [
  { key: 'owner', name: '👑 בעלים', color: 0xf1c40f, hoist: true, perms: ['Administrator'] },
  { key: 'admin', name: '🛡️ אדמין', color: 0xe74c3c, hoist: true, perms: ['Administrator'] },
  {
    key: 'mod',
    name: '🔨 מודרטור',
    color: 0x3498db,
    hoist: true,
    staff: true,
    perms: [
      'KickMembers', 'BanMembers', 'ModerateMembers', 'ManageMessages',
      'ManageNicknames', 'MuteMembers', 'DeafenMembers', 'MoveMembers', 'ViewAuditLog',
    ],
  },
  { key: 'bot', name: '🤖 בוטים', color: 0x95a5a6, hoist: true, perms: [] },
  { key: 'vip', name: '💎 VIP', color: 0x9b59b6, hoist: true, perms: [] },
  { key: 'member', name: '✅ חבר', color: 0x2ecc71, hoist: false, perms: [] },
  { key: 'muted', name: '🔇 מושתק', color: 0x555555, hoist: false, perms: [], muted: true },
];

const TEMPLATES = {
  gaming: {
    label: 'גיימינג',
    extraRoles: [
      { key: 'g_minecraft', name: '⛏️ Minecraft', color: 0x7cb342 },
      { key: 'g_fortnite', name: '🎯 Fortnite', color: 0x00bcd4 },
      { key: 'g_roblox', name: '🧱 Roblox', color: 0xff5252 },
      { key: 'g_valorant', name: '🔫 Valorant', color: 0xff4655 },
    ],
    categories: [
      {
        name: '📌 מידע',
        channels: [
          { name: '✅・אימות', type: 'text', readOnly: true, verify: true },
          { name: '👋・ברוכים-הבאים', type: 'text', readOnly: true, welcome: true },
          { name: '📜・חוקים', type: 'text', readOnly: true },
          { name: '📢・הכרזות', type: 'announcement', readOnly: true },
          { name: '🎁・הגרלות', type: 'text', readOnly: true },
        ],
      },
      {
        name: '💬 צ׳אט',
        channels: [
          { name: '💬・כללי', type: 'text' },
          { name: '😂・מימים', type: 'text' },
          { name: '📸・תמונות-וקליפים', type: 'text' },
          { name: '🤖・פקודות-בוטים', type: 'text' },
        ],
      },
      {
        name: '🎮 משחקים',
        channels: [
          { name: '🔎・מחפש-שותף', type: 'text' },
          { name: '⛏️・minecraft', type: 'text' },
          { name: '🎯・fortnite', type: 'text' },
          { name: '🧱・roblox', type: 'text' },
        ],
      },
      {
        name: '🔊 קול',
        channels: [
          { name: '🔊 לובי', type: 'voice' },
          { name: '🎮 משחק 1', type: 'voice' },
          { name: '🎮 משחק 2', type: 'voice' },
          { name: '🎵 מוזיקה', type: 'voice' },
          { name: '💤 AFK', type: 'voice', afk: true },
        ],
      },
      {
        name: '🛡️ צוות',
        staffOnly: true,
        channels: [
          { name: '🛡️・צ׳אט-צוות', type: 'text' },
          { name: '📋・לוגים', type: 'text', log: true },
          { name: '🔊 צוות', type: 'voice' },
        ],
      },
    ],
  },

  community: {
    label: 'קהילה',
    extraRoles: [
      { key: 'c_active', name: '🔥 פעיל', color: 0xe67e22 },
      { key: 'c_events', name: '🎉 אירועים', color: 0x1abc9c },
    ],
    categories: [
      {
        name: '📌 מידע',
        channels: [
          { name: '✅・אימות', type: 'text', readOnly: true, verify: true },
          { name: '👋・ברוכים-הבאים', type: 'text', readOnly: true, welcome: true },
          { name: '📜・חוקים', type: 'text', readOnly: true },
          { name: '📢・הכרזות', type: 'announcement', readOnly: true },
          { name: '🎉・אירועים', type: 'text', readOnly: true },
        ],
      },
      {
        name: '💬 קהילה',
        channels: [
          { name: '💬・כללי', type: 'text' },
          { name: '🙋・היכרות', type: 'text' },
          { name: '💡・הצעות', type: 'text' },
          { name: '📸・תמונות', type: 'text' },
          { name: '🤖・פקודות-בוטים', type: 'text' },
        ],
      },
      {
        name: '🔊 קול',
        channels: [
          { name: '🔊 לובי', type: 'voice' },
          { name: '☕ שיחה', type: 'voice' },
          { name: '🎵 מוזיקה', type: 'voice' },
          { name: '💤 AFK', type: 'voice', afk: true },
        ],
      },
      {
        name: '🛡️ צוות',
        staffOnly: true,
        channels: [
          { name: '🛡️・צ׳אט-צוות', type: 'text' },
          { name: '📋・לוגים', type: 'text', log: true },
        ],
      },
    ],
  },

  study: {
    label: 'לימודים',
    extraRoles: [
      { key: 's_math', name: '📐 מתמטיקה', color: 0x3f51b5 },
      { key: 's_english', name: '🇬🇧 אנגלית', color: 0x009688 },
      { key: 's_science', name: '🔬 מדעים', color: 0x8bc34a },
    ],
    categories: [
      {
        name: '📌 מידע',
        channels: [
          { name: '✅・אימות', type: 'text', readOnly: true, verify: true },
          { name: '👋・ברוכים-הבאים', type: 'text', readOnly: true, welcome: true },
          { name: '📜・חוקים', type: 'text', readOnly: true },
          { name: '📢・הכרזות', type: 'announcement', readOnly: true },
        ],
      },
      {
        name: '📚 לימודים',
        channels: [
          { name: '💬・כללי', type: 'text' },
          { name: '❓・שאלות', type: 'text' },
          { name: '📐・מתמטיקה', type: 'text' },
          { name: '🇬🇧・אנגלית', type: 'text' },
          { name: '🔬・מדעים', type: 'text' },
          { name: '📎・סיכומים', type: 'text' },
        ],
      },
      {
        name: '🔊 חדרי לימוד',
        channels: [
          { name: '📖 חדר לימוד 1', type: 'voice' },
          { name: '📖 חדר לימוד 2', type: 'voice' },
          { name: '🤫 שקט', type: 'voice' },
        ],
      },
      {
        name: '🛡️ צוות',
        staffOnly: true,
        channels: [
          { name: '🛡️・צ׳אט-צוות', type: 'text' },
          { name: '📋・לוגים', type: 'text', log: true },
        ],
      },
    ],
  },

  basic: {
    label: 'בסיסי',
    extraRoles: [],
    categories: [
      {
        name: '📌 מידע',
        channels: [
          { name: '✅・אימות', type: 'text', readOnly: true, verify: true },
          { name: '👋・ברוכים-הבאים', type: 'text', readOnly: true, welcome: true },
          { name: '📜・חוקים', type: 'text', readOnly: true },
          { name: '📢・הכרזות', type: 'announcement', readOnly: true },
        ],
      },
      {
        name: '💬 צ׳אט',
        channels: [
          { name: '💬・כללי', type: 'text' },
          { name: '🤖・פקודות-בוטים', type: 'text' },
        ],
      },
      {
        name: '🔊 קול',
        channels: [
          { name: '🔊 כללי', type: 'voice' },
          { name: '💤 AFK', type: 'voice', afk: true },
        ],
      },
      {
        name: '🛡️ צוות',
        staffOnly: true,
        channels: [
          { name: '🛡️・צ׳אט-צוות', type: 'text' },
          { name: '📋・לוגים', type: 'text', log: true },
        ],
      },
    ],
  },
};

const DEFAULT_RULES = [
  '1️⃣ כבוד הדדי. בלי קללות, הצקות או גזענות.',
  '2️⃣ בלי ספאם ובלי פרסומות בלי אישור מהצוות.',
  '3️⃣ תוכן לא הולם אסור.',
  '4️⃣ כל ערוץ לנושא שלו.',
  '5️⃣ הצוות תמיד צודק, ואם לא, פונים אליו בפרטי בנימוס.',
  '6️⃣ שומרים על החוקים של דיסקורד: https://discord.com/terms',
];

module.exports = { BASE_ROLES, TEMPLATES, DEFAULT_RULES };
