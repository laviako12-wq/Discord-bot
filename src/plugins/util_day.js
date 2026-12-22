// Shared helpers for the newer plugins.
// Days are counted in Israel time (UTC+2) so a "day" matches the owner's day.
const OFFSET = 2 * 36e5;
const dayKey = (t = Date.now()) => new Date(t + OFFSET).toISOString().slice(0, 10);
const yesterdayKey = () => dayKey(Date.now() - 864e5);
const bar = (cur, max, len = 12) => { const n = Math.max(0, Math.min(len, Math.round((cur / Math.max(1, max)) * len))); return '🟩'.repeat(n) + '⬜'.repeat(len - n); };
// Coins only when the server has Economy
function reward(guild, userId, coins) {
  const license = require('../license');
  if (!coins || !license.has(guild, 'economy')) return 0;
  require('../economy').addCoins(guild.id, userId, coins);
  return coins;
}
module.exports = { dayKey, yesterdayKey, bar, reward };
