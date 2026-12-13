// SunNext Gen store - HTTP server (Node 22; sharp and nodemailer are optional extras).
//   ADMIN_EMAIL, ADMIN_PASSWORD  create the first back-office login on first start
//                                (or run: npm run set-admin -- you@example.com)
//   SMTP_USER, SMTP_PASS, ...    email alerts and reset links (see server/mail.js)
//   SECRET     signs dealer login tokens
//   DB_FILE    SQLite file (default data/store.db)
//   BASE_URL   public address used in links, sitemap and the Secure cookie flag
//   PORT       default 8080
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const core = require('../shared/core.js');
const seo = require('./seo.js');
const { open } = require('./db.js');
const { createMailer, notifier } = require('./mail.js');

const COOKIE = 'sn_admin';
const WIDTHS = [480, 960, 1600];

function createServer(opts = {}) {
  const env = opts.env || process.env;
  const base = (opts.baseUrl || env.BASE_URL || 'http://localhost:' + (env.PORT || 8080)).replace(/\/$/, '');
  const mailer = opts.mailer || createMailer(env);
  const alertTo = env.ALERT_TO || env.ADMIN_EMAIL || null;
  const repo = open({ file: opts.dbFile || env.DB_FILE || path.join(__dirname, '..', 'data', 'store.db'),
    secret: opts.secret || env.SECRET || crypto.randomBytes(32).toString('hex') });
  // Alerts go to ALERT_TO, else ADMIN_EMAIL, else the first back-office login.
  repo.notify = notifier(mailer, { alertTo: () => alertTo || repo.admins.first(), baseUrl: base });

  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD && !repo.admins.exists(env.ADMIN_EMAIL)) {
    repo.admins.setPassword(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
    console.log('Back-office login created for ' + env.ADMIN_EMAIL + '. Remove ADMIN_PASSWORD from the environment now.');
  }
  if (!repo.admins.count()) console.log('No back-office login yet: run  npm run set-admin -- you@example.com');

  const root = path.join(__dirname, '..');
  const mediaDir = opts.mediaDir || path.join(root, 'public', 'media');
  const STATIC = { '/': 'public', '/shared/': 'shared', '/data/catalog.json': 'data' };
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
    '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon' };
  const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; img-src 'self' data: https://images.unsplash.com; frame-src https://www.google.com; frame-ancestors 'none'" };
  const secure = base.startsWith('https:');

  // Per-IP limit on writes: 60 POST/PATCH/DELETE requests per 10 minutes.
  const hits = new Map();
  const limited = ip => {
    const now = Date.now(), h = (hits.get(ip) || []).filter(t => now - t < 6e5);
    h.push(now); hits.set(ip, h);
    return h.length > (opts.writeLimit || 60);
  };

  // Enquiries: at most 5 per connection per 10 minutes (spam guard).
  const leadHits = new Map();
  const leadLimited = ip => {
    const now = Date.now(), h = (leadHits.get(ip) || []).filter(t => now - t < 6e5);
    h.push(now); leadHits.set(ip, h);
    return h.length > (opts.leadLimit || 5);
  };

  // ---- Section: responses (gzip + ETag so repeat visits cost nothing) -------
  function send(req, res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
    let buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const headers = { 'Content-Type': type, ...SEC, ...extra };
    if (status === 200 && req.method === 'GET') {
      const tag = '"' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 20) + '"';
      headers.ETag = tag;
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, headers); return res.end(); }
    }
    if (buf.length > 1024 && /text|json|javascript|xml|svg/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      buf = zlib.gzipSync(buf); headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding';
    }
    headers['Content-Length'] = buf.length;
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : buf);
  }

  const readRaw = (req, max) => new Promise((ok, fail) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > max) { fail(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks)));
    req.on('error', fail);
  });
  const readJson = async req => { const b = await readRaw(req, 1e5); return b.length ? JSON.parse(b.toString()) : {}; };

  const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(c => c[0]));
  const setCookie = (sid, maxAge) => `${COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
  // Admin writes must come from this site's own pages.
  const sameOrigin = req => !req.headers.origin || req.headers.origin === base || new URL(req.headers.origin).host === req.headers.host;

  function serveFile(req, res, rel) {
    for (const [prefix, dir] of Object.entries(STATIC)) {
      if (!rel.startsWith(prefix)) continue;
      const sub = prefix === '/' ? rel.slice(1) || 'index.html' : rel.slice(prefix.length) || path.basename(rel);
      const file = path.normalize(path.join(root, dir, decodeURIComponent(sub)));
      if (!file.startsWith(path.join(root, dir))) return false;
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
      const immutable = rel.startsWith('/media/');           // photo names carry a content hash
      send(req, res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'application/octet-stream',
        { 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=300' });
      return true;
    }
    return false;
  }

  // ---- Section: product photos (sharp makes WebP sizes; originals are not kept) --
  async function saveImage(req, id, alt) {
    let sharp;
    try { sharp = require('sharp'); } catch { throw new core.HttpError(501, 'Photo upload needs sharp: run npm install'); }
    const p = repo.products.get(id);
    if (!p) throw new core.HttpError(404, 'Product not found');
    const raw = await readRaw(req, 8e6).catch(() => { throw new core.HttpError(413, 'Photo must be under 8 MB'); });
    let meta;
    try { meta = await sharp(raw).metadata(); } catch { throw new core.HttpError(400, 'That file is not a JPG, PNG or WebP photo'); }
    if (meta.width < 480) throw new core.HttpError(400, 'Photo must be at least 480 pixels wide (1600 or more is best)');
    fs.mkdirSync(mediaDir, { recursive: true });
    const name = p.slug + '-' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 8);
    const widths = WIDTHS.filter(w => w <= meta.width);
    let h = 0;
    for (const w of widths) {
      const info = await sharp(raw).rotate().resize({ width: w }).webp({ quality: 78 }).toFile(path.join(mediaDir, `${name}-${w}.webp`));
      if (w === widths[widths.length - 1]) h = info.height;
    }
    const img = { base: '/media/' + name, widths, w: widths[widths.length - 1], h,
                  alt: String(alt || '').trim().slice(0, 150) || p.name };
    repo.products.update(id, { images: [img, ...(p.images || [])].slice(0, 6) });
    return { product: repo.products.get(id) };
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    try {
      if (p.startsWith('/api/')) {
        if (req.method !== 'GET' && limited(req.socket.remoteAddress)) return send(req, res, 429, { error: 'Too many requests, try again in a few minutes' });
        if (req.method === 'POST' && url.pathname === '/api/leads' && leadLimited(req.socket.remoteAddress)) return send(req, res, 429, { error: 'Too many enquiries from this connection. Please call or WhatsApp us instead.' });
        const sid = cookies(req)[COOKIE] || null;
        if (p.startsWith('/api/admin/') && req.method !== 'GET' && !sameOrigin(req)) return send(req, res, 403, { error: 'Blocked: request from another site' });

        const img = p.match(/^\/api\/admin\/products\/([^/]+)\/image$/);
        if (img && req.method === 'POST') {
          if (!repo.isAdmin(sid)) return send(req, res, 401, { error: 'Please log in to the back office' });
          try { return send(req, res, 200, await saveImage(req, decodeURIComponent(img[1]), url.searchParams.get('alt'))); }
          catch (e) { if (e instanceof core.HttpError) return send(req, res, e.status, { error: e.message }); throw e; }
        }
        if (img && req.method === 'DELETE') {
          if (!repo.isAdmin(sid)) return send(req, res, 401, { error: 'Please log in to the back office' });
          const prod = repo.products.get(decodeURIComponent(img[1]));
          if (!prod) return send(req, res, 404, { error: 'Product not found' });
          const n = +url.searchParams.get('n') || 0;
          repo.products.update(prod.id, { images: prod.images.filter((_, i) => i !== n) });
          return send(req, res, 200, { product: repo.products.get(prod.id) });
        }

        let body = {};
        if (['POST', 'PATCH'].includes(req.method)) {
          try { body = await readJson(req); } catch { return send(req, res, 400, { error: 'Request body must be JSON under 100 KB' }); }
        }
        const r = await core.handle(repo, { method: req.method, path: p, query: Object.fromEntries(url.searchParams), body,
          token: (req.headers.authorization || '').replace(/^Bearer /, '') || null, adminKey: sid });
        if (r.cause) console.error(r.cause);
        const extra = {};
        if (r.body?.session) { extra['Set-Cookie'] = setCookie(r.body.session, 8 * 3600); delete r.body.session; }
        if (p === '/api/admin/logout') extra['Set-Cookie'] = setCookie('', 0);
        if (p.startsWith('/api/admin/')) extra['Cache-Control'] = 'no-store';
        if (r.body?._type) return send(req, res, r.status, r.body._body, r.body._type + '; charset=utf-8',
          { ...extra, 'Content-Disposition': 'attachment; filename="sunnext-store-orders.csv"' });
        return send(req, res, r.status, r.body, undefined, extra);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(req, res, 405, { error: 'Method not allowed' });
      const products = repo.products.list();
      if (p.startsWith('/p/')) {
        const prod = products.find(x => x.slug === p.slice(3));
        return prod ? send(req, res, 200, seo.productPage(prod, base), TYPES['.html']) : send(req, res, 404, 'Not found', 'text/plain');
      }
      const city = seo.CITIES.find(c => p === '/solar-structure-manufacturer-in-' + c[0]);
      if (city) return send(req, res, 200, seo.cityPage(city, products, base), TYPES['.html']);
      if (p === '/about') return send(req, res, 200, seo.aboutPage(base), TYPES['.html']);
      if (p === '/contact') return send(req, res, 200, seo.contactPage(base), TYPES['.html']);
      if (p === '/sitemap.xml') return send(req, res, 200, seo.sitemap(products, base), 'application/xml');
      if (p === '/robots.txt') return send(req, res, 200, seo.robots(base), 'text/plain');
      if (p === '/llms.txt') return send(req, res, 200, seo.llms(products, base), 'text/plain; charset=utf-8');
      if (p.startsWith('/media/')) {
        const f = path.join(mediaDir, path.basename(p));
        if (fs.existsSync(f)) return send(req, res, 200, fs.readFileSync(f), 'image/webp', { 'Cache-Control': 'public, max-age=31536000, immutable' });
      }
      if (serveFile(req, res, p)) return;
      send(req, res, 404, 'Not found', 'text/plain');
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(req, res, 500, { error: 'Something went wrong' });
    }
  });
  server.repo = repo;
  return server;
}

if (require.main === module) {
  const port = +process.env.PORT || 8080;
  createServer().listen(port, () => console.log(`SunNext store on http://localhost:${port}  (back office: /admin.html)`));
}

module.exports = { createServer };
