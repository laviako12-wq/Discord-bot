// Economy: coins, daily, work, pay, leaderboard, item store with roles. Admins can give/take/set.
const { SlashCommandBuilder, PermissionFlagsBits: P, EmbedBuilder, MessageFlags } = require('discord.js');
const store = require('./storage');

const E = MessageFlags.Ephemeral;
const COIN = '🪙';

const commands = [
  new SlashCommandBuilder().setName('balance').setDescription('Show your coins')
    .addUserOption(o => o.setName('user').setDescription('Another user')),
  new SlashCommandBuilder().setName('daily').setDescription('Claim your daily coins'),
  new SlashCommandBuilder().setName('work').setDescription('Work for coins (every hour)'),
  new SlashCommandBuilder().setName('pay').setDescription('Give coins to someone')
    .addUserOption(o => o.setName('user').setDescription('Who').setRequired(true))
    .addIntegerOption(o => o.setName('amount').setDescription('How much').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('richest').setDescription('Top 10 richest members'),
  new SlashCommandBuilder().setName('eco').setDescription('Item store and economy admin')
    .addSubcommand(s => s.setName('store').setDescription('See the items you can buy'))
    .addSubcommand(s => s.setName('buy').setDescription('Buy an item')
      .addStringOption(o => o.setName('item').setDescription('Item name').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('give').setDescription('(Admin) Give coins')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
      .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1)))
    .addSubcommand(s => s.setName('take').setDescription('(Admin) Take coins')
      .addUserOption(o => o.setName('user').setDescription('User').setRequired(true))
      .addIntegerOption(o => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1)))
    .addSubcommand(s => s.setName('item-add').setDescription('(Admin) Add an item to the store')
      .addStringOption(o => o.setName('name').setDescription('Item name').setRequired(true).setMaxLength(50))
      .addIntegerOption(o => o.setName('price').setDescription('Price in coins').setRequired(true).setMinValue(1))
      .addRoleOption(o => o.setName('role').setDescription('Role the buyer gets (optional)'))
      .addStringOption(o => o.setName('description').setDescription('Description').setMaxLength(200)))
    .addSubcommand(s => s.setName('item-remove').setDescription('(Admin) Remove an item')
      .addStringOption(o => o.setName('item').setDescription('Item name').setRequired(true).setAutocomplete(true))),
].map(c => c.toJSON());

function eco(guildId) {
  const g = store.guild(guildId);
  if (!g.economy) g.economy = { users: {}, items: {} };
  return g.economy;
}
function user(guildId, userId) {
  const e = eco(guildId);
  if (!e.users[userId]) e.users[userId] = { coins: 0, lastDaily: 0, lastWork: 0, inventory: [] };
  return e.users[userId];
}
function addCoins(guildId, userId, n) {
  const u = user(guildId, userId);
  u.coins = Math.max(0, u.coins + n);
  store.save();
  return u.coins;
}
const fmt = n => `${COIN} **${n.toLocaleString('en-US')}**`;
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const JOBS = ['delivered pizzas', 'fixed a bug', 'walked dogs', 'streamed for 3 hours', 'built a Minecraft house', 'moderated a server', 'sold lemonade', 'edited a video'];

