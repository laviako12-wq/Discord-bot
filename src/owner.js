// Owner panel: activate servers by ID, choose their systems, set prices. Only the bot owner can use it.
const { SlashCommandBuilder, PermissionFlagsBits: P, EmbedBuilder, MessageFlags, OAuth2Scopes } = require('discord.js');
const license = require('./license');
const registry = require('./registry');
const { SYSTEMS, KEYS } = require('./systems');
const panel = require('./panel');

const E = MessageFlags.Ephemeral;
const sysList = 'Systems: `all` or a list like `tickets, games, economy`';

const commands = [
  new SlashCommandBuilder().setName('owner').setDescription('Bot owner panel').setDefaultMemberPermissions(P.Administrator)
    .addSubcommand(s => s.setName('add').setDescription('Activate a server or add systems to it')
      .addStringOption(o => o.setName('systems').setDescription(sysList).setRequired(true))
      .addStringOption(o => o.setName('server_id').setDescription('The server ID (default: this server)'))
      .addIntegerOption(o => o.setName('days').setDescription('Expires after X days (empty = forever)').setMinValue(1))
      .addStringOption(o => o.setName('note').setDescription('Note, for example the buyer name').setMaxLength(200)))
    .addSubcommand(s => s.setName('remove').setDescription('Remove systems from a server, or remove the server completely')
      .addStringOption(o => o.setName('server_id').setDescription('The server ID (default: this server)'))
      .addStringOption(o => o.setName('systems').setDescription('Systems to remove (empty = remove the whole license)')))
    .addSubcommand(s => s.setName('info').setDescription('What a server has')
      .addStringOption(o => o.setName('server_id').setDescription('The server ID (default: this server)')))
    .addSubcommand(s => s.setName('list').setDescription('All licensed servers'))
    .addSubcommand(s => s.setName('systems').setDescription('All system keys'))
    .addSubcommand(s => s.setName('price').setDescription('Set the price of a system')
      .addStringOption(o => o.setName('system').setDescription('System key').setRequired(true).setAutocomplete(true))
      .addNumberOption(o => o.setName('price').setDescription('Price').setRequired(true).setMinValue(0)))
    .addSubcommand(s => s.setName('currency').setDescription('Currency symbol for prices')
      .addStringOption(o => o.setName('symbol').setDescription('For example $, ₪, €').setRequired(true).setMaxLength(5)))
    .addSubcommand(s => s.setName('panel').setDescription('Create a private license panel channel with buttons'))
    .addSubcommand(s => s.setName('invite').setDescription('Bot invite link to send to buyers'))
    .addSubcommand(s => s.setName('maintenance').setDescription('Update mode: the bot stops and tells everyone an update is running')
      .addBooleanOption(o => o.setName('on').setDescription('On or off').setRequired(true))
      .addStringOption(o => o.setName('message').setDescription('What people see (optional)').setMaxLength(300)))
    .addSubcommand(s => s.setName('backup').setDescription('Get all bot data as a file in your DMs'))
    .addSubcommand(s => s.setName('restore').setDescription('Load bot data back from a backup file')
      .addAttachmentOption(o => o.setName('file').setDescription('The .json backup file').setRequired(true))),
  new SlashCommandBuilder().setName('pricing').setDescription('Show the price list')
    .addBooleanOption(o => o.setName('public').setDescription('Post it in the channel for everyone (default: yes)')),
].map(c => c.toJSON());

const fmt = n => `${license.currency()}${Number(n).toLocaleString('en-US')}`;

