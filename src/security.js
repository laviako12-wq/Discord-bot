// Bot security: a spam guard for commands and buttons, and a private log of owner actions.
// The log goes to a hidden room in the support server (made by plus.js).
const { MessageFlags, SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits: P } = require('discord.js');
const store = require('./storage');
const SUPPORT = 'https://discord.gg/' + (process.env.SUPPORT_INVITE || 'Xbbe2rG8Yp');
const isOwner = id => require('./license').isOwner(id);

const WINDOW = 10e3, MAX = 8;            // up to 8 actions in 10 seconds
const SHORT = 30e3, LONG = 5 * 6e4;      // first block 30 seconds, repeat offenders 5 minutes
const hits = new Map();                  // userId -> { times: [], until, strikes: [] }

// True when this person is going too fast. Replies once so they know why the bot is quiet.
async function rateLimited(i) {
  if (i.isAutocomplete()) return false;
  if (require('./license').isOwner(i.user.id)) return false;
  const now = Date.now();
  const h = hits.get(i.user.id) || { times: [], until: 0, strikes: [], told: 0 };
  hits.set(i.user.id, h);
  if (h.until > now) {
    if (h.told < h.until && i.isRepliable()) { h.told = h.until; await i.reply({ flags: MessageFlags.Ephemeral, content: `⏳ Slow down! You can use PixelBot again <t:${Math.ceil(h.until / 1000)}:R>.` }).catch(() => {}); }
    return true;
  }
  h.times = h.times.filter(t => now - t < WINDOW);
  h.times.push(now);
  if (h.times.length <= MAX) return false;
  h.strikes = h.strikes.filter(t => now - t < 10 * 6e4);
  h.strikes.push(now);
  const repeat = h.strikes.length >= 3;
  h.until = now + (repeat ? LONG : SHORT);
  h.times = [];
  console.log(`Spam guard: ${i.user.tag} (${i.user.id}) blocked for ${repeat ? '5 minutes' : '30 seconds'} in ${i.guild?.name}`);
  if (repeat && i.guild) strike(i.guild, `spam: ${i.user.tag} blocked again`);
  if (repeat) log(`🚫 **Spam guard:** ${i.user.tag} (\`${i.user.id}\`) was blocked for 5 minutes for spamming the bot in **${i.guild?.name || 'a DM'}**.`);
  if (i.isRepliable()) { h.told = h.until; await i.reply({ flags: MessageFlags.Ephemeral, content: `⏳ Slow down! You are using PixelBot too fast. Try again <t:${Math.ceil(h.until / 1000)}:R>.` }).catch(() => {}); }
  return true;
}
// Forget old entries so the map does not grow forever
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.until < now && !h.times.some(t => now - t < WINDOW)) hits.delete(k); }, 10 * 6e4).unref();

// Owner actions that are worth a line in the security log
const OWNER_ACTIONS = { owner: null, pricing: null, plus: ['give', 'codes'], updates: ['post'] };
function audit(i) {
  if (!i.isChatInputCommand?.()) return;
  const subs = OWNER_ACTIONS[i.commandName];
  if (subs === undefined) return;
  let sub = null;
  try { sub = i.options.getSubcommand(false); } catch { /* no subcommand */ }
  if (subs && !subs.includes(sub)) return;
  if (!require('./license').isOwner(i.user.id)) return log(`⚠️ **Not an owner** tried \`/${i.commandName}${sub ? ` ${sub}` : ''}\`: ${i.user.tag} (\`${i.user.id}\`) in **${i.guild?.name}**.`);
  const opts = (i.options.data[0]?.options || i.options.data).filter(o => o.type !== 11).map(o => `${o.name}: ${o.user ? o.user.tag : String(o.value).slice(0, 60)}`).join(', ');
  log(`👑 ${i.user.tag} used \`/${i.commandName}${sub ? ` ${sub}` : ''}\`${opts ? ` (${opts})` : ''} in **${i.guild?.name}**.`);
}

function log(text, components) {
  Promise.resolve(require('./plus').securityLog?.(text, components)).catch(() => {});
}

