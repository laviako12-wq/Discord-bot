const { Client, GatewayIntentBits, Events, EmbedBuilder, Partials, MessageFlags, ActivityType, ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const store = require('./storage');
const menus = require('./menus');
const maintenance = require('./maintenance');
const license = require('./license');
const registry = require('./registry');
const { SYSTEMS, COMMAND_TO_SYSTEM, BUTTON_TO_SYSTEM, CORE_COMMANDS, OWNER_COMMANDS } = require('./systems');
const tickets = require('./tickets');
const giveaways = require('./giveaways');
const builder = require('./builder');
const forms = require('./forms');
const moderation = require('./moderation');
const settings = require('./settings');
const extras = require('./extras');
const owner = require('./owner');
const panel = require('./panel');
const games = require('./games');
const economy = require('./economy');
const levels = require('./levels');
const buttonroles = require('./buttonroles');
const autoresponder = require('./autoresponder');
const reminders = require('./reminders');
const shop = require('./shop');
const plugins = require('./plugins');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('Missing DISCORD_TOKEN environment variable');
  process.exit(1);
}

store.load();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // welcome + auto role: enable "Server Members Intent"
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates, // coins for time in voice
    GatewayIntentBits.MessageContent, // transcripts, automod, levels, auto responder: enable "Message Content Intent"
    GatewayIntentBits.GuildMessageReactions, // starboard
    GatewayIntentBits.GuildInvites, // invite tracker
    GatewayIntentBits.DirectMessages, // modmail
  ],
  partials: [Partials.GuildMember, Partials.Message, Partials.Reaction, Partials.Channel, Partials.User],
});

client.once(Events.ClientReady, async c => {
  await license.loadOwners(c);
  registry.check();
  const BOT_NAME = process.env.BOT_NAME || 'PixelBot';
  const AVATAR_VERSION = 'pixelbot-1';
  if (store.db.avatarVersion !== AVATAR_VERSION) {
    await c.user.setAvatar(require('path').join(__dirname, '..', 'assets', 'avatar.png'))
      .then(() => { store.db.avatarVersion = AVATAR_VERSION; store.save(); console.log('Bot avatar set'); })
      .catch(e => console.error('Could not set bot avatar:', e.message));
  }
  if (c.user.username !== BOT_NAME) await c.user.setUsername(BOT_NAME).then(() => console.log('Bot name set to', BOT_NAME)).catch(e => console.error('Could not set bot name:', e.message));
  // Remove any old global commands so servers only see their own per-server commands
  await c.application.commands.set([]).catch(e => console.error('Could not clear global commands:', e.message));
  for (const guild of c.guilds.cache.values()) {
    const n = await registry.syncGuild(guild);
    console.log(`Server ${guild.name} (${guild.id}): ${license.isOwnerGuild(guild) ? 'owner server, ' : ''}systems: ${license.enabledSystems(guild).join(', ') || 'none'}, ${n} commands`);
  }
  console.log(`Logged in as ${c.user.tag} in ${c.guilds.cache.size} servers`);
  console.log(`Application ID: ${c.user.id} (public, used in the invite link)`);
  const presence = () => maintenance.presence(c); // shows "Updating" while update mode is on
  presence();
  setInterval(presence, 10 * 6e4);
  giveaways.startTimer(c);
  reminders.startTimer(c);
  panel.refresh(c).catch(() => {});
  require('./backup').start(c);
  require('./plus').start(c).catch(e => console.error('Plus error:', e));
  require('./partner').start(c).catch(e => console.error('Partner reward error:', e));
  for (const p of plugins) if (p.start) Promise.resolve(p.start(c, g => license.has(g, p.key))).catch(e => console.error(`${p.key} start error:`, e));
  economy.startVoiceTimer(c, g => license.has(g, 'economy'));
  // Licenses with an expiry: re-sync every 10 minutes so expired servers lose their commands
  setInterval(() => { for (const g of c.guilds.cache.values()) { const l = store.db.licenses?.[g.id]; if (l?.expiresAt && l.expiresAt < Date.now() && !l.expiredSynced) { l.expiredSynced = true; registry.syncGuild(g); } } }, 10 * 6e4);
});

