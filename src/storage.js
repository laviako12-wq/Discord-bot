// Simple JSON file storage. On Railway, mount a volume at /data and set DATA_DIR=/data
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const FILE = path.join(DATA_DIR, 'db.json');

let db = { guilds: {}, giveaways: {} };

function load() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(FILE)) db = { guilds: {}, giveaways: {}, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) };
  } catch (e) {
    console.error('Failed to load db:', e);
  }
}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 2));
      fs.renameSync(FILE + '.tmp', FILE);
    } catch (e) {
      console.error('Failed to save db:', e);
    }
  }, 200);
}

// Write right now (used before the bot shuts down so nothing is lost)
function flush() {
  clearTimeout(saveTimer);
  try {
    fs.writeFileSync(FILE + '.tmp', JSON.stringify(db, null, 2));
    fs.renameSync(FILE + '.tmp', FILE);
  } catch (e) {
    console.error('Failed to save db:', e);
  }
}

function guild(id) {
  if (!db.guilds[id]) db.guilds[id] = { tickets: { counter: 0, open: {} } };
  return db.guilds[id];
}

function settings(id) {
  const g = guild(id);
  if (!g.settings) g.settings = {};
  if (!g.settings.automod) g.settings.automod = { invites: true, links: false, caps: false, spam: true, badWords: [] };
  return g.settings;
}

module.exports = { load, save, flush, guild, settings, get db() { return db; } };
