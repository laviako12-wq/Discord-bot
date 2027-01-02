// Hello message for a new server: the owner gets a DM with the first steps and the support server link.
// If the owner's DMs are closed, it goes to a room in the server instead.
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits: P } = require('discord.js');
const store = require('./storage');
const SUPPORT = 'https://discord.gg/' + (process.env.SUPPORT_INVITE || 'Xbbe2rG8Yp');
const SITE = process.env.SITE_URL || 'https://website-production-d05c1984.up.railway.app/';

const AGAIN = 30 * 864e5; // removing and adding the bot again within 30 days doesn't send it again
const sent = () => (store.db.helloSent ||= {}); // guildId -> when it was sent

const message = guild => ({
  embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('👋 Thanks for adding PixelBot!')
    .setDescription([
      `PixelBot is now in **${guild.name}**. Here is how to start:`,
      '',
      '📖 `/help` shows everything the bot can do',
      '⚙️ `/config` opens the settings of each system',
      '🌐 Or manage the bot from your browser on our website',
      '',
      `💬 **Need help or have an idea?** Join our support server: ${SUPPORT}`,
    ].join('\n'))],
  components: [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Support server').setEmoji('💬').setURL(SUPPORT),
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Website').setEmoji('🌐').setURL(SITE))],
  allowedMentions: { parse: [] },
});

// The system messages room, else the first text room from the top where the bot can write
function room(guild) {
  const me = guild.members.me;
  const ok = c => c?.type === ChannelType.GuildText && me && c.permissionsFor(me)?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks]);
  if (ok(guild.systemChannel)) return guild.systemChannel;
  return [...guild.channels.cache.filter(ok).values()].sort((a, b) => a.rawPosition - b.rawPosition)[0] || null;
}

async function onGuildCreate(guild) {
  if (require('./security').isLocked(guild.id)) return null;
  if (Date.now() - (sent()[guild.id] || 0) < AGAIN) return null;
  sent()[guild.id] = Date.now(); // saved first, so a quick remove and add can't send it twice
  store.save();
  const msg = message(guild);
  const dm = await guild.client.users.send(guild.ownerId, msg).catch(() => null);
  if (dm) return 'dm';
  const posted = await room(guild)?.send(msg).catch(() => null);
  if (posted) return 'room';
  delete sent()[guild.id];
  store.save();
  console.log(`Hello message could not be sent in ${guild.name} (${guild.id})`);
  return null;
}

module.exports = { onGuildCreate };
