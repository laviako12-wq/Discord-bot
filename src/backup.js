// Data backup: the bot's whole data file (settings, coins, levels, licenses...) as a JSON file in the owner's DMs.
// /owner backup sends one now, /owner restore loads one back. A backup is also sent every day by itself.
const { AttachmentBuilder, EmbedBuilder } = require('discord.js');
const store = require('./storage');
const license = require('./license');

const stamp = () => new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
const summary = d => `${Object.keys(d.guilds || {}).length} servers · ${Object.keys(d.licenses || {}).length} licenses · ${Object.keys(d.giveaways || {}).length} giveaways`;

// Secrets stay out of the file: ER:LC server keys (they work like passwords) and dashboard sign-ins.
function clean(db) {
  const copy = JSON.parse(JSON.stringify(db));
  delete copy.webSessions;
  for (const g of Object.values(copy.guilds || {})) if (g?.erlc) delete g.erlc.key;
  return copy;
}

function file() {
  store.flush();
  const json = JSON.stringify(clean(store.db), null, 1);
  return { att: new AttachmentBuilder(Buffer.from(json), { name: `bot-backup_${stamp()}.json` }), size: json.length };
}

async function sendTo(user, why) {
  const { att, size } = file();
  if (size > 9.5 * 1024 * 1024) throw new Error('The data is bigger than Discord allows in one file (10 MB).');
  await user.send({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle('💾 Bot data backup').setDescription(`${why}\n${summary(store.db)}\n\nER:LC server keys are not in the file (after moving hosts, run \`/erlc\` → **Connect** again).\nKeep this file. To load it back: \`/owner restore\` and attach it.`)], files: [att] });
}

// Check a backup file and put it in place of the current data. The old data is sent first, just in case.
async function restore(attachment, user) {
  if (!attachment?.name?.endsWith('.json')) throw new Error('Attach the .json backup file.');
  if (attachment.size > 25 * 1024 * 1024) throw new Error('That file is too big.');
  const res = await fetch(attachment.url);
  if (!res.ok) throw new Error('Could not download the file.');
  let data;
  try { data = JSON.parse(await res.text()); } catch { throw new Error('That file is not a valid backup (not JSON).'); }
  if (!data || typeof data !== 'object' || typeof data.guilds !== 'object') throw new Error('That file is not a bot backup (no servers in it).');
  await sendTo(user, '♻️ Your data **before** the restore (in case you need it back):').catch(() => {});
  const db = store.db;
  // Keep the secrets the bot has now: ER:LC keys and dashboard sign-ins are never in a backup
  const keys = Object.fromEntries(Object.entries(db.guilds || {}).filter(([, g]) => g?.erlc?.key).map(([id, g]) => [id, g.erlc.key]));
  const sessions = db.webSessions;
  for (const k of Object.keys(db)) delete db[k];
  Object.assign(db, { giveaways: {}, ...clean(data) });
  if (sessions) db.webSessions = sessions;
  for (const [id, key] of Object.entries(keys)) if (db.guilds[id]?.erlc) db.guilds[id].erlc.key = key;
  store.flush();
  return summary(db);
}

// Daily backup to every bot owner
function start(client) {
  const run = async () => {
    for (const id of license.ownerIdList?.() || []) {
      const u = await client.users.fetch(id).catch(() => null);
      if (u) await sendTo(u, '🕐 Daily automatic backup.').catch(e => console.error('backup DM failed:', e.message));
    }
  };
  setTimeout(run, 10 * 6e4); // first one 10 minutes after start
  setInterval(run, 24 * 36e5);
}

module.exports = { sendTo, restore, start };
