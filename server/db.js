// SunNext Gen store - data layer (SQLite, built into Node 22).
// Implements the repository interface that shared/core.js calls.
'use strict';
const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, sku TEXT UNIQUE NOT NULL, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  category TEXT, hsn TEXT, unit TEXT, price REAL, dealer_price REAL, dist_price REAL,
  gst REAL DEFAULT 18, stock INTEGER DEFAULT 0, variants TEXT, descr TEXT);
CREATE TABLE IF NOT EXISTS customers (
  phone TEXT PRIMARY KEY, name TEXT, email TEXT, gstin TEXT, company TEXT, address TEXT,
  city TEXT, state TEXT, pin TEXT, tier TEXT, points INTEGER DEFAULT 0, updated_at TEXT);
CREATE TABLE IF NOT EXISTS orders (
  no TEXT PRIMARY KEY, created_at TEXT, phone TEXT, status TEXT, pay_status TEXT, total REAL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS order_items (
  order_no TEXT REFERENCES orders(no), sku TEXT, name TEXT, qty INTEGER, price REAL, gst REAL, amount REAL);
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY, created_at TEXT, phone TEXT, kind TEXT, status TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dealers (
  id TEXT PRIMARY KEY, created_at TEXT, phone TEXT UNIQUE, status TEXT, tier TEXT, code TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER);
CREATE TABLE IF NOT EXISTS admins (email TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, updated_at TEXT);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS resets (token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS orders_phone ON orders(phone);
CREATE INDEX IF NOT EXISTS leads_status ON leads(status);`;

// Passwords: scrypt with a random salt per account; never stored or logged in plain text.
const hashPw = (pw, salt) => crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function open({ file, secret, notify = () => {} }) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;' + SCHEMA);

  // Seed the catalog from data/catalog.json the first time (exported from the CRM).
  try { db.exec('ALTER TABLE products ADD COLUMN images TEXT'); } catch { /* column exists */ }
  if (!db.prepare('SELECT COUNT(*) n FROM products').get().n) {
    const cat = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'catalog.json'), 'utf8'));
    const ins = db.prepare(`INSERT INTO products (id,sku,slug,name,category,hsn,unit,price,dealer_price,dist_price,gst,stock,variants,descr,images)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    for (const p of cat) ins.run(p.id, p.sku, p.slug, p.name, p.category ?? null, p.hsn ?? null, p.unit ?? 'pcs',
      p.price ?? null, p.dealerPrice ?? null, p.distPrice ?? null, p.gst ?? 18, p.stock ?? 0, p.variants ?? null, p.desc ?? null,
      p.images ? JSON.stringify(p.images) : null);
  }

  const prod = r => r && ({ id: r.id, sku: r.sku, slug: r.slug, name: r.name, category: r.category, hsn: r.hsn, unit: r.unit,
    price: r.price, dealerPrice: r.dealer_price, distPrice: r.dist_price, gst: r.gst, stock: r.stock, variants: r.variants, desc: r.descr,
    images: r.images ? JSON.parse(r.images) : [] });
  const cust = r => r && ({ ...r, updated_at: undefined });
  const json = r => r && JSON.parse(r.data);
  const now = () => new Date().toISOString();
  const tx = fn => (...a) => { db.exec('BEGIN'); try { const v = fn(...a); db.exec('COMMIT'); return v; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  const b64 = s => Buffer.from(s).toString('base64url');
  const sig = s => crypto.createHmac('sha256', secret).update(s).digest('base64url');

  const repo = {
    now, id: () => crypto.randomUUID(),
    code: () => crypto.randomBytes(4).toString('hex').toUpperCase(),
    notify,
    // An admin credential is a session id from the login cookie.
    isAdmin: sid => {
      if (typeof sid !== 'string' || sid.length !== 64) return false;
      const r = db.prepare('SELECT email, expires FROM sessions WHERE id=?').get(sha(sid));
      return !!r && r.expires > Date.now();
    },
    admins: {
      count: () => db.prepare('SELECT COUNT(*) n FROM admins').get().n,
      first: () => db.prepare('SELECT email FROM admins ORDER BY rowid LIMIT 1').get()?.email || null,
      exists: email => !!db.prepare('SELECT 1 FROM admins WHERE email=?').get(String(email).toLowerCase()),
      setPassword: (email, pw) => {
        const salt = crypto.randomBytes(16).toString('hex');
        db.prepare(`INSERT INTO admins(email,salt,hash,updated_at) VALUES(?,?,?,?) ON CONFLICT(email) DO UPDATE SET salt=excluded.salt,hash=excluded.hash,updated_at=excluded.updated_at`)
          .run(String(email).toLowerCase(), salt, hashPw(pw, salt), now());
        db.prepare('DELETE FROM sessions WHERE email=?').run(String(email).toLowerCase());
      },
      check: (email, pw) => {
        const r = db.prepare('SELECT salt, hash FROM admins WHERE email=?').get(String(email).toLowerCase());
        const h = hashPw(pw, r ? r.salt : 'no-such-user-salt');      // same work either way, so timing reveals nothing
        return !!r && crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(r.hash, 'hex'));
      },
      login: email => {
        const sid = crypto.randomBytes(32).toString('hex');
        db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());
        db.prepare('INSERT INTO sessions(id,email,expires) VALUES(?,?,?)').run(sha(sid), String(email).toLowerCase(), Date.now() + 8 * 36e5);
        return sid;
      },
      emailFor: sid => db.prepare('SELECT email FROM sessions WHERE id=?').get(sha(String(sid)))?.email || null,
      logout: sid => db.prepare('DELETE FROM sessions WHERE id=?').run(sha(String(sid))),
      makeReset: email => {
        const t = crypto.randomBytes(32).toString('hex');
        db.prepare('INSERT INTO resets(token_hash,email,expires) VALUES(?,?,?)').run(sha(t), String(email).toLowerCase(), Date.now() + 36e5);
        return t;
      },
      useReset: t => {
        const r = db.prepare('SELECT email, expires FROM resets WHERE token_hash=?').get(sha(String(t)));
        db.prepare('DELETE FROM resets WHERE token_hash=?').run(sha(String(t)));
        return r && r.expires > Date.now() ? r.email : null;
      }
    },
    token: {
      sign: payload => { const body = b64(JSON.stringify({ ...payload, exp: Date.now() + 30 * 864e5 })); return body + '.' + sig(body); },
      verify: t => {
        const [body, s] = String(t).split('.');
        if (!body || !s || s.length !== sig(body).length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(sig(body)))) return null;
        const p = JSON.parse(Buffer.from(body, 'base64url').toString());
        return p.exp > Date.now() ? p : null;
      }
    },
    nextOrderNo: tx(() => {
      db.prepare(`INSERT INTO counters(name,value) VALUES('order',1000) ON CONFLICT(name) DO NOTHING`).run();
      db.prepare(`UPDATE counters SET value=value+1 WHERE name='order'`).run();
      return 'W-' + db.prepare(`SELECT value FROM counters WHERE name='order'`).get().value;
    }),

    products: {
      list: () => db.prepare('SELECT * FROM products ORDER BY rowid').all().map(prod),
      get: id => prod(db.prepare('SELECT * FROM products WHERE id=?').get(id)),
      update: (id, p) => {
        const cols = { price: 'price', dealerPrice: 'dealer_price', distPrice: 'dist_price', stock: 'stock', images: 'images' };
        for (const [k, v] of Object.entries(p)) if (cols[k]) db.prepare(`UPDATE products SET ${cols[k]}=? WHERE id=?`).run(k === 'images' ? JSON.stringify(v) : v, id);
      },
      adjustStock: (sku, d) => db.prepare('UPDATE products SET stock=stock+? WHERE sku=?').run(d, sku)
    },
    customers: {
      byPhone: ph => cust(db.prepare('SELECT * FROM customers WHERE phone=?').get(ph)),
      upsert: c => db.prepare(`INSERT INTO customers(phone,name,email,gstin,company,address,city,state,pin,tier,points,updated_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name,email=excluded.email,gstin=excluded.gstin,
        company=excluded.company,address=excluded.address,city=excluded.city,state=excluded.state,pin=excluded.pin,tier=excluded.tier,
        points=excluded.points,updated_at=excluded.updated_at`).run(c.phone, c.name, c.email, c.gstin, c.company, c.address, c.city,
        c.state, c.pin, c.tier, Math.max(0, c.points | 0), now()),
      addPoints: (ph, n) => db.prepare('UPDATE customers SET points=points+? WHERE phone=?').run(n, ph)
    },
    orders: {
      insert: tx(o => {
        db.prepare('INSERT INTO orders(no,created_at,phone,status,pay_status,total,data) VALUES(?,?,?,?,?,?,?)')
          .run(o.no, o.createdAt, o.customer.phone, o.status, o.payStatus, o.total, JSON.stringify(o));
        const li = db.prepare('INSERT INTO order_items(order_no,sku,name,qty,price,gst,amount) VALUES(?,?,?,?,?,?,?)');
        for (const i of o.items) li.run(o.no, i.sku, i.name, i.qty, i.price, i.gst, i.amount);
      }),
      get: no => json(db.prepare('SELECT data FROM orders WHERE no=?').get(no)),
      list: () => db.prepare('SELECT data FROM orders ORDER BY created_at DESC').all().map(json),
      update: (no, patch) => {
        const o = { ...repo.orders.get(no), ...patch };
        db.prepare('UPDATE orders SET status=?,pay_status=?,data=? WHERE no=?').run(o.status, o.payStatus, JSON.stringify(o), no);
      }
    },
    leads: {
      insert: l => db.prepare('INSERT INTO leads(id,created_at,phone,kind,status,data) VALUES(?,?,?,?,?,?)')
        .run(l.id, l.createdAt, l.phone, l.kind, l.status, JSON.stringify(l)),
      list: () => db.prepare('SELECT data FROM leads ORDER BY created_at DESC').all().map(json),
      update: (id, patch) => {
        const l = json(db.prepare('SELECT data FROM leads WHERE id=?').get(id));
        if (!l) return;
        Object.assign(l, patch);
        db.prepare('UPDATE leads SET status=?,data=? WHERE id=?').run(l.status, JSON.stringify(l), id);
      }
    },
    dealers: {
      insert: d => db.prepare('INSERT INTO dealers(id,created_at,phone,status,tier,code,data) VALUES(?,?,?,?,?,?,?)')
        .run(d.id, d.createdAt, d.phone, d.status, d.tier, d.code, JSON.stringify(d)),
      list: () => db.prepare('SELECT data FROM dealers ORDER BY created_at DESC').all().map(json),
      get: id => json(db.prepare('SELECT data FROM dealers WHERE id=?').get(id)),
      byPhone: ph => json(db.prepare('SELECT data FROM dealers WHERE phone=?').get(ph)),
      update: (id, patch) => {
        const d = { ...repo.dealers.get(id), ...patch };
        db.prepare('UPDATE dealers SET status=?,tier=?,code=?,data=? WHERE id=?').run(d.status, d.tier, d.code, JSON.stringify(d), id);
      }
    },
    close: () => db.close()
  };
  return repo;
}

module.exports = { open, SCHEMA };
