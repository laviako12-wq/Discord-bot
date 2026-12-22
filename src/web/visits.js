// Who uses the website, for the bot owner: visits per day, and who signed in to the dashboard.
// A visitor who doesn't sign in is only a number. Their address is never written down.
const crypto = require('crypto');
const store = require('../storage');

const KEEP = 90 * 864e5, AGAIN = 30 * 6e4, MAX_PEOPLE = 2000;
const stats = () => (store.db.webStats ||= { days: {}, people: {} });
const dayOf = time => new Date(time).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }); // 2026-12-31

// Opening more pages within half an hour is the same visit. The key changes on every restart and stays in memory.
const salt = crypto.randomBytes(16), recent = new Map();
setInterval(() => { for (const [k, at] of recent) if (at < Date.now() - AGAIN) recent.delete(k); }, 6e4).unref();

function visit(address) {
  const key = crypto.createHmac('sha256', salt).update(String(address)).digest('base64'), now = Date.now(), last = recent.get(key);
  recent.set(key, now);
  if (last > now - AGAIN) return;
  const { days } = stats(), day = dayOf(now), oldest = dayOf(now - KEEP);
  for (const d of Object.keys(days)) if (d < oldest) delete days[d];
  days[day] = (days[day] || 0) + 1;
  store.save();
}

// signIn: true when they just signed in, false when they only opened the dashboard again
function seen({ userId, name, avatar }, signIn) {
  const { people } = stats(), now = Date.now(), old = people[userId];
  if (old && !signIn && now - old.last < 5 * 6e4) return;
  people[userId] = { name, avatar, first: old?.first || now, last: now, signIns: (old?.signIns || 0) + (signIn || !old ? 1 : 0) };
  const all = Object.entries(people).sort((a, b) => b[1].last - a[1].last);
  all.forEach(([id, p], i) => { if (i >= MAX_PEOPLE || p.last < now - KEEP) delete people[id]; });
  store.save();
}

function view() {
  const { days, people } = stats(), now = Date.now();
  return {
    days: Array.from({ length: 14 }, (_, i) => dayOf(now - i * 864e5)).map(day => ({ day, visits: days[day] || 0 })),
    month: Array.from({ length: 30 }, (_, i) => days[dayOf(now - i * 864e5)] || 0).reduce((a, b) => a + b, 0),
    people: Object.entries(people).map(([id, p]) => ({ id, ...p })).sort((a, b) => b.last - a.last).slice(0, 200),
    total: Object.keys(people).length,
  };
}

module.exports = { visit, seen, view };
