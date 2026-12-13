// End-to-end tests of the HTTP API, SEO pages and business rules. Run: npm test
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../server/server.js');

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let srv, base;
const EMAIL = 'owner@store.example', PASS = 'test-pass-2468';
const sent = [];                                  // fake mailer: keeps every email instead of sending
const mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sn-media-'));
before(() => new Promise(ok => {
  srv = createServer({ dbFile: ':memory:', secret: 'test-secret', baseUrl: 'https://store.example', mediaDir, writeLimit: 1000, leadLimit: 1000,
    env: { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD: PASS }, mailer: { configured: true, send: m => sent.push(m) } });
  srv.listen(0, async () => {
    base = 'http://127.0.0.1:' + srv.address().port;
    const r = await fetch(base + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASS }) });
    admin.Cookie = r.headers.get('set-cookie').split(';')[0];
    ok();
  });
}));
after(() => new Promise(ok => srv.close(ok)));

const call = async (method, path, body, headers = {}) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body && JSON.stringify(body) });
  const type = r.headers.get('content-type') || '';
  return { status: r.status, body: type.includes('json') ? await r.json() : await r.text(), headers: r.headers };
};
const admin = {};                                // filled with the session cookie after login
const buyer = { name: 'Test Buyer', phone: '9876543210', address: '12 Test Road', city: 'Jaipur', state: 'Rajasthan', pin: '302001' };

test('catalog shows retail prices and hides trade prices', async () => {
  const { status, body } = await call('GET', '/api/products');
  assert.equal(status, 200);
  assert.equal(body.products.length, 102);
  const kit = body.products.find(p => p.sku === 'SNG-KIT2-HDG');
  assert.equal(kit.unitPrice, 9400);
  assert.equal(kit.dealerPrice, undefined);
  assert.equal(kit.distPrice, undefined);
  assert.equal(body.products.find(p => p.sku === 'SNG-EK1').unitPrice, null);
  assert.equal(body.products.find(p => p.sku === 'SNG-ACC').unitPrice, null);
  assert.equal(body.products.find(p => p.sku === 'SNG-ACDB-1P').images[0].base, 'img/products/acdb-single-phase');
});

test('kit builder sizes a 3 kW single-phase roof', async () => {
  const { body } = await call('POST', '/api/kit', { kw: 3, phase: 1, panelW: 540 });
  assert.equal(body.panels, 6);
  const q = sku => body.lines.find(l => l.sku === sku)?.qty;
  assert.equal(q('SNG-KIT2-HDG'), 3);
  assert.equal(q('SNG-DCDB-11'), 1);
  assert.equal(q('SNG-ACDB-1P'), 1);
  assert.ok(body.onRequest.includes('SNG-EK1'));
  assert.equal(body.subtotal, 3 * 9400 + 1230 + 1500 + 3 * 840 + 4 * 25);
});

test('order: GST, partial COD rules and price-on-request guard', async () => {
  const items = [{ sku: 'SNG-SP-DCSPD', qty: 2 }, { sku: 'SNG-SP-MC4', qty: 10 }];
  const t = (await call('POST', '/api/cart/price', { items, state: 'Rajasthan', payMode: 'partial-cod' })).body;
  assert.equal(t.subtotal, 1360);
  assert.equal(t.tax, 244.8);
  assert.equal(t.total, 1604.8);
  assert.equal(t.payNow, 81);                    // 5% of 1604.8 rounded up, above the Rs 45 minimum
  const heavy = (await call('POST', '/api/cart/price', { items: [{ sku: 'SNG-KIT2-HDG', qty: 1 }], payMode: 'partial-cod' })).body;
  assert.equal(heavy.cod.allowed, false);
  assert.equal(heavy.payMode, 'prepaid');
  const r = await call('POST', '/api/orders', { items: [{ sku: 'SNG-EK1', qty: 1 }], customer: buyer });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /no price/);
  const bad = await call('POST', '/api/orders', { items, customer: { ...buyer, pin: '12' } });
  assert.equal(bad.status, 400);
});

