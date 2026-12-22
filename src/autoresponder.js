// Auto responder: the bot replies when a message contains (or equals) a trigger.
const { SlashCommandBuilder, PermissionFlagsBits: P, MessageFlags } = require('discord.js');
const store = require('./storage');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder().setName('autoresponse').setDescription('Automatic replies to trigger words').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('add').setDescription('Add an auto response')
      .addStringOption(o => o.setName('trigger').setDescription('Trigger text').setRequired(true).setMaxLength(100))
      .addStringOption(o => o.setName('response').setDescription('Reply. You can use {user}').setRequired(true).setMaxLength(1500))
      .addStringOption(o => o.setName('match').setDescription('How to match (default: contains)').addChoices(
        { name: 'Message contains the trigger', value: 'contains' },
        { name: 'Message is exactly the trigger', value: 'exact' },
      )))
    .addSubcommand(s => s.setName('remove').setDescription('Remove an auto response')
      .addStringOption(o => o.setName('trigger').setDescription('Trigger text').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('list').setDescription('All auto responses')),
].map(c => c.toJSON());

function list(guildId) {
  const g = store.guild(guildId);
  if (!g.autoresponses) g.autoresponses = {};
  return g.autoresponses;
}

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  const all = list(interaction.guildId);
  if (sub === 'add') {
    const max = require('./plus').limit(interaction.guild, 50, 150);
    if (Object.keys(all).length >= max) return interaction.reply({ flags: E, content: `Maximum ${max} auto responses.${max === 50 ? ' ⭐ Plus servers get 150.' : ''}` });
    const t = interaction.options.getString('trigger').toLowerCase();
    all[t] = { response: interaction.options.getString('response'), match: interaction.options.getString('match') || 'contains' };
    store.save();
    return interaction.reply({ flags: E, content: `✅ When someone writes **${t}**, I will answer.` });
  }
  if (sub === 'remove') {
    delete all[interaction.options.getString('trigger').toLowerCase()];
    store.save();
    return interaction.reply({ flags: E, content: '🗑️ Removed.' });
  }
  const entries = Object.entries(all);
  return interaction.reply({ flags: E, content: entries.length ? entries.map(([t, r]) => `• **${t}** (${r.match}) → ${r.response.slice(0, 80)}`).join('\n') : 'No auto responses yet.' });
}

async function onMessage(msg) {
  if (!msg.guild || msg.author.bot || !msg.content) return;
  const text = msg.content.toLowerCase();
  for (const [t, r] of Object.entries(list(msg.guild.id))) {
    if (r.match === 'exact' ? text.trim() === t : text.includes(t)) {
      await msg.reply({ content: r.response.replaceAll('{user}', `${msg.author}`), allowedMentions: { repliedUser: false } }).catch(() => {});
      return;
    }
  }
}

async function autocomplete(interaction) {
  const q = interaction.options.getFocused().toLowerCase();
  return interaction.respond(Object.keys(list(interaction.guildId)).filter(t => t.includes(q)).slice(0, 25).map(t => ({ name: t, value: t })));
}

module.exports = { commands, handleCommand, onMessage, autocomplete };
