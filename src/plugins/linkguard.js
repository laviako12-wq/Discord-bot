// Link Guard: blocks scam and phishing links (fake Discord / Steam / free nitro), dangerous files,
// and can block every link from brand new members.
const { EmbedBuilder, PermissionFlagsBits: P } = require('discord.js');
const store = require('../storage');

const cfg = id => (store.guild(id).linkguard ||= { mode: 'scam', newHours: 24, timeout: true, allow: [], blocked: 0 });
const URL_RE = /\b((?:https?:\/\/)?(?:(?:[a-z0-9-]+\.)+[a-z]{2,}|\d{1,3}(?:\.\d{1,3}){3})(?:[:/][^\s<>]*)?)/gi;
const REAL = ['discord.com', 'discord.gg', 'discordapp.com', 'discordapp.net', 'discord.media', 'discord.new', 'discord.gift', 'steampowered.com', 'steamcommunity.com', 'steamstatic.com', 'roblox.com', 'youtube.com', 'youtu.be', 'twitch.tv', 'tenor.com', 'giphy.com', 'google.com', 'github.com', 'spotify.com', 'tiktok.com', 'instagram.com', 'x.com', 'twitter.com', 'reddit.com', 'wikipedia.org', 'imgur.com', 'erlc.gg'];
const SHORTENERS = ['bit.ly', 'tinyurl.com', 'cutt.ly', 'is.gd', 'rb.gy', 'shorturl.at', 'grabify.link', 'iplogger.org', 'iplogger.com', '2no.co', 'blasze.tk', 'ps3cfw.com', 'yip.su'];
const LOOKALIKE = [/d[i1l]s?c[o0]r?d/, /st[e3]am/, /r[o0]bl[o0]x/, /n[i1]tr[o0]/];
const BAIT = /(free|gift|claim|airdrop)\s*(discord\s*)?nitro|steam\s*gift|nitro\s*(for\s*)?free|@everyone.*(nitro|gift|free)|i('|’)?m leaving cs|who wants? (a )?free/i;
const FILES = /\.(exe|scr|bat|cmd|msi|vbs|ps1|jar|apk)(\?|$)/i;

const domainOf = u => u.replace(/^https?:\/\//i, '').split(/[/?#:]/)[0].toLowerCase().replace(/^www\./, '');
const isReal = d => REAL.some(r => d === r || d.endsWith('.' + r));

// Returns a reason string if the message must be blocked
function judge(msg, c) {
  const links = [...msg.content.matchAll(URL_RE)].map(m => m[1]);
  if (!links.length) return null;
  for (const l of links) {
    const d = domainOf(l);
    if (c.allow.some(a => d === a || d.endsWith('.' + a))) continue;
    if (isReal(d)) continue;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(d)) return 'link to a raw IP address';
    if (SHORTENERS.includes(d)) return 'hidden (shortened) or IP logger link';
    if (LOOKALIKE.some(r => r.test(d.replace(/[-.]/g, '')))) return `fake site that looks like a real one (${d})`;
    if (FILES.test(l)) return 'link to a program file';
    if (BAIT.test(msg.content)) return 'free nitro / gift scam';
    if (c.mode === 'new' && msg.member?.joinedTimestamp && Date.now() - msg.member.joinedTimestamp < c.newHours * 36e5) return `new members can't post links for ${c.newHours} hours`;
  }
  return null;
}

async function onMessageFilter(msg) {
  const c = store.db.guilds[msg.guild.id]?.linkguard || cfg(msg.guild.id);
  if (c.mode === 'off' || msg.member?.permissions.has(P.ManageMessages)) return false;
  const why = judge(msg, c);
  if (!why) return false;
  await msg.delete().catch(() => {});
  c.blocked++; store.save();
  const scam = !why.startsWith('new members');
  if (scam && c.timeout) await msg.member?.timeout(10 * 6e4, `Link Guard: ${why}`).catch(() => {});
  const note = await msg.channel.send(`🛡️ ${msg.author}, your message was removed: **${why}**.${scam && c.timeout ? ' You are muted for 10 minutes. If your account was hacked, change your password.' : ''}`).catch(() => null);
  if (note) setTimeout(() => note.delete().catch(() => {}), 15e3);
  const logId = store.settings(msg.guild.id).logChannelId;
  await msg.guild.channels.cache.get(logId)?.send({ embeds: [new EmbedBuilder().setColor(0xe74c3c).setTitle('🛡️ Link blocked')
    .setDescription(`**From:** ${msg.author} (${msg.author.tag})\n**In:** ${msg.channel}\n**Why:** ${why}\n\`\`\`${msg.content.slice(0, 900).replace(/`/g, "'")}\`\`\``).setTimestamp()] }).catch(() => {});
  return true;
}

const settings = {
  cfg,
  fields: [
    { id: 'mode', type: 'choice', label: 'Mode', emoji: '🛡️', choices: [
      { label: 'Block scam links (recommended)', value: 'scam' }, { label: 'Scam links + no links from new members', value: 'new' }, { label: 'Off', value: 'off' }] },
    { id: 'timeout', type: 'toggle', label: 'Mute scammers 10 min', emoji: '🔇' },
    { id: 'newHours', type: 'number', label: 'New member hours', hint: 'Hours, 1 to 720', emoji: '🕐', min: 1, max: 720, show: v => `**${v}h**` },
    { id: 'allow', type: 'text', label: 'Allow a site', hint: 'Site like mysite.com (again = remove)', emoji: '✅',
      set: (c, v) => { const d = domainOf(v); if (!d.includes('.')) return '❌ That is not a site.'; const had = c.allow.includes(d); c.allow = had ? c.allow.filter(x => x !== d) : [...c.allow, d]; return had ? `🗑️ ${d} removed.` : `✅ ${d} is allowed.`; } },
  ],
  status: c => `🚫 Blocked so far: **${c.blocked}**`,
};

module.exports = {
  key: 'linkguard',
  system: { name: 'Link Guard', emoji: '🛡️', price: 3, desc: 'Blocks scam links: fake Discord/Steam sites, free nitro scams, IP loggers, hidden links and program files. Optional: no links from new members. Set up with /config.', commands: [], buttons: [] },
  commands: [], onMessageFilter, settings, cfg, judge,
};
