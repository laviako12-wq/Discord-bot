const { Client, GatewayIntentBits, Events, EmbedBuilder, Partials, MessageFlags } = require('discord.js');
const store = require('./storage');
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
  ],
  partials: [Partials.GuildMember, Partials.Message, Partials.Reaction, Partials.Channel, Partials.User],
});

client.once(Events.ClientReady, async c => {
  await license.loadOwners(c);
  registry.check();
  // Remove any old global commands so servers only see their own per-server commands
  await c.application.commands.set([]).catch(e => console.error('Could not clear global commands:', e.message));
  for (const guild of c.guilds.cache.values()) {
    const n = await registry.syncGuild(guild);
    console.log(`Server ${guild.name} (${guild.id}): ${license.isOwnerGuild(guild) ? 'owner server, ' : ''}systems: ${license.enabledSystems(guild).join(', ') || 'none'}, ${n} commands`);
  }
  console.log(`Logged in as ${c.user.tag} in ${c.guilds.cache.size} servers`);
  giveaways.startTimer(c);
  reminders.startTimer(c);
  panel.refresh(c).catch(() => {});
  for (const p of plugins) if (p.start) Promise.resolve(p.start(c, g => license.has(g, p.key))).catch(e => console.error(`${p.key} start error:`, e));
  economy.startVoiceTimer(c, g => license.has(g, 'economy'));
  // Licenses with an expiry: re-sync every 10 minutes so expired servers lose their commands
  setInterval(() => { for (const g of c.guilds.cache.values()) { const l = store.db.licenses?.[g.id]; if (l?.expiresAt && l.expiresAt < Date.now() && !l.expiredSynced) { l.expiredSynced = true; registry.syncGuild(g); } } }, 10 * 6e4);
});

client.on(Events.GuildCreate, guild => registry.syncGuild(guild));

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
}));
client.on(Events.GuildMemberRemove, safe(async m => {
  await runPlugins(m.guild, 'onMemberRemove', m);
  if (on(m.guild, 'welcome') || on(m.guild, 'automod')) await settings.onMemberRemove(m, { welcome: on(m.guild, 'welcome'), logs: on(m.guild, 'automod') });
}));
client.on(Events.MessageCreate, safe(async msg => {
  if (!msg.guild || msg.author.bot) return;
  if (on(msg.guild, 'automod')) { const blocked = await settings.onMessage(msg); if (blocked) return; }
  if (on(msg.guild, 'levels')) await levels.onMessage(msg);
  if (on(msg.guild, 'economy')) await economy.onMessage(msg);
  if (on(msg.guild, 'autoresponder')) await autoresponder.onMessage(msg);
  await runPlugins(msg.guild, 'onMessage', msg);
}));
client.on(Events.MessageReactionAdd, safe(async (r, u) => { if (!u.bot) await runPlugins(r.message.guild, 'onReactionAdd', r, u); }));
client.on(Events.MessageReactionRemove, safe(async (r, u) => { if (!u.bot) await runPlugins(r.message.guild, 'onReactionRemove', r, u); }));
client.on(Events.VoiceStateUpdate, safe((a, b) => runPlugins(b.guild, 'onVoice', a, b)));
client.on(Events.InviteCreate, safe(i => runPlugins(i.guild && client.guilds.cache.get(i.guild.id), 'onInviteCreate', i)));
client.on(Events.InviteDelete, safe(i => runPlugins(i.guild && client.guilds.cache.get(i.guild.id), 'onInviteDelete', i)));
client.on(Events.MessageDelete, safe(msg => on(msg.guild, 'automod') && settings.onMessageDelete(msg)));
client.on(Events.MessageUpdate, safe((a, b) => on(b.guild, 'automod') && settings.onMessageUpdate(a, b)));

// ---------- Help ----------
function helpEmbed(guild) {
  const enabled = license.enabledSystems(guild);
  const lines = enabled.map(k => {
    const s = SYSTEMS[k];
    const cmds = s.commands.length ? s.commands.map(c => `\`/${c}\``).join(' ') : 'Works automatically · set it up with `/settings`';
    return `${s.emoji} **${s.name}**\n${cmds}`;
  });
  lines.push('⚙️ **Settings**\n`/settings` · `/help`');
  if (license.isOwnerGuild(guild)) lines.push('👑 **Owner**\n`/owner panel` `/owner add` `/owner remove` `/owner list` `/owner info` `/owner systems` `/owner price` `/owner currency` `/owner invite` · `/pricing`');
  return new EmbedBuilder().setColor(0x5865f2).setTitle('📖 Bot Commands').setDescription(lines.join('\n\n').slice(0, 4096));
}

