const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ChannelType,
  PermissionFlagsBits, AttachmentBuilder,
} = require('discord.js');
const store = require('./storage');

const COLOR = 0x5865f2;

function panelMessage(title, text) {
  return {
    embeds: [new EmbedBuilder()
      .setColor(COLOR)
      .setTitle(title || '🎫 פתיחת טיקט')
      .setDescription(text || 'צריכים עזרה? לחצו על הכפתור למטה וייפתח לכם ערוץ פרטי עם הצוות.')],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ticket:open').setLabel('פתח טיקט').setEmoji('🎫').setStyle(ButtonStyle.Primary),
    )],
  };
}

// Save config and post the panel. Used by /ticket-setup and by /build-server.
async function setup(guild, { channel, staffRole, category, logChannel, title, text }) {
  const g = store.guild(guild.id);
  g.tickets.config = {
    staffRoleId: staffRole.id,
    categoryId: category?.id || null,
    logChannelId: logChannel?.id || null,
  };
  store.save();
  await channel.send(panelMessage(title, text));
}

async function handleSetup(interaction) {
  const o = interaction.options;
  await setup(interaction.guild, {
    channel: o.getChannel('channel'),
    staffRole: o.getRole('staff_role'),
    category: o.getChannel('category'),
    logChannel: o.getChannel('log_channel'),
    title: o.getString('title'),
    text: o.getString('message'),
  });
  await interaction.reply({ content: '✅ מערכת הטיקטים הוגדרה והפאנל נשלח.', ephemeral: true });
}

async function openTicket(interaction) {
  const g = store.guild(interaction.guild.id);
  const cfg = g.tickets.config;
  if (!cfg) return interaction.reply({ content: 'מערכת הטיקטים עוד לא הוגדרה. מנהל צריך להריץ /ticket-setup', ephemeral: true });

  // one open ticket per user
  const existingId = Object.keys(g.tickets.open).find(id => g.tickets.open[id].ownerId === interaction.user.id);
  if (existingId && interaction.guild.channels.cache.has(existingId)) {
    return interaction.reply({ content: `כבר יש לך טיקט פתוח: <#${existingId}>`, ephemeral: true });
  }
  if (existingId) delete g.tickets.open[existingId];

  await interaction.deferReply({ ephemeral: true });
  g.tickets.counter += 1;
  const num = String(g.tickets.counter).padStart(4, '0');

  const channel = await interaction.guild.channels.create({
    name: `ticket-${num}`,
    type: ChannelType.GuildText,
    parent: cfg.categoryId || undefined,
    topic: `טיקט של ${interaction.user.tag} (${interaction.user.id})`,
    permissionOverwrites: [
      { id: interaction.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
      { id: cfg.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ManageMessages] },
      { id: interaction.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] },
    ],
  });

  g.tickets.open[channel.id] = { ownerId: interaction.user.id, number: num, claimedBy: null, openedAt: Date.now() };
  store.save();

  await channel.send({
    content: `${interaction.user} <@&${cfg.staffRoleId}>`,
    embeds: [new EmbedBuilder().setColor(COLOR).setTitle(`טיקט #${num}`)
      .setDescription('תודה שפתחת טיקט! תאר/י את הבעיה וצוות יענה בהקדם.')],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ticket:claim').setLabel('קח טיקט').setEmoji('🙋').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('ticket:close').setLabel('סגור טיקט').setEmoji('🔒').setStyle(ButtonStyle.Danger),
    )],
  });
  await interaction.editReply(`✅ הטיקט שלך נפתח: ${channel}`);
}

function isStaff(member, cfg) {
  return member.roles.cache.has(cfg.staffRoleId) || member.permissions.has(PermissionFlagsBits.ManageGuild);
}

async function claim(interaction) {
  const g = store.guild(interaction.guild.id);
  const t = g.tickets.open[interaction.channel.id];
  if (!t || !g.tickets.config) return interaction.reply({ content: 'זה לא ערוץ טיקט.', ephemeral: true });
  if (!isStaff(interaction.member, g.tickets.config)) return interaction.reply({ content: 'רק הצוות יכול לקחת טיקט.', ephemeral: true });
  if (t.claimedBy) return interaction.reply({ content: `הטיקט כבר נלקח על ידי <@${t.claimedBy}>.`, ephemeral: true });
  t.claimedBy = interaction.user.id;
  store.save();
  await interaction.reply(`🙋 ${interaction.user} לקח/ה את הטיקט.`);
}