async function handleCommand(interaction) {
  const gid = interaction.guildId;
  const name = interaction.commandName;

  if (name === 'balance') {
    const target = interaction.options.getUser('user') || interaction.user;
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xf1c40f).setAuthor({ name: target.tag, iconURL: target.displayAvatarURL() })
      .setDescription(`Balance: ${fmt(user(gid, target.id).coins)}`)] });
  }
  if (name === 'daily') {
    const u = user(gid, interaction.user.id);
    const left = u.lastDaily + 864e5 - Date.now();
    if (left > 0) return interaction.reply({ flags: E, content: `⏳ Come back <t:${Math.floor((Date.now() + left) / 1000)}:R>.` });
    const n = rand(150, 300);
    u.lastDaily = Date.now();
    addCoins(gid, interaction.user.id, n);
    return interaction.reply({ content: `🎁 You claimed ${fmt(n)}! Balance: ${fmt(u.coins)}` });
  }
  if (name === 'work') {
    const u = user(gid, interaction.user.id);
    const left = u.lastWork + 36e5 - Date.now();
    if (left > 0) return interaction.reply({ flags: E, content: `😮‍💨 You are tired. Work again <t:${Math.floor((Date.now() + left) / 1000)}:R>.` });
    const n = rand(40, 140);
    u.lastWork = Date.now();
    addCoins(gid, interaction.user.id, n);
    return interaction.reply({ content: `💼 You ${JOBS[rand(0, JOBS.length - 1)]} and earned ${fmt(n)}!` });
  }
  if (name === 'pay') {
    const to = interaction.options.getUser('user');
    const n = interaction.options.getInteger('amount');
    if (to.bot || to.id === interaction.user.id) return interaction.reply({ flags: E, content: 'Pick another member.' });
    if (user(gid, interaction.user.id).coins < n) return interaction.reply({ flags: E, content: 'You do not have enough coins.' });
    addCoins(gid, interaction.user.id, -n);
    addCoins(gid, to.id, n);
    return interaction.reply({ content: `💸 ${interaction.user} sent ${fmt(n)} to ${to}.` });
  }
  if (name === 'richest') {
    const top = Object.entries(eco(gid).users).sort((a, b) => b[1].coins - a[1].coins).slice(0, 10);
    const medals = ['🥇', '🥈', '🥉'];
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0xf1c40f).setTitle('🏆 Richest Members')
      .setDescription(top.length ? top.map(([id, u], i) => `${medals[i] || `**${i + 1}.**`} <@${id}> · ${fmt(u.coins)}`).join('\n') : 'Nobody has coins yet. Try /daily!')] });
  }

  // /eco
  const sub = interaction.options.getSubcommand();
  const e = eco(gid);
  const admin = interaction.memberPermissions.has(P.ManageGuild);
  if (['give', 'take', 'item-add', 'item-remove'].includes(sub) && !admin) return interaction.reply({ flags: E, content: 'Only admins can do this.' });

  if (sub === 'store') {
    const items = Object.entries(e.items);
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x00b894).setTitle('🛍️ Item Store')
      .setDescription(items.length ? items.map(([n, it]) => `**${n}** · ${fmt(it.price)}${it.roleId ? ` · gives <@&${it.roleId}>` : ''}${it.description ? `\n${it.description}` : ''}`).join('\n\n') : 'The store is empty. Admins add items with `/eco item-add`.')
      .setFooter({ text: 'Buy with /eco buy' })] });
  }
  if (sub === 'buy') {
    const key = interaction.options.getString('item');
    const it = e.items[key];
    if (!it) return interaction.reply({ flags: E, content: 'That item does not exist.' });
    const u = user(gid, interaction.user.id);
    if (u.coins < it.price) return interaction.reply({ flags: E, content: `You need ${fmt(it.price)} but you have ${fmt(u.coins)}.` });
    if (it.roleId && interaction.member.roles.cache.has(it.roleId)) return interaction.reply({ flags: E, content: 'You already have this.' });
    if (it.roleId) {
      try { await interaction.member.roles.add(it.roleId); } catch { return interaction.reply({ flags: E, content: 'I could not give you the role. Ask an admin to move my role higher.' }); }
    }
    addCoins(gid, interaction.user.id, -it.price);
    u.inventory.push(key);
    store.save();
    return interaction.reply({ content: `✅ ${interaction.user} bought **${key}** for ${fmt(it.price)}!` });
  }
  if (sub === 'give' || sub === 'take') {
    const t = interaction.options.getUser('user');
    const n = interaction.options.getInteger('amount') * (sub === 'take' ? -1 : 1);
    return interaction.reply({ flags: E, content: `✅ ${t} now has ${fmt(addCoins(gid, t.id, n))}` });
  }
  if (sub === 'item-add') {
    const n = interaction.options.getString('name');
    e.items[n] = { price: interaction.options.getInteger('price'), roleId: interaction.options.getRole('role')?.id || null, description: interaction.options.getString('description') || null };
    store.save();
    return interaction.reply({ flags: E, content: `✅ Added **${n}** to the store.` });
  }
  if (sub === 'item-remove') {
    delete e.items[interaction.options.getString('item')];
    store.save();
    return interaction.reply({ flags: E, content: '🗑️ Removed.' });
  }
}

async function autocomplete(interaction) {
  const q = interaction.options.getFocused().toLowerCase();
  const names = Object.keys(eco(interaction.guildId).items).filter(n => n.toLowerCase().includes(q)).slice(0, 25);
  return interaction.respond(names.map(n => ({ name: n, value: n })));
}

module.exports = { commands, handleCommand, autocomplete, addCoins, user, fmt };