// ---------- Server lock ----------
// A locked server can't use PixelBot (commands, buttons, automatic systems) until the owner checks it.
const locked = () => (store.db.locked ||= {}); // guildId -> { at, reason, by, name }
const isLocked = guildId => !!guildId && !!locked()[guildId];

// manual = the team locked it by hand: any server can be locked except the support server.
// Automatic locks skip the owner's own servers.
async function lock(guild, reason, by, manual = false) {
  if (!guild || isLocked(guild.id)) return false;
  if (guild.id === require('./plus').supportGuildId?.()) return false;
  if (!manual && require('./license').isOwnerGuild(guild)) return false;
  locked()[guild.id] = { at: Date.now(), reason, by, name: guild.name };
  store.save();
  console.log(`Server locked: ${guild.name} (${guild.id}) by ${by}: ${reason}`);
  log(`🔒 **Locked ${guild.name}** (\`${guild.id}\`, ${guild.memberCount} members) by ${by}.\nReason: ${reason}`,
    [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`sec:unlock:${guild.id}`).setLabel('Unlock').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`sec:leave:${guild.id}`).setLabel('Remove the bot from this server').setStyle(ButtonStyle.Danger))]);
  const ch = guild.systemChannel || guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.permissionsFor(guild.members.me)?.has(P.SendMessages));
  await ch?.send({ embeds: [lockEmbed()] }).catch(() => {});
  return true;
}

function unlock(guildId, by) {
  const l = locked()[guildId];
  if (!l) return null;
  delete locked()[guildId];
  delete (store.db.abuse ||= {})[guildId];
  store.save();
  console.log(`Server unlocked: ${l.name} (${guildId}) by ${by}`);
  log(`🔓 **Unlocked ${l.name}** (\`${guildId}\`) by ${by}.`);
  return l;
}

const lockEmbed = () => new EmbedBuilder().setColor(0xe74c3c).setTitle('🔒 PixelBot is locked in this server')
  .setDescription(`The PixelBot team saw activity that looks like misuse of the bot, so it is paused here until we check it.\nIf this is a mistake, contact us in the support server: ${SUPPORT}`);

// Stops a locked server from using the bot. The owner can still run /pixelbot there.
async function gate(i) {
  if (!i.guild || !isLocked(i.guildId) || isOwner(i.user.id)) return false;
  if (i.isRepliable() && !i.isAutocomplete()) await i.reply({ flags: MessageFlags.Ephemeral, embeds: [lockEmbed()] }).catch(() => {});
  return true;
}

// Abuse detection: lots of heavy actions in a short time, or many spam blocks, locks the server for review.
const HEAVY = { ban: 1, kick: 1, timeout: 1, clear: 1, massrole: 3, announce: 1, erlc: ['kick', 'ban', 'announce', 'command'] };
const LIMIT = 40, WIN = 10 * 6e4, STRIKES = 5, STRIKE_WIN = 60 * 6e4;
const heavy = new Map(); // guildId -> [times]
function track(i) {
  if (!i.isChatInputCommand?.() || !i.guild || isOwner(i.user.id)) return;
  const w = HEAVY[i.commandName];
  if (!w) return;
  if (Array.isArray(w)) { let sub = null; try { sub = i.options.getSubcommand(false); } catch {} if (!w.includes(sub)) return; }
  const now = Date.now(), list = (heavy.get(i.guildId) || []).filter(t => now - t < WIN);
  for (let k = 0; k < (typeof w === 'number' ? w : 1); k++) list.push(now);
  heavy.set(i.guildId, list);
  if (list.length === Math.floor(LIMIT * 0.7)) log(`⚠️ **${i.guild.name}** (\`${i.guildId}\`) used ${list.length} heavy commands (ban, kick, clear, mass role...) in 10 minutes. It locks at ${LIMIT}.`);
  if (list.length >= LIMIT) { heavy.delete(i.guildId); lock(i.guild, `${LIMIT}+ heavy commands (ban, kick, clear, mass role...) in 10 minutes. Last: /${i.commandName} by ${i.user.tag}`, 'auto-protect'); }
}
function strike(guild, why) {
  const a = (store.db.abuse ||= {}), now = Date.now();
  a[guild.id] = (a[guild.id] || []).filter(t => now - t < STRIKE_WIN);
  a[guild.id].push(now);
  store.save();
  if (a[guild.id].length >= STRIKES) lock(guild, `${STRIKES} abuse warnings in 1 hour (last: ${why})`, 'auto-protect');
}

