// Question of the Day: the bot posts a fun question every day and opens a thread for answers.
const { EmbedBuilder, ChannelType } = require('discord.js');
const store = require('../storage');
const { dayKey } = require('./util_day');

const cfg = id => (store.guild(id).qotd ||= { channelId: null, hour: 18, roleId: null, custom: [], used: [], lastDay: null, count: 0 });
const QUESTIONS = [
  'If you could live in any game world, which one would it be?', 'What is the best snack of all time?', 'What would you do with a million dollars?',
  'Which superpower would you pick and why?', 'What is your favorite movie ever?', 'Cats or dogs?', 'What is a skill you want to learn this year?',
  'What was your first video game?', 'Pizza or burger?', 'What is the most useless talent you have?', 'Beach or mountains?',
  'If you could meet anyone, alive or not, who would it be?', 'What song is stuck in your head right now?', 'What is your dream job?',
  'Summer or winter?', 'What is the best app on your phone?', 'If you were a game character, what would your special move be?',
  'What is something that always makes you laugh?', 'Morning person or night owl?', 'What country do you want to visit most?',
  'What would you name a pet dragon?', 'What is your go to comfort food?', 'If you could time travel, past or future?',
  'What is the best game of the last 5 years?', 'Which fictional character is most like you?', 'What is a hobby you love?',
  'What is the weirdest food you ever tried?', 'If you could only eat one food forever, what would it be?', 'What is your favorite emoji? 🤔',
  'Would you rather fly or be invisible?', 'What is the best gift you ever got?', 'What would your perfect day look like?',
  'What is your hottest take?', 'Which sport is the most fun to watch?', 'What is a movie everyone loves but you don\'t?',
  'Console, PC or phone gaming?', 'What would you invent if you could?', 'What is the best advice you ever got?',
  'If animals could talk, which would be the rudest?', 'What is your favorite season in a game or show?', 'Tea, coffee or neither?',
  'What is something you are proud of this week?', 'What is your favorite word?', 'Would you rather explore space or the ocean?',
  'What is the best thing about this server?', 'Which game would you delete forever?', 'What makes a good friend?',
  'If your life had a theme song, what would it be?', 'What is your favorite holiday?', 'Sweet or salty?',
];

async function post(guild, c) {
  const ch = guild.channels.cache.get(c.channelId);
  if (!ch) return false;
  const pool = [...c.custom, ...QUESTIONS];
  let idx = pool.findIndex(q => !c.used.includes(q));
  if (idx < 0) { c.used = []; idx = 0; }
  const q = c.custom.length && !c.used.includes(c.custom[0]) ? c.custom[0] : pool[idx];
  c.used.push(q); c.custom = c.custom.filter(x => x !== q); c.count++;
  const msg = await ch.send({ content: c.roleId ? `<@&${c.roleId}>` : undefined, embeds: [new EmbedBuilder().setColor(0x9b59b6).setTitle(`❓ Question of the Day #${c.count}`).setDescription(`**${q}**\n\nAnswer in the thread below 👇`)], allowedMentions: { roles: c.roleId ? [c.roleId] : [] } }).catch(() => null);
  if (msg && ch.type === ChannelType.GuildText) await msg.startThread({ name: `QOTD #${c.count} answers`, autoArchiveDuration: 1440 }).catch(() => {});
  store.save();
  return !!msg;
}

function start(client, enabled) {
  setInterval(async () => {
    const hourIL = new Date(Date.now() + 2 * 36e5).getUTCHours();
    for (const g of client.guilds.cache.values()) {
      if (!enabled(g)) continue;
      const c = store.db.guilds[g.id]?.qotd;
      if (!c?.channelId || c.lastDay === dayKey() || hourIL < c.hour) continue;
      c.lastDay = dayKey();
      await post(g, c).catch(() => {});
    }
  }, 5 * 6e4);
}

const settings = {
  cfg,
  fields: [
    { id: 'channelId', type: 'channel', label: 'Channel', emoji: '#️⃣' },
    { id: 'roleId', type: 'role', label: 'Ping role', emoji: '🔔' },
    { id: 'hour', type: 'number', label: 'Hour (Israel time)', hint: 'Hour to post, 0 to 23', emoji: '🕕', min: 0, max: 23, show: v => `**${v}:00**` },
    { id: 'add', type: 'action', modal: true, label: 'Add my question', hint: 'Your question', emoji: '➕', set: (c, v) => { c.custom.push(v.slice(0, 250)); return `➕ Added. ${c.custom.length} of your questions are waiting.`; } },
    { id: 'now', type: 'action', label: 'Post one now', emoji: '📨', run: async (c, guild) => { if (!c.channelId) return '❌ Pick a channel first.'; c.lastDay = dayKey(); return (await post(guild, c)) ? `📨 Posted in <#${c.channelId}>.` : '❌ Could not post there.'; } },
  ],
  status: c => `📝 Your own questions waiting: **${c.custom.length}** · posted so far: **${c.count}**`,
};

module.exports = {
  key: 'qotd',
  system: { name: 'Question of the Day', emoji: '❓', price: 2, desc: 'A fun question every day at your hour, with a thread for answers. 50 built in questions plus your own. Set up with /config.', commands: [], buttons: [] },
  commands: [], start, settings, cfg, post,
};
