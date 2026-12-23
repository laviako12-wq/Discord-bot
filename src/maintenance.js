// Update mode: while the bot is being updated it does nothing, and every use gets a short "updating" notice.
// Turn it on with /owner maintenance, or set MAINTENANCE=1 on the host (Railway variable).
const { ActivityType, MessageFlags, EmbedBuilder } = require('discord.js');
const store = require('./storage');
const license = require('./license');

const state = () => store.db.maintenance || {};
const isOn = () => process.env.MAINTENANCE === '1' || !!state().on;
const DEFAULT = 'The bot is getting an update right now. It will be back in a few minutes!';
const message = () => state().message || DEFAULT;

function set(on, message, client) {
  store.db.maintenance = on ? { on: true, message: message || DEFAULT, at: Date.now() } : { on: false };
  store.flush();
  presence(client);
  require('./status').refresh(); // read lazily: status loads this file
}

function presence(client) {
  if (!client?.user) return;
  if (isOn()) client.user.setPresence({ activities: [{ name: '🛠️ Updating... back soon', type: ActivityType.Custom }], status: 'idle' });
  else client.user.setPresence({ activities: [{ name: `${client.guilds.cache.size} servers | /help`, type: ActivityType.Watching }], status: 'online' });
}

const notice = () => new EmbedBuilder().setColor(0xf1c40f).setTitle('🛠️ Update in progress')
  .setDescription(`${message()}${state().at ? `\nStarted <t:${Math.floor(state().at / 1000)}:R>.` : ''}`);

// Returns true when the interaction was answered with the notice (the caller then stops)
async function block(interaction) {
  if (!isOn() || license.isOwner(interaction.user.id)) return false;
  if (interaction.isAutocomplete()) { await interaction.respond([]).catch(() => {}); return true; }
  if (interaction.isRepliable()) await interaction.reply({ flags: MessageFlags.Ephemeral, embeds: [notice()] }).catch(() => {});
  return true;
}

module.exports = { isOn, set, presence, block, state, message };
