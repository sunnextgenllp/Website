/* SunNext Gen store - API core.
   Every endpoint lives here once. The Node server runs it over SQLite;
   the browser demo runs the same code over localStorage when no server answers. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./commerce.js'));
  else root.Core = factory(root.Commerce);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
  const bad = m => { throw new HttpError(400, m); };
  const phone10 = p => String(p || '').replace(/\D/g, '').slice(-10);
  const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
  const need = (o, keys) => { for (const k of keys) if (!str(o[k])) bad('Missing ' + k); };
  const isPhone = p => /^[6-9]\d{9}$/.test(phone10(p));
  const isPin = p => /^[1-9]\d{5}$/.test(String(p || ''));

  // ---- Section: auth ---------------------------------------------------------
  async function who(repo, req) {
    const t = req.token && await repo.token.verify(req.token);
    return { tier: t?.tier || 'retail', dealerId: t?.dealerId || null, phone: t?.phone || null,
             admin: !!(req.adminKey && await repo.isAdmin(req.adminKey)) };
  }
  const adminOnly = me => { if (!me.admin) throw new HttpError(401, 'Please log in to the back office'); };
  // Five wrong passwords for one email lock it for 15 minutes.
  const fails = new Map();
  const locked = email => (fails.get(email) || []).filter(t => Date.now() - t < 9e5).length >= 5;
  const strong = pw => typeof pw === 'string' && pw.length >= 10 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
  const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''));

  // ---- Section: catalog ------------------------------------------------------
  async function productsFor(repo, tier) {
    return (await repo.products.list()).map(p => C.publicProduct(p, tier));
  }
  async function linesFrom(repo, items) {
    if (!Array.isArray(items) || !items.length) bad('Add at least one item');
    const all = await repo.products.list();
    return items.slice(0, 60).map(i => {
      const product = all.find(p => p.sku === i.sku);
      if (!product) bad('Unknown product ' + str(i.sku, 40));
      return { product, qty: Math.min(10000, Math.max(1, Math.floor(+i.qty || 1))) };
    });
  }

  // ---- Section: route table --------------------------------------------------
  const routes = [
    ['GET', '/api/products', async (repo, req, me) => ({ products: await productsFor(repo, me.tier), tier: me.tier })],

    ['GET', '/api/products/:slug', async (repo, req, me) => {
      const p = (await productsFor(repo, me.tier)).find(x => x.slug === req.params.slug || x.sku === req.params.slug);
      if (!p) throw new HttpError(404, 'Product not found');
      return { product: p };
    }],

    ['POST', '/api/kit', async (repo, req, me) => {
      const kit = C.kitBOM(req.body || {});
      const all = await productsFor(repo, me.tier);
      const lines = kit.lines.map(l => ({ ...l, product: all.find(p => p.sku === l.sku) || null }));
      const priced = lines.filter(l => l.product?.unitPrice);
      return { ...kit, lines, subtotal: C.round2(priced.reduce((s, l) => s + l.product.unitPrice * l.qty, 0)),
               onRequest: lines.filter(l => !l.product?.unitPrice).map(l => l.sku) };
    }],

    ['POST', '/api/savings', async (repo, req) => C.savings(req.body || {})],

    ['POST', '/api/cart/price', async (repo, req, me) => {
      const b = req.body || {};
      const lines = await linesFrom(repo, b.items);
      const cust = isPhone(b.phone) ? await repo.customers.byPhone(phone10(b.phone)) : null;
      return C.totals({ lines, tier: me.tier, buyerState: str(b.state, 40), redeemPoints: b.redeemPoints,
                        pointsAvailable: cust?.points || 0, payMode: b.payMode });
    }],

    // ---- Section: orders -----------------------------------------------------
    ['POST', '/api/orders', async (repo, req, me) => {
      const b = req.body || {}, c = b.customer || {};
      need(c, ['name', 'phone', 'address', 'city', 'state', 'pin']);
      if (!isPhone(c.phone)) bad('Enter a 10-digit mobile number');
      if (!isPin(c.pin)) bad('Enter a 6-digit PIN code');
      if (!C.STATES.includes(c.state)) bad('Choose a state');
      if (c.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(str(c.gstin).toUpperCase())) bad('GSTIN looks wrong');
      const lines = await linesFrom(repo, b.items);
      const ph = phone10(c.phone);
      const existing = await repo.customers.byPhone(ph);
      const t = C.totals({ lines, tier: me.tier, buyerState: c.state, redeemPoints: b.redeemPoints,
                           pointsAvailable: existing?.points || 0, payMode: b.payMode });
      if (t.onRequest.length) bad('Some items have no price yet: ask for a quote instead (' + t.onRequest.join(', ') + ')');
      const customer = { name: str(c.name, 80), phone: ph, email: str(c.email, 120), gstin: str(c.gstin, 15).toUpperCase(),
        company: str(c.company, 120), address: str(c.address, 300), city: str(c.city, 60), state: c.state, pin: str(c.pin, 6) };
      await repo.customers.upsert({ ...customer, tier: me.tier, points: (existing?.points || 0) - t.redeem });
      const order = { no: await repo.nextOrderNo(), createdAt: repo.now(), customer, tier: me.tier, dealerId: me.dealerId,
        items: t.items, subtotal: t.subtotal, tax: t.tax, taxSplit: t.taxSplit, redeem: t.redeem, total: t.total,
        payMode: t.payMode, payNow: t.payNow, payOnDelivery: t.payOnDelivery, payStatus: 'Unpaid', status: 'Awaiting payment',
        awb: '', note: str(b.note, 500), history: [{ at: repo.now(), status: 'Awaiting payment' }] };
      await repo.orders.insert(order);
      repo.notify('order', order);
      return { order };
    }],

    ['GET', '/api/orders/track', async (repo, req) => {
      const o = await repo.orders.get(str(req.query.no, 20).toUpperCase());
      if (!o || o.customer.phone !== phone10(req.query.phone)) throw new HttpError(404, 'No order with that number and phone');
      const { customer, ...rest } = o;
      return { order: { ...rest, customer: { name: customer.name, city: customer.city } } };
    }],

    // ---- Section: leads, quotes, partners ------------------------------------
    ['POST', '/api/leads', async (repo, req) => {
      const b = req.body || {};
      // Spam rules: a filled hidden field or a form sent within 3 seconds of opening is a bot; drop it quietly.
      if (str(b.website, 200) || (typeof b.t === 'number' && b.t >= 0 && b.t < 3000)) return { lead: { id: 'ok' } };
      need(b, ['name', 'phone']);
      if (!isPhone(b.phone)) bad('Enter a 10-digit mobile number');
      if ((String(b.message || '') + ' ' + String(b.name || '')).split(/https?:\/\/|www\./i).length > 3) bad('Please remove the web links from your message');
      if (b.pin && !isPin(b.pin)) bad('Enter a 6-digit PIN code');
      const lead = { id: repo.id(), createdAt: repo.now(), name: str(b.name, 80), phone: phone10(b.phone), email: str(b.email, 120),
        city: str(b.city, 60), pin: str(b.pin, 6), kind: ['home', 'business', 'installer', 'quote', 'surya-ghar'].includes(b.kind) ? b.kind : 'home',
        billBand: str(b.billBand, 40), message: str(b.message, 1000), source: str(b.source, 40) || 'website',
        items: Array.isArray(b.items) ? b.items.slice(0, 40).map(i => ({ sku: str(i.sku, 40), qty: Math.max(1, +i.qty || 1) })) : [],
        status: 'New' };
      await repo.leads.insert(lead);
      repo.notify('lead', lead);
      return { lead: { id: lead.id } };
    }],

    ['POST', '/api/dealers/apply', async (repo, req) => {
      const b = req.body || {};
      need(b, ['name', 'company', 'phone', 'city', 'state']);
      if (!isPhone(b.phone)) bad('Enter a 10-digit mobile number');
      if (await repo.dealers.byPhone(phone10(b.phone))) bad('This number has already applied');
      const d = { id: repo.id(), createdAt: repo.now(), name: str(b.name, 80), company: str(b.company, 120), phone: phone10(b.phone),
        email: str(b.email, 120), city: str(b.city, 60), state: str(b.state, 40), gstin: str(b.gstin, 15).toUpperCase(),
        kwPerMonth: Math.max(0, +b.kwPerMonth || 0), status: 'Pending', tier: null, code: null };
      await repo.dealers.insert(d);
      repo.notify('dealer', d);
      return { dealer: { id: d.id, status: d.status } };
    }],

    ['POST', '/api/auth/login', async (repo, req) => {
      const b = req.body || {};
      const d = await repo.dealers.byPhone(phone10(b.phone));
      if (!d || d.status !== 'Approved' || !b.code || str(b.code, 12).toUpperCase() !== d.code) throw new HttpError(401, 'Phone or access code is wrong, or the account is not approved yet');
      const token = await repo.token.sign({ dealerId: d.id, tier: d.tier, phone: d.phone });
      return { token, tier: d.tier, name: d.name, company: d.company };
    }],

    ['GET', '/api/me', async (repo, req, me) => {
      const c = me.phone ? await repo.customers.byPhone(me.phone) : null;
      return { tier: me.tier, points: c?.points || 0 };
    }],

    // ---- Section: back-office login (email + password, session cookie) --------
    ['POST', '/api/admin/login', async (repo, req) => {
      const email = str(req.body?.email, 120).toLowerCase(), pw = String(req.body?.password ?? '');
      if (locked(email)) throw new HttpError(429, 'Too many wrong attempts. Try again in 15 minutes or reset the password.');
      if (!emailOk(email) || !(await repo.admins.check(email, pw))) {
        fails.set(email, [...(fails.get(email) || []), Date.now()]);
        throw new HttpError(401, 'Email or password is wrong');
      }
      fails.delete(email);
      return { session: await repo.admins.login(email), email };
    }],
    ['POST', '/api/admin/logout', async (repo, req) => { if (req.adminKey) await repo.admins.logout(req.adminKey); return { ok: true }; }],
    ['GET', '/api/admin/me', async (repo, req, me) => { adminOnly(me); return { email: await repo.admins.emailFor(req.adminKey) }; }],
    ['POST', '/api/admin/forgot', async (repo, req) => {
      const email = str(req.body?.email, 120).toLowerCase();
      if (emailOk(email) && await repo.admins.exists(email)) repo.notify('reset', { email, token: await repo.admins.makeReset(email) });
      return { ok: true };                     // same answer either way, so it does not reveal which emails exist
    }],
    ['POST', '/api/admin/reset', async (repo, req) => {
      if (!strong(req.body?.password)) bad('Use at least 10 characters with letters and numbers');
      const email = await repo.admins.useReset(req.body?.token);
      if (!email) bad('This reset link has expired. Ask for a new one.');
      await repo.admins.setPassword(email, req.body.password);
      return { ok: true };
    }],
    ['POST', '/api/admin/password', async (repo, req, me) => {
      adminOnly(me);
      const email = await repo.admins.emailFor(req.adminKey);
      if (!(await repo.admins.check(email, String(req.body?.current ?? '')))) bad('Current password is wrong');
      if (!strong(req.body?.password)) bad('Use at least 10 characters with letters and numbers');
      await repo.admins.setPassword(email, req.body.password);
      return { ok: true, session: await repo.admins.login(email) };
    }],

    // ---- Section: back office (logged-in admin) -------------------------------
    ['GET', '/api/admin/summary', async (repo, req, me) => {
      adminOnly(me);
      const [orders, leads, dealers, products] = await Promise.all([repo.orders.list(), repo.leads.list(), repo.dealers.list(), repo.products.list()]);
      const live = orders.filter(o => !['Cancelled', 'Returned'].includes(o.status));
      return { orders: orders.length, revenue: C.round2(live.reduce((s, o) => s + o.total, 0)),
        awaitingPayment: orders.filter(o => o.status === 'Awaiting payment').length,
        toShip: orders.filter(o => ['Confirmed', 'Packed'].includes(o.status)).length,
        newLeads: leads.filter(l => l.status === 'New').length, pendingDealers: dealers.filter(d => d.status === 'Pending').length,
        unpriced: products.filter(p => !(p.price > 0)).map(p => p.sku) };
    }],
    ['GET', '/api/admin/orders', async (repo, req, me) => { adminOnly(me); return { orders: await repo.orders.list() }; }],
    ['PATCH', '/api/admin/orders/:no', async (repo, req, me) => {
      adminOnly(me);
      const o = await repo.orders.get(req.params.no);
      if (!o) throw new HttpError(404, 'Order not found');
      const b = req.body || {}, patch = {};
      if (b.status) {
        if (!C.ORDER_STATUSES.includes(b.status)) bad('Unknown status');
        patch.status = b.status;
        patch.history = [...(o.history || []), { at: repo.now(), status: b.status }];
        // Stock leaves on dispatch and comes back on return or cancellation after dispatch.
        if (['Shipped', 'Delivered'].includes(b.status) && !o.stockOut) {
          for (const i of o.items) await repo.products.adjustStock(i.sku, -i.qty);
          patch.stockOut = true;
        }
        if (['Returned', 'Cancelled'].includes(b.status) && o.stockOut) {
          for (const i of o.items) await repo.products.adjustStock(i.sku, i.qty);
          patch.stockOut = false;
        }
        if (b.status === 'Delivered' && !o.pointsCredited) {
          await repo.customers.addPoints(o.customer.phone, Math.floor(o.total * C.CONFIG.pointsEarnPct / 100));
          patch.pointsCredited = true;
        }
      }
      if (b.payStatus) patch.payStatus = ['Unpaid', 'Advance paid', 'Paid', 'Refunded'].includes(b.payStatus) ? b.payStatus : bad('Unknown payment status');
      if (b.awb !== undefined) patch.awb = str(b.awb, 60);
      if (patch.payStatus && ['Paid', 'Advance paid'].includes(patch.payStatus) && o.status === 'Awaiting payment' && !patch.status) {
        patch.status = 'Confirmed';
        patch.history = [...(o.history || []), { at: repo.now(), status: 'Confirmed' }];
      }
      await repo.orders.update(o.no, patch);
      return { order: { ...o, ...patch } };
    }],
    ['GET', '/api/admin/leads', async (repo, req, me) => { adminOnly(me); return { leads: await repo.leads.list() }; }],
    ['PATCH', '/api/admin/leads/:id', async (repo, req, me) => {
      adminOnly(me);
      const s = str(req.body?.status, 20);
      if (!['New', 'Contacted', 'Quoted', 'Won', 'Lost'].includes(s)) bad('Unknown status');
      await repo.leads.update(req.params.id, { status: s });
      return { ok: true };
    }],
    ['GET', '/api/admin/dealers', async (repo, req, me) => { adminOnly(me); return { dealers: await repo.dealers.list() }; }],
    ['POST', '/api/admin/dealers/:id/approve', async (repo, req, me) => {
      adminOnly(me);
      const d = await repo.dealers.get(req.params.id);
      if (!d) throw new HttpError(404, 'Applicant not found');
      const tier = req.body?.tier === 'distributor' ? 'distributor' : 'dealer';
      const code = d.code || repo.code();
      await repo.dealers.update(d.id, { status: 'Approved', tier, code });
      return { dealer: { ...d, status: 'Approved', tier, code } };
    }],
    ['GET', '/api/admin/products', async (repo, req, me) => { adminOnly(me); return { products: await repo.products.list() }; }],
    ['PATCH', '/api/admin/products/:id', async (repo, req, me) => {
      adminOnly(me);
      const b = req.body || {}, patch = {};
      for (const k of ['price', 'dealerPrice', 'distPrice', 'stock']) if (b[k] !== undefined && b[k] !== '') {
        const n = +b[k];
        if (!Number.isFinite(n) || n < 0) bad(k + ' must be a number of 0 or more');
        patch[k] = k === 'stock' ? Math.floor(n) : C.round2(n);
      }
      if (patch.price && patch.dealerPrice > patch.price) bad('Dealer price is above retail');
      if (b.alt !== undefined) {
        const cur = await repo.products.get(req.params.id);
        if (cur?.images?.length) patch.images = cur.images.map((im, i) => i === 0 ? { ...im, alt: str(b.alt, 150) } : im);
      }
      if (!(await repo.products.get(req.params.id))) throw new HttpError(404, 'Product not found');
      await repo.products.update(req.params.id, patch);
      return { product: await repo.products.get(req.params.id) };
    }],
    ['GET', '/api/admin/export/orders.csv', async (repo, req, me) => {
      adminOnly(me);
      return { _type: 'text/csv', _body: C.ordersCsv(await repo.orders.list()) };
    }]
  ];

  const compiled = routes.map(([method, path, fn]) => {
    const keys = [];
    const rx = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    return { method, rx, keys, fn };
  });

  /** req: {method, path, query, body, token, adminKey} -> {status, body} */
  async function handle(repo, req) {
    try {
      for (const r of compiled) {
        const m = r.method === req.method && req.path.match(r.rx);
        if (!m) continue;
        req.params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        req.query = req.query || {};
        const me = await who(repo, req);
        return { status: 200, body: await r.fn(repo, req, me) };
      }
      return { status: 404, body: { error: 'No such endpoint' } };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
      return { status: 500, body: { error: 'Something went wrong' }, cause: e };
    }
  }

  return { handle, HttpError, phone10 };
});
