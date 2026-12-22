// Chat Revive: when a chat is quiet for too long, the bot drops a topic (and can ping a role).
const { EmbedBuilder, ChannelType } = require('discord.js');
const store = require('../storage');

const cfg = id => (store.guild(id).chatrevive ||= { channelId: null, minutes: 120, roleId: null, lastMsg: 0, lastRevive: 0 });
const TOPICS = [
  'What are you playing right now? 🎮', 'Drop your favorite song of the week 🎵', 'What did you eat today? 🍕', 'Share a funny moment from this week 😂',
  'Unpopular opinion time. Go! 🔥', 'What are your plans for the weekend? 📅', 'Rate your day from 1 to 10 ⭐', 'Show your desk or setup 🖥️',
  'What is the last movie or show you watched? 🎬', 'If you could change one thing about this server, what would it be? 💡',
  'Would you rather be rich or famous? 💰', 'Post your favorite meme (keep it clean) 🐸', 'What is something new you learned recently? 📚',
  'Which emoji do you use the most? 😄', 'Who wants to play something together? 🕹️',
];

async function onMessage(msg) {
  const c = store.db.guilds[msg.guild.id]?.chatrevive;
  if (c && msg.channelId === c.channelId) c.lastMsg = Date.now();
}

function start(client, enabled) {
  setInterval(async () => {
    for (const g of client.guilds.cache.values()) {
      if (!enabled(g)) continue;
      const c = store.db.guilds[g.id]?.chatrevive;
      if (!c?.channelId) continue;
      const ch = g.channels.cache.get(c.channelId);
      if (!ch) continue;
      if (!c.lastMsg) { c.lastMsg = ch.lastMessage?.createdTimestamp || Date.now(); continue; }
      const quiet = Date.now() - Math.max(c.lastMsg, c.lastRevive);
      if (quiet < c.minutes * 6e4) continue;
      c.lastRevive = Date.now();
      const t = TOPICS[Math.floor(Math.random() * TOPICS.length)];
      await ch.send({ content: c.roleId ? `<@&${c.roleId}>` : undefined, embeds: [new EmbedBuilder().setColor(0x1abc9c).setTitle('💤 It\'s quiet in here...').setDescription(`**${t}**`)], allowedMentions: { roles: c.roleId ? [c.roleId] : [] } }).catch(() => {});
      store.save();
    }
  }, 5 * 6e4);
}

const settings = {
  cfg,
  fields: [
    { id: 'channelId', type: 'channel', label: 'Chat to watch', emoji: '#️⃣', after: c => { c.lastMsg = Date.now(); } },
    { id: 'roleId', type: 'role', label: 'Ping role', emoji: '🔔' },
    { id: 'minutes', type: 'number', label: 'Quiet minutes', hint: 'Minutes of quiet, 15 to 1440', emoji: '⏰', min: 15, max: 1440, show: v => `**${v} min**` },
  ],
};

module.exports = {
  key: 'chatrevive',
  system: { name: 'Chat Revive', emoji: '💤', price: 2, desc: 'When your main chat is quiet for a while, the bot posts a fun topic and can ping a role. Set up with /config.', commands: [], buttons: [] },
  commands: [], onMessage, start, settings, cfg,
};
