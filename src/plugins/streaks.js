// Chat Streaks: talk every day to keep your 🔥 streak. Milestones are announced and give coins.
const { EmbedBuilder, ChannelType } = require('discord.js');
const store = require('../storage');
const { dayKey, yesterdayKey, reward } = require('./util_day');

const cfg = id => (store.guild(id).streaks ||= { on: true, channelId: null, users: {} });
const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];

async function onMessage(msg) {
  const c = cfg(msg.guild.id);
  if (!c.on) return;
  const u = (c.users[msg.author.id] ||= { streak: 0, best: 0, last: null });
  const today = dayKey();
  if (u.last === today) return;
  u.streak = u.last === yesterdayKey() ? u.streak + 1 : 1;
  u.best = Math.max(u.best, u.streak);
  u.last = today;
  store.save();
  if (!MILESTONES.includes(u.streak)) return;
  const coins = reward(msg.guild, msg.author.id, Math.min(500, u.streak * 10));
  const ch = (c.channelId && msg.guild.channels.cache.get(c.channelId)) || msg.channel;
  await ch.send({ content: `${msg.author}`, embeds: [new EmbedBuilder().setColor(0xe67e22).setTitle(`🔥 ${u.streak} day streak!`)
    .setDescription(`${msg.author} talked here **${u.streak} days in a row**!${coins ? ` **+${coins} coins**` : ''}\nCome back tomorrow to keep it going.`)] }).catch(() => {});
}

const streakOf = (gid, uid) => {
  const u = store.db.guilds[gid]?.streaks?.users?.[uid];
  if (!u) return { streak: 0, best: 0 };
  const alive = u.last === dayKey() || u.last === yesterdayKey();
  return { streak: alive ? u.streak : 0, best: u.best };
};

const settings = {
  cfg,
  fields: [
    { id: 'on', type: 'toggle', label: 'Chat Streaks', emoji: '🔥' },
    { id: 'channelId', type: 'channel', label: 'Milestone channel', emoji: '#️⃣', show: v => (v ? `<#${v}>` : '*same chat*') },
  ],
  status: (c, guild) => { const top = Object.keys(c.users).map(id => [id, streakOf(guild.id, id).streak]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 5); return `🏆 Top streaks: ${top.map(([id, n]) => `<@${id}> ${n}🔥`).join(', ') || 'none yet'}`; },
};

module.exports = {
  key: 'streaks',
  system: { name: 'Chat Streaks', emoji: '🔥', price: 2, desc: 'Members keep a daily 🔥 streak by chatting every day. Milestones (3, 7, 30, 100 days...) are announced and give coins. Set up with /config.', commands: [], buttons: [] },
  commands: [], onMessage, settings, streakOf, cfg,
};
