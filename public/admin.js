/* SunNext Gen store - back office: orders, leads, partner approvals, prices, CSV export for the CRM. */
{
  const C = window.Commerce, $ = s => document.querySelector(s), main = $('#main'), inr = C.inr;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', 3500); };
  const day = s => new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  let me = null, tab = 'overview';
  const get = p => API.get(p), patch = (p, b) => API.patch(p, b), post = (p, b) => API.post(p, b);
  const resetToken = new URLSearchParams(location.search).get('reset');
  const demoNote = () => API.mode() === 'demo'
    ? `<p class="notice">Preview mode: no server is connected and data stays in this browser. Log in with <b>${esc(API.demoLogin.email)}</b> and <b>${esc(API.demoLogin.password)}</b>. Your real login works only on the store server.</p>` : '';
  const pwRule = 'At least 10 characters, with letters and numbers.';

  function screen(html) { document.body.classList.add('out'); main.innerHTML = `<div class="auth"><img src="brand/badge-256.webp" alt="SunNext Gen LLP" width="120" height="120" style="border-radius:50%">${html}</div>`; }
  function login(msg = '') {
    screen(`<h1>Back office</h1><form class="form one" id="loginf">
      <label>Email<input name="email" type="email" autocomplete="username" required></label>
      <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
      <div><button class="pri">Log in</button> <span class="err" role="alert">${esc(msg)}</span></div>
      <p class="small"><a href="#" id="forgot">Forgot password?</a></p></form>${demoNote()}`);
  }
  function forgot(msg = '') {
    screen(`<h1>Reset password</h1><p>Enter the back-office email. A link to choose a new password is emailed to it and works for one hour.</p>
      <form class="form one" id="forgotf"><label>Email<input name="email" type="email" autocomplete="username" required></label>
      <div><button class="pri">Email me a link</button></div><p class="small" role="status">${esc(msg)}</p>
      <p class="small"><a href="admin.html">Back to log in</a></p></form>`);
  }
  function reset(msg = '') {
    screen(`<h1>Choose a new password</h1><form class="form one" id="resetf">
      <label>New password<input name="password" type="password" autocomplete="new-password" minlength="10" required><span class="small mut">${pwRule}</span></label>
      <label>Type it again<input name="again" type="password" autocomplete="new-password" required></label>
      <div><button class="pri">Save password</button> <span class="err" role="alert">${esc(msg)}</span></div></form>`);
  }

  const V = {
    async account() {
      return `<h1>Account</h1><p>Logged in as <b>${esc(me)}</b>. Sessions end after 8 hours.</p>
        <h2>Change password</h2><form class="form one" id="pwf" style="max-width:420px">
        <label>Current password<input name="current" type="password" autocomplete="current-password" required></label>
        <label>New password<input name="password" type="password" autocomplete="new-password" minlength="10" required><span class="small mut">${pwRule}</span></label>
        <label>Type it again<input name="again" type="password" autocomplete="new-password" required></label>
        <div><button class="pri">Change password</button></div></form>
        <h2>Email</h2><p class="small">New orders, enquiries and partner applications are emailed to the address set on the server (ALERT_TO, else the back-office email). Reset links go to the login email. See README, section "Email".</p>
        <button id="logout">Log out</button>`;
    },
    async photos() {
      const { products } = await get('/api/admin/products');
      return `<h1>Product photos</h1><p>Upload a clear photo per product: JPG, PNG or WebP, at least 1600 pixels wide, under 8 MB. The server makes small, medium and large WebP copies, so pages stay fast on phones. The description (alt text) is read by Google and screen readers: say what the photo shows.</p>
        ${API.mode() === 'demo' ? '<p class="notice">Uploads need the store server; they are off in this preview.</p>' : ''}
        <div class="phgrid">${products.map(p => `<article class="phcard"><div class="ph">${p.images?.[0] ? C.picture(p.images[0], { sizes: '240px' }) : '<span class="small mut">No photo yet</span>'}</div>
          <b>${esc(p.name)}</b><span class="small mut">${esc(p.sku)} · ${p.images?.length || 0} photo${p.images?.length === 1 ? '' : 's'}</span>
          ${p.images?.[0] ? `<label class="small">Description<input data-alt="${esc(p.id)}" value="${esc(p.images[0].alt)}" maxlength="150"></label>` : ''}
          <div class="row"><label class="btn"><input type="file" accept="image/jpeg,image/png,image/webp" data-up="${esc(p.id)}" hidden>Add photo</label>
          ${p.images?.[0] ? `<button data-rmimg="${esc(p.id)}">Remove first</button>` : ''}</div></article>`).join('')}</div>`;
    },
    async overview() {
      const s = await get('/api/admin/summary');
      return `<h1>Overview</h1><div class="kpis">
        <div><span class="small mut">Orders</span><b>${s.orders}</b></div><div><span class="small mut">Order value</span><b>${inr(s.revenue)}</b></div>
        <div><span class="small mut">Awaiting payment</span><b>${s.awaitingPayment}</b></div><div><span class="small mut">To pack and ship</span><b>${s.toShip}</b></div>
        <div><span class="small mut">New leads</span><b>${s.newLeads}</b></div><div><span class="small mut">Partner applications</span><b>${s.pendingDealers}</b></div></div>
        ${s.unpriced.length ? `<p class="notice"><b>${s.unpriced.length} products have no price</b> and can only be quoted: ${s.unpriced.map(esc).join(', ')}. <button data-go="products">Set prices</button></p>` : ''}
        <h2>Send orders to the CRM</h2><p>Download every order as a CSV in the columns the SunNext CRM importer reads (Orders, then Import store orders).</p>
        <div class="row"><button class="pri" id="csvdl">Download orders CSV</button><button id="csvcp">Copy CSV</button></div>`;
    },
    async orders() {
      const { orders } = await get('/api/admin/orders');
      if (!orders.length) return `<h1>Orders</h1><p class="notice">No orders yet. Orders placed in the shop appear here with payment and delivery status.</p>`;
      return `<h1>Orders</h1><div class="scroll"><table class="stack"><thead><tr><th>Order</th><th>Customer</th><th class="n">Total</th><th>Payment</th><th>Status</th><th>Tracking no.</th></tr></thead><tbody>
        ${orders.map(o => `<tr><td><b>${esc(o.no)}</b><br><span class="small mut">${day(o.createdAt)} · ${o.items.length} item${o.items.length === 1 ? '' : 's'}${o.tier !== 'retail' ? ' · ' + esc(o.tier) : ''}</span></td>
          <td>${esc(o.customer.name)}<br><span class="small mut">${esc(o.customer.city)}, ${esc(o.customer.state)} · ${esc(o.customer.phone)}</span></td>
          <td class="n">${inr(o.total)}${o.payMode === 'partial-cod' ? `<br><span class="small mut">${inr(o.payNow)} advance</span>` : ''}</td>
          <td><select data-pay="${esc(o.no)}" aria-label="Payment status">${['Unpaid', 'Advance paid', 'Paid', 'Refunded'].map(s => `<option${s === o.payStatus ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
          <td><select data-st="${esc(o.no)}" aria-label="Order status">${C.ORDER_STATUSES.map(s => `<option${s === o.status ? ' selected' : ''}>${s}</option>`).join('')}</select></td>
          <td><input data-awb="${esc(o.no)}" value="${esc(o.awb)}" placeholder="Add AWB" aria-label="Tracking number"></td></tr>`).join('')}</tbody></table></div>
        <p class="small mut">Stock is taken off when an order is marked Shipped and put back if it is Returned or Cancelled after that. Loyalty points are credited on Delivered.</p>`;
    },
    async leads() {
      const { leads } = await get('/api/admin/leads');
      if (!leads.length) return `<h1>Leads and quotes</h1><p class="notice">No leads yet. Call-back requests, Surya Ghar enquiries and quote requests from the cart arrive here.</p>`;
      return `<h1>Leads and quotes</h1><div class="scroll"><table class="stack"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Status</th></tr></thead><tbody>
        ${leads.map(l => `<tr><td>${day(l.createdAt)}</td><td><b>${esc(l.name)}</b><br><span class="small mut">${esc(l.phone)}${l.city ? ' · ' + esc(l.city) : ''}${l.pin ? ' · PIN ' + esc(l.pin) : ''}</span></td>
          <td><span class="pill${l.kind === 'quote' ? ' hot' : ''}">${esc(l.kind)}</span> ${esc(l.billBand)}${l.items?.length ? '<br><span class="small">' + l.items.map(i => esc(i.qty + ' × ' + i.sku)).join(', ') + '</span>' : ''}${l.message ? '<br>' + esc(l.message) : ''}</td>
          <td><select data-lead="${esc(l.id)}" aria-label="Lead status">${['New', 'Contacted', 'Quoted', 'Won', 'Lost'].map(s => `<option${s === l.status ? ' selected' : ''}>${s}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>`;
    },
    async partners() {
      const { dealers } = await get('/api/admin/dealers');
      if (!dealers.length) return `<h1>Partners</h1><p class="notice">No applications yet. Installers apply on the Partners page; approve them here to give them an access code.</p>`;
      return `<h1>Partners</h1><div class="scroll"><table class="stack"><thead><tr><th>Applicant</th><th>Location</th><th>Volume</th><th>Status</th><th></th></tr></thead><tbody>
        ${dealers.map(d => `<tr><td><b>${esc(d.company)}</b><br><span class="small mut">${esc(d.name)} · ${esc(d.phone)}</span></td><td>${esc(d.city)}, ${esc(d.state)}</td><td>${esc(d.kwPerMonth)} kW/month</td>
          <td>${d.status === 'Approved' ? `<span class="pill good">${esc(d.tier)}</span><br><span class="small">Code <b>${esc(d.code)}</b></span>` : '<span class="pill">Pending</span>'}</td>
          <td>${d.status === 'Approved' ? '' : `<div class="row"><button data-approve="${esc(d.id)}" data-tier="dealer" class="pri">Approve as dealer</button><button data-approve="${esc(d.id)}" data-tier="distributor">Distributor</button></div>`}</td></tr>`).join('')}</tbody></table></div>
        <p class="small mut">Send the code to the partner yourself (call or WhatsApp). They log in on the Partners page with their mobile number and the code.</p>`;
    },
    async products() {
      const { products } = await get('/api/admin/products');
      return `<h1>Products and prices</h1><p>Prices are before GST. A product without a retail price shows "Price on request" in the shop.</p><div class="scroll"><table class="stack"><thead><tr><th>Product</th><th class="n">Retail</th><th class="n">Dealer</th><th class="n">Distributor</th><th class="n">Stock</th></tr></thead><tbody>
        ${products.map(p => `<tr${p.price > 0 ? '' : ' style="background:var(--panel)"'}><td><b>${esc(p.name)}</b><br><span class="small mut">${esc(p.sku)} · per ${esc(p.unit)}</span></td>
          ${['price', 'dealerPrice', 'distPrice', 'stock'].map(k => `<td class="n"><input data-pid="${esc(p.id)}" data-k="${k}" value="${p[k] ?? ''}" inputmode="decimal" style="width:96px;text-align:right" aria-label="${k} for ${esc(p.sku)}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
  };

  async function show(t = tab) {
    tab = t;
    if (resetToken) return reset();
    if (!me) { try { me = (await get('/api/admin/me')).email; } catch { return login(); } }
    document.body.classList.remove('out');
    $('#who').textContent = me;
    document.querySelectorAll('[data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    try { main.innerHTML = await V[tab](); }
    catch (e) { if (/log in/i.test(e.message)) { me = null; login('Your session ended. Please log in again.'); } else main.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }

  const csv = () => API.get('/api/admin/export/orders.csv', { raw: true });
  document.addEventListener('click', async e => {
    if (e.target.id === 'forgot') { e.preventDefault(); return forgot(); }
    const t = e.target.closest('button'); if (!t) return;
    if (t.id === 'logout') { await post('/api/admin/logout', {}); me = null; return login('You are logged out.'); }
    if (t.dataset.rmimg) { try { await API.del(`/api/admin/products/${t.dataset.rmimg}/image?n=0`); toast('Photo removed'); show(); } catch (err) { toast(err.message); } }
    if (t.dataset.tab) show(t.dataset.tab);
    if (t.dataset.go) show(t.dataset.go);
    if (t.dataset.approve) { const r = await post(`/api/admin/dealers/${t.dataset.approve}/approve`, { tier: t.dataset.tier }); toast(`Approved. Access code ${r.dealer.code}`); show(); }
    if (t.id === 'csvdl') {
      const text = await csv();
      if (API.mode() === 'demo') { toast('Downloads are blocked in this preview: use Copy CSV'); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'sunnext-store-orders.csv'; a.click();
    }
    if (t.id === 'csvcp') { try { await navigator.clipboard.writeText(await csv()); toast('CSV copied. Paste it into a .csv file to import.'); } catch { toast('Copy was blocked by the browser'); } }
  });
  document.addEventListener('change', async e => {
    const t = e.target, d = t.dataset;
    try {
      if (d.st) { await patch(`/api/admin/orders/${d.st}`, { status: t.value }); toast(`${d.st}: ${t.value}`); show(); }
      if (d.pay) { await patch(`/api/admin/orders/${d.pay}`, { payStatus: t.value }); toast(`${d.pay}: ${t.value}`); show(); }
      if (d.awb) { await patch(`/api/admin/orders/${d.awb}`, { awb: t.value }); toast('Tracking number saved'); }
      if (d.lead) { await patch(`/api/admin/leads/${d.lead}`, { status: t.value }); toast('Lead updated'); }
      if (d.alt) { await patch(`/api/admin/products/${d.alt}`, { alt: t.value }); toast('Description saved'); }
      if (d.up && t.files[0]) {
        const f = t.files[0];
        if (f.size > 8e6) return toast('That photo is over 8 MB: export a smaller JPG');
        toast('Uploading and making WebP sizes…');
        await API.upload(`/api/admin/products/${d.up}/image`, f); toast('Photo added'); show();
      }
      if (d.pid) { await patch(`/api/admin/products/${d.pid}`, { [d.k]: t.value }); toast('Saved'); }
    } catch (err) { toast(err.message); show(); }
  });
  document.addEventListener('submit', async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), id = e.target.id;
    try {
      if (id === 'loginf') { me = (await post('/api/admin/login', { email: f.email, password: f.password })).email; return show('overview'); }
      if (id === 'forgotf') {
        await post('/api/admin/forgot', { email: f.email });
        return forgot(API.mode() === 'demo' ? 'Email is not sent in this preview.' : 'If that email has a back-office login, a reset link is on its way. Check spam too.');
      }
      if (f.again !== undefined && f.password !== f.again) throw new Error('The two new passwords do not match');
      if (id === 'resetf') { await post('/api/admin/reset', { token: resetToken, password: f.password }); history.replaceState(null, '', 'admin.html'); location.reload(); }
      if (id === 'pwf') { await post('/api/admin/password', { current: f.current, password: f.password }); toast('Password changed. Other devices are logged out.'); show(); }
    } catch (err) {
      if (id === 'loginf') login(err.message); else if (id === 'resetf') reset(err.message); else toast(err.message);
    }
  });

  API.detect().then(() => show());
}