client.on(Events.GuildCreate, guild => { registry.syncGuild(guild); require('./security').log(`➕ Added to **${guild.name}** (\`${guild.id}\`), ${guild.memberCount} members. Now in ${guild.client.guilds.cache.size} servers.`); require('./partner').onGuildCreate(guild).catch(e => console.error('Partner reward error:', e)); });
client.on(Events.GuildCreate, guild => require('./hello').onGuildCreate(guild).catch(e => console.error('Hello message error:', e)));
client.on(Events.GuildDelete, guild => guild.available !== false && require('./security').log(`➖ Removed from **${guild.name}** (\`${guild.id}\`). Now in ${guild.client.guilds.cache.size} servers.`));
client.on(Events.GuildDelete, guild => require('./partner').onGuildDelete(guild).catch(e => console.error('Partner reward error:', e)));
client.on(Events.GuildMemberAdd, m => Promise.resolve(require('./plus').onMemberAdd(m)).catch(() => {}));
client.on(Events.GuildMemberAdd, m => require('./partner').onMemberAdd(m).catch(e => console.error('Partner reward error:', e)));

// ---------- Events (each one only runs when the server has that system) ----------
const safe = fn => (...args) => Promise.resolve(fn(...args)).catch(e => console.error('event error:', e));
const on = (guild, system) => guild && license.has(guild, system);
// Run a plugin event for every plugin this server has. One plugin failing never stops the others.
async function runPlugins(guild, event, ...args) {
  if (!guild || !license.isLicensed(guild)) return;
  for (const p of plugins) {
    if (!p[event] || !license.has(guild, p.key)) continue;
    try { await p[event](...args); } catch (e) { console.error(`${p.key}.${event} error:`, e); }
  }
}

client.on(Events.GuildMemberAdd, safe(async m => {
  if (!license.isLicensed(m.guild)) return;
  let handled = false;
  if (on(m.guild, 'welcome') || on(m.guild, 'automod')) handled = await settings.onMemberAdd(m, { welcome: on(m.guild, 'welcome'), logs: on(m.guild, 'automod') });
  if (!handled && on(m.guild, 'builder')) await builder.onMemberAdd(m);
  await runPlugins(m.guild, 'onMemberAdd', m);
  // Start coins from the setup wizard (only the first time someone joins)
  const start = store.settings(m.guild.id).startCoins;
  if (start && on(m.guild, 'economy') && !store.guild(m.guild.id).economy?.users?.[m.id]) economy.addCoins(m.guild.id, m.id, start);
}));
client.on(Events.GuildMemberRemove, safe(async m => {
  await runPlugins(m.guild, 'onMemberRemove', m);
  if (on(m.guild, 'welcome') || on(m.guild, 'automod')) await settings.onMemberRemove(m, { welcome: on(m.guild, 'welcome'), logs: on(m.guild, 'automod') });
}));
client.on(Events.MessageCreate, safe(async msg => {
  if (maintenance.isOn()) return; // update mode: the bot stays quiet
  if (msg.guild && require('./security').isLocked(msg.guild.id)) return; // locked for misuse
  if (!msg.guild) {
    if (msg.author.bot) return;
    for (const p of plugins) if (p.onDirectMessage) await Promise.resolve(p.onDirectMessage(msg, client)).catch(e => console.error(`${p.key} DM error:`, e));
    return;
  }
  if (msg.author.bot) return runPlugins(msg.guild, 'onBotMessage', msg);
  if (on(msg.guild, 'automod')) { const blocked = await settings.onMessage(msg); if (blocked) return; }
  // Filters from plugins (swear filter, repeat spam) run before XP and coins
  for (const p of plugins) {
    if (!p.onMessageFilter || !on(msg.guild, p.key)) continue;
    const blocked = await Promise.resolve(p.onMessageFilter(msg)).catch(e => { console.error(`${p.key} filter error:`, e); return false; });
    if (blocked) return;
  }
  if (on(msg.guild, 'levels')) await levels.onMessage(msg);
  if (on(msg.guild, 'economy')) await economy.onMessage(msg);
  if (on(msg.guild, 'autoresponder')) await autoresponder.onMessage(msg);
  await runPlugins(msg.guild, 'onMessage', msg);
}));
client.on(Events.GuildMemberUpdate, safe((a, b) => runPlugins(b.guild, 'onMemberUpdate', a, b)));
client.on(Events.MessageReactionAdd, safe(async (r, u) => { if (!u.bot) await runPlugins(r.message.guild, 'onReactionAdd', r, u); }));
client.on(Events.MessageReactionRemove, safe(async (r, u) => { if (!u.bot) await runPlugins(r.message.guild, 'onReactionRemove', r, u); }));
client.on(Events.VoiceStateUpdate, safe((a, b) => runPlugins(b.guild, 'onVoice', a, b)));
client.on(Events.InviteCreate, safe(i => runPlugins(i.guild && client.guilds.cache.get(i.guild.id), 'onInviteCreate', i)));
client.on(Events.InviteDelete, safe(i => runPlugins(i.guild && client.guilds.cache.get(i.guild.id), 'onInviteDelete', i)));
client.on(Events.MessageDelete, safe(async msg => {
  if (on(msg.guild, 'automod')) await settings.onMessageDelete(msg);
  await runPlugins(msg.guild, 'onMessageDelete', msg);
}));
client.on(Events.MessageUpdate, safe((a, b) => on(b.guild, 'automod') && settings.onMessageUpdate(a, b)));

