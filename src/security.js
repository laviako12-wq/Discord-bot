// Bot security: a spam guard for commands and buttons, and a private log of owner actions.
// The log goes to a hidden room in the support server (made by plus.js).
const { MessageFlags } = require('discord.js');

const WINDOW = 10e3, MAX = 8;            // up to 8 actions in 10 seconds
const SHORT = 30e3, LONG = 5 * 6e4;      // first block 30 seconds, repeat offenders 5 minutes
const hits = new Map();                  // userId -> { times: [], until, strikes: [] }

// True when this person is going too fast. Replies once so they know why the bot is quiet.
async function rateLimited(i) {
  if (i.isAutocomplete()) return false;
  if (require('./license').isOwner(i.user.id)) return false;
  const now = Date.now();
  const h = hits.get(i.user.id) || { times: [], until: 0, strikes: [], told: 0 };
  hits.set(i.user.id, h);
  if (h.until > now) {
    if (h.told < h.until && i.isRepliable()) { h.told = h.until; await i.reply({ flags: MessageFlags.Ephemeral, content: `⏳ Slow down! You can use PixelBot again <t:${Math.ceil(h.until / 1000)}:R>.` }).catch(() => {}); }
    return true;
  }
  h.times = h.times.filter(t => now - t < WINDOW);
  h.times.push(now);
  if (h.times.length <= MAX) return false;
  h.strikes = h.strikes.filter(t => now - t < 10 * 6e4);
  h.strikes.push(now);
  const repeat = h.strikes.length >= 3;
  h.until = now + (repeat ? LONG : SHORT);
  h.times = [];
  console.log(`Spam guard: ${i.user.tag} (${i.user.id}) blocked for ${repeat ? '5 minutes' : '30 seconds'} in ${i.guild?.name}`);
  if (repeat) log(`🚫 **Spam guard:** ${i.user.tag} (\`${i.user.id}\`) was blocked for 5 minutes for spamming the bot in **${i.guild?.name || 'a DM'}**.`);
  if (i.isRepliable()) { h.told = h.until; await i.reply({ flags: MessageFlags.Ephemeral, content: `⏳ Slow down! You are using PixelBot too fast. Try again <t:${Math.ceil(h.until / 1000)}:R>.` }).catch(() => {}); }
  return true;
}
// Forget old entries so the map does not grow forever
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.until < now && !h.times.some(t => now - t < WINDOW)) hits.delete(k); }, 10 * 6e4).unref();

// Owner actions that are worth a line in the security log
const OWNER_ACTIONS = { owner: null, pricing: null, plus: ['give', 'codes'], updates: ['post'] };
function audit(i) {
  if (!i.isChatInputCommand?.()) return;
  const subs = OWNER_ACTIONS[i.commandName];
  if (subs === undefined) return;
  let sub = null;
  try { sub = i.options.getSubcommand(false); } catch { /* no subcommand */ }
  if (subs && !subs.includes(sub)) return;
  if (!require('./license').isOwner(i.user.id)) return log(`⚠️ **Not an owner** tried \`/${i.commandName}${sub ? ` ${sub}` : ''}\`: ${i.user.tag} (\`${i.user.id}\`) in **${i.guild?.name}**.`);
  const opts = (i.options.data[0]?.options || i.options.data).filter(o => o.type !== 11).map(o => `${o.name}: ${o.user ? o.user.tag : String(o.value).slice(0, 60)}`).join(', ');
  log(`👑 ${i.user.tag} used \`/${i.commandName}${sub ? ` ${sub}` : ''}\`${opts ? ` (${opts})` : ''} in **${i.guild?.name}**.`);
}

function log(text) {
  Promise.resolve(require('./plus').securityLog?.(text)).catch(() => {});
}

module.exports = { rateLimited, audit, log };
