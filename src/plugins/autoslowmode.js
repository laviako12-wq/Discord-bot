// Auto Slowmode: turns slowmode on when a chat gets too fast, and off again when it calms down.
const { ChannelType } = require('discord.js');
const store = require('../storage');

const cfg = id => (store.guild(id).autoslowmode ||= { on: false, channels: [], max: 15, set: {} });
const hits = new Map(); // channel -> timestamps
const LEVELS = [[40, 'max'], [25, 10], [15, 5]]; // messages in 20 seconds -> seconds

async function onMessage(msg) {
  const c = store.db.guilds[msg.guild.id]?.autoslowmode;
  if (!c?.on || (c.channels.length && !c.channels.includes(msg.channelId))) return;
  if (msg.channel.type !== ChannelType.GuildText) return;
  const now = Date.now();
  const arr = (hits.get(msg.channelId) || []).filter(t => now - t < 20e3);
  arr.push(now); hits.set(msg.channelId, arr);
  const want = LEVELS.find(([n]) => arr.length >= n);
  if (!want) return;
  const secs = want[1] === 'max' ? c.max : Math.min(c.max, want[1]);
  if (msg.channel.rateLimitPerUser >= secs) return;
  if (msg.channel.rateLimitPerUser && !c.set[msg.channelId]) return; // staff set their own slowmode, leave it
  await msg.channel.setRateLimitPerUser(secs, 'Auto Slowmode: chat is very fast').catch(() => {});
  c.set[msg.channelId] = now; store.save();
  await msg.channel.send(`🐢 Chat is moving fast, slowmode is **${secs}s** for a bit.`).then(m => setTimeout(() => m.delete().catch(() => {}), 15e3)).catch(() => {});
}

function start(client, enabled) {
  setInterval(async () => {
    for (const g of client.guilds.cache.values()) {
      if (!enabled(g)) continue;
      const c = store.db.guilds[g.id]?.autoslowmode;
      for (const [id, t] of Object.entries(c?.set || {})) {
        const recent = (hits.get(id) || []).filter(x => Date.now() - x < 60e3).length;
        if (Date.now() - t < 2 * 6e4 || recent > 8) continue;
        await g.channels.cache.get(id)?.setRateLimitPerUser(0, 'Auto Slowmode: chat calmed down').catch(() => {});
        delete c.set[id]; store.save();
      }
    }
  }, 60e3);
}

const settings = {
  cfg,
  fields: [
    { id: 'on', type: 'toggle', label: 'Auto Slowmode', emoji: '🐢' },
    { id: 'channels', type: 'channels', label: 'Channels', emoji: '#️⃣' },
    { id: 'max', type: 'number', label: 'Most seconds', hint: 'Seconds, 5 to 120', emoji: '⏱️', min: 5, max: 120, show: v => `**${v}s**` },
  ],
};

module.exports = {
  key: 'autoslowmode',
  system: { name: 'Auto Slowmode', emoji: '🐢', price: 2, desc: 'Turns slowmode on by itself when a chat gets flooded, and off when it calms down. Set up with /config.', commands: [], buttons: [] },
  commands: [], onMessage, start, settings, cfg,
};