// ---------- Help ----------
function helpEmbed(guild) {
  const enabled = license.enabledSystems(guild);
  const many = enabled.length > 30; // lots of systems: names only, details are in the menu
  const lines = enabled.map(k => `${SYSTEMS[k].emoji} **${SYSTEMS[k].name}**${many ? (SYSTEMS[k].commands.length ? ` \`/${menus.cmdName(k)}\`` : '') : ` · ${SYSTEMS[k].commands.length ? `\`/${menus.cmdName(k)}\`` : 'automatic'}`}`);
  lines.push('⚙️ **Settings** · `/settings` `/help`');
  if (license.isOwnerGuild(guild)) lines.push('👑 **Owner** · `/owner panel` `/owner add` `/owner remove` `/owner list` `/owner info` `/owner systems` `/owner price` `/owner currency` `/owner invite` `/pricing`');
  return new EmbedBuilder().setColor(0x5865f2).setTitle(`🤖 PixelBot Commands · ${enabled.length} systems`)
    .setDescription(`${lines.join(enabled.length > 30 ? ' · ' : '\n')}${(t => (t.length ? `\n\n🙏 **Thanks to:** ${t.join(', ')}` : ''))(require('./plus').thanksList())}`.slice(0, 4096)).setFooter({ text: 'Pick a system in the menu to see what every command does' });
}

function helpMenus(guild) {
  const enabled = license.enabledSystems(guild);
  const rows = [];
  for (let i = 0; i < enabled.length && rows.length < 5; i += 25) {
    const part = enabled.slice(i, i + 25);
    rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`help:sys:${i / 25}`)
      .setPlaceholder(enabled.length > 25 ? `📖 Systems ${i + 1}-${i + part.length}` : '📖 Choose a system')
      .addOptions(part.map(k => ({ label: SYSTEMS[k].name, value: k, emoji: SYSTEMS[k].emoji, description: SYSTEMS[k].desc.slice(0, 100) })))));
  }
  return rows;
}