// Price list as embeds. Many systems are split over several embeds (Discord: 4096 chars each, 6000 per message).
function priceListEmbeds() {
  const PK = require('./systems').PREMIUM_KEYS;
  if (!PK.length) {
    return [new EmbedBuilder().setColor(0x2ecc71).setTitle('🆓 Everything is free')
      .setDescription(`All ${require('./systems').FREE.length} systems are free for every server: tickets, giveaways, moderation, ER:LC, economy, levels, games and more.\nAdd the bot and manage it from the dashboard.`)];
  }
  const total = PK.reduce((a, k) => a + license.price(k), 0);
  const short = PK.length > 25;
  const lines = PK.map(k => `${SYSTEMS[k].emoji} **${SYSTEMS[k].name}** · ${fmt(license.price(k))}${short ? `\n${SYSTEMS[k].desc.length > 70 ? `${SYSTEMS[k].desc.slice(0, 67)}...` : SYSTEMS[k].desc}` : `\n${SYSTEMS[k].desc}`}`);
  const bundle = `📦 **All ${PK.length} Premium systems bundle:** ~~${fmt(total)}~~ **${fmt(license.price('bundle') || Math.round(total * 0.6))}**`;
  const chunks = [];
  let cur = `🆓 **${KEYS.length - PK.length} systems are free** for every server (tickets, giveaways, moderation, ER:LC, economy, levels, games and more).\n💎 **Premium:** buy only the systems you need. Every system includes setup help and updates.\n`;
  for (const l of lines) {
    if (cur.length + l.length + 2 > 2700) { chunks.push(cur); cur = ''; }
    cur += `\n${l}\n`;
  }
  chunks.push(PK.length > 1 ? `${cur}\n${bundle}` : cur);
  return chunks.map((text, n) => {
    const e = new EmbedBuilder().setColor(0xf1c40f).setDescription(text.trim());
    if (n === 0) e.setTitle('💎 Premium Price List');
    if (n === chunks.length - 1) e.setFooter({ text: 'To buy, open an order in the shop channel or open a ticket.' });
    return e;
  });
}
const priceListEmbed = () => priceListEmbeds()[0];

function describe(guildId, l, client) {
  const g = client.guilds.cache.get(guildId);
  const exp = l.expiresAt ? `expires <t:${Math.floor(l.expiresAt / 1000)}:R>` : 'no expiry';
  return `**${g ? g.name : 'Bot not in server yet'}** \`${guildId}\` · ${exp}${l.note ? ` · ${l.note}` : ''}\n${l.systems.map(s => SYSTEMS[s]?.emoji || s).join(' ')} (${l.systems.length})`;
}

