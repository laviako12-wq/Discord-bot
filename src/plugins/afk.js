// AFK: set an away message. Anyone who mentions you gets told, and it turns off when you write again.
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const list = id => (store.guild(id).afk ||= {});

const commands = [
  new SlashCommandBuilder().setName('afk').setDescription('Set yourself as AFK')
    .addStringOption(o => o.setName('reason').setDescription('Why you are away').setMaxLength(200)),
].map(c => c.toJSON());

async function handleCommand(interaction) {
  const reason = interaction.options.getString('reason') || 'AFK';
  list(interaction.guildId)[interaction.user.id] = { reason, since: Date.now(), mentions: 0 };
  store.save();
  const m = interaction.member;
  if (m.manageable && !m.displayName.startsWith('[AFK]')) await m.setNickname(`[AFK] ${m.displayName}`.slice(0, 32)).catch(() => {});
  return interaction.reply({ content: `💤 ${interaction.user} is now AFK: **${reason}**`, allowedMentions: { parse: [] } });
}

async function onMessage(msg) {
  const afk = list(msg.guild.id);
  const me = afk[msg.author.id];
  if (me && Date.now() - me.since > 10000) {
    delete afk[msg.author.id]; store.save();
    const m = msg.member;
    if (m?.manageable && m.displayName.startsWith('[AFK] ')) await m.setNickname(m.displayName.slice(6) || null).catch(() => {});
    const r = await msg.reply({ content: `👋 Welcome back ${msg.author}! You were away <t:${Math.floor(me.since / 1000)}:R>${me.mentions ? ` and got **${me.mentions}** mentions` : ''}.`, allowedMentions: { parse: [] } }).catch(() => null);
    if (r) setTimeout(() => r.delete().catch(() => {}), 10000);
  }
  const hit = msg.mentions.users.filter(u => afk[u.id] && u.id !== msg.author.id).first(3);
  if (!hit.length) return;
  hit.forEach(u => { afk[u.id].mentions++; });
  store.save();
  await msg.reply({ content: hit.map(u => `💤 **${u.username}** is AFK: ${afk[u.id].reason} (<t:${Math.floor(afk[u.id].since / 1000)}:R>)`).join('\n'), allowedMentions: { parse: [] } }).catch(() => {});
}

module.exports = {
  key: 'afk',
  system: { name: 'AFK', emoji: '💤', price: 1, desc: 'Members set an AFK message. Mentions get an auto reply and it turns off when they come back.', commands: ['afk'], buttons: [] },
  commands, handleCommand, onMessage,
};
