// Store & Orders: product panel with a menu, order form, private order channel, paid/cancel buttons.
// In the bot owner's server, a product can include bot systems: marking it paid activates the buyer's server automatically.
const {
  SlashCommandBuilder, PermissionFlagsBits: P, ChannelType, EmbedBuilder, MessageFlags, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
} = require('discord.js');
const store = require('./storage');
const license = require('./license');
const { SYSTEMS, KEYS } = require('./systems');
const economy = require('./economy');

const E = MessageFlags.Ephemeral;

const commands = [
  new SlashCommandBuilder().setName('shop').setDescription('Manage your store').setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('add').setDescription('Add a product')
      .addStringOption(o => o.setName('name').setDescription('Product name').setRequired(true).setMaxLength(80))
      .addNumberOption(o => o.setName('price').setDescription('Price').setRequired(true).setMinValue(0))
      .addStringOption(o => o.setName('description').setDescription('Description').setMaxLength(300))
      .addStringOption(o => o.setName('emoji').setDescription('Emoji').setMaxLength(10))
      .addStringOption(o => o.setName('systems').setDescription('(Bot owner) Bot systems this product activates, e.g. tickets, games or all'))
      .addIntegerOption(o => o.setName('coin_price').setDescription('Also allow paying with server coins (price in coins)').setMinValue(1))
      .addIntegerOption(o => o.setName('gives_coins').setDescription('Buyer gets this many coins when paid (for coin packs)').setMinValue(1))
      .addStringOption(o => o.setName('currency').setDescription('Currency for this product, e.g. R$ for Robux (default: store currency)').setMaxLength(5)))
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
    .addSubcommand(s => s.setName('bot-products').setDescription('(Bot owner) Create a product for every bot system + a bundle + Robux coin packs'))
    .addSubcommand(s => s.setName('coin-rate').setDescription('How many coins equal 1 unit of money for bot products (default 1000)')
      .addIntegerOption(o => o.setName('coins').setDescription('Coins per 1 $').setRequired(true).setMinValue(1))),
].map(c => c.toJSON());

function shop(guildId) {
  const g = store.guild(guildId);
  if (!g.shop) g.shop = { products: {}, payment: null, ordersChannelId: null, categoryId: null, counter: 0, currency: null };
  return g.shop;
}
const cur = (guild) => shop(guild.id).currency || (license.isOwnerGuild(guild) ? license.currency() : '$');
const money = (guild, n, p) => `${p?.currency || cur(guild)}${Number(n).toLocaleString('en-US')}`;
const coins = n => `🪙 ${Number(n).toLocaleString('en-US')}`;
const priceText = (guild, p) => [p.price > 0 || !p.coinPrice ? money(guild, p.price, p) : null, p.coinPrice ? coins(p.coinPrice) : null].filter(Boolean).join(' or ');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || `p${Date.now()}`;
function orders() { if (!store.db.orders) store.db.orders = {}; return store.db.orders; }

// Coin packs bought with Robux (guess: change with /shop add / remove)
const COIN_PACKS = [
  { id: 'coins-1000', name: '1,000 Coins', price: 100, coins: 1000 },
  { id: 'coins-5500', name: '5,500 Coins', price: 500, coins: 5500 },
  { id: 'coins-12000', name: '12,000 Coins', price: 1000, coins: 12000 },
];