test('order lifecycle: place, track, ship (stock), deliver (points), export', async () => {
  const { body } = await call('POST', '/api/orders', { items: [{ sku: 'SNG-SP-DCSPD', qty: 2 }], customer: buyer });
  const no = body.order.no;
  assert.match(no, /^W-\d+$/);
  assert.equal(body.order.status, 'Awaiting payment');
  assert.equal((await call('GET', `/api/orders/track?no=${no}&phone=9999999999`)).status, 404);
  const tr = await call('GET', `/api/orders/track?no=${no}&phone=${buyer.phone}`);
  assert.equal(tr.body.order.customer.phone, undefined);
  assert.equal((await call('PATCH', `/api/admin/orders/${no}`, { payStatus: 'Paid' })).status, 401);
  const paid = await call('PATCH', `/api/admin/orders/${no}`, { payStatus: 'Paid' }, admin);
  assert.equal(paid.body.order.status, 'Confirmed');
  await call('PATCH', `/api/admin/orders/${no}`, { status: 'Shipped' }, admin);
  await call('PATCH', `/api/admin/orders/${no}`, { status: 'Shipped' }, admin);
  const stock = (await call('GET', '/api/admin/products', null, admin)).body.products.find(p => p.sku === 'SNG-SP-DCSPD').stock;
  assert.equal(stock, -2);                       // taken once, even when marked Shipped twice
  await call('PATCH', `/api/admin/orders/${no}`, { status: 'Delivered' }, admin);
  const csv = await call('GET', '/api/admin/export/orders.csv', null, admin);
  assert.match(csv.body.split('\n')[0], /^Order number,Order date,Customer name,Phone/);
  assert.ok(csv.body.includes(no));
});

test('partner: apply, approve, log in, see dealer prices', async () => {
  const ap = await call('POST', '/api/dealers/apply', { name: 'A Kumar', company: 'Kumar Solar', phone: '9812345678', city: 'Jaipur', state: 'Rajasthan' });
  assert.equal(ap.status, 200);
  assert.equal((await call('POST', '/api/dealers/apply', { name: 'A', company: 'B', phone: '9812345678', city: 'C', state: 'D' })).status, 400);
  assert.equal((await call('POST', '/api/auth/login', { phone: '9812345678', code: 'X' })).status, 401);
  const appr = await call('POST', `/api/admin/dealers/${ap.body.dealer.id}/approve`, { tier: 'dealer' }, admin);
  const login = await call('POST', '/api/auth/login', { phone: '9812345678', code: appr.body.dealer.code });
  assert.equal(login.body.tier, 'dealer');
  const prods = await call('GET', '/api/products', null, { Authorization: 'Bearer ' + login.body.token });
  assert.equal(prods.body.products.find(p => p.sku === 'SNG-KIT2-HDG').unitPrice, 8200);
  const forged = await call('GET', '/api/products', null, { Authorization: 'Bearer ' + login.body.token.replace(/.$/, 'x') });
  assert.equal(forged.body.tier, 'retail');
});

test('leads and price edits are validated', async () => {
  assert.equal((await call('POST', '/api/leads', { name: 'X', phone: '123' })).status, 400);
  // spam guards: honeypot and too-fast posts are dropped quietly, link spam is refused
  assert.equal((await call('POST', '/api/leads', { name: 'Bot', phone: '9123456780', website: 'http://spam' })).body.lead.id, 'ok');
  assert.equal((await call('POST', '/api/leads', { name: 'Bot', phone: '9123456780', t: 400 })).body.lead.id, 'ok');
  assert.equal((await call('POST', '/api/leads', { name: 'Spam', phone: '9123456780', message: 'http://a.x http://b.x http://c.x' })).status, 400);
  assert.notEqual((await call('POST', '/api/leads', { name: 'Ravi', phone: '9123456780', t: 9000 })).body.lead.id, 'ok');
  assert.equal((await call('POST', '/api/leads', { name: 'Ravi', phone: '9123456780', pin: '302001', billBand: 'Over 8000', kind: 'surya-ghar' })).status, 200);
  assert.equal((await call('PATCH', '/api/admin/products/bos-ek1', { price: -5 }, admin)).status, 400);
  const ok = await call('PATCH', '/api/admin/products/bos-ek1', { price: 2400, dealerPrice: 2100 }, admin);
  assert.equal(ok.body.product.price, 2400);
});

