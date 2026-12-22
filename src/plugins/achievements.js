// Achievements: badges members unlock by chatting, leveling, earning, helping and staying.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const data = id => (store.guild(id).achievements ||= { users: {} });
const user = (gid, uid) => (data(gid).users[uid] ||= { msgs: 0, badges: [] });

const db = gid => store.db.guilds[gid] || {};
const stat = {
  msgs: (gid, uid) => user(gid, uid).msgs,
  level: (gid, uid) => db(gid).levels?.users?.[uid]?.level || 0,
  coins: (gid, uid) => db(gid).economy?.users?.[uid]?.coins || 0,
  rep: (gid, uid) => db(gid).rep?.users?.[uid] || 0,
  streak: (gid, uid) => db(gid).streaks?.users?.[uid]?.best || 0,
  quests: (gid, uid) => db(gid).quests?.users?.[uid]?.total || 0,
  days: (gid, uid, m) => (m?.joinedTimestamp ? Math.floor((Date.now() - m.joinedTimestamp) / 864e5) : 0),
  boost: (gid, uid, m) => (m?.premiumSinceTimestamp ? 1 : 0),
};
const BADGES = [
  ['first', '💬', 'First Words', 'Send your first message', 'msgs', 1],
  ['chat100', '🗨️', 'Chatter', 'Send 100 messages', 'msgs', 100],
  ['chat1k', '📣', 'Talker', 'Send 1,000 messages', 'msgs', 1000],
  ['chat10k', '👑', 'Legend', 'Send 10,000 messages', 'msgs', 10000],
  ['lvl5', '⭐', 'Rising Star', 'Reach level 5', 'level', 5],
  ['lvl15', '🌟', 'Shining', 'Reach level 15', 'level', 15],
  ['lvl30', '💫', 'Superstar', 'Reach level 30', 'level', 30],
  ['coins1k', '💰', 'Saver', 'Have 1,000 coins', 'coins', 1000],
  ['coins10k', '💎', 'Rich', 'Have 10,000 coins', 'coins', 10000],
  ['rep5', '🤝', 'Helpful', 'Get 5 rep', 'rep', 5],
  ['rep25', '🏅', 'Hero', 'Get 25 rep', 'rep', 25],
  ['streak7', '🔥', 'On Fire', 'Keep a 7 day chat streak', 'streak', 7],
  ['streak30', '☄️', 'Unstoppable', 'Keep a 30 day chat streak', 'streak', 30],
  ['quest10', '📜', 'Adventurer', 'Finish 10 daily quests', 'quests', 10],
  ['quest50', '🗺️', 'Quest Master', 'Finish 50 daily quests', 'quests', 50],
  ['days30', '📅', 'Regular', 'Be here for 30 days', 'days', 30],
  ['days365', '🎂', 'Veteran', 'Be here for a year', 'days', 365],
  ['boost', '🚀', 'Booster', 'Boost the server', 'boost', 1],
].map(([id, emoji, name, how, s, n]) => ({ id, emoji, name, how, s, n }));

// Check and save new badges. Returns the new ones.
function check(gid, uid, member) {
  const u = user(gid, uid);
  const fresh = BADGES.filter(b => !u.badges.includes(b.id) && stat[b.s](gid, uid, member) >= b.n);
  if (fresh.length) { u.badges.push(...fresh.map(b => b.id)); store.save(); }
  return fresh;
}

const commands = [
  new SlashCommandBuilder().setName('achievements').setDescription('Badges you can unlock')
    .addSubcommand(s => s.setName('view').setDescription('See badges').addUserOption(o => o.setName('user').setDescription('Member')))
    .addSubcommand(s => s.setName('all').setDescription('Every badge and how to get it'))
    .addSubcommand(s => s.setName('leaderboard').setDescription('Most badges')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const sub = i.options.getSubcommand();
  if (sub === 'all') return i.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle(`🏆 All ${BADGES.length} badges`).setDescription(BADGES.map(b => `${b.emoji} **${b.name}** · ${b.how}`).join('\n'))] });
  if (sub === 'leaderboard') {
    const top = Object.entries(data(i.guildId).users).sort((a, b) => b[1].badges.length - a[1].badges.length).filter(x => x[1].badges.length).slice(0, 10);
    return i.reply({ embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('🏆 Badge leaderboard').setDescription(top.map(([id, u], k) => `**${k + 1}.** <@${id}> · ${u.badges.length} badges ${u.badges.slice(-5).map(x => BADGES.find(b => b.id === x)?.emoji || '').join('')}`).join('\n') || 'No badges yet.')], allowedMentions: { parse: [] } });
  }
  const t = i.options.getUser('user') || i.user;
  const m = await i.guild.members.fetch(t.id).catch(() => null);
  check(i.guildId, t.id, m);
  const u = user(i.guildId, t.id);
  const has = BADGES.filter(b => u.badges.includes(b.id));
  const next = BADGES.filter(b => !u.badges.includes(b.id)).map(b => ({ b, p: stat[b.s](i.guildId, t.id, m) / b.n })).sort((a, b) => b.p - a.p).slice(0, 3);
  const streak = require('./streaks').streakOf(i.guildId, t.id);
  return i.reply({ embeds: [new EmbedBuilder().setColor(0xf1c40f).setThumbnail(t.displayAvatarURL()).setTitle(`🏆 ${t.username} · ${has.length}/${BADGES.length} badges`)
    .setDescription(`${has.map(b => `${b.emoji} **${b.name}**`).join('\n') || 'No badges yet. Start chatting!'}\n\n**Almost there:**\n${next.map(x => `${x.b.emoji} ${x.b.name} · ${x.b.how} (${Math.floor(Math.min(1, x.p) * 100)}%)`).join('\n')}`)
    .setFooter({ text: `💬 ${u.msgs} messages · 🔥 ${streak.streak} day streak (best ${streak.best})` })] });
}

async function onMessage(msg) {
  const u = user(msg.guild.id, msg.author.id);
  u.msgs++;
  if (u.msgs % 25 !== 1 && u.msgs > 1) return store.save(); // check now and then, not on every message
  const fresh = check(msg.guild.id, msg.author.id, msg.member);
  if (!fresh.length) return store.save();
  const sent = await msg.channel.send({ content: `🏆 ${msg.author} unlocked ${fresh.map(b => `${b.emoji} **${b.name}**`).join(', ')}! See \`/achievements\` → **View**.`, allowedMentions: { users: [msg.author.id] } }).catch(() => null);
  if (sent) setTimeout(() => sent.delete().catch(() => {}), 20e3);
}

module.exports = {
  key: 'achievements',
  system: { name: 'Achievements', emoji: '🏆', price: 3, desc: '18 badges members unlock by chatting, leveling, coins, rep, streaks, quests and time in the server. Profile and leaderboard.', commands: ['achievements'], buttons: [] },
  commands, handleCommand, onMessage, BADGES, check,
};
