const { Client, GatewayIntentBits, Events, EmbedBuilder } = require('discord.js');
const store = require('./storage');
const commands = require('./commands');
const tickets = require('./tickets');
const giveaways = require('./giveaways');
const builder = require('./builder');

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
    GatewayIntentBits.MessageContent, // for ticket transcripts; enable "Message Content Intent" in the developer portal
  ],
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
client.on(Events.GuildMemberAdd, m => builder.onMemberAdd(m).catch(e => console.error('memberAdd:', e)));

const HELP = new EmbedBuilder().setColor(0x5865f2).setTitle('📖 פקודות הבוט').addFields(
  { name: '🏗️ בניית שרת', value: '`/setup` בונה רולים, קטגוריות וערוצים לפי תבנית, עם אימות, בחירת רולים, טיקטים וערוץ הגרלות' },
  { name: '🎫 טיקטים', value: '`/ticket-setup` הגדרה ופאנל\n`/ticket add` `/ticket remove` `/ticket close` בתוך טיקט' },
  { name: '🎉 הגרלות', value: '`/giveaway start` `/giveaway end` `/giveaway reroll` `/giveaway list`' },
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
      }
    } else if (interaction.isButton()) {
      const [kind] = interaction.customId.split(':');
      if (kind === 'ticket') return await tickets.handleButton(interaction);
      if (kind === 'giveaway') return await giveaways.join(interaction);
      if (kind === 'setup' || kind === 'verify' || kind === 'selfrole') return await builder.handleInteraction(interaction);
    }
  } catch (e) {
    console.error('Interaction error:', e);
    const msg = { content: `❌ שגיאה: ${e.message}`, ephemeral: true };
    if (interaction.deferred || interaction.replied) interaction.followUp(msg).catch(() => {});
    else interaction.reply(msg).catch(() => {});
  }
});

process.on('unhandledRejection', e => console.error('Unhandled rejection:', e));

client.login(token);
