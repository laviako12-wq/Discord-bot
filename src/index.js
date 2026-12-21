const { Client, GatewayIntentBits, Events, EmbedBuilder, Partials } = require('discord.js');
const store = require('./storage');
const commands = require('./commands');
const tickets = require('./tickets');
const giveaways = require('./giveaways');
const builder = require('./builder');
const forms = require('./forms');
const moderation = require('./moderation');
const settings = require('./settings');
const extras = require('./extras');

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error('Missing DISCORD_TOKEN environment variable');
  process.exit(1);
}

store.load();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers, // welcome + auto role; enable "Server Members Intent" in the developer portal
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // transcripts, automod, message logs; enable "Message Content Intent" in the developer portal
  ],
  partials: [Partials.GuildMember],
});

// Register commands per server so they show up instantly
async function registerCommands(guild) {
  try { await guild.commands.set(commands); }
  catch (e) { console.error(`Failed to register commands in ${guild.name}:`, e.message); }
}

client.once(Events.ClientReady, async c => {
  console.log(`Logged in as ${c.user.tag} in ${c.guilds.cache.size} servers`);
  for (const guild of c.guilds.cache.values()) await registerCommands(guild);
  giveaways.startTimer(c);
});

client.on(Events.GuildCreate, registerCommands);
client.on(Events.GuildMemberAdd, async m => {
  try {
    const handled = await settings.onMemberAdd(m);
    if (!handled) await builder.onMemberAdd(m);
  } catch (e) { console.error('memberAdd:', e); }
});
const safe = fn => (...args) => fn(...args).catch(e => console.error('event error:', e));
client.on(Events.GuildMemberRemove, safe(settings.onMemberRemove));
client.on(Events.MessageCreate, safe(settings.onMessage));
client.on(Events.MessageDelete, safe(settings.onMessageDelete));
client.on(Events.MessageUpdate, safe(settings.onMessageUpdate));

const HELP = new EmbedBuilder().setColor(0x5865f2).setTitle('📖 פקודות הבוט').addFields(
  { name: '🏗️ בניית שרת', value: '`/setup` בונה רולים, קטגוריות וערוצים לפי תבנית, עם אימות, בחירת רולים, טיקטים, הגרלות וטפסים' },
  { name: '⚙️ הגדרות', value: '`/settings view` `logs` `welcome` `goodbye` `autorole` `suggestions` `automod`' },
  { name: '🔨 מודרציה', value: '`/warn` `/warnings` `/clearwarns` `/timeout` `/untimeout` `/kick` `/ban` `/unban` `/clear` `/slowmode` `/lock` `/unlock`' },
  { name: '🎫 טיקטים', value: '`/ticket-setup` הגדרה ופאנל\n`/ticket add` `/ticket remove` `/ticket close` בתוך טיקט' },
  { name: '📝 טפסים', value: '`/form create` `/form panel` `/form list` `/form delete`' },
  { name: '🎉 הגרלות', value: '`/giveaway start` `/giveaway end` `/giveaway reroll` `/giveaway list`' },
  { name: '✨ עוד', value: '`/suggest` `/poll` `/announce` `/serverinfo` `/userinfo`' },
);

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (!interaction.inGuild()) return;
    if (interaction.isChatInputCommand()) {
      switch (interaction.commandName) {
        case 'ticket-setup': return await tickets.handleSetup(interaction);
        case 'ticket': return await tickets.handleCommand(interaction);
        case 'giveaway': return await giveaways.handleCommand(interaction);
        case 'setup': return await builder.handleInteraction(interaction);
        case 'help': return await interaction.reply({ embeds: [HELP], ephemeral: true });
        case 'form': return await forms.handleCommand(interaction);
        case 'settings': return await settings.handleCommand(interaction);
      }
      if (moderation.NAMES.includes(interaction.commandName)) return await moderation.handleCommand(interaction);
      if (extras.NAMES.includes(interaction.commandName)) return await extras.handleCommand(interaction);
    } else if (interaction.isAutocomplete()) {
      if (interaction.commandName === 'form') return await forms.autocomplete(interaction);
    } else if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith('form:')) return await forms.handleModal(interaction);
    } else if (interaction.isButton()) {
      const [kind] = interaction.customId.split(':');
      if (kind === 'ticket') return await tickets.handleButton(interaction);
      if (kind === 'giveaway') return await giveaways.join(interaction);
      if (kind === 'form') return await forms.handleButton(interaction);
      if (kind === 'vote') return await extras.handleButton(interaction);
      if (kind === 'setup' || kind === 'verify' || kind === 'selfrole') return await builder.handleInteraction(interaction);
    }
  } catch (e) {
    console.error('Interaction error:', e);
    const msg = { content: `❌ שגיאה: ${e.message}`, ephemeral: true };
    if (!interaction.isRepliable()) return;
    if (interaction.deferred || interaction.replied) interaction.followUp(msg).catch(() => {});
    else interaction.reply(msg).catch(() => {});
  }
});

process.on('unhandledRejection', e => console.error('Unhandled rejection:', e));

client.login(token);
