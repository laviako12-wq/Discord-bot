// Daily Quests: every member gets 3 quests a day (chat, react, voice, words). Finish them for coins.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');
const { dayKey, bar, reward } = require('./util_day');

const E = MessageFlags.Ephemeral;
const data = id => (store.guild(id).quests ||= { users: {} });
const POOL = [
  { type: 'msg', n: 20, text: 'Send 20 messages', coins: 100 },
  { type: 'msg', n: 50, text: 'Send 50 messages', coins: 220 },
  { type: 'react', n: 5, text: 'React to 5 messages', coins: 80 },
  { type: 'react', n: 15, text: 'React to 15 messages', coins: 180 },
  { type: 'voice', n: 15, text: 'Spend 15 minutes in voice', coins: 150 },
  { type: 'voice', n: 45, text: 'Spend 45 minutes in voice', coins: 300 },
  { type: 'words', n: 150, text: 'Write 150 words', coins: 120 },
  { type: 'words', n: 400, text: 'Write 400 words', coins: 260 },
  { type: 'reply', n: 5, text: 'Reply to 5 messages', coins: 120 },
  { type: 'channels', n: 3, text: 'Talk in 3 different channels', coins: 100 },
];
const BONUS = 250;
const voiceJoin = new Map();

function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function today(gid, uid) {
  const d = data(gid);
  const u = (d.users[uid] ||= { total: 0 });
  const day = dayKey();
  if (u.day !== day) {
    const picks = [], types = new Set();
    let h = hash(uid + day);
    while (picks.length < 3) { const i = h % POOL.length; h = hash(String(h)); if (!types.has(POOL[i].type)) { types.add(POOL[i].type); picks.push(i); } }
    Object.assign(u, { day, picks, prog: {}, chans: [], claimed: [], bonus: false });
  }
  return u;
}
function add(gid, uid, type, n = 1) {
  const u = today(gid, uid);
  if (!u.picks.some(i => POOL[i].type === type)) return;
  u.prog[type] = (u.prog[type] || 0) + n;
  store.save();
}

const commands = [
  new SlashCommandBuilder().setName('quest').setDescription('Daily quests')
    .addSubcommand(s => s.setName('view').setDescription('Your quests for today'))
    .addSubcommand(s => s.setName('claim').setDescription('Claim rewards for finished quests'))
    .addSubcommand(s => s.setName('leaderboard').setDescription('Who finished the most quests')),
].map(c => c.toJSON());

function view(guild, user) {
  const u = today(guild.id, user.id);
  const lines = u.picks.map(i => {
    const q = POOL[i], cur = Math.min(q.n, u.prog[q.type] || 0);
    const st = u.claimed.includes(i) ? '✅' : cur >= q.n ? '🎁' : '⏳';
    return `${st} **${q.text}** · ${q.coins} coins\n${bar(cur, q.n)} ${cur}/${q.n}`;
  });
  const next = Math.floor((Date.parse(dayKey() + 'T00:00:00Z') + 864e5 - 2 * 36e5) / 1000);
  return new EmbedBuilder().setColor(0x57f287).setTitle(`📜 ${user.username}'s daily quests`)
    .setDescription(`${lines.join('\n\n')}\n\n🏆 Finish all 3 for a **${BONUS} coin bonus**${u.bonus ? ' (claimed ✅)' : ''}.\n🔄 New quests <t:${next}:R>`)
    .setFooter({ text: `Quests finished: ${u.total}` });
}

async function handleCommand(i) {
  const sub = i.options.getSubcommand();
  if (sub === 'view') return i.reply({ flags: E, embeds: [view(i.guild, i.user)] });
  if (sub === 'claim') {
    const u = today(i.guildId, i.user.id);
    let coins = 0, n = 0;
    for (const idx of u.picks) {
      const q = POOL[idx];
      if (!u.claimed.includes(idx) && (u.prog[q.type] || 0) >= q.n) { u.claimed.push(idx); coins += q.coins; n++; u.total++; }
    }
    if (u.claimed.length === 3 && !u.bonus) { u.bonus = true; coins += BONUS; }
    store.save();
    if (!n && !coins) return i.reply({ flags: E, content: '⏳ Nothing to claim yet. Check `/quest` → **View**.' });
    const got = reward(i.guild, i.user.id, coins);
    return i.reply({ content: `🎉 ${i.user} finished **${n}** quest${n === 1 ? '' : 's'}${u.bonus && u.claimed.length === 3 ? ' and got the daily bonus' : ''}!${got ? ` **+${got} coins**` : ''}` });
  }
  const top = Object.entries(data(i.guildId).users).sort((a, b) => b[1].total - a[1].total).slice(0, 10);
  return i.reply({ embeds: [new EmbedBuilder().setColor(0x57f287).setTitle('📜 Quest leaderboard').setDescription(top.map(([id, u], k) => `**${k + 1}.** <@${id}> · ${u.total} quests`).join('\n') || 'Nobody finished a quest yet.')], allowedMentions: { parse: [] } });
}

async function onMessage(msg) {
  const g = msg.guild.id, a = msg.author.id;
  add(g, a, 'msg');
  add(g, a, 'words', msg.content.split(/\s+/).filter(Boolean).length);
  if (msg.reference?.messageId) add(g, a, 'reply');
  const u = today(g, a);
  if (u.picks.some(x => POOL[x].type === 'channels') && !u.chans.includes(msg.channelId)) { u.chans.push(msg.channelId); u.prog.channels = u.chans.length; store.save(); }
}
async function onReactionAdd(r, user) { if (r.message.guild) add(r.message.guild.id, user.id, 'react'); }
async function onVoice(a, b) {
  const m = b.member; if (!m || m.user.bot) return;
  const k = `${b.guild.id}:${m.id}`;
  if (!a.channelId && b.channelId) voiceJoin.set(k, Date.now());
  if (a.channelId && !b.channelId && voiceJoin.has(k)) { add(b.guild.id, m.id, 'voice', Math.floor((Date.now() - voiceJoin.get(k)) / 6e4)); voiceJoin.delete(k); }
}
// Count voice minutes while people stay connected (every 5 minutes)
function start(client, enabled) {
  setInterval(() => {
    for (const [k, t] of voiceJoin) {
      const [gid, uid] = k.split(':'); const g = client.guilds.cache.get(gid);
      if (!g || !enabled(g)) continue;
      const mins = Math.floor((Date.now() - t) / 6e4);
      if (mins >= 5) { add(gid, uid, 'voice', mins); voiceJoin.set(k, t + mins * 6e4); }
    }
  }, 5 * 6e4);
}

module.exports = {
  key: 'quests',
  system: { name: 'Daily Quests', emoji: '📜', price: 4, desc: '3 new quests for every member each day (chat, react, voice, words). Coins for each one and a bonus for all 3.', commands: ['quest'], buttons: [] },
  commands, handleCommand, onMessage, onReactionAdd, onVoice, start, today,
};