// ---------- Interactions ----------
const COMMANDS = {
  'ticket-setup': tickets.handleSetup, ticket: tickets.handleCommand, giveaway: giveaways.handleCommand,
  setup: builder.handleInteraction, 'update-server': builder.handleInteraction, form: forms.handleCommand, settings: settings.handleCommand,
  owner: owner.handleCommand, pricing: owner.handleCommand, rolepanel: buttonroles.handleCommand,
  autoresponse: autoresponder.handleCommand, remind: reminders.handleCommand, reminders: reminders.handleCommand,
  shop: shop.handleCommand, rank: levels.handleCommand, levels: levels.handleCommand, levelrole: levels.handleCommand,
};
for (const n of SYSTEMS.moderation.commands) COMMANDS[n] = moderation.handleCommand;
for (const n of SYSTEMS.utility.commands) COMMANDS[n] = extras.handleCommand;
for (const n of SYSTEMS.games.commands) COMMANDS[n] = games.handleCommand;
for (const n of SYSTEMS.economy.commands) COMMANDS[n] = economy.handleCommand;
const MODALS = {};
for (const p of plugins) {
  for (const n of p.system.commands) COMMANDS[n] = p.handleCommand;
  for (const b of p.system.buttons) { if (p.handleModal) MODALS[b] = p.handleModal; }
}

const AUTOCOMPLETE = { form: forms.autocomplete, owner: owner.autocomplete, eco: economy.autocomplete, autoresponse: autoresponder.autocomplete, shop: shop.autocomplete };

const BUTTONS = {
  ticket: tickets.handleButton, giveaway: giveaways.join, setup: builder.handleInteraction, verify: builder.handleInteraction,
  selfrole: builder.handleInteraction, form: forms.handleButton, vote: extras.handleButton, game: games.handleButton,
  rr: buttonroles.handleButton, shop: shop.handleButton, lic: panel.handleButton,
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
  const sys = BUTTON_TO_SYSTEM[prefix];
  return !!sys && license.has(guild, sys);
}

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (!interaction.inGuild()) return;
    const what = interaction.isChatInputCommand() ? `/${interaction.commandName}` : interaction.customId || interaction.type;
    if (!allowed(interaction)) {
      console.log(`Blocked ${what} in ${interaction.guild?.name} (${interaction.guildId}) by ${interaction.user.tag}: system not active`);
      // Unlicensed servers get nothing. Licensed servers get a short note (usually an old command Discord still shows).
      if (license.isLicensed(interaction.guild) && interaction.isRepliable() && !interaction.isAutocomplete()) {
        await interaction.reply({ content: 'This system is not active in this server. If you just got access, press Ctrl+R to refresh Discord.', flags: MessageFlags.Ephemeral }).catch(() => {});
      }
      return;
    }
    if (interaction.isChatInputCommand()) console.log(`${what} in ${interaction.guild.name} by ${interaction.user.tag}`);

    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'help') return await interaction.reply({ embeds: [helpEmbed(interaction.guild)], flags: MessageFlags.Ephemeral });
      const fn = COMMANDS[interaction.commandName];
      if (fn) return await fn(interaction);
    } else if (interaction.isAutocomplete()) {
      const fn = AUTOCOMPLETE[interaction.commandName];
      if (fn) return await fn(interaction);
    } else if (interaction.isStringSelectMenu()) {
      if (interaction.customId.startsWith('lic:')) return await panel.handleSelect(interaction);
      if (interaction.customId.startsWith('shop:select')) return await shop.handleSelect(interaction);
    } else if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith('lic:')) return await panel.handleModal(interaction);
      if (interaction.customId.startsWith('form:')) return await forms.handleModal(interaction);
      if (interaction.customId.startsWith('shop:')) return await shop.handleModal(interaction);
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

client.login(token);
