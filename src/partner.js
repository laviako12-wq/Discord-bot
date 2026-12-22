// Partner reward: anyone who added PixelBot to a server with 50+ members gets a role in the support server.
// The support server is found from its invite link (or SUPPORT_GUILD_ID). Runs for every server, no command needed.
const { AuditLogEvent, ChannelType, PermissionFlagsBits: P, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const store = require('./storage');

const MIN_MEMBERS = Number(process.env.PARTNER_MIN_MEMBERS || 50);
const INVITE = process.env.SUPPORT_INVITE || 'Xbbe2rG8Yp';
const ROLE_NAME = '🌟 PixelBot Partner';
let supportId = process.env.SUPPORT_GUILD_ID || null;

const adders = () => (store.db.partnerAdders ||= {}); // guildId -> userId who added the bot
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Who added the bot: the audit log entry for the bot joining, else the server owner
async function findAdder(guild) {
  const logs = await guild.fetchAuditLogs({ type: AuditLogEvent.BotAdd, limit: 20 }).catch(() => null);
  const e = logs?.entries.find(x => x.target?.id === guild.client.user.id);
  return e?.executor?.id || guild.ownerId;
}

// Servers with 50+ members that this user added and that still have the bot
function qualifies(client, userId) {
  return Object.entries(adders()).some(([gid, uid]) => uid === userId && gid !== supportId && (client.guilds.cache.get(gid)?.memberCount || 0) >= MIN_MEMBERS);
}

async function role(support) {
  let r = support.roles.cache.find(x => x.name === ROLE_NAME);
  if (!r) r = await support.roles.create({ name: ROLE_NAME, color: 0xffc83d, hoist: true, reason: 'Partner reward: added PixelBot to a server with 50+ members' }).catch(e => (console.error('Partner role create failed:', e.message), null));
  return r;
}

const CHANNEL_NAME = '🌟・partners';
const SITE = process.env.SITE_URL || 'https://website-production-d05c1984.up.railway.app/';

// A read-only room in the support server that explains the reward and announces new partners
async function channel(support) {
  const id = store.db.partnerChannel;
  let ch = id && support.channels.cache.get(id);
  if (ch) return ch;
  ch = support.channels.cache.find(c => c.name === CHANNEL_NAME && c.type === ChannelType.GuildText);
  if (!ch) {
    ch = await support.channels.create({
      name: CHANNEL_NAME, type: ChannelType.GuildText, topic: `Add PixelBot to a server with ${MIN_MEMBERS}+ members and get the ${ROLE_NAME} role`,
      permissionOverwrites: [
        { id: support.roles.everyone.id, deny: [P.SendMessages, P.CreatePublicThreads, P.CreatePrivateThreads] },
        { id: support.client.user.id, allow: [P.SendMessages, P.EmbedLinks, P.ViewChannel] },
      ],
      reason: 'Partner reward room',
    }).catch(e => (console.error('Partner room create failed:', e.message), null));
    if (!ch) return null;
    const r = await role(support);
    await ch.send({
      embeds: [new EmbedBuilder().setColor(0xffc83d).setTitle('🌟 Become a PixelBot Partner')
        .setDescription([
          `Add **PixelBot** to a server with **${MIN_MEMBERS}+ members** and you get the ${r ? `<@&${r.id}>` : ROLE_NAME} role here, automatically.`,
          '',
          '**How it works**',
          '1️⃣ Add PixelBot to your server with the button below',
          `2️⃣ Your server has ${MIN_MEMBERS} members or more`,
          '3️⃣ Stay in this server, and the role is yours within seconds',
          '',
          `Server still growing? I check again every 6 hours, so the role comes when you hit ${MIN_MEMBERS}.`,
          'If PixelBot is removed from your server, the role goes away.',
        ].join('\n'))
        .setFooter({ text: 'PixelBot • 100% free' })],
      components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Add PixelBot').setEmoji('➕').setURL(SITE))],
      allowedMentions: { parse: [] },
    }).catch(() => {});
  }
  store.db.partnerChannel = ch.id; store.save();
  return ch;
}

// Give or take the role for one user, if they are in the support server
async function check(client, userId) {
  const support = supportId && client.guilds.cache.get(supportId);
  if (!support || !userId) return;
  const member = await support.members.fetch(userId).catch(() => null);
  if (!member || member.user.bot) return;
  const r = await role(support);
  if (!r) return;
  const ok = qualifies(client, userId), has = member.roles.cache.has(r.id);
  if (ok && !has) await member.roles.add(r, `Added PixelBot to a server with ${MIN_MEMBERS}+ members`).then(async () => {
    console.log(`Partner role given to ${member.user.tag}`);
    const ch = await channel(support);
    if (ch) await ch.send({ content: `🎉 Welcome our new partner ${member}! Thanks for adding PixelBot to your server.`, allowedMentions: { users: [member.id] } }).catch(() => {});
  }).catch(e => console.error('Partner role add failed:', e.message));
  if (!ok && has) await member.roles.remove(r, 'No longer has PixelBot in a server with enough members').catch(() => {});
}

async function checkAll(client) {
  for (const uid of new Set(Object.values(adders()))) { await check(client, uid); await sleep(300); }
}

async function onGuildCreate(guild) {
  adders()[guild.id] = await findAdder(guild);
  store.save();
  await check(guild.client, adders()[guild.id]);
}

async function onGuildDelete(guild) {
  if (guild.available === false) return; // Discord outage, not a removal
  const uid = adders()[guild.id];
  if (!uid) return;
  delete adders()[guild.id];
  store.save();
  await check(guild.client, uid);
}

async function onMemberAdd(member) {
  if (member.guild.id === supportId) await check(member.client, member.id);
}

async function start(client) {
  if (!supportId) {
    const inv = await client.fetchInvite(INVITE).catch(() => null);
    supportId = inv?.guild?.id || null;
  }
  if (!supportId) return console.error('Partner reward: support server not found from the invite link');
  console.log(`Partner reward on: support server ${supportId}, ${MIN_MEMBERS}+ members`);
  const sg = client.guilds.cache.get(supportId);
  if (sg) await channel(sg);
  // Fill in who added the bot for servers it joined before this feature
  for (const g of client.guilds.cache.values()) {
    if (adders()[g.id]) continue;
    adders()[g.id] = await findAdder(g);
    await sleep(500);
  }
  store.save();
  await checkAll(client);
  setInterval(() => checkAll(client).catch(e => console.error('Partner check error:', e)), 6 * 36e5); // servers grow, re-check every 6 hours
}

module.exports = { start, onGuildCreate, onGuildDelete, onMemberAdd };
