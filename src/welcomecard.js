// The picture in the welcome message. Each server picks what it shows (settings.welcomeImage):
// off, the new member's profile picture, the server's picture, or the server's own picture.
const fs = require('fs');
const path = require('path');
const { AttachmentBuilder } = require('discord.js');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const store = require('./storage');

const FONTS = path.join(__dirname, '..', 'assets', 'fonts');
GlobalFonts.registerFromPath(path.join(FONTS, 'Rubik_500Medium.ttf'), 'Rubik Medium');
GlobalFonts.registerFromPath(path.join(FONTS, 'Rubik_800ExtraBold.ttf'), 'Rubik ExtraBold');

const DIR = path.join(process.env.DATA_DIR || path.join(process.cwd(), 'data'), 'welcome');
const W = 1024, H = 400;
const DARK = '#1b1b1d', CORAL = '#ff6a55', YELLOW = '#ffce2e';
const MAX_FILE = 8 * 1024 * 1024, MAX_SIDE = 6000;

const CHOICES = [
  { value: 'off', label: 'No big picture' },
  { value: 'user', label: "The member's profile picture" },
  { value: 'server', label: "The server's picture" },
  { value: 'custom', label: 'My picture, with the member on it' },
  { value: 'plain', label: 'My picture, as it is' },
];
const isOwn = mode => mode === 'custom' || mode === 'plain';
const fileOf = guildId => path.join(DIR, `${guildId}.jpg`);
const hasOwn = guildId => fs.existsSync(fileOf(guildId));

async function download(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return loadImage(Buffer.from(await r.arrayBuffer()));
}

async function keep(guildId, img) {
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = createCanvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
  const x = c.getContext('2d');
  x.fillStyle = DARK; // shows through transparent pictures
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(fileOf(guildId), await c.encode('jpeg', 90));
}

// Save the picture a manager uploaded in Discord. Its link stops working after a while, so the bot keeps a copy.
// Returns an error text, or null when it was saved.
async function saveOwn(guildId, file) {
  if (!/^image\/(png|jpe?g|webp)/.test(file.contentType || '')) return 'The file must be a PNG, JPG or WebP picture.';
  if (file.size > MAX_FILE) return 'The picture is too big. The limit is 8 MB.';
  if (!file.width || !file.height || file.width > MAX_SIDE || file.height > MAX_SIDE) return `The picture can be up to ${MAX_SIDE} pixels on each side.`;
  try { await keep(guildId, await download(file.url)); } catch (e) { console.error('Welcome picture failed:', e.message); return 'I could not read this picture. Try another one.'; }
  return null;
}

// Width and height from a JPEG's header, so a huge picture is refused before it is unpacked
function jpegSize(b) {
  if (b.length < 4 || b.readUInt16BE(0) !== 0xffd8) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

// Save the picture from the dashboard, which always sends a small JPEG. Returns false when it isn't one.
async function saveJpeg(guildId, base64) {
  if (typeof base64 !== 'string') return false;
  const data = Buffer.from(base64, 'base64'), size = jpegSize(data);
  if (!size || !size.width || !size.height || size.width > 2000 || size.height > 2000) return false;
  try { await keep(guildId, await loadImage(data)); } catch (e) { console.error('Welcome picture failed:', e.message); return false; }
  return true;
}

// The font has Latin, Cyrillic and Hebrew letters. A name with anything else would show empty boxes.
function readable(text, fallback) {
  const s = String(text).replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3]/gu, '').replace(/\s+/g, ' ').trim();
  return s && /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Hebrew}\x20-\x7e]+$/u.test(s) ? s : fallback;
}

// Shrink the text until it fits, then cut it
function fit(x, text, font, size, min, width) {
  do { x.font = `${size}px "${font}"`; } while (x.measureText(text).width > width && (size -= 2) >= min);
  if (x.measureText(text).width <= width) return text;
  const letters = [...text];
  while (letters.length > 1 && x.measureText(`${letters.join('')}...`).width > width) letters.pop();
  return `${letters.join('').trim()}...`;
}

function cover(x, img) {
  const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
  x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}

