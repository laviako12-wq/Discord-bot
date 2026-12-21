const { EmbedBuilder } = require('discord.js');
const store = require('./storage');

// Send an embed to the server's log channel (if one is set)
async function sendLog(guild, embed, kind = 'mod') {
  const s = store.settings(guild.id);
  const id = (kind === 'mod' && s.modLogChannelId) || s.logChannelId;
  if (!id) return;
  const ch = guild.channels.cache.get(id) || await guild.channels.fetch(id).catch(() => null);
  if (ch) await ch.send({ embeds: [embed] }).catch(() => {});
}

const ok = text => new EmbedBuilder().setColor(0x2ecc71).setDescription(text);
const err = text => new EmbedBuilder().setColor(0xe74c3c).setDescription(text);

module.exports = { sendLog, ok, err };