// Details for one system: every command with its description and subcommands
function systemHelp(key) {
  const s = SYSTEMS[key];
  const all = registry.allCommands();
  const menuHelp = menus.helpLines(key);
  if (menuHelp) return new EmbedBuilder().setColor(0x5865f2).setTitle(`${s.emoji} ${s.name}`).setDescription(`${s.desc}\n\n${menuHelp}`.slice(0, 4096));
  const lines = s.commands.map(n => {
    const c = all.find(x => x.name === n);
    if (!c) return `\`/${n}\``;
    const subs = (c.options || []).filter(o => o.type === 1);
    return subs.length
      ? `**/${n}**\n${subs.map(o => `\u2003\`${o.name}\` · ${o.description}`).join('\n')}`
      : `**/${n}** · ${c.description}`;
  });
  return new EmbedBuilder().setColor(0x5865f2).setTitle(`${s.emoji} ${s.name}`)
    .setDescription(`${s.desc}\n\n${lines.join('\n\n') || 'This system works automatically. Set it up with `/settings`.'}`.slice(0, 4096));
}

// ---------- Interactions ----------
const COMMANDS = {
  'ticket-setup': tickets.handleSetup, ticket: tickets.handleCommand, giveaway: giveaways.handleCommand,
  config: require('./configcmd').handleCommand, setup: builder.handleInteraction, 'update-server': builder.handleInteraction, form: forms.handleCommand, settings: settings.handleCommand,
  owner: owner.handleCommand, pricing: owner.handleCommand, rolepanel: buttonroles.handleCommand,
  autoresponse: autoresponder.handleCommand, remind: reminders.handleCommand, reminders: reminders.handleCommand,
  plus: require('./plus').handleCommand, creator: require('./plus').handleCommand, updates: require('./plus').handleCommand,
  shop: shop.handleCommand, rank: levels.handleCommand, levels: levels.handleCommand, levelrole: levels.handleCommand,
};
for (const n of SYSTEMS.moderation.commands) COMMANDS[n] = moderation.handleCommand;
for (const n of SYSTEMS.utility.commands) COMMANDS[n] = extras.handleCommand;
for (const n of SYSTEMS.games.commands) COMMANDS[n] = games.handleCommand;
for (const n of SYSTEMS.economy.commands) COMMANDS[n] = economy.handleCommand;
menus.init(COMMANDS);
const MODALS = { creator: require('./plus').handleModal };
for (const p of plugins) {
  for (const n of p.system.commands) COMMANDS[n] = p.handleCommand;
  for (const b of p.system.buttons) { if (p.handleModal) MODALS[b] = p.handleModal; }
}

const AUTOCOMPLETE_PLUGINS = {};
for (const p of plugins) if (p.autocomplete) for (const n of p.system.commands) AUTOCOMPLETE_PLUGINS[n] = p.autocomplete;
const AUTOCOMPLETE = { form: forms.autocomplete, owner: owner.autocomplete, eco: economy.autocomplete, autoresponse: autoresponder.autocomplete, shop: shop.autocomplete };

const BUTTONS = {
  ticket: tickets.handleButton, giveaway: giveaways.join, setup: builder.handleInteraction, verify: builder.handleInteraction,
  selfrole: builder.handleInteraction, form: forms.handleButton, vote: extras.handleButton, game: games.handleButton,
  rr: buttonroles.handleButton, shop: shop.handleButton, lic: panel.handleButton, creator: require('./plus').handleButton,
};
for (const p of plugins) if (p.handleButton) for (const b of p.system.buttons) BUTTONS[b] = p.handleButton;

// Is this server allowed to use this command / button? If not, the bot does nothing.
function allowed(interaction) {
  const guild = interaction.guild;
  if (!guild || !license.isLicensed(guild)) return false;
  if (interaction.isChatInputCommand() || interaction.isAutocomplete()) {
    const n = interaction.commandName;
    if (OWNER_COMMANDS.includes(n)) return license.isOwnerGuild(guild);
    if (CORE_COMMANDS.includes(n)) return true;
    return license.has(guild, COMMAND_TO_SYSTEM[n]);
  }
  const prefix = interaction.customId.split(':')[0];
  if (prefix === 'lic') return license.isOwnerGuild(guild);
  if (prefix === 'creator') return true; // review buttons check for the owner themselves
  if (prefix === 'help' || prefix === 'cfg' || prefix === 'menu') return true;
  const sys = BUTTON_TO_SYSTEM[prefix];
  return !!sys && license.has(guild, sys);
}

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (!interaction.inGuild()) return;
    if (await maintenance.block(interaction)) return;
    if (interaction.isChatInputCommand() && interaction.commandName === 'pixelbot') return await require('./security').handleCommand(interaction);
    if (!interaction.isChatInputCommand() && !interaction.isAutocomplete() && interaction.customId?.startsWith('sec:')) return await require('./security').handleButton(interaction);
    if (await require('./security').gate(interaction)) return;
    if (await require('./security').rateLimited(interaction)) return;
    require('./security').audit(interaction);
    require('./security').track(interaction);
    const what = interaction.isChatInputCommand() ? `/${interaction.commandName}` : interaction.customId || interaction.type;
    if (!allowed(interaction)) {
      console.log(`Blocked ${what} in ${interaction.guild?.name} (${interaction.guildId}) by ${interaction.user.tag}: system not active`);
      // Unlicensed servers get nothing. Licensed servers get a short note (usually an old command Discord still shows).
      if (license.isLicensed(interaction.guild) && interaction.isRepliable() && !interaction.isAutocomplete()) {
        await interaction.reply({ content: '💤 This system is turned off in this server. A manager can turn it on in the dashboard. If it was just turned on, press Ctrl+R.', flags: MessageFlags.Ephemeral }).catch(() => {});
      }
      return;
    }
    if (interaction.isChatInputCommand()) console.log(`${what} in ${interaction.guild.name} by ${interaction.user.tag}`);

    if (!interaction.isChatInputCommand() && !interaction.isAutocomplete() && interaction.customId?.startsWith('cfg:')) return await require('./configcmd').handle(interaction);
    if (!interaction.isChatInputCommand() && !interaction.isAutocomplete() && interaction.customId?.startsWith('menu:')) return await menus.handle(interaction);
    if (interaction.isChatInputCommand() && menus.NAME_TO_KEY()[interaction.commandName]) return await menus.open(interaction);
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'help') return await interaction.reply({ embeds: [helpEmbed(interaction.guild)], components: helpMenus(interaction.guild), flags: MessageFlags.Ephemeral });
      const fn = COMMANDS[interaction.commandName];
      if (fn) return await fn(interaction);
    } else if (interaction.isAutocomplete()) {
      const fn = AUTOCOMPLETE[interaction.commandName] || AUTOCOMPLETE_PLUGINS[interaction.commandName];
      if (fn) return await fn(interaction);
    } else if (interaction.isStringSelectMenu()) {
      if (interaction.customId.startsWith('lic:')) return await panel.handleSelect(interaction);
      if (interaction.customId.startsWith('help:')) {
        const k = interaction.values[0];
        if (!license.has(interaction.guild, k)) return await interaction.reply({ content: 'That system is not active here.', flags: MessageFlags.Ephemeral });
        return await interaction.update({ embeds: [systemHelp(k)], components: helpMenus(interaction.guild) });
      }
      if (interaction.customId.startsWith('shop:select')) return await shop.handleSelect(interaction);
      if (interaction.customId.startsWith('setup:w:')) return await builder.handleInteraction(interaction);
    } else if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith('lic:')) return await panel.handleModal(interaction);
      if (interaction.customId.startsWith('form:')) return await forms.handleModal(interaction);
      if (interaction.customId.startsWith('shop:')) return await shop.handleModal(interaction);
      if (interaction.customId.startsWith('setup:w:')) return await builder.handleInteraction(interaction);
      const fn = MODALS[interaction.customId.split(':')[0]];
      if (fn) return await fn(interaction);
    } else if (interaction.isButton()) {
      const fn = BUTTONS[interaction.customId.split(':')[0]];
      if (fn) return await fn(interaction);
    }
  } catch (e) {
    console.error('Interaction error:', e);
    if (!interaction.isRepliable()) return;
    const msg = { content: `❌ Error: ${e.message}`, flags: MessageFlags.Ephemeral };
    if (interaction.deferred || interaction.replied) interaction.followUp(msg).catch(() => {});
    else interaction.reply(msg).catch(() => {});
  }
});

process.on('unhandledRejection', e => console.error('Unhandled rejection:', e));
// Never crash on one bad event: log it and keep running
process.on('uncaughtException', e => console.error('Uncaught exception:', e));
client.on(Events.Error, e => console.error('Discord client error:', e.message));
client.on(Events.ShardDisconnect, (e, id) => console.warn(`Disconnected from Discord (shard ${id}, code ${e?.code}). Reconnecting...`));
client.on(Events.ShardResume, id => console.log(`Reconnected to Discord (shard ${id}).`));
// Railway stops the old container on every deploy: save everything first
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, () => {
    console.log(`${sig} received, saving data and shutting down`);
    const exit = () => { store.flush(); process.exit(0); };
    store.flush();
    setTimeout(exit, 4000);
    require('./status').stop().finally(() => client.destroy()).finally(exit);
  });
}

require('./web').start({ client, commands: COMMANDS, handlers: MODALS });
client.login(token);