// ---------- /pixelbot (bot team only) ----------
const commands = [
  new SlashCommandBuilder().setName('pixelbot').setDescription('PixelBot team tools')
    .addSubcommand(s => s.setName('lock').setDescription('Team: lock the bot in this server, or another by its ID')
      .addStringOption(o => o.setName('reason').setDescription('Why').setMaxLength(300))
      .addStringOption(o => o.setName('server_id').setDescription('Server ID (default: this server)').setMaxLength(25)))
    .addSubcommand(s => s.setName('unlock').setDescription('Team: unlock this server, or another by its ID').addStringOption(o => o.setName('server_id').setDescription('Server ID (default: this server)').setMaxLength(25)))
    .addSubcommand(s => s.setName('locked').setDescription('Team: list locked servers')),
].map(c => c.toJSON());

async function handleCommand(i) {
  if (!isOwner(i.user.id)) return i.reply({ flags: MessageFlags.Ephemeral, content: 'This command is only for the PixelBot team.' });
  const sub = i.options.getSubcommand();
  if (sub === 'lock') {
    const id = (i.options.getString('server_id') || i.guildId).trim();
    const g = i.client.guilds.cache.get(id);
    if (!g) return i.reply({ flags: MessageFlags.Ephemeral, content: 'PixelBot is not in a server with that ID.' });
    if (g.id === require('./plus').supportGuildId?.()) return i.reply({ flags: MessageFlags.Ephemeral, content: 'The support server can\'t be locked.' });
    if (isLocked(g.id)) return i.reply({ flags: MessageFlags.Ephemeral, content: `**${g.name}** is already locked.` });
    await lock(g, i.options.getString('reason') || 'Locked by the PixelBot team', i.user.tag, true);
    return i.reply({ flags: MessageFlags.Ephemeral, content: `🔒 PixelBot is locked in **${g.name}**. Members see a "locked" message. Unlock with \`/pixelbot unlock\` or the button in the security room.` });
  }
  if (sub === 'unlock') {
    const id = (i.options.getString('server_id') || i.guildId).trim();
    const l = unlock(id, i.user.tag);
    return i.reply({ flags: MessageFlags.Ephemeral, content: l ? `🔓 Unlocked **${l.name}**.` : 'That server is not locked.' });
  }
  const list = Object.entries(locked()).map(([id, l]) => `🔒 **${l.name}** \`${id}\` · <t:${Math.floor(l.at / 1000)}:R> · ${l.by}\n　${l.reason}`);
  return i.reply({ flags: MessageFlags.Ephemeral, embeds: [new EmbedBuilder().setColor(0xe74c3c).setTitle(`🔒 Locked servers (${list.length})`).setDescription(list.join('\n').slice(0, 4000) || 'No servers are locked.')] });
}

async function handleButton(i) {
  if (!isOwner(i.user.id)) return i.reply({ flags: MessageFlags.Ephemeral, content: 'Only the PixelBot team can do this.' });
  const [, what, gid] = i.customId.split(':');
  if (what === 'unlock') {
    const l = unlock(gid, i.user.tag);
    return i.update({ content: `${i.message.content}\n${l ? `✅ Unlocked by ${i.user.tag}` : 'Already unlocked.'}`, components: [] });
  }
  if (what === 'leave') {
    const g = i.client.guilds.cache.get(gid);
    if (g) await g.leave().catch(() => {});
    log(`🚪 PixelBot left **${g?.name || gid}** (removed by ${i.user.tag}).`);
    return i.update({ content: `${i.message.content}\n🚪 Bot removed from the server by ${i.user.tag}`, components: [] });
  }
}

module.exports = { rateLimited, audit, log, gate, track, strike, isLocked, lock, unlock, commands, handleCommand, handleButton };