// Squares stepping in from two corners
function pixels(x) {
  const S = 40;
  const put = (color, list) => { x.fillStyle = color; for (const [col, row] of list) x.fillRect(col * S, row * S, S, S); };
  const steps = [[0, 0], [1, 0], [2, 0], [4, 0], [0, 1], [1, 1], [0, 2], [2, 2], [0, 4]];
  const last = [W / S - 1, H / S - 1];
  put(CORAL, steps);
  put(YELLOW, [[3, 0], [0, 3], [1, 2]]);
  put(CORAL, steps.map(([a, b]) => [last[0] - a, last[1] - b]));
  put(YELLOW, [[3, 0], [0, 3], [1, 2]].map(([a, b]) => [last[0] - a, last[1] - b]));
}

async function card({ name, serverName, count, picture, background }) {
  const c = createCanvas(W, H), x = c.getContext('2d');
  x.fillStyle = DARK;
  x.fillRect(0, 0, W, H);
  if (background) {
    cover(x, background);
    x.fillStyle = 'rgba(15, 15, 17, 0.55)'; // keeps the text readable on any picture
    x.fillRect(0, 0, W, H);
  } else pixels(x);

  const cx = W / 2, cy = 122, r = 84;
  x.fillStyle = YELLOW;
  x.beginPath(); x.arc(cx, cy, r + 8, 0, Math.PI * 2); x.fill();
  x.save();
  x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip();
  x.fillStyle = CORAL;
  x.fillRect(cx - r, cy - r, r * 2, r * 2);
  x.textAlign = 'center';
  if (picture) x.drawImage(picture, cx - r, cy - r, r * 2, r * 2);
  else {
    x.fillStyle = DARK;
    x.font = '90px "Rubik ExtraBold"';
    x.fillText([...name][0].toUpperCase(), cx, cy + 32);
  }
  x.restore();

  x.textAlign = 'center';
  x.fillStyle = '#ffffff';
  x.fillText(fit(x, name, 'Rubik ExtraBold', 64, 36, 740), cx, 288);
  x.fillStyle = '#d6d5d9';
  x.fillText(fit(x, serverName ? `Welcome to ${serverName}` : 'Welcome to the server', 'Rubik Medium', 32, 24, 700), cx, 336);
  x.fillStyle = YELLOW;
  x.font = '26px "Rubik Medium"';
  x.fillText(`Member #${count}`, cx, 374);
  return c.encode('png');
}

// The picture for one member as { name, data }, or null when the server has it off
async function render(member) {
  const { guild, user } = member;
  let mode = store.settings(guild.id).welcomeImage || 'off';
  if (mode === 'off') return null;
  if (isOwn(mode) && !hasOwn(guild.id)) mode = 'user'; // picked in the dashboard before a picture was uploaded
  if (mode === 'plain') return { name: 'welcome.jpg', data: await fs.promises.readFile(fileOf(guild.id)) };
  const own = { extension: 'png', forceStatic: true, size: 256 };
  const url = (mode === 'server' && guild.iconURL(own)) || member.displayAvatarURL(own);
  const picture = await download(url).catch(e => (console.error('Welcome card picture failed:', e.message), null));
  const background = mode === 'custom' ? await loadImage(fileOf(guild.id)) : null;
  const data = await card({
    name: readable(member.displayName, user.username), serverName: readable(guild.name, null), count: guild.memberCount, picture, background,
  });
  return { name: 'welcome.png', data };
}

// Put the picture in a welcome embed. Returns the files to send with it.
// A welcome without a picture is better than no welcome, so a failure here only leaves the picture out.
async function decorate(member, embed) {
  try {
    const pic = await render(member);
    if (!pic) return [];
    embed.setImage(`attachment://${pic.name}`);
    if (pic.name === 'welcome.png') embed.setThumbnail(null); // the card already shows the profile picture
    return [new AttachmentBuilder(pic.data, { name: pic.name })];
  } catch (e) {
    console.error('Welcome card error:', e);
    return [];
  }
}

module.exports = { CHOICES, isOwn, hasOwn, saveOwn, saveJpeg, render, decorate };
