// Reminders: /remind 2h text. The bot pings you in the same channel (or DM if it cannot).
const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const store = require('./storage');
const { parseDuration } = require('./giveaways');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder().setName('remind').setDescription('Set a reminder')
    .addStringOption(o => o.setName('in').setDescription('When, e.g. 10m, 2h, 1d').setRequired(true))
    .addStringOption(o => o.setName('text').setDescription('What to remind you').setRequired(true).setMaxLength(500)),
  new SlashCommandBuilder().setName('reminders').setDescription('Your reminders')
    .addSubcommand(s => s.setName('list').setDescription('Show your reminders'))
    .addSubcommand(s => s.setName('cancel').setDescription('Cancel a reminder')
      .addIntegerOption(o => o.setName('number').setDescription('Number from the list').setRequired(true).setMinValue(1))),
].map(c => c.toJSON());

function all() {
  if (!store.db.reminders) store.db.reminders = [];
  return store.db.reminders;
}
const mine = (userId, guildId) => all().filter(r => r.userId === userId && r.guildId === guildId).sort((a, b) => a.at - b.at);

async function handleCommand(interaction) {
  if (interaction.commandName === 'remind') {
    const ms = parseDuration(interaction.options.getString('in'));
    if (!ms || ms > 365 * 864e5) return interaction.reply({ flags: E, content: 'Invalid time. Examples: 10m, 2h, 1d, 1d12h' });
    if (mine(interaction.user.id, interaction.guildId).length >= 25) return interaction.reply({ flags: E, content: 'You can have up to 25 reminders.' });
    const at = Date.now() + ms;
    all().push({ userId: interaction.user.id, guildId: interaction.guildId, channelId: interaction.channelId, text: interaction.options.getString('text'), at });
    store.save();
    return interaction.reply({ flags: E, content: `⏰ I will remind you <t:${Math.floor(at / 1000)}:R>.` });
  }
  const sub = interaction.options.getSubcommand();
  const list = mine(interaction.user.id, interaction.guildId);
  if (sub === 'list') {
    return interaction.reply({ flags: E, content: list.length ? list.map((r, i) => `**${i + 1}.** <t:${Math.floor(r.at / 1000)}:R> · ${r.text}`).join('\n') : 'You have no reminders.' });
  }
  const r = list[interaction.options.getInteger('number') - 1];
  if (!r) return interaction.reply({ flags: E, content: 'No reminder with that number.' });
  store.db.reminders = all().filter(x => x !== r);
  store.save();
  return interaction.reply({ flags: E, content: '🗑️ Reminder cancelled.' });
}

function startTimer(client) {
  setInterval(async () => {
    const now = Date.now();
    const due = all().filter(r => r.at <= now);
    if (!due.length) return;
    store.db.reminders = all().filter(r => r.at > now);
    store.save();
    for (const r of due) {
      const text = `⏰ <@${r.userId}> reminder: **${r.text}**`;
      const ch = await client.channels.fetch(r.channelId).catch(() => null);
      const sent = ch && await ch.send(text).catch(() => null);
      if (!sent) await client.users.fetch(r.userId).then(u => u.send(text)).catch(() => {});
    }
  }, 15000);
}

module.exports = { commands, handleCommand, startTimer };
