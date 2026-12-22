// Small static file server for public/. No dependencies.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };

// Only the files that exist at startup can be served, so no request path ever reaches the disk.
const files = new Map(fs.readdirSync(ROOT).map(name => [`/${name}`, {
  body: fs.readFileSync(path.join(ROOT, name)),
  type: `${TYPES[path.extname(name)] || 'application/octet-stream'}; charset=utf-8`,
}]));
files.set('/', files.get('/index.html'));

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
  const file = files.get(req.url.split('?')[0]);
  if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': file.body.length, 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : file.body);
}).listen(process.env.PORT || 3000, () => console.log('Website is up'));