test('SEO pages, sitemap, robots and static files', async () => {
  const p = await call('GET', '/p/hot-dip-gi-2-panel-mounting-structure-kit');
  assert.equal(p.status, 200);
  assert.match(p.body, /"@type":"Product"/);
  assert.match(p.body, /"price":11092/);         // 9400 + 18% GST
  const c = await call('GET', '/solar-structure-manufacturer-in-jaipur');
  assert.match(c.body, /installers in Jaipur/);
  assert.match((await call('GET', '/sitemap.xml')).body, /https:\/\/store\.example\/p\//);
  assert.match((await call('GET', '/robots.txt')).body, /Disallow: \/api\//);
  assert.equal((await call('GET', '/shared/commerce.js')).status, 200);
  assert.equal((await call('GET', '/data/catalog.json')).status, 200);
  assert.equal((await call('GET', '/../server/db.js')).status, 404);
  assert.equal((await call('GET', '/%2e%2e/server/db.js')).status, 404);
});

test('back-office login: cookie, wrong password, lockout, logout', async () => {
  const r = await fetch(base + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASS }) });
  const cookie = r.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/); assert.match(cookie, /Secure/);
  const body = await r.json();
  assert.equal(body.session, undefined);          // the session id never reaches page scripts
  const c = { Cookie: cookie.split(';')[0] };
  assert.equal((await call('GET', '/api/admin/me', null, c)).body.email, EMAIL);
  assert.equal((await call('GET', '/api/admin/orders')).status, 401);
  assert.equal((await call('GET', '/api/admin/orders', null, { 'X-Admin-Key': 'guess' })).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/admin/login', { email: 'x@y.in', password: 'nope' })).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { email: 'x@y.in', password: 'nope' })).status, 429);
  assert.equal((await call('POST', '/api/admin/logout', {}, c)).status, 200);
  assert.equal((await call('GET', '/api/admin/me', null, c)).status, 401);
  assert.equal((await call('PATCH', '/api/admin/products/bos-ek1', { stock: 1 }, { ...admin, Origin: 'https://evil.example' })).status, 403);
});

test('forgot password emails a one-time link; password change works', async () => {
  sent.length = 0;
  await call('POST', '/api/admin/forgot', { email: 'nobody@x.in' });
  assert.equal(sent.length, 0);
  assert.equal((await call('POST', '/api/admin/forgot', { email: EMAIL })).body.ok, true);
  assert.equal(sent[0].to, EMAIL);
  const token = sent[0].text.match(/reset=([0-9a-f]{64})/)[1];
  assert.equal((await call('POST', '/api/admin/reset', { token, password: 'short' })).status, 400);
  const NEW = 'new-pass-13579';
  assert.equal((await call('POST', '/api/admin/reset', { token, password: NEW })).status, 200);
  assert.equal((await call('POST', '/api/admin/reset', { token, password: NEW })).status, 400);   // one use only
  assert.equal((await call('POST', '/api/admin/login', { email: EMAIL, password: PASS })).status, 401);
  const r = await fetch(base + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: NEW }) });
  admin.Cookie = r.headers.get('set-cookie').split(';')[0];
  const ch = await call('POST', '/api/admin/password', { current: NEW, password: PASS }, admin);
  assert.equal(ch.status, 200);
  admin.Cookie = ch.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('GET', '/api/admin/me', null, admin)).status, 200);
});

test('new orders and enquiries email the owner', async () => {
  sent.length = 0;
  await call('POST', '/api/orders', { items: [{ sku: 'SNG-SP-MC4', qty: 4 }], customer: buyer });
  await call('POST', '/api/leads', { name: 'Meena', phone: '9123456781', kind: 'quote', message: '50 kits' });
  assert.match(sent[0].subject, /^New order W-\d+/);
  assert.equal(sent[0].to, EMAIL);
  assert.match(sent[1].subject, /quote enquiry from Meena/);
});

