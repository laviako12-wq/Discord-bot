// Social: hug, pat, high five, marry and profiles.
const { SlashCommandBuilder, EmbedBuilder, MessageFlags, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const store = require('../storage');

const E = MessageFlags.Ephemeral;
const soc = id => (store.guild(id).social ||= { married: {}, counts: {}, bios: {} });
const ACTIONS = {
  hug: ['🤗', 'hugged'], pat: ['🫳', 'patted'], highfive: ['🙌', 'high fived'], poke: ['👉', 'poked'],
  wave: ['👋', 'waved at'], cookie: ['🍪', 'gave a cookie to'], slap: ['🖐️', 'slapped'], dance: ['💃', 'danced with'],
};

const commands = [
  new SlashCommandBuilder().setName('social').setDescription('Fun social actions')
    .addSubcommand(s => s.setName('action').setDescription('Hug, pat, high five and more')
      .addStringOption(o => o.setName('type').setDescription('Action').setRequired(true).addChoices(...Object.keys(ACTIONS).map(k => ({ name: k, value: k }))))
      .addUserOption(o => o.setName('user').setDescription('Who').setRequired(true)))
    .addSubcommand(s => s.setName('marry').setDescription('Propose to someone').addUserOption(o => o.setName('user').setDescription('Who').setRequired(true)))
    .addSubcommand(s => s.setName('divorce').setDescription('End your marriage'))
    .addSubcommand(s => s.setName('bio').setDescription('Set your profile bio').addStringOption(o => o.setName('text').setDescription('Bio').setRequired(true).setMaxLength(200)))
    .addSubcommand(s => s.setName('profile').setDescription('See a profile').addUserOption(o => o.setName('user').setDescription('Who'))),
].map(c => c.toJSON());

async function handleCommand(i) {
  const s = soc(i.guildId), sub = i.options.getSubcommand(), u = i.options.getUser('user');
  if (sub === 'action') {
    const [emoji, verb] = ACTIONS[i.options.getString('type')];
    const key = `${i.options.getString('type')}`;
    (s.counts[u.id] ||= {})[key] = (s.counts[u.id][key] || 0) + 1; store.save();
    return i.reply({ content: `${emoji} ${i.user} ${verb} ${u}! (${s.counts[u.id][key]} times total)` });
  }
  if (sub === 'marry') {
    if (u.id === i.user.id || u.bot) return i.reply({ flags: E, content: 'Pick someone else 😅' });
    if (s.married[i.user.id] || s.married[u.id]) return i.reply({ flags: E, content: 'One of you is already married.' });
    return i.reply({ content: `💍 ${u}, ${i.user} wants to marry you!`, components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`social:yes:${i.user.id}:${u.id}`).setLabel('Yes!').setEmoji('💖').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`social:no:${i.user.id}:${u.id}`).setLabel('No').setStyle(ButtonStyle.Secondary))] });
  }
  if (sub === 'divorce') {
    const p = s.married[i.user.id];
    if (!p) return i.reply({ flags: E, content: 'You are not married.' });
    delete s.married[i.user.id]; delete s.married[p.with]; store.save();
    return i.reply({ content: `💔 ${i.user} and <@${p.with}> are divorced.`, allowedMentions: { parse: [] } });
  }
  if (sub === 'bio') { s.bios[i.user.id] = i.options.getString('text'); store.save(); return i.reply({ flags: E, content: '✅ Bio saved.' }); }
  const who = u || i.user, m = s.married[who.id], counts = s.counts[who.id] || {};
  return i.reply({ embeds: [new EmbedBuilder().setColor(0xff73fa).setTitle(`👤 ${who.username}`).setThumbnail(who.displayAvatarURL())
    .setDescription(s.bios[who.id] || '*No bio yet. Set one with `/social` → **Bio**.*')
    .addFields({ name: '💍 Married to', value: m ? `<@${m.with}> since <t:${Math.floor(m.since / 1000)}:D>` : 'Nobody', inline: true },
      { name: '🤗 Received', value: Object.entries(counts).map(([k, n]) => `${ACTIONS[k][0]} ${n}`).join(' ') || 'Nothing yet', inline: true })] });
}

async function handleButton(i) {
  const [, ans, from, to] = i.customId.split(':');
  if (i.user.id !== to) return i.reply({ flags: E, content: 'This is not for you.' });
  const s = soc(i.guildId);
  if (ans === 'no') return i.update({ content: `💔 <@${to}> said no to <@${from}>.`, components: [] });
  if (s.married[from] || s.married[to]) return i.update({ content: 'One of you got married in the meantime.', components: [] });
  s.married[from] = { with: to, since: Date.now() }; s.married[to] = { with: from, since: Date.now() }; store.save();
  return i.update({ content: `💒 <@${from}> and <@${to}> are now married! Congratulations! 🎉`, components: [] });
}

module.exports = {
  key: 'social',
  system: { name: 'Social', emoji: '💞', price: 2, desc: 'Hug, pat, high five and more, marriages with proposals, bios and profiles.', commands: ['social'], buttons: ['social'] },
  commands, handleCommand, handleButton,
};
