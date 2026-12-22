// Bump reminder: after a successful Disboard /bump, remind the server 2 hours later and thank the bumper.
const { SlashCommandBuilder, PermissionFlagsBits: P, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const DISBOARD = '302050872383242240';
const cfg = id => (store.guild(id).bump ||= { roleId: null, channelId: null, next: 0, reminded: true, counts: {} });

const commands = [
  new SlashCommandBuilder().setName('bumpreminder').setDescription('Disboard bump reminders')
    .addSubcommand(s => s.setName('setup').setDescription('Role to ping when it is time to bump (staff)').addRoleOption(o => o.setName('role').setDescription('Ping role')))
    .addSubcommand(s => s.setName('top').setDescription('Who bumped the most')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const c = cfg(i.guildId);
  if (i.options.getSubcommand() === 'top') {
    const top = Object.entries(c.counts).sort((a, b) => b[1] - a[1]).slice(0, 10);
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x24b7b7).setTitle('🔼 Top bumpers').setDescription(top.map(([u, n], k) => `**${k + 1}.** <@${u}> · ${n}`).join('\n') || 'No bumps yet.')], allowedMentions: { parse: [] } });
  }
  if (!i.memberPermissions.has(P.ManageGuild)) return i.reply({ flags: E, content: 'You need Manage Server.' });
  c.roleId = i.options.getRole('role')?.id || null; store.save();
  return i.reply({ flags: E, content: `🔼 Bump reminders on. After someone uses Disboard's \`/bump\`, I remind ${c.roleId ? `<@&${c.roleId}>` : 'the channel'} 2 hours later.` });
}

// Disboard answers /bump with an embed that says "Bump done"
async function onBotMessage(msg) {
  if (msg.author.id !== DISBOARD) return;
  const text = msg.embeds[0]?.description || '';
  if (!/bump done/i.test(text)) return;
  const c = cfg(msg.guild.id);
  const who = msg.interactionMetadata?.user || msg.interaction?.user;
  if (who) c.counts[who.id] = (c.counts[who.id] || 0) + 1;
  c.next = Date.now() + 2 * 36e5; c.channelId = msg.channelId; c.reminded = false; store.save();
  await msg.channel.send(`🔼 Thanks for bumping${who ? ` ${who}` : ''}! I'll remind you <t:${Math.floor(c.next / 1000)}:R>.`).catch(() => {});
}

function start(client, enabled) {
  setInterval(async () => {
    for (const g of client.guilds.cache.values()) {
      const c = store.db.guilds[g.id]?.bump;
      if (!c || c.reminded || c.next > Date.now() || !enabled(g)) continue;
      c.reminded = true; store.save();
      await g.channels.cache.get(c.channelId)?.send({ content: `${c.roleId ? `<@&${c.roleId}> ` : ''}🔼 It's time to bump! Use \`/bump\`.`, allowedMentions: { roles: c.roleId ? [c.roleId] : [] } }).catch(() => {});
    }
  }, 60000);
}

module.exports = {
  key: 'bump',
  system: { name: 'Bump Reminder', emoji: '🔼', price: 1, desc: 'Reminds the server to bump on Disboard every 2 hours, thanks bumpers and keeps a leaderboard.', commands: ['bumpreminder'], buttons: [] },
  commands, handleCommand, cfg, onBotMessage, start,
};
