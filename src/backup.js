// Data backup: the bot's whole data file (settings, coins, levels, licenses...) as a JSON file in the owner's DMs.
// /owner backup sends one now, /owner restore loads one back. A backup is also sent every day by itself.
const { AttachmentBuilder, EmbedBuilder } = require('discord.js');
const store = require('./storage');
const license = require('./license');

const stamp = () => new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
const summary = d => `${Object.keys(d.guilds || {}).length} servers · ${Object.keys(d.licenses || {}).length} licenses · ${Object.keys(d.giveaways || {}).length} giveaways`;

function file() {
  store.flush();
  const json = JSON.stringify(store.db, null, 1);
  return { att: new AttachmentBuilder(Buffer.from(json), { name: `bot-backup_${stamp()}.json` }), size: json.length };
}

async function sendTo(user, why) {
  const { att, size } = file();
  if (size > 9.5 * 1024 * 1024) throw new Error('The data is bigger than Discord allows in one file (10 MB).');
  await user.send({ embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle('💾 Bot data backup').setDescription(`${why}\n${summary(store.db)}\n\nKeep this file. To load it back: \`/owner restore\` and attach it.`)], files: [att] });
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
  for (const k of Object.keys(db)) delete db[k];
  Object.assign(db, { giveaways: {}, ...data });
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