async function handleCommand(interaction) {
  if (interaction.commandName === 'pricing') {
    const pub = interaction.options.getBoolean('public') ?? true;
    if (pub && !interaction.memberPermissions.has(P.ManageMessages)) return interaction.reply({ flags: E, embeds: priceListEmbeds() });
    return interaction.reply({ embeds: priceListEmbeds(), flags: pub ? undefined : E });
  }

  if (!license.isOwner(interaction.user.id)) return interaction.reply({ flags: E, content: 'Only the bot owner can use this.' });
  const o = interaction.options;
  const sub = o.getSubcommand();
  const client = interaction.client;
  if (sub === 'maintenance') {
    const m = require('./maintenance');
    const on = o.getBoolean('on');
    m.set(on, o.getString('message'), client);
    if (!on && process.env.MAINTENANCE === '1') return interaction.reply({ flags: E, content: '⚠️ Turned off here, but MAINTENANCE=1 is set on the host (Railway), so update mode stays on until that variable is removed.' });
    return interaction.reply({ flags: E, content: on ? `🛠️ **Update mode is ON.** Everyone (except you) sees: "${m.state().message}". The bot ignores messages until you turn it off with \`/owner\` → maintenance on:false.` : '✅ **Update mode is OFF.** The bot works normally again.' });
  }
  if (sub === 'backup') {
    await interaction.deferReply({ flags: E });
    try { await require('./backup').sendTo(interaction.user, '📦 Backup you asked for.'); } catch (e) { return interaction.editReply(`❌ ${e.message.includes('DM') || e.code === 50007 ? 'I can\'t DM you. Turn on DMs from server members.' : e.message}`); }
    return interaction.editReply('💾 Sent the backup to your DMs.');
  }
  if (sub === 'restore') {
    await interaction.deferReply({ flags: E });
    try {
      const s = await require('./backup').restore(o.getAttachment('file'), interaction.user);
      for (const g of client.guilds.cache.values()) await registry.syncGuild(g);
      return interaction.editReply(`♻️ Restored: ${s}. Your old data was sent to your DMs first. Press Ctrl+R in Discord.`);
    } catch (e) { return interaction.editReply(`❌ ${e.message}`); }
  }
  const id = ['add', 'remove', 'info'].includes(sub) ? (o.getString('server_id') || interaction.guildId).trim() : '';
  if (id && !/^\d{15,22}$/.test(id)) return interaction.reply({ flags: E, content: '❌ That is not a valid server ID. Right click the server → Copy Server ID (turn on Developer Mode in Discord settings).' });

  if (sub === 'panel') return panel.create(interaction);
  if (sub === 'add') {
    const { systems, bad } = license.parseSystems(o.getString('systems'));
    if (!systems.length) return interaction.reply({ flags: E, content: `❌ No valid systems. Use \`/owner systems\` to see the keys.${bad.length ? ` Unknown: ${bad.join(', ')}` : ''}` });
    const l = license.add(id, systems, { days: o.getInteger('days'), note: o.getString('note'), by: interaction.user.id });
    const n = await registry.syncGuildById(client, id);
    await panel.refresh(client);
    return interaction.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle('✅ License updated')
      .setDescription(describe(id, l, client) + (bad.length ? `\n⚠️ Unknown keys ignored: ${bad.join(', ')}` : '')
        + (n === null ? '\n\nThe bot is not in that server yet. Send them `/owner invite` and it activates as soon as it joins.' : `\n\n${n} commands are now live in that server.`))] });
  }
  if (sub === 'remove') {
    const text = o.getString('systems');
    let result;
    if (!text) result = license.revoke(id) ? null : 'none';
    else result = license.removeSystems(id, license.parseSystems(text).systems);
    if (result === 'none') return interaction.reply({ flags: E, content: 'That server has no license.' });
    await registry.syncGuildById(client, id);
    await panel.refresh(client);
    return interaction.reply({ flags: E, content: result ? `✅ Updated.\n${describe(id, result, client)}` : `🗑️ License removed. The bot no longer works in \`${id}\`.` });
  }
  if (sub === 'info') {
    const l = license.get(id);
    if (!l) return interaction.reply({ flags: E, content: `\`${id}\` has no active license.` });
    return interaction.reply({ flags: E, content: describe(id, l, client) + '\n' + l.systems.map(s => `• ${SYSTEMS[s]?.name || s}`).join('\n') });
  }
  if (sub === 'list') {
    const all = Object.entries(license.licenses()).filter(([gid]) => license.get(gid));
    if (!all.length) return interaction.reply({ flags: E, content: 'No licensed servers yet. Add one with `/owner add`.' });
    return interaction.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle(`📋 Licensed servers (${all.length})`)
      .setDescription(all.slice(0, 25).map(([gid, l]) => describe(gid, l, client)).join('\n\n'))] });
  }
  if (sub === 'systems') {
    return interaction.reply({ flags: E, embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('🧩 Systems')
      .setDescription(KEYS.map(k => `${SYSTEMS[k].emoji} \`${k}\` · ${SYSTEMS[k].name} · ${fmt(license.price(k))}`).join('\n') + `\n\n📦 \`bundle\` · All systems · ${fmt(license.price('bundle') || 0)}`)] });
  }
  if (sub === 'price') {
    const key = o.getString('system');
    if (!SYSTEMS[key] && key !== 'bundle') return interaction.reply({ flags: E, content: 'Unknown system key.' });
    license.setPrice(key, o.getNumber('price'));
    return interaction.reply({ flags: E, content: `✅ ${key === 'bundle' ? 'Bundle' : SYSTEMS[key].name} now costs ${fmt(o.getNumber('price'))}` });
  }
  if (sub === 'currency') {
    license.setCurrency(o.getString('symbol'));
    return interaction.reply({ flags: E, content: `✅ Prices now show as ${fmt(10)}` });
  }
  if (sub === 'invite') {
    const url = client.generateInvite({ scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands], permissions: [P.Administrator] });
    return interaction.reply({ flags: E, content: `Invite link:\n${url}` });
  }
}

async function autocomplete(interaction) {
  const q = interaction.options.getFocused().toLowerCase();
  const opts = [...KEYS, 'bundle'].filter(k => k.includes(q)).slice(0, 25);
  return interaction.respond(opts.map(k => ({ name: k === 'bundle' ? 'All systems bundle' : SYSTEMS[k].name, value: k })));
}

module.exports = { commands, handleCommand, autocomplete, priceListEmbed, priceListEmbeds };
