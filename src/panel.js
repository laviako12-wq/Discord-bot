// License panel: a private channel with buttons where the bot owner adds servers and picks their systems.
const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle,
  StringSelectMenuBuilder, ChannelType, PermissionFlagsBits: P, MessageFlags, OAuth2Scopes,
} = require('discord.js');
const license = require('./license');
const registry = require('./registry');
const store = require('./storage');
const { SYSTEMS, KEYS } = require('./systems');

const E = MessageFlags.Ephemeral;
const pending = new Map(); // userId -> { id, days, note } between the modal and the systems menu

function panelData() {
  return (store.db.licensePanel ||= {});
}

function serverName(client, id) {
  return client.guilds.cache.get(id)?.name || 'Bot not in server yet';
}

function line(client, id, l) {
  const exp = l.expiresAt ? `expires <t:${Math.floor(l.expiresAt / 1000)}:R>` : 'no expiry';
  return `**${serverName(client, id)}** \`${id}\` · ${exp}${l.note ? ` · ${l.note}` : ''}\n${l.systems.map(s => SYSTEMS[s]?.emoji || s).join(' ')} (${l.systems.length}/${KEYS.length})`;
}

function active() {
  return Object.entries(license.licenses()).filter(([gid]) => license.get(gid));
}

function panelMessage(client) {
  const all = active();
  const embed = new EmbedBuilder().setColor(0x5865f2).setTitle('🔐 License Panel')
    .setDescription('Add servers and choose which systems they get. Only the bot owner can use these buttons.\n\u200b')
    .addFields({
      name: `📋 Licensed servers (${all.length})`,
      value: all.length ? all.slice(0, 15).map(([gid, l]) => line(client, gid, l)).join('\n\n').slice(0, 1024) : 'None yet. Press **Add server**.',
    })
    .setFooter({ text: 'Tip: right click a server → Copy Server ID (turn on Developer Mode in Discord settings).' })
    .setTimestamp();
  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('lic:add').setLabel('Add server').setEmoji('➕').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('lic:edit').setLabel('Edit systems').setEmoji('🧩').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('lic:remove').setLabel('Remove server').setEmoji('🗑️').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('lic:invite').setLabel('Invite link').setEmoji('🔗').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('lic:refresh').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
  );
  const rows = [buttons];
  if (all.length) {
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('lic:pick')
      .setPlaceholder('Quick edit a licensed server…')
      .addOptions(all.slice(0, 25).map(([gid, l]) => ({
        label: serverName(client, gid).slice(0, 100), value: gid,
        description: `${gid} · ${l.systems.length} systems`.slice(0, 100),
      })))));
  }
  return { embeds: [embed], components: rows };
}

// Update the panel message after any change.
async function refresh(client) {
  const d = panelData();
  if (!d.channelId || !d.messageId) return;
  const ch = await client.channels.fetch(d.channelId).catch(() => null);
  const msg = ch && await ch.messages.fetch(d.messageId).catch(() => null);
  if (msg) await msg.edit(panelMessage(client)).catch(() => {});
}

// /owner panel: create (or reuse) a private channel and post the panel there.
async function create(interaction) {
  const guild = interaction.guild;
  await interaction.deferReply({ flags: E });
  const d = panelData();
  let ch = d.channelId && guild.channels.cache.get(d.channelId);
  if (!ch) {
    ch = await guild.channels.create({
      name: '🔐・license-panel', type: ChannelType.GuildText, topic: 'Bot owner only: add servers and choose their systems',
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
        { id: interaction.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
        { id: interaction.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ReadMessageHistory] },
      ],
    });
  }
  const old = d.messageId && await ch.messages.fetch(d.messageId).catch(() => null);
  if (old) await old.delete().catch(() => {});
  const msg = await ch.send(panelMessage(interaction.client));
  d.channelId = ch.id; d.messageId = msg.id; store.save();
  return interaction.editReply({ content: `✅ License panel is ready in ${ch}. Only you can see that channel.` });
}

function idModal(customId, title, withExtra) {
  const m = new ModalBuilder().setCustomId(customId).setTitle(title);
  m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('id').setLabel('Server ID')
    .setPlaceholder('For example 1584593682374459504').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(15).setMaxLength(22)));
  if (withExtra) {
    m.addComponents(
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('days').setLabel('Days until it expires (empty = forever)')
        .setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(5)),
      new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('note').setLabel('Note (for example the buyer name)')
        .setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(200)),
    );
  }
  return m;
}