function addBotProducts(guild) {
  const s = shop(guild.id);
  const rate = s.coinRate || 1000;
  const PK = require('./systems').PREMIUM_KEYS; // free systems are not sold
  for (const k of KEYS) if (!PK.includes(k)) delete s.products[k];
  for (const k of PK) {
    const price = license.price(k);
    s.products[k] = { name: SYSTEMS[k].name, price, description: SYSTEMS[k].desc, emoji: SYSTEMS[k].emoji, systems: [k], coinPrice: Math.round(price * rate) };
  }
  const total = PK.reduce((a, k) => a + license.price(k), 0);
  const bundle = license.price('bundle') || Math.round(total * 0.6);
  if (PK.length < 2) delete s.products.bundle;
  else s.products.bundle = { name: 'All Premium Bundle', price: bundle, description: `All ${PK.length} Premium systems, one price.`, emoji: '📦', systems: [...PK], coinPrice: Math.round(bundle * rate) };
  for (const c of COIN_PACKS) {
    s.products[c.id] = { name: c.name, price: c.price, currency: 'R$ ', description: `Pay ${c.price} Robux and get ${c.coins.toLocaleString('en-US')} coins to spend in the store.`, emoji: '💎', systems: null, coins: c.coins };
  }
  if (!s.payment) s.payment = '**Robux:** buy the game pass the staff sends you here, then send a screenshot.\n**Money:** the staff will send you payment details.\n**Coins:** press "Pay with coins" below.';
  store.save();
}

function panelMessage(guild) {
  const products = Object.entries(shop(guild.id).products).slice(0, 125);
  const long = products.length <= 10; // many products: one short line each so everything fits
  const embed = new EmbedBuilder().setColor(0x00b894).setTitle(`🛒 ${guild.name} Store`)
    .setDescription(products.length
      ? products.map(([, p]) => `${p.emoji || '📦'} **${p.name}** · ${priceText(guild, p)}${long && p.description ? `\n${p.description}` : ''}`).join(long ? '\n\n' : '\n').slice(0, 4000)
      : 'No products yet.')
    .setFooter({ text: 'Pick a product from the menu to order. A private order channel will open. Earn coins with /earn' });
  if (!products.length) return { embeds: [embed] };
  const rows = [];
  for (let i = 0; i < products.length; i += 25) {
    const part = products.slice(i, i + 25);
    const menu = new StringSelectMenuBuilder().setCustomId(`shop:select:${i / 25}`)
      .setPlaceholder(products.length > 25 ? `🛒 Choose a product (${i + 1}-${i + part.length})` : '🛒 Choose a product to buy')
      .addOptions(part.map(([id, p]) => ({ label: `${p.name} · ${priceText(guild, p)}`.slice(0, 100), value: id, description: (p.description || '').slice(0, 100) || undefined, emoji: p.emoji || '📦' })));
    rows.push(new ActionRowBuilder().addComponents(menu));
  }
  return { embeds: [embed], components: rows };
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
    s.products[id] = { name: o.getString('name'), price: o.getNumber('price'), description: o.getString('description'), emoji: o.getString('emoji'), systems,
      coinPrice: o.getInteger('coin_price') || null, coins: o.getInteger('gives_coins') || null, currency: o.getString('currency') || null };
    store.save();
    return interaction.reply({ flags: E, content: `✅ Added **${o.getString('name')}**. Post the store with \`/shop\` → **Panel**.` });
  }
  if (sub === 'remove') { delete s.products[o.getString('product')]; store.save(); return interaction.reply({ flags: E, content: '🗑️ Removed. Post the panel again to update it.' }); }
  if (sub === 'list') {
    const list = Object.entries(s.products);
    return interaction.reply({ flags: E, content: list.length ? list.map(([id, p]) => `• ${p.emoji || '📦'} **${p.name}** \`${id}\` · ${priceText(guild, p)}${p.systems ? ` · activates: ${p.systems.join(', ')}` : ''}${p.coins ? ` · gives ${coins(p.coins)}` : ''}`).join('\n').slice(0, 1900) : 'No products yet. Add one with `/shop` → **Add**.' });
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
    return interaction.reply({ flags: E, content: `✅ Created ${require('./systems').PREMIUM_KEYS.length + (require('./systems').PREMIUM_KEYS.length > 1 ? 1 : 0)} bot products (money or coins) and ${COIN_PACKS.length} Robux coin packs. Post them with \`/shop\` → **Panel**.` });
  }
  if (sub === 'coin-rate') { s.coinRate = o.getInteger('coins'); store.save(); return interaction.reply({ flags: E, content: `✅ 1 ${cur(guild)} = ${coins(s.coinRate)}. Run \`/shop\` → **Bot products** again to update the coin prices.` }); }
}

