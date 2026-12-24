// Every sellable system, its default price (USD) and the slash commands / buttons it owns.
const SYSTEMS = {
  builder:      { name: 'Server Builder',  emoji: '🏗️', price: 10, desc: 'Build a full server with one command: roles, categories, channels, permissions, verification and self roles. /update-server re-syncs it later and keeps all data.', commands: ['setup', 'update-server'], buttons: ['setup', 'verify', 'selfrole'] },
  tickets:      { name: 'Tickets',         emoji: '🎫', price: 5,  desc: 'Support tickets with a panel, private channels, claim button and transcripts.', commands: ['ticket-setup', 'ticket'], buttons: ['ticket'] },
  giveaways:    { name: 'Giveaways',       emoji: '🎉', price: 3,  desc: 'Giveaways with a join button, timer, multiple winners, required role and reroll.', commands: ['giveaway'], buttons: ['giveaway'] },
  moderation:   { name: 'Moderation',      emoji: '🔨', price: 5,  desc: 'Warn, timeout, kick, ban, purge, slowmode, lock, with a full mod log.', commands: ['warn', 'warnings', 'clearwarns', 'timeout', 'untimeout', 'kick', 'ban', 'unban', 'clear', 'slowmode', 'lock', 'unlock'], buttons: [] },
  automod:      { name: 'AutoMod & Logs',  emoji: '🤖', price: 4,  desc: 'Blocks invites, links, caps, spam and bad words. Logs deleted/edited messages, joins and leaves.', commands: [], buttons: [] },
  welcome:      { name: 'Welcome',         emoji: '👋', price: 2,  desc: 'Custom welcome and goodbye messages and an auto role for new members.', commands: [], buttons: [] },
  forms:        { name: 'Forms',           emoji: '📝', price: 4,  desc: 'Application forms with up to 5 questions, staff review with accept/deny and DM results.', commands: ['form'], buttons: ['form'] },
  utility:      { name: 'Utility',         emoji: '✨', price: 2,  desc: 'Suggestions with voting, polls, announcements, server info and user info.', commands: ['suggest', 'poll', 'announce', 'serverinfo', 'userinfo'], buttons: ['vote'] },
  games:        { name: 'Games',           emoji: '🎮', price: 4,  desc: 'Rock paper scissors, tic tac toe, trivia, guess the number, slots, 8ball, coinflip and dice.', commands: ['rps', 'tictactoe', 'trivia', 'guess', 'slots', '8ball', 'coinflip', 'dice'], buttons: ['game'] },
  economy:      { name: 'Economy',         emoji: '💰', price: 6,  desc: 'Server coins earned by chatting, voice, daily, work and games. Pay, leaderboard, item shop with roles, and paying store orders with coins.', commands: ['balance', 'daily', 'work', 'pay', 'richest', 'earn', 'eco'], buttons: [] },
  levels:       { name: 'Levels',          emoji: '📈', price: 5,  desc: 'XP for chatting, level up messages, rank, leaderboard and reward roles.', commands: ['rank', 'levels', 'levelrole'], buttons: [] },
  buttonroles:  { name: 'Button Roles',    emoji: '🎭', price: 3,  desc: 'Panels where members pick their own roles with buttons.', commands: ['rolepanel'], buttons: ['rr'] },
  autoresponder:{ name: 'Auto Responder',  emoji: '💬', price: 3,  desc: 'The bot answers automatically when a message contains a trigger word.', commands: ['autoresponse'], buttons: [] },
  reminders:    { name: 'Reminders',       emoji: '⏰', price: 2,  desc: 'Personal reminders: /remind 2h do homework.', commands: ['remind', 'reminders'], buttons: [] },
  shop:         { name: 'Store & Orders',  emoji: '🛒', price: 8,  desc: 'Sell products: product panel, buy button, private order channel, payment instructions and paid/cancel buttons.', commands: ['shop'], buttons: ['shop'] },
};
for (const p of require('./plugins')) SYSTEMS[p.key] = p.system;

// Everything is free for every server that adds the bot.
// OWNER_ONLY systems (the server builder, /setup) exist only in the bot owner's own servers and are hidden everywhere else.
// PAID would list systems sold with a license from /owner panel. Nothing is sold right now.
const OWNER_ONLY = ['builder'];
const PAID = [];
for (const [key, s] of Object.entries(SYSTEMS)) { s.premium = PAID.includes(key); s.ownerOnly = OWNER_ONLY.includes(key); }
const FREE = Object.keys(SYSTEMS).filter(k => !PAID.includes(k) && !OWNER_ONLY.includes(k));

const KEYS = Object.keys(SYSTEMS);
const PREMIUM_KEYS = KEYS.filter(k => SYSTEMS[k].premium);
const CORE_COMMANDS = ['help', 'settings', 'config', 'plus', 'creator', 'updates', 'pixelbot']; // every licensed server gets these
const OWNER_COMMANDS = ['owner', 'pricing']; // only in servers owned by the bot owner

const MENU_NAMES = {
  builder: 'setup', tickets: 'ticket', giveaways: 'giveaway', moderation: 'mod', forms: 'form', economy: 'economy', buttonroles: 'rolepanel',
  autoresponder: 'autoresponse', reminders: 'remind', tempvoice: 'voice', birthdays: 'birthday', serverstats: 'stats', confessions: 'confess',
  embeds: 'embed', tags: 'tag', reputation: 'rep', colorroles: 'color', pets: 'pet', fishing: 'fish', reports: 'report', temproles: 'temprole',
  reactionroles: 'reactionrole', scheduler: 'schedule', bump: 'bumpreminder', quests: 'quest', goals: 'goal',
};
const menuName = k => MENU_NAMES[k] || k;

const COMMAND_TO_SYSTEM = {};
const BUTTON_TO_SYSTEM = {};
for (const [key, s] of Object.entries(SYSTEMS)) {
  s.commands.forEach(c => { COMMAND_TO_SYSTEM[c] = key; });
  s.buttons.forEach(b => { BUTTON_TO_SYSTEM[b] = key; });
}
// The one command per system that opens its menu
for (const [key, s] of Object.entries(SYSTEMS)) if (s.commands.length) COMMAND_TO_SYSTEM[menuName(key)] = key;

module.exports = { SYSTEMS, KEYS, FREE, PREMIUM_KEYS, OWNER_ONLY, CORE_COMMANDS, OWNER_COMMANDS, COMMAND_TO_SYSTEM, BUTTON_TO_SYSTEM, MENU_NAMES, menuName };