async function askClose(interaction) {
  const g = store.guild(interaction.guild.id);
  if (!g.tickets.open[interaction.channel.id]) return interaction.reply({ content: 'זה לא ערוץ טיקט.', ephemeral: true });
  await interaction.reply({
    content: 'לסגור את הטיקט? הערוץ יימחק.',
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ticket:confirmclose').setLabel('כן, לסגור').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId('ticket:cancelclose').setLabel('ביטול').setStyle(ButtonStyle.Secondary),
    )],
  });
}

async function buildTranscript(channel) {
  let all = [];
  let before;
  for (let i = 0; i < 10; i++) { // up to 1000 messages
    const batch = await channel.messages.fetch({ limit: 100, before });
    if (!batch.size) break;
    all = all.concat([...batch.values()]);
    before = batch.last().id;
  }
  all.reverse();
  return all.map(m => {
    const time = new Date(m.createdTimestamp).toISOString().replace('T', ' ').slice(0, 19);
    const files = m.attachments.size ? ' ' + [...m.attachments.values()].map(a => a.url).join(' ') : '';
    const embeds = m.embeds.length ? ' [embed: ' + m.embeds.map(e => e.title || e.description || '').join(' | ') + ']' : '';
    return `[${time}] ${m.author.tag}: ${m.content}${embeds}${files}`;
  }).join('\n');
}

async function closeTicket(interaction) {
  const g = store.guild(interaction.guild.id);
  const t = g.tickets.open[interaction.channel.id];
  if (!t) return interaction.reply({ content: 'זה לא ערוץ טיקט.', ephemeral: true });
  await interaction.reply('🔒 הטיקט ייסגר בעוד 5 שניות...');

  const cfg = g.tickets.config || {};
  if (cfg.logChannelId) {
    try {
      const log = await interaction.guild.channels.fetch(cfg.logChannelId);
      const text = await buildTranscript(interaction.channel);
      await log.send({
        embeds: [new EmbedBuilder().setColor(0xed4245).setTitle(`טיקט #${t.number} נסגר`)
          .addFields(
            { name: 'נפתח על ידי', value: `<@${t.ownerId}>`, inline: true },
            { name: 'נסגר על ידי', value: `${interaction.user}`, inline: true },
            { name: 'נלקח על ידי', value: t.claimedBy ? `<@${t.claimedBy}>` : 'אף אחד', inline: true },
          ).setTimestamp()],
        files: [new AttachmentBuilder(Buffer.from(text, 'utf8'), { name: `ticket-${t.number}.txt` })],
      });
    } catch (e) { console.error('Transcript failed:', e); }
  }

  delete g.tickets.open[interaction.channel.id];
  store.save();
  setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
}

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  const g = store.guild(interaction.guild.id);
  const t = g.tickets.open[interaction.channel.id];
  if (!t) return interaction.reply({ content: 'אפשר להשתמש בפקודה הזו רק בתוך טיקט.', ephemeral: true });
  if (sub === 'close') return askClose(interaction);
  if (!g.tickets.config || !isStaff(interaction.member, g.tickets.config)) return interaction.reply({ content: 'רק הצוות יכול לעשות את זה.', ephemeral: true });
  const user = interaction.options.getUser('user');
  if (sub === 'add') {
    await interaction.channel.permissionOverwrites.edit(user.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
    return interaction.reply(`➕ ${user} נוסף/ה לטיקט.`);
  }
  if (sub === 'remove') {
    await interaction.channel.permissionOverwrites.delete(user.id);
    return interaction.reply(`➖ ${user} הוסר/ה מהטיקט.`);
  }
}

async function handleButton(interaction) {
  const action = interaction.customId.split(':')[1];
  if (action === 'open') return openTicket(interaction);
  if (action === 'claim') return claim(interaction);
  if (action === 'close') return askClose(interaction);
  if (action === 'confirmclose') return closeTicket(interaction);
  if (action === 'cancelclose') return interaction.update({ content: 'הסגירה בוטלה.', components: [] });
}

module.exports = { handleSetup, handleCommand, handleButton, setup };