async function autocomplete(interaction) {
  const q = interaction.options.getFocused().toLowerCase();
  const list = Object.entries(shop(interaction.guildId).products).filter(([id, p]) => id.includes(q) || p.name.toLowerCase().includes(q)).slice(0, 25);
  return interaction.respond(list.map(([id, p]) => ({ name: p.name, value: id })));
}

function orderButtons(oid, done = false, coinPrice = null) {
  const row = new ActionRowBuilder();
  if (coinPrice) row.addComponents(new ButtonBuilder().setCustomId(`shop:coins:${oid}`).setLabel(`Pay with coins (${coinPrice.toLocaleString('en-US')})`).setEmoji('🪙').setStyle(ButtonStyle.Primary).setDisabled(done));
  return [row.addComponents(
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

  orders()[oid] = { guildId: guild.id, channelId: ch.id, userId: interaction.user.id, productId: pid, product: p.name, price: p.price, currency: p.currency || null, coinPrice: p.coinPrice || null, coins: p.coins || null, systems: p.systems || null, server, notes, status: 'pending', createdAt: Date.now(), number: num };
  store.save();

  const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle(`🧾 Order #${num}`)
    .addFields(
      { name: 'Product', value: `${p.emoji || '📦'} ${p.name}`, inline: true },
      { name: 'Price', value: priceText(guild, p), inline: true },
      { name: 'Buyer', value: `${interaction.user}`, inline: true },
    );
  if (server) embed.addFields({ name: 'Server ID', value: `\`${server}\``, inline: true });
  if (notes) embed.addFields({ name: 'Notes', value: notes });
  if (p.coins) embed.addFields({ name: 'You get', value: coins(p.coins), inline: true });
  if (p.coinPrice) embed.addFields({ name: '🪙 Pay with coins', value: `Costs ${coins(p.coinPrice)} · you have ${coins(economy.user(guild.id, interaction.user.id).coins)}. Press the button below.` });
  embed.addFields({ name: '💳 How to pay', value: s.payment || 'The staff will send you payment details here.' }).addFields({ name: 'Status', value: '⏳ Waiting for payment' });

  await ch.send({ content: `${interaction.user}${staffRoleId ? ` <@&${staffRoleId}>` : ''}`, embeds: [embed], components: orderButtons(oid, false, p.coinPrice && license.has(guild, 'economy') ? p.coinPrice : null) });
  if (s.ordersChannelId) {
    const oc = guild.channels.cache.get(s.ordersChannelId);
    if (oc) await oc.send({ embeds: [EmbedBuilder.from(embed).setTitle(`🆕 New order #${num}`).setDescription(`Channel: ${ch}`)] }).catch(() => {});
  }
  return interaction.editReply(`✅ Your order was created: ${ch}`);
}

// Gives the buyer what the order includes. byOwner: the bot owner pressed the button.
async function deliver(interaction, o, { auto = false } = {}) {
  let extra = '';
  if (o.coins) {
    const bal = economy.addCoins(o.guildId, o.userId, o.coins);
    extra += `\n💎 ${coins(o.coins)} added. New balance: ${coins(bal)}.`;
  }
  if (o.systems?.length && o.server) {
    if (license.isOwnerGuild(interaction.guild) && (auto || license.isOwner(interaction.user.id))) {
      const buyer = await interaction.client.users.fetch(o.userId).catch(() => null);
      license.add(o.server, o.systems, { note: `Order #${o.number} · ${buyer?.tag || o.userId}`, by: interaction.user.id });
      const registry = require('./registry');
      const n = await registry.syncGuildById(interaction.client, o.server);
      extra += n === null
        ? `\n🔑 Activated for server \`${o.server}\`. Invite the bot there and it works right away:\n${interaction.client.generateInvite({ scopes: ['bot', 'applications.commands'], permissions: [P.Administrator] })}`
        : `\n🔑 Activated! ${n} commands are live in server \`${o.server}\`.`;
    } else {
      return { ok: false, extra: `⚠️ Only the bot owner can activate server \`${o.server}\`. Ask them to press this button or run /owner add.` };
    }
  }
  return { ok: true, extra };
}

async function finishPaid(interaction, o, oid, extra, how) {
  o.status = 'paid';
  o.paidAt = Date.now();
  store.save();
  const customerRole = interaction.guild.roles.cache.find(r => r.name === '🛍️ Customer');
  const member = await interaction.guild.members.fetch(o.userId).catch(() => null);
  if (customerRole && member) await member.roles.add(customerRole).catch(() => {});
  const embed = EmbedBuilder.from(interaction.message.embeds[0]);
  const fields = embed.data.fields.filter(f => f.name !== 'Status');
  embed.setColor(0x2ecc71).setFields(...fields, { name: 'Status', value: `✅ Paid ${how}` });
  const buyer = await interaction.client.users.fetch(o.userId).catch(() => null);
  await buyer?.send(`✅ Your order **${o.product}** in **${interaction.guild.name}** is complete. Thank you!${extra}`).catch(() => {});
  await interaction.update({ embeds: [embed], components: orderButtons(oid, true, o.coinPrice) });
  if (extra) await interaction.followUp(extra.trim()).catch(() => {});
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
  if (o.status !== 'pending') return interaction.reply({ flags: E, content: `This order is already ${o.status}.` });

  if (action === 'coins') {
    if (interaction.user.id !== o.userId) return interaction.reply({ flags: E, content: 'Only the buyer can pay with coins.' });
    if (!o.coinPrice || !license.has(interaction.guild, 'economy')) return interaction.reply({ flags: E, content: 'This order cannot be paid with coins.' });
    const bal = economy.user(o.guildId, o.userId).coins;
    if (bal < o.coinPrice) return interaction.reply({ flags: E, content: `You need ${coins(o.coinPrice)} but you have ${coins(bal)}. Earn more with /earn` });
    economy.addCoins(o.guildId, o.userId, -o.coinPrice);
    const res = await deliver(interaction, o, { auto: true });
    if (!res.ok) { economy.addCoins(o.guildId, o.userId, o.coinPrice); return interaction.reply({ flags: E, content: res.extra }); }
    return finishPaid(interaction, o, oid, res.extra, `with ${coins(o.coinPrice)}`);
  }

  if (!staff) return interaction.reply({ flags: E, content: 'Only staff can do this.' });

  if (action === 'cancel') {
    const buyer = await interaction.client.users.fetch(o.userId).catch(() => null);
    const embed = EmbedBuilder.from(interaction.message.embeds[0]);
    const fields = embed.data.fields.filter(f => f.name !== 'Status');
    o.status = 'cancelled';
    store.save();
    embed.setColor(0xe74c3c).setFields(...fields, { name: 'Status', value: `❌ Cancelled by ${interaction.user}` });
    await buyer?.send(`❌ Your order **#${o.number}** (${o.product}) in **${interaction.guild.name}** was cancelled.`).catch(() => {});
    return interaction.update({ embeds: [embed], components: orderButtons(oid, true, o.coinPrice) });
  }

  if (action === 'paid') {
    const res = await deliver(interaction, o);
    if (!res.ok) return interaction.reply({ flags: E, content: res.extra });
    return finishPaid(interaction, o, oid, res.extra, `· confirmed by ${interaction.user}`);
  }
}

module.exports = { commands, handleCommand, handleButton, handleSelect, handleModal, autocomplete, panelMessage, addBotProducts, shop };
