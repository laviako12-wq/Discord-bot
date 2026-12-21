// Store & Orders: product panel with a menu, order form, private order channel, paid/cancel buttons.
// In the bot owner's server, a product can include bot systems: marking it paid activates the buyer's server automatically.
const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const store = require('./storage');
const license = require('./license');
const { SYSTEMS, KEYS } = require('./systems');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder().setName('shop').setDescription('Manage your store').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('add').setDescription('Add a product')
      .addStringOption(o => o.setName('name').setDescription('Product name').setRequired(true).setMaxLength(80))
      .addNumberOption(o => o.setName('price').setDescription('Price').setRequired(true).setMinValue(0))
      .addStringOption(o => o.setName('description').setDescription('Description').setMaxLength(300))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji').setMaxLength(10))
      .addStringOption(o => o.setName('systems').setDescription('(Bot owner) Bot systems this product activates, e.g. tickets, games or all')))
    .addSubcommand(s => s.setName('remove').setDescription('Remove a product')
      .addStringOption(o => o.setName('product').setDescription('Product').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('list').setDescription('All products'))
    .addSubcommand(s => s.setName('panel').setDescription('Post the store panel with the buy menu')
      .addChannelOption(o => o.setName('channel').setDescription('Channel (default: this one)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(s => s.setName('payment').setDescription('Payment instructions shown in every order')
      .addStringOption(o => o.setName('text').setDescription('e.g. Pay with PayPal to x@y.com and send a screenshot').setRequired(true).setMaxLength(1000)))
    .addSubcommand(s => s.setName('orders-channel').setDescription('Staff channel that gets every new order')
      .addChannelOption(o => o.setName('channel').setDescription('Channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
    .addSubcommand(s => s.setName('currency').setDescription('Currency symbol')
      .addStringOption(o => o.setName('symbol').setDescription('e.g. $, ₪, €').setRequired(true).setMaxLength(5)))
    .addSubcommand(s => s.setName('bot-products').setDescription('(Bot owner) Create a product for every bot system + a bundle')),
].map(c => c.toJSON());

function shop(guildId) {
  const g = store.guild(guildId);
  if (!g.shop) g.shop = { products: {}, payment: null, ordersChannelId: null, categoryId: null, counter: 0, currency: null };
  return g.shop;
}
const cur = (guild) => shop(guild.id).currency || (license.isOwnerGuild(guild) ? license.currency() : '$');
const money = (guild, n) => `${cur(guild)}${Number(n).toLocaleString('en-US')}`;
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || `p${Date.now()}`;
function orders() { if (!store.db.orders) store.db.orders = {}; return store.db.orders; }

function addBotProducts(guild) {
  const s = shop(guild.id);
  for (const k of KEYS) {
    s.products[k] = { name: SYSTEMS[k].name, price: license.price(k), description: SYSTEMS[k].desc, emoji: SYSTEMS[k].emoji, systems: [k] };
  }
  const total = KEYS.reduce((a, k) => a + license.price(k), 0);
  s.products.bundle = { name: 'All Systems Bundle', price: license.price('bundle') || Math.round(total * 0.6), description: 'Every system in the bot, one price.', emoji: '📦', systems: [...KEYS] };
  store.save();
}

function panelMessage(guild) {
  const products = Object.entries(shop(guild.id).products).slice(0, 25);
  const embed = new EmbedBuilder().setColor(0x00b894).setTitle(`🛒 ${guild.name} Store`)
    .setDescription(products.length
      ? products.map(([, p]) => `${p.emoji || '📦'} **${p.name}** · ${money(guild, p.price)}${p.description ? `\n${p.description}` : ''}`).join('\n\n').slice(0, 4000)
      : 'No products yet.')
    .setFooter({ text: 'Pick a product from the menu to order. A private order channel will open.' });
  if (!products.length) return { embeds: [embed] };
  const menu = new StringSelectMenuBuilder().setCustomId('shop:select').setPlaceholder('🛒 Choose a product to buy')
    .addOptions(products.map(([id, p]) => ({ label: `${p.name} · ${money(guild, p.price)}`.slice(0, 100), value: id, description: (p.description || '').slice(0, 100) || undefined, emoji: p.emoji || '📦' })));
  return { embeds: [embed], components: [new ActionRowBuilder().addComponents(menu)] };
}

async function handleCommand(interaction) {
  const sub = interaction.options.getSubcommand();
  const s = shop(interaction.guildId);
  const o = interaction.options;
  const guild = interaction.guild;

  if (sub === 'add') {
    let systems = null;
    if (o.getString('systems')) {
      if (!license.isOwner(interaction.user.id) || !license.isOwnerGuild(guild)) return interaction.reply({ flags: E, content: 'Only the bot owner can sell bot systems.' });
      systems = license.parseSystems(o.getString('systems')).systems;
    }
    const id = slug(o.getString('name'));
    s.products[id] = { name: o.getString('name'), price: o.getNumber('price'), description: o.getString('description'), emoji: o.getString('emoji'), systems };
    store.save();
    return interaction.reply({ flags: E, content: `✅ Added **${o.getString('name')}**. Post the store with \`/shop panel\`.` });
  }
  if (sub === 'remove') { delete s.products[o.getString('product')]; store.save(); return interaction.reply({ flags: E, content: '🗑️ Removed. Post the panel again to update it.' }); }
  if (sub === 'list') {
    const list = Object.entries(s.products);
    return interaction.reply({ flags: E, content: list.length ? list.map(([id, p]) => `• ${p.emoji || '📦'} **${p.name}** \`${id}\` · ${money(guild, p.price)}${p.systems ? ` · activates: ${p.systems.join(', ')}` : ''}`).join('\n').slice(0, 1900) : 'No products yet. Add one with `/shop add`.' });
  }
  if (sub === 'panel') {
    const ch = o.getChannel('channel') || interaction.channel;
    await ch.send(panelMessage(guild));
    return interaction.reply({ flags: E, content: `✅ Store posted in ${ch}` });
  }
  if (sub === 'payment') { s.payment = o.getString('text'); store.save(); return interaction.reply({ flags: E, content: '✅ Payment instructions saved.' }); }
  if (sub === 'orders-channel') { s.ordersChannelId = o.getChannel('channel').id; store.save(); return interaction.reply({ flags: E, content: '✅ Saved.' }); }
  if (sub === 'currency') { s.currency = o.getString('symbol'); store.save(); return interaction.reply({ flags: E, content: `✅ Prices now show as ${money(guild, 10)}` }); }
  if (sub === 'bot-products') {
    if (!license.isOwner(interaction.user.id) || !license.isOwnerGuild(guild)) return interaction.reply({ flags: E, content: 'Only the bot owner can do this in their own server.' });
    addBotProducts(guild);
    return interaction.reply({ flags: E, content: `✅ Created ${KEYS.length + 1} products. Post them with \`/shop panel\`.` });
  }
}

async function autocomplete(interaction) {
  const q = interaction.options.getFocused().toLowerCase();
  const list = Object.entries(shop(interaction.guildId).products).filter(([id, p]) => id.includes(q) || p.name.toLowerCase().includes(q)).slice(0, 25);
  return interaction.respond(list.map(([id, p]) => ({ name: p.name, value: id })));
}

function orderButtons(oid, done = false) {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`shop:paid:${oid}`).setLabel('Mark as paid').setEmoji('✅').setStyle(ButtonStyle.Success).setDisabled(done),
    new ButtonBuilder().setCustomId(`shop:cancel:${oid}`).setLabel('Cancel order').setEmoji('❌').setStyle(ButtonStyle.Danger).setDisabled(done),
    new ButtonBuilder().setCustomId(`shop:close:${oid}`).setLabel('Close channel').setEmoji('🔒').setStyle(ButtonStyle.Secondary),
  )];
}

async function handleSelect(interaction) {
  const pid = interaction.values[0];
  const p = shop(interaction.guildId).products[pid];
  if (!p) return interaction.reply({ flags: E, content: 'That product no longer exists.' });
  const modal = new ModalBuilder().setCustomId(`shop:order:${pid}`).setTitle(`Order: ${p.name}`.slice(0, 45));
  if (p.systems?.length) {
    modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('server').setLabel('Server ID to activate the bot on')
      .setPlaceholder('Right click your server → Copy Server ID').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(15).setMaxLength(22)));
  }
  modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('notes').setLabel('Notes for the seller (optional)')
    .setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(500)));
  return interaction.showModal(modal);
}

