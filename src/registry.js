// Registers only the commands a server is allowed to use. Unlicensed servers get no commands at all.
const { SYSTEMS, CORE_COMMANDS, OWNER_COMMANDS, COMMAND_TO_SYSTEM } = require('./systems');
const license = require('./license');

let ALL = null;
const all = () => (ALL ||= require('./commands'));

function commandsFor(guild) {
  if (!license.isLicensed(guild)) return [];
  const enabled = new Set(license.enabledSystems(guild));
  const ownerGuild = license.isOwnerGuild(guild);
  // Core and owner commands as they are, plus one menu command per system
  const base = all().filter(c => CORE_COMMANDS.includes(c.name) || (ownerGuild && OWNER_COMMANDS.includes(c.name)))
    .map(c => (c.name === 'config' ? require('./configcmd').forGuild(guild, c) : c)).filter(Boolean);
  const menus = require('./menus').commands().filter(c => enabled.has(COMMAND_TO_SYSTEM[c.name]));
  return [...base, ...menus];
}

async function syncGuild(guild) {
  try {
    const list = commandsFor(guild);
    await guild.commands.set(list);
    return list.length;
  } catch (e) {
    console.error(`Failed to register commands in ${guild.name}:`, e.message);
    return -1;
  }
}

async function syncGuildById(client, guildId) {
  const guild = client.guilds.cache.get(guildId);
  if (!guild) return null; // bot is not in that server yet; it syncs when it joins
  return syncGuild(guild);
}

// Every command must belong to a system, core or owner list
function check() {
  const known = new Set([...Object.keys(COMMAND_TO_SYSTEM), ...CORE_COMMANDS, ...OWNER_COMMANDS]);
  const missing = all().map(c => c.name).filter(n => !known.has(n));
  if (missing.length) console.warn('Commands without a system:', missing.join(', '));
  return missing;
}

module.exports = { allCommands: all, commandsFor, syncGuild, syncGuildById, check, SYSTEMS };