test('photo upload makes WebP sizes used on the product page', async () => {
  let sharp; try { sharp = require('sharp'); } catch { return; }   // optional extra
  const jpg = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#1636b8' } }).jpeg().toBuffer();
  const up = await fetch(base + '/api/admin/products/bos-kit2-hdg/image?alt=' + encodeURIComponent('HDG 2-panel kit on a roof'),
    { method: 'POST', headers: { ...admin, 'Content-Type': 'image/jpeg' }, body: jpg });
  assert.equal(up.status, 200);
  const img = (await up.json()).product.images[0];
  assert.deepEqual(img.widths, [480, 960]);
  assert.equal(img.alt, 'HDG 2-panel kit on a roof');
  const f = await fetch(base + img.base + '-960.webp');
  assert.equal(f.headers.get('content-type'), 'image/webp');
  assert.match(f.headers.get('cache-control'), /immutable/);
  const page = await call('GET', '/p/hot-dip-gi-2-panel-mounting-structure-kit');
  assert.match(page.body, /"image":\["https:\/\/store\.example\/media\//);
  assert.match(page.body, /og:image/);
  const pub = (await call('GET', '/api/products')).body.products.find(p => p.sku === 'SNG-KIT2-HDG');
  assert.equal(pub.images[0].alt, 'HDG 2-panel kit on a roof');
  const notImg = await fetch(base + '/api/admin/products/bos-kit2-hdg/image', { method: 'POST', headers: admin, body: 'hello' });
  assert.equal(notImg.status, 400);
  assert.equal((await fetch(base + '/api/admin/products/bos-kit2-hdg/image', { method: 'POST', body: jpg })).status, 401);
});

test('pages are gzipped and cached with ETags', async () => {
  const r = await fetch(base + '/store.css', { headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(r.headers.get('content-encoding'), 'gzip');
  const tag = r.headers.get('etag');
  assert.ok(tag);
  assert.equal((await fetch(base + '/store.css', { headers: { 'If-None-Match': tag } })).status, 304);
});

test('brand pages: About, Contact, business schema, Haryana GST split', async () => {
  const a = await call('GET', '/about');
  assert.equal(a.status, 200);
  assert.match(a.body, /"@type":\["Organization","LocalBusiness"\]/);
  assert.match(a.body, /"postalCode":"125001"/);
  assert.match(a.body, /ISO 9001:2015/);
  assert.match(a.body, /DIPP275521/);
  assert.match(a.body, /UDYAM-HR-06-0090345/);
  assert.match(a.body, /BNI.*Pragati/);
  assert.match(a.body, /"hasMap":"https:\/\/maps\.google\.com\/\?cid=14298327436145088769"/);
  assert.match((await call('GET', '/contact')).body, /google\.com\/maps\/embed/);
  assert.match(a.body, /linkedin\.com\/company\/sunnextgenllp/);
  assert.match(a.body, /"taxID":"06AFXFS0395C1ZN"/);
  assert.match(a.body, /GSTIN 06AFXFS0395C1ZN/);
  assert.match((await call('GET', '/contact')).body, /info@sunnextgen\.com/);
  assert.equal((await call('GET', '/solar-structure-manufacturer-in-hisar')).status, 200);
  const sm = (await call('GET', '/sitemap.xml')).body;
  assert.match(sm, /\/about</); assert.match(sm, /in-hisar</);
  const local = (await call('POST', '/api/cart/price', { items: [{ sku: 'SNG-SP-MC4', qty: 10 }], state: 'Haryana' })).body;
  assert.equal(local.taxSplit.igst, undefined);
  assert.equal(local.taxSplit.cgst, local.taxSplit.sgst);
  const other = (await call('POST', '/api/cart/price', { items: [{ sku: 'SNG-SP-MC4', qty: 10 }], state: 'Rajasthan' })).body;
  assert.ok(other.taxSplit.igst > 0);
});
