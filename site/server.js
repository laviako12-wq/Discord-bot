// Serves public/ and forwards /api/ to the bot. No dependencies.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' };
const BOT_API = process.env.BOT_API; // the bot's private address, for example http://discord-bot.railway.internal:8081
const SAFE = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https://cdn.discordapp.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

// Only the files that exist at startup can be served, so no request path ever reaches the disk.
const files = new Map(fs.readdirSync(ROOT).map(name => [`/${name}`, {
  body: fs.readFileSync(path.join(ROOT, name)),
  type: `${TYPES[path.extname(name)] || 'application/octet-stream'}${name.endsWith('.png') ? '' : '; charset=utf-8'}`,
}]));
// Every address in the pages carries a mark of the file's content. A browser that kept an old style.css
// would otherwise show the new page with the old design.
const mark = name => crypto.createHash('sha256').update(files.get(`/${name}`).body).digest('hex').slice(0, 10);
for (const [name, file] of files) {
  if (!name.endsWith('.html')) continue;
  file.body = Buffer.from(file.body.toString().replace(/(href|src)="([\w-]+\.(?:css|js|png))"/g, (all, attr, to) => (files.has(`/${to}`) ? `${attr}="${to}?v=${mark(to)}"` : all)));
}
files.set('/', files.get('/index.html'));
files.set('/dashboard', files.get('/dashboard.html'));

function fail(res, status, error) {
  if (res.headersSent) return res.destroy();
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SAFE });
  return res.end(JSON.stringify({ error }));
}

function forward(req, res) {
  if (!BOT_API) return fail(res, 503, 'offline');
  const { origin, host, cookie } = req.headers;
  if (origin && origin.replace(/^https?:\/\//, '') !== host) return fail(res, 403, 'no-access');
  // Railway puts the visitor's real address in x-real-ip; the bot uses it only to limit repeated requests
  const headers = { 'x-client-ip': req.headers['x-real-ip'] || req.socket.remoteAddress };
  if (cookie) headers.cookie = cookie;
  for (const h of ['content-type', 'content-length', 'x-dashboard']) if (req.headers[h]) headers[h] = req.headers[h];
  const up = http.request(new URL(req.url, BOT_API), { method: req.method, headers, timeout: 25000 }, r => {
    const out = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SAFE };
    if (r.headers['set-cookie']) out['Set-Cookie'] = r.headers['set-cookie'];
    res.writeHead(r.statusCode, out);
    r.pipe(res);
  });
  up.on('timeout', () => up.destroy(new Error('timeout')));
  up.on('error', () => fail(res, 502, 'offline'));
  res.on('close', () => up.destroy());
  return req.pipe(up);
}

// Tells the bot that someone opened a page, so its owner can see how many visits the site gets. Link previews and bots don't count.
const ROBOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|curl|wget|python|node|claude-user|headless/i;
function countVisit(req, file) {
  const agent = req.headers['user-agent'] || '';
  if (!BOT_API || req.method !== 'GET' || !file.type.startsWith('text/html') || !agent || ROBOT.test(agent)) return;
  const up = http.request(new URL('/api/visit', BOT_API), { method: 'POST', timeout: 5000, headers: { 'x-dashboard': '1', 'x-site-visit': '1', 'x-client-ip': req.headers['x-real-ip'] || req.socket.remoteAddress } }, r => r.resume());
  up.on('timeout', () => up.destroy());
  up.on('error', () => {}); // a missed count must never break the page
  up.end();
}

http.createServer((req, res) => {
  if (/^\/api\/[\w/?=&%.+-]*$/.test(req.url)) return forward(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  const file = files.get(req.url.split('?')[0]);
  if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
  countVisit(req, file);
  res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': file.body.length, 'Cache-Control': file.type.startsWith('text/html') || file.type.startsWith('application/json') ? 'no-cache' : 'public, max-age=300', ...SAFE });
  return res.end(req.method === 'HEAD' ? undefined : file.body);
}).listen(process.env.PORT || 3000, () => console.log('Website is up'));