async function handleModal(interaction) {
  const pid = interaction.customId.split(':')[2];
  const guild = interaction.guild;
  const s = shop(guild.id);
  const p = s.products[pid];
  if (!p) return interaction.reply({ flags: E, content: 'That product no longer exists.' });
  const server = p.systems?.length ? interaction.fields.getTextInputValue('server').trim() : null;
  if (server && !/^\d{15,22}$/.test(server)) return interaction.reply({ flags: E, content: '❌ That is not a valid server ID. Turn on Developer Mode in Discord settings, then right click your server → Copy Server ID.' });
  const notes = interaction.fields.getTextInputValue('notes') || null;
  await interaction.deferReply({ flags: E });

  s.counter = (s.counter || 0) + 1;
  const num = String(s.counter).padStart(4, '0');
  const oid = `${guild.id.slice(-6)}${num}`;
  const staffRoleId = store.guild(guild.id).tickets?.config?.staffRoleId;

  let category = s.categoryId && guild.channels.cache.get(s.categoryId);
  if (!category) {
    category = await guild.channels.create({ name: '🛒 Orders', type: ChannelType.GuildCategory, permissionOverwrites: [{ id: guild.roles.everyone.id, deny: [P.ViewChannel] }] });
    s.categoryId = category.id;
  }
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
    { id: interaction.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] },
    { id: interaction.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ManageChannels, P.ReadMessageHistory] },
  ];
  if (staffRoleId) overwrites.push({ id: staffRoleId, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] });
  const ch = await guild.channels.create({ name: `order-${num}`, type: ChannelType.GuildText, parent: category.id, permissionOverwrites: overwrites, topic: `Order #${num} · ${interaction.user.tag}` });

  orders()[oid] = { guildId: guild.id, channelId: ch.id, userId: interaction.user.id, productId: pid, product: p.name, price: p.price, systems: p.systems || null, server, notes, status: 'pending', createdAt: Date.now(), number: num };
  store.save();

  const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle(`🧾 Order #${num}`)
    .addFields(
      { name: 'Product', value: `${p.emoji || '📦'} ${p.name}`, inline: true },
      { name: 'Price', value: money(guild, p.price), inline: true },
      { name: 'Buyer', value: `${interaction.user}`, inline: true },
    );
  if (server) embed.addFields({ name: 'Server ID', value: `\`${server}\``, inline: true });
  if (notes) embed.addFields({ name: 'Notes', value: notes });
  embed.addFields({ name: '💳 How to pay', value: s.payment || 'The staff will send you payment details here.' }).addFields({ name: 'Status', value: '⏳ Waiting for payment' });

  await ch.send({ content: `${interaction.user}${staffRoleId ? ` <@&${staffRoleId}>` : ''}`, embeds: [embed], components: orderButtons(oid) });
  if (s.ordersChannelId) {
    const oc = guild.channels.cache.get(s.ordersChannelId);
    if (oc) await oc.send({ embeds: [EmbedBuilder.from(embed).setTitle(`🆕 New order #${num}`).setDescription(`Channel: ${ch}`)] }).catch(() => {});
  }
  return interaction.editReply(`✅ Your order was created: ${ch}`);
}

