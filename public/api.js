/* SunNext Gen store - API client.
   Talks to the Node server when one answers. Otherwise (for example on a static
   preview) it runs the same shared/core.js in the browser over localStorage,
   so every screen still works end to end. */
(function () {
  'use strict';
  const DEMO_KEY = 'sunnext-store-demo-v1';
  const DEMO_EMAIL = 'demo@sunnext.preview', DEMO_PW = 'preview-2025';
  const ss = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } },
               set: (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch { } } };
  let mode = null, demoRepo = null;

  const ls = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage off: keep in memory */ } }
  };

  async function makeDemoRepo() {
    const catalog = await (await fetch('data/catalog.json')).json();
    const S = ls.get(DEMO_KEY, null) || { products: catalog, customers: [], orders: [], leads: [], dealers: [], counter: 1000 };
    // Photos added to the catalogue later reach a saved preview too (unless one was uploaded in the preview).
    // Products added to the catalogue later are appended too.
    for (const c of catalog) {
      const x = S.products.find(p => p.sku === c.sku);
      if (!x) S.products.push(c);
      else if (c.images?.length && !x.images?.length) x.images = c.images;
    }
    const save = () => ls.set(DEMO_KEY, S);
    const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const byId = (arr, k, v) => arr.find(x => x[k] === v) || null;
    const patch = (arr, k, v, p) => { const x = byId(arr, k, v); if (x) Object.assign(x, p); save(); };
    return {
      now: () => new Date().toISOString(), id: () => rnd(8).toLowerCase(), code: () => rnd(4),
      // Preview only: a made-up login that lives in this browser. The real login is
      // created on the server (npm run set-admin) and is never part of this file.
      isAdmin: sid => !!sid && S.sessions?.includes(sid),
      notify: () => {},
      admins: {
        count: () => 1, first: () => DEMO_EMAIL, exists: e => e === DEMO_EMAIL,
        check: (e, pw) => e === DEMO_EMAIL && pw === (S.demoPw || DEMO_PW),
        login: () => { const sid = rnd(32).toLowerCase(); S.sessions = [...(S.sessions || []), sid].slice(-5); save(); return sid; },
        emailFor: sid => S.sessions?.includes(sid) ? DEMO_EMAIL : null,
        logout: sid => { S.sessions = (S.sessions || []).filter(x => x !== sid); save(); },
        setPassword: (e, pw) => { S.demoPw = pw; S.sessions = []; save(); },
        makeReset: () => 'demo', useReset: () => null
      },
      token: { sign: p => btoa(JSON.stringify(p)), verify: t => { try { return JSON.parse(atob(t)); } catch { return null; } } },
      nextOrderNo: () => { S.counter++; save(); return 'W-' + S.counter; },
      products: {
        list: () => S.products, get: id => byId(S.products, 'id', id), update: (id, p) => patch(S.products, 'id', id, p),
        adjustStock: (sku, d) => { const x = byId(S.products, 'sku', sku); if (x) { x.stock = (x.stock || 0) + d; save(); } }
      },
      customers: {
        byPhone: ph => byId(S.customers, 'phone', ph),
        upsert: c => { const x = byId(S.customers, 'phone', c.phone); x ? Object.assign(x, c) : S.customers.push(c); save(); },
        addPoints: (ph, n) => { const x = byId(S.customers, 'phone', ph); if (x) { x.points = (x.points || 0) + n; save(); } }
      },
      orders: { insert: o => { S.orders.unshift(o); save(); }, get: no => byId(S.orders, 'no', no), list: () => S.orders,
        update: (no, p) => patch(S.orders, 'no', no, p) },
      leads: { insert: l => { S.leads.unshift(l); save(); }, list: () => S.leads, update: (id, p) => patch(S.leads, 'id', id, p) },
      dealers: { insert: d => { S.dealers.unshift(d); save(); }, list: () => S.dealers, get: id => byId(S.dealers, 'id', id),
        byPhone: ph => byId(S.dealers, 'phone', ph), update: (id, p) => patch(S.dealers, 'id', id, p) }
    };
  }

  async function detect() {
    if (mode) return mode;
    try {
      const r = await fetch('api/products', { headers: { Accept: 'application/json' } });
      mode = r.ok && (r.headers.get('content-type') || '').includes('json') ? 'server' : 'demo';
    } catch { mode = 'demo'; }
    if (mode === 'demo') demoRepo = await makeDemoRepo();
    return mode;
  }

  async function call(method, path, body, opts = {}) {
    await detect();
    const token = ls.get('sunnext-token', null);
    if (mode === 'server') {                       // the back-office session rides in an HttpOnly cookie
      const r = await fetch(path.replace(/^\//, ''), { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
      if (opts.raw) { if (!r.ok) throw new Error((await r.json()).error); return r.text(); }
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Request failed');
      return j;
    }
    const [p, q] = path.split('?');
    const r = await Core.handle(demoRepo, { method, path: p, query: Object.fromEntries(new URLSearchParams(q || '')), body, token,
      adminKey: ss.get('sunnext-demo-admin') });
    if (r.cause) console.error(r.cause);
    if (r.status !== 200) throw new Error(r.body.error);
    if (r.body.session) { ss.set('sunnext-demo-admin', r.body.session); delete r.body.session; }
    if (p === '/api/admin/logout') ss.set('sunnext-demo-admin', '');
    return r.body._type ? r.body._body : r.body;
  }

  window.API = {
    mode: () => mode, detect, ls, demoLogin: { email: DEMO_EMAIL, password: DEMO_PW },
    /** Sends a photo file to the server, which makes the WebP sizes. */
    async upload(path, file) {
      await detect();
      if (mode !== 'server') throw new Error('Photo upload needs the store server: it is off in this preview');
      const r = await fetch(path.replace(/^\//, ''), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': file.type || 'application/octet-stream' }, body: file });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Upload failed');
      return j;
    },
    del: p => call('DELETE', p),
    get: (p, o) => call('GET', p, null, o), post: (p, b, o) => call('POST', p, b, o), patch: (p, b, o) => call('PATCH', p, b, o),
    resetDemo: () => { try { localStorage.removeItem(DEMO_KEY); } catch { } }
  };
})();
