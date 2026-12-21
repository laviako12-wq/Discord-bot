const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const store = require('./storage');

const COLOR = 0xf1c40f;

// "1d12h30m", "2h", "45m", "30s"
function parseDuration(str) {
  const re = /(\d+)\s*(d|h|m|s)/gi;
  const mult = { d: 86400000, h: 3600000, m: 60000, s: 1000 };
  let total = 0, match, matched = '';
  while ((match = re.exec(str))) { total += Number(match[1]) * mult[match[2].toLowerCase()]; matched += match[0]; }
  if (!total || matched.replace(/\s/g, '').length !== str.replace(/\s/g, '').length) return null;
  return total;
}

function embed(gw, ended = false, winners = []) {
  const ts = Math.floor(gw.endsAt / 1000);
  const e = new EmbedBuilder()
    .setColor(ended ? 0x95a5a6 : COLOR)
    .setTitle(`🎉 ${gw.prize}`)
    .addFields(
      { name: 'זוכים', value: String(gw.winners), inline: true },
      { name: 'משתתפים', value: String(gw.entries.length), inline: true },
      { name: ended ? 'הסתיימה' : 'מסתיימת', value: `<t:${ts}:R>`, inline: true },
    )
    .setFooter({ text: `מארגן/ת: ${gw.hostTag}` });
  if (gw.requiredRoleId) e.addFields({ name: 'דרישה', value: `רק בעלי הרול <@&${gw.requiredRoleId}>` });
  if (ended) e.setDescription(winners.length ? `🏆 הזוכים: ${winners.map(id => `<@${id}>`).join(', ')}` : 'אין מספיק משתתפים, אין זוכה.');
  else e.setDescription('לחצו על הכפתור כדי להשתתף!');
  return e;
}

function buttons(ended = false) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('giveaway:join').setLabel(ended ? 'ההגרלה הסתיימה' : 'השתתף').setEmoji('🎉')
      .setStyle(ended ? ButtonStyle.Secondary : ButtonStyle.Success).setDisabled(ended),
  )];
}

function pickWinners(entries, count) {
  const pool = [...entries];
  const out = [];
  while (pool.length && out.length < count) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

async function start(interaction) {
  const o = interaction.options;
  const duration = parseDuration(o.getString('duration'));
  if (!duration) return interaction.reply({ content: 'משך לא תקין. דוגמאות: 30m, 2h, 1d, 1d12h', ephemeral: true });
  const channel = o.getChannel('channel') || interaction.channel;
  const gw = {
    guildId: interaction.guild.id,
    channelId: channel.id,
    prize: o.getString('prize'),
    winners: o.getInteger('winners') || 1,
    requiredRoleId: o.getRole('required_role')?.id || null,
    hostTag: interaction.user.tag,
    endsAt: Date.now() + duration,
    entries: [],
    ended: false,
  };
  const msg = await channel.send({ embeds: [embed(gw)], components: buttons() });
  gw.messageId = msg.id;
  store.db.giveaways[msg.id] = gw;
  store.save();
  await interaction.reply({ content: `✅ ההגרלה נפתחה ב-${channel}. מזהה הודעה: \`${msg.id}\``, ephemeral: true });
}

async function finish(client, gw, reroll = false) {
  const winners = pickWinners(gw.entries, gw.winners);
  gw.ended = true;
  gw.lastWinners = winners;
  store.save();
  try {
    const channel = await client.channels.fetch(gw.channelId);
    const msg = await channel.messages.fetch(gw.messageId);
    await msg.edit({ embeds: [embed(gw, true, winners)], components: buttons(true) });
    const text = winners.length
      ? `${reroll ? '🔁 הגרלה חוזרת! ' : ''}🎉 מזל טוב ${winners.map(id => `<@${id}>`).join(', ')}! זכיתם ב-**${gw.prize}**`
      : `ההגרלה על **${gw.prize}** הסתיימה בלי משתתפים.`;
    await msg.reply(text);
  } catch (e) { console.error('Failed to finish giveaway', gw.messageId, e.message); }
}

async function join(interaction) {
  const gw = store.db.giveaways[interaction.message.id];
  if (!gw || gw.ended) return interaction.reply({ content: 'ההגרלה הזו כבר הסתיימה.', ephemeral: true });
  if (gw.requiredRoleId && !interaction.member.roles.cache.has(gw.requiredRoleId)) {
    return interaction.reply({ content: `צריך את הרול <@&${gw.requiredRoleId}> כדי להשתתף.`, ephemeral: true });
  }
  const i = gw.entries.indexOf(interaction.user.id);
  let text;
  if (i === -1) { gw.entries.push(interaction.user.id); text = '✅ נרשמת להגרלה! לחיצה נוספת תבטל את ההשתתפות.'; }
  else { gw.entries.splice(i, 1); text = '❌ ההשתתפות שלך בוטלה.'; }
  store.save();
  await interaction.update({ embeds: [embed(gw)], components: buttons() });
  await interaction.followUp({ content: text, ephemeral: true });
}

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  if (sub === 'start') return start(interaction);
  if (sub === 'list') {
    const active = Object.values(store.db.giveaways).filter(g => g.guildId === interaction.guild.id && !g.ended);
    if (!active.length) return interaction.reply({ content: 'אין הגרלות פעילות.', ephemeral: true });
    return interaction.reply({
      content: active.map(g => `• **${g.prize}** ב-<#${g.channelId}>, מסתיימת <t:${Math.floor(g.endsAt / 1000)}:R>, ${g.entries.length} משתתפים (\`${g.messageId}\`)`).join('\n'),
      ephemeral: true,
    });
  }
  const id = interaction.options.getString('message_id').trim();
  const gw = store.db.giveaways[id];
  if (!gw || gw.guildId !== interaction.guild.id) return interaction.reply({ content: 'לא מצאתי הגרלה עם המזהה הזה.', ephemeral: true });
  if (sub === 'end') {
    if (gw.ended) return interaction.reply({ content: 'ההגרלה כבר הסתיימה. אפשר /giveaway reroll', ephemeral: true });
    await interaction.reply({ content: 'מסיים את ההגרלה...', ephemeral: true });
    gw.endsAt = Date.now();
    return finish(interaction.client, gw);
  }
  if (sub === 'reroll') {
    if (!gw.ended) return interaction.reply({ content: 'ההגרלה עוד פעילה. אפשר /giveaway end', ephemeral: true });
    await interaction.reply({ content: 'מגריל מחדש...', ephemeral: true });
    return finish(interaction.client, gw, true);
  }
}

// Checks every 10 seconds for giveaways that should end. Survives restarts because data is on disk.
function startTimer(client) {
  setInterval(() => {
    const now = Date.now();
    for (const gw of Object.values(store.db.giveaways)) {
      if (!gw.ended && gw.endsAt <= now) finish(client, gw);
    }
  }, 10000);
}

module.exports = { handleCommand, join, startTimer, parseDuration };