function systemsMenu(client, id) {
  const cur = license.get(id)?.systems || [];
  // Discord allows 25 options per menu, so systems are split over several menus
  const rows = [];
  for (let i = 0; i < KEYS.length && rows.length < 4; i += 25) {
    const part = KEYS.slice(i, i + 25);
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`lic:sys:${id}:${i / 25}`)
      .setPlaceholder(KEYS.length > 25 ? `Systems ${i + 1}-${i + part.length}` : 'Choose the systems for this server')
      .setMinValues(0).setMaxValues(part.length)
      .addOptions(part.map(k => ({ label: SYSTEMS[k].name, value: k, emoji: SYSTEMS[k].emoji, description: SYSTEMS[k].desc.slice(0, 100), default: cur.includes(k) })))));
  }
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`lic:all:${id}`).setLabel(`Give all ${KEYS.length} systems`).setEmoji('📦').setStyle(ButtonStyle.Success)));
  return {
    flags: E,
    content: `🧩 Choose the systems for **${serverName(client, id)}** \`${id}\`.\nThe current ones are already selected. Change a menu, then click outside it to save. Or press **Give all systems**.`,
    components: rows,
  };
}

async function handleButton(interaction) {
  if (!license.isOwner(interaction.user.id)) return interaction.reply({ flags: E, content: 'Only the bot owner can use this panel.' });
  const action = interaction.customId.split(':')[1];
  if (action === 'add') return interaction.showModal(idModal('lic:addm', 'Add server', true));
  if (action === 'edit') return interaction.showModal(idModal('lic:editm', 'Edit server systems', true));
  if (action === 'remove') return interaction.showModal(idModal('lic:removem', 'Remove server', false));
  if (action === 'all') return apply(interaction, interaction.customId.split(':')[2], KEYS);
  if (action === 'refresh') { await interaction.update(panelMessage(interaction.client)); return; }
  if (action === 'invite') {
    const url = interaction.client.generateInvite({ scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands], permissions: [P.Administrator] });
    return interaction.reply({ flags: E, content: `🔗 Send this to the buyer:\n${url}` });
  }
}

async function handleModal(interaction) {
  if (!license.isOwner(interaction.user.id)) return interaction.reply({ flags: E, content: 'Only the bot owner can use this panel.' });
  const id = interaction.fields.getTextInputValue('id').trim();
  if (!/^\d{15,22}$/.test(id)) return interaction.reply({ flags: E, content: '❌ That is not a valid server ID. Right click the server → Copy Server ID.' });
  const kind = interaction.customId.split(':')[1];

  if (kind === 'removem') {
    if (!license.revoke(id)) return interaction.reply({ flags: E, content: `\`${id}\` has no license.` });
    await registry.syncGuildById(interaction.client, id);
    await refresh(interaction.client);
    return interaction.reply({ flags: E, content: `🗑️ License removed from **${serverName(interaction.client, id)}** \`${id}\`. The bot no longer works there.` });
  }

  const daysText = interaction.fields.getTextInputValue('days').trim();
  const days = daysText ? parseInt(daysText, 10) : null;
  if (daysText && !(days > 0)) return interaction.reply({ flags: E, content: '❌ Days must be a number, for example 30.' });
  const note = interaction.fields.getTextInputValue('note').trim() || null;
  pending.set(interaction.user.id, { id, days, note });
  return interaction.reply(systemsMenu(interaction.client, id));
}

async function handleSelect(interaction) {
  if (!license.isOwner(interaction.user.id)) return interaction.reply({ flags: E, content: 'Only the bot owner can use this panel.' });
  const client = interaction.client;
  if (interaction.customId === 'lic:pick') {
    await interaction.reply(systemsMenu(client, interaction.values[0]));
    // Reset the quick-edit menu so the same server can be picked again.
    await interaction.message.edit(panelMessage(client)).catch(() => {});
    return;
  }
  const [, , id, part] = interaction.customId.split(':');
  const inMenu = KEYS.slice(Number(part || 0) * 25, Number(part || 0) * 25 + 25);
  const keep = (license.get(id)?.systems || []).filter(k => !inMenu.includes(k));
  const systems = [...keep, ...interaction.values];
  if (!systems.length) return interaction.reply({ flags: E, content: 'Pick at least one system. To remove the server, use **Remove server**.' });
  return apply(interaction, id, systems, true);
}

async function apply(interaction, id, systems, keepMenu = false) {
  const client = interaction.client;
  const p = pending.get(interaction.user.id);
  const extra = p && p.id === id ? p : {};
  pending.delete(interaction.user.id);
  const l = license.set(id, systems, { days: extra.days, note: extra.note, by: interaction.user.id });
  const n = await registry.syncGuildById(client, id);
  await refresh(client);
  if (keepMenu) { // several menus: keep them open so the other menu can be changed too
    const m = systemsMenu(client, id);
    return interaction.update({ content: `✅ Saved: **${l.systems.length}** systems, ${n === null ? 'the bot is not in that server yet' : `${n} commands live`}.\n\n${m.content}`, components: m.components });
  }
  return interaction.update({
    content: '', components: [],
    embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle('✅ Server updated').setDescription(line(client, id, l)
      + (n === null ? '\n\nThe bot is not in that server yet. Press **Invite link** and send it to them. It works as soon as it joins.'
        : `\n\n${n} commands are now live there. They may need to press Ctrl+R to see them.`))],
  });
}

module.exports = { systemsMenu, create, refresh, handleButton, handleModal, handleSelect };
