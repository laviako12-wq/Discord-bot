// The status room in the support server: one message that always shows if PixelBot is online or updating.
// A bot that crashed can't say so, which is why the message also shows when it was last checked.
const { EmbedBuilder, ChannelType } = require('discord.js');
const store = require('./storage');
const maintenance = require('./maintenance');

const EVERY = 5 * 6e4;
const saved = () => (store.db.status ||= {}); // { channelId, messageId, mode, since }
let guild = null;
let stopping = false;

const ago = ms => `<t:${Math.floor(ms / 1000)}:R>`;

function embed(mode) {
  const s = saved();
  if (s.mode !== mode) { s.mode = mode; s.since = Date.now(); store.save(); }
  const e = new EmbedBuilder().setFooter({ text: 'This message updates by itself' });
  if (mode === 'restart') {
    return e.setColor(0xf1c40f).setTitle('🛠️ PixelBot is updating')
      .setDescription(`The bot is off for a short update and usually comes back in less than a minute.\n\n**Started:** ${ago(s.since)}\nMore than 10 minutes ago? Then the bot is offline.`);
  }
  const checked = `**Since:** ${ago(s.since)}\n**Last check:** ${ago(Date.now())}\nLast check more than 10 minutes ago? Then the bot is offline.`;
  if (mode === 'maintenance') return e.setColor(0xf1c40f).setTitle('🛠️ PixelBot is updating').setDescription(`${maintenance.message()}\n\n${checked}`);
  return e.setColor(0x2ecc71).setTitle('🟢 PixelBot is online').setDescription(`Everything works.\n\n${checked}`);
}

function findRoom() {
  const all = guild.channels.cache;
  return all.get(saved().channelId) || all.find(c => c.type === ChannelType.GuildText && c.name === '📡・status')
    || all.find(c => c.type === ChannelType.GuildText && /status/i.test(c.name) && !/server/i.test(c.name));
}

async function show(mode) {
  const ch = guild && findRoom();
  if (!ch) return;
  const s = saved(), body = { embeds: [embed(mode)] };
  if (s.messageId && s.channelId === ch.id) {
    try { await ch.messages.edit(s.messageId, body); return; } catch (e) { if (e.code !== 10008) throw e; } // 10008: someone deleted the message
  }
  const msg = await ch.send(body);
  s.channelId = ch.id;
  s.messageId = msg.id;
  store.save();
}

const refresh = async () => {
  if (stopping) return;
  await show(maintenance.isOn() ? 'maintenance' : 'online').catch(e => console.error('Status room failed:', e.message));
};

async function start(supportGuild) {
  guild = supportGuild;
  if (!findRoom()) return console.log('Status room: no status channel in the support server');
  await refresh();
  setInterval(refresh, EVERY);
}

// The host is stopping the bot. Every update does this, so say that it is updating.
async function stop() {
  stopping = true;
  await show('restart').catch(e => console.error('Status room failed:', e.message));
}

module.exports = { start, stop, refresh };