async function handleButton(interaction) {
  const [, action, oid] = interaction.customId.split(':');
  if (action === 'select') return; // handled as a select menu
  const o = orders()[oid];
  if (!o) return interaction.reply({ flags: E, content: 'Order not found.' });
  const staff = interaction.memberPermissions.has(P.ManageGuild) || (store.guild(interaction.guildId).tickets?.config?.staffRoleId && interaction.member.roles.cache.has(store.guild(interaction.guildId).tickets.config.staffRoleId));

  if (action === 'close') {
    if (!staff && interaction.user.id !== o.userId) return interaction.reply({ flags: E, content: 'Only staff or the buyer can close this.' });
    await interaction.reply('🔒 Closing in 5 seconds...');
    setTimeout(() => interaction.channel.delete().catch(() => {}), 5000);
    return;
  }
  if (!staff) return interaction.reply({ flags: E, content: 'Only staff can do this.' });
  if (o.status !== 'pending') return interaction.reply({ flags: E, content: `This order is already ${o.status}.` });

  const buyer = await interaction.client.users.fetch(o.userId).catch(() => null);
  const embed = EmbedBuilder.from(interaction.message.embeds[0]);
  const fields = embed.data.fields.filter(f => f.name !== 'Status');

  if (action === 'cancel') {
    o.status = 'cancelled';
    store.save();
    embed.setColor(0xe74c3c).setFields(...fields, { name: 'Status', value: `❌ Cancelled by ${interaction.user}` });
    await buyer?.send(`❌ Your order **#${o.number}** (${o.product}) in **${interaction.guild.name}** was cancelled.`).catch(() => {});
    return interaction.update({ embeds: [embed], components: orderButtons(oid, true) });
  }

  if (action === 'paid') {
    o.status = 'paid';
    o.paidAt = Date.now();
    let extra = '';
    if (o.systems?.length && o.server) {
      if (license.isOwnerGuild(interaction.guild) && license.isOwner(interaction.user.id)) {
        license.add(o.server, o.systems, { note: `Order #${o.number} · ${buyer?.tag || o.userId}`, by: interaction.user.id });
        const registry = require('./registry');
        const n = await registry.syncGuildById(interaction.client, o.server);
        extra = n === null
          ? `\n🔑 Activated for server \`${o.server}\`. Invite the bot there and it works right away:\n${interaction.client.generateInvite({ scopes: ['bot', 'applications.commands'], permissions: [P.Administrator] })}`
          : `\n🔑 Activated! ${n} commands are live in server \`${o.server}\`.`;
      } else {
        extra = `\n⚠️ Only the bot owner can activate server \`${o.server}\`. Ask them to press this button or run /owner add.`;
        o.status = 'pending';
      }
    }
    store.save();
    if (o.status !== 'paid') return interaction.reply({ flags: E, content: extra.trim() });
    const customerRole = interaction.guild.roles.cache.find(r => r.name === '🛍️ Customer');
    const member = await interaction.guild.members.fetch(o.userId).catch(() => null);
    if (customerRole && member) await member.roles.add(customerRole).catch(() => {});
    embed.setColor(0x2ecc71).setFields(...fields, { name: 'Status', value: `✅ Paid · confirmed by ${interaction.user}` });
    await buyer?.send(`✅ Your payment for **${o.product}** in **${interaction.guild.name}** was confirmed. Thank you!${extra}`).catch(() => {});
    await interaction.update({ embeds: [embed], components: orderButtons(oid, true) });
    if (extra) await interaction.followUp(extra.trim()).catch(() => {});
  }
}

module.exports = { commands, handleCommand, handleButton, handleSelect, handleModal, autocomplete, panelMessage, addBotProducts, shop };
