// Reaction roles: react with an emoji on a message to get a role, remove the reaction to lose it.
const { SlashCommandBuilder, PermissionFlagsBits: P, MessageFlags } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const map = id => (store.guild(id).reactionRoles ||= {}); // messageId -> { channelId, roles: { emojiKey: roleId } }
const keyOf = e => e.id || e.name;
const parseEmoji = t => { const m = /<a?:\w+:(\d+)>/.exec(t); return m ? m[1] : t.trim(); };

const commands = [
  new SlashCommandBuilder().setName('reactionrole').setDescription('Roles by reacting to a message').setDefaultMemberPermissions(P.ManageRoles)
    .addSubcommand(s => s.setName('add').setDescription('Add an emoji → role to a message (in this channel)')
      .addStringOption(o => o.setName('message_id').setDescription('Message ID').setRequired(true))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji').setRequired(true))
      .addRoleOption(o => o.setName('role').setDescription('Role').setRequired(true)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove an emoji from a message')
      .addStringOption(o => o.setName('message_id').setDescription('Message ID').setRequired(true))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji').setRequired(true)))
    .addSubcommand(s => s.setName('list').setDescription('All reaction roles')),
].map(c => c.toJSON());

async function handleCommand(i) {
  const all = map(i.guildId), sub = i.options.getSubcommand();
  if (sub === 'list') return i.reply({ flags: E, content: Object.entries(all).map(([id, x]) => `https://discord.com/channels/${i.guildId}/${x.channelId}/${id}\n${Object.entries(x.roles).map(([e, r]) => `${/^\d+$/.test(e) ? `<:e:${e}>` : e} → <@&${r}>`).join(' · ')}`).join('\n\n') || 'None yet.' });
  const id = i.options.getString('message_id').trim(), emoji = i.options.getString('emoji');
  const msg = await i.channel.messages.fetch(id).catch(() => null);
  if (!msg) return i.reply({ flags: E, content: '❌ Message not found in this channel.' });
  const k = parseEmoji(emoji);
  if (sub === 'remove') {
    if (all[id]) { delete all[id].roles[k]; if (!Object.keys(all[id].roles).length) delete all[id]; store.save(); }
    await msg.reactions.cache.find(r => keyOf(r.emoji) === k)?.users.remove(i.client.user.id).catch(() => {});
    return i.reply({ flags: E, content: '🗑️ Removed.' });
  }
  const role = i.options.getRole('role');
  if (role.position >= i.guild.members.me.roles.highest.position || role.managed) return i.reply({ flags: E, content: '❌ I can\'t give that role. Move my role higher.' });
  const ok = await msg.react(emoji.trim()).then(() => true).catch(() => false);
  if (!ok) return i.reply({ flags: E, content: '❌ I can\'t use that emoji. Use a normal emoji or one from this server.' });
  (all[id] ||= { channelId: i.channelId, roles: {} }).roles[k] = role.id; store.save();
  return i.reply({ flags: E, content: `✅ Reacting with ${emoji} on that message now gives ${role}.` });
}

async function handle(reaction, user, add) {
  if (reaction.partial) reaction = await reaction.fetch().catch(() => null);
  if (!reaction?.message.guild) return;
  const x = map(reaction.message.guild.id)[reaction.message.id];
  const roleId = x?.roles[keyOf(reaction.emoji)];
  if (!roleId) return;
  const m = await reaction.message.guild.members.fetch(user.id).catch(() => null);
  if (m) await (add ? m.roles.add(roleId) : m.roles.remove(roleId)).catch(() => {});
}

module.exports = {
  key: 'reactionroles',
  system: { name: 'Reaction Roles', emoji: '😀', price: 2, desc: 'React with an emoji on any message to get a role, remove the reaction to lose it. Custom emojis too.', commands: ['reactionrole'], buttons: [] },
  commands, handleCommand, onReactionAdd: (r, u) => handle(r, u, true), onReactionRemove: (r, u) => handle(r, u, false),
};
