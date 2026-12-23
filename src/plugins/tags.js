// Tags: saved text answers. Staff create them, anyone can post them with /tag show.
const { SlashCommandBuilder, PermissionFlagsBits: P, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const tags = id => (store.guild(id).tags ||= {});

const commands = [
  new SlashCommandBuilder().setName('tag').setDescription('Saved answers')
    .addSubcommand(s => s.setName('show').setDescription('Post a tag').addStringOption(o => o.setName('name').setDescription('Tag').setRequired(true).setAutocomplete(true))
      .addUserOption(o => o.setName('for').setDescription('Mention someone with it')))
    .addSubcommand(s => s.setName('create').setDescription('Create or edit a tag (staff)')
      .addStringOption(o => o.setName('name').setDescription('Name').setRequired(true).setMaxLength(32))
      .addStringOption(o => o.setName('text').setDescription('Text (use \\n for new lines)').setRequired(true).setMaxLength(2000)))
    .addSubcommand(s => s.setName('delete').setDescription('Delete a tag (staff)').addStringOption(o => o.setName('name').setDescription('Tag').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('list').setDescription('All tags')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const t = tags(i.guildId), sub = i.options.getSubcommand();
  const name = (i.options.getString('name') || '').toLowerCase().trim();
  if (sub === 'list') return i.reply({ flags: E, content: Object.keys(t).length ? Object.keys(t).sort().map(n => `\`${n}\` (${t[n].uses} uses)`).join(' · ') : 'No tags yet. Staff can make one with `/tag` → **Create**.' });
  if (sub === 'show') {
    const tag = t[name];
    if (!tag) return i.reply({ flags: E, content: 'No tag with that name.' });
    tag.uses++; store.save();
    const u = i.options.getUser('for');
    return i.reply({ content: u ? `${u}` : undefined, embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`🏷️ ${name}`).setDescription(tag.text)] });
  }
  if (!i.memberPermissions.has(P.ManageMessages)) return i.reply({ flags: E, content: 'You need Manage Messages for that.' });
  if (sub === 'delete') { const had = !!t[name]; delete t[name]; store.save(); return i.reply({ flags: E, content: had ? `🗑️ Deleted \`${name}\`.` : 'No tag with that name.' }); }
  const max = require('../plus').limit(i.guild, 200, 500);
  if (Object.keys(t).length >= max && !t[name]) return i.reply({ flags: E, content: `Max ${max} tags.${max === 200 ? ' ⭐ Plus servers get 500.' : ''}` });
  t[name] = { text: i.options.getString('text').replace(/\\n/g, '\n'), uses: t[name]?.uses || 0, by: i.user.id };
  store.save();
  return i.reply({ flags: E, content: `✅ Tag \`${name}\` saved. Use it with \`/tag\` → **Show**.` });
}

async function autocomplete(i) {
  const q = i.options.getFocused().toLowerCase();
  return i.respond(Object.keys(tags(i.guildId)).filter(n => n.includes(q)).slice(0, 25).map(n => ({ name: n, value: n })));
}

module.exports = {
  key: 'tags',
  system: { name: 'Tags', emoji: '🏷️', price: 2, desc: 'Saved answers for common questions. Staff create tags, anyone posts them with /tag.', commands: ['tag'], buttons: [] },
  commands, handleCommand, autocomplete,
};
