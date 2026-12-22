// YouTube alerts: post in a channel when a YouTube channel uploads a new video (uses the public RSS feed, no API key).
const { SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const subs = id => (store.guild(id).youtube ||= []); // { ytId, name, channelId, roleId, last }

const commands = [
  new SlashCommandBuilder().setName('youtube').setDescription('New video alerts').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('add').setDescription('Follow a YouTube channel')
      .addStringOption(o => o.setName('channel').setDescription('YouTube channel link (youtube.com/@name or /channel/UC...)').setRequired(true))
      .addChannelOption(o => o.setName('post_in').setDescription('Discord channel').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
      .addRoleOption(o => o.setName('ping').setDescription('Role to ping'))
      .addStringOption(o => o.setName('message').setDescription('Your own text. You can use {channel} {title} {link} and \\n for a new line').setMaxLength(500))
      .addBooleanOption(o => o.setName('post_old').setDescription('Also post your older long videos now (up to 15, no Shorts)')))
    .addSubcommand(s => s.setName('remove').setDescription('Stop following').addStringOption(o => o.setName('name').setDescription('Channel name from /youtube list').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('Followed channels')),
].map(c => c.toJSON());

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; discord-bot)' };
async function resolveId(input) {
  const t = input.trim();
  const direct = /(UC[\w-]{22})/.exec(t);
  if (direct) return direct[1];
  const handle = /@([\w.-]+)/.exec(t)?.[1] || (/^[\w.-]+$/.test(t) ? t : null);
  if (!handle) return null;
  const html = await fetch(`https://www.youtube.com/@${handle}`, { headers: UA, signal: AbortSignal.timeout(10000) }).then(r => r.text()).catch(() => '');
  return /"channelId":"(UC[\w-]{22})"/.exec(html)?.[1] || /channel\/(UC[\w-]{22})/.exec(html)?.[1] || null;
}

async function feed(ytId) {
  const xml = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ytId}`, { headers: UA, signal: AbortSignal.timeout(10000) }).then(r => (r.ok ? r.text() : ''));
  const name = /<title>([^<]*)<\/title>/.exec(xml)?.[1];
  const videos = [...xml.matchAll(/<entry>[\s\S]*?<yt:videoId>([\w-]+)<\/yt:videoId>[\s\S]*?<title>([^<]*)<\/title>/g)].map(m => ({ id: m[1], title: m[2] }));
  return { name, videos };
}
// YouTube keeps a list of a channel's long videos without Shorts: its id is the channel id with UULF in front
async function longVideos(ytId) {
  const xml = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${ytId.slice(2)}`, { headers: UA, signal: AbortSignal.timeout(10000) }).then(r => (r.ok ? r.text() : '')).catch(() => '');
  return [...xml.matchAll(/<entry>[\s\S]*?<yt:videoId>([\w-]+)<\/yt:videoId>[\s\S]*?<title>([^<]*)<\/title>/g)].map(m => ({ id: m[1], title: m[2] }));
}
function alertText(x, v) {
  const link = `https://www.youtube.com/watch?v=${v.id}`, title = unescape(v.title);
  const text = x.message ? x.message.replaceAll('\\n', '\n').replaceAll('{channel}', x.name).replaceAll('{title}', title).replaceAll('{link}', link) + (x.message.includes('{link}') ? '' : `\n${link}`)
    : `📺 **${x.name}** uploaded a new video!\n**${title}**\n${link}`;
  return { content: `${x.roleId ? `<@&${x.roleId}> ` : ''}${text}`, allowedMentions: { roles: x.roleId ? [x.roleId] : [] } };
}
const unescape = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function handleCommand(i) {
  const s = subs(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'list') return i.reply({ flags: E, content: s.map(x => `📺 **${x.name}** → <#${x.channelId}>${x.roleId ? ` · pings <@&${x.roleId}>` : ''}`).join('\n') || 'Not following any channel.' });
  if (sub === 'remove') {
    const n = i.options.getString('name').toLowerCase();
    const before = s.length;
    store.guild(i.guildId).youtube = s.filter(x => x.name.toLowerCase() !== n && x.ytId.toLowerCase() !== n); store.save();
    return i.reply({ flags: E, content: before === store.guild(i.guildId).youtube.length ? 'Not found. Check `/youtube` → **List**.' : '🗑️ Removed.' });
  }
  const max = require('../plus').limit(i.guild, 10, 25);
  if (s.length >= max) return i.reply({ flags: E, content: `Max ${max} channels per server.${max === 10 ? ' ⭐ Plus servers get 25.' : ''}` });
  await i.deferReply({ flags: E });
  const ytId = await resolveId(i.options.getString('channel'));
  if (!ytId) return i.editReply('❌ I could not find that YouTube channel. Paste its link, like `https://youtube.com/@name`.');
  const f = await feed(ytId).catch(() => null);
  if (!f?.name) return i.editReply('❌ I could not read that channel\'s videos. Try again later.');
  s.push({ ytId, name: unescape(f.name), channelId: i.options.getChannel('post_in').id, roleId: i.options.getRole('ping')?.id || null, last: f.videos[0]?.id || null, message: i.options.getString('message') || null });
  store.save();
  let old = 0;
  if (i.options.getBoolean('post_old')) {
    const x = s[s.length - 1], ch = i.options.getChannel('post_in');
    for (const v of (await longVideos(ytId)).reverse()) { if (await ch.send(alertText(x, v)).then(() => true).catch(() => false)) old++; }
  }
  return i.editReply(`✅ Following **${unescape(f.name)}**. New videos are posted in ${i.options.getChannel('post_in')} (checked every 10 minutes).${i.options.getBoolean('post_old') ? `\n📼 Posted ${old} older long videos.` : ''}`);
}

function start(client, enabled) {
  setInterval(async () => {
    for (const g of client.guilds.cache.values()) {
      if (!enabled(g)) continue;
      for (const x of store.db.guilds[g.id]?.youtube || []) {
        const f = await feed(x.ytId).catch(() => null);
        if (!f?.videos.length) continue;
        const idx = f.videos.findIndex(v => v.id === x.last);
        const fresh = (idx === -1 ? f.videos.slice(0, 1) : f.videos.slice(0, idx)).reverse();
        if (!fresh.length) continue;
        x.last = f.videos[0].id; store.save();
        const ch = g.channels.cache.get(x.channelId);
        for (const v of fresh.slice(-3)) {
          await ch?.send(alertText(x, v)).catch(() => {});
        }
      }
    }
  }, 10 * 6e4);
}

module.exports = {
  key: 'youtube',
  system: { name: 'YouTube Alerts', emoji: '📺', price: 3, desc: 'Posts in a channel with a role ping when a YouTube channel uploads a new video. Up to 10 channels.', commands: ['youtube'], buttons: [] },
  commands, handleCommand, start,
};
