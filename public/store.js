/* SunNext Gen store - storefront (single-page app, routed on the URL hash). */
{
  const C = window.Commerce, $ = s => document.querySelector(s), view = $('#view');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = C.inr, ls = API.ls;
  const S = { products: [], tier: 'retail', cart: ls.get('sunnext-cart', []), quote: ls.get('sunnext-quote', []),
              checkout: ls.get('sunnext-checkout', {}), kit: ls.get('sunnext-kit', { kw: 3, phase: 1, panelW: 540, structure: 'hdg' }), lastOrder: null };
  const saveCart = () => { ls.set('sunnext-cart', S.cart); ls.set('sunnext-quote', S.quote); badge(); };
  const toast = m => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = 'none', 3500); };
  const bySku = sku => S.products.find(p => p.sku === sku);
  const withGst = p => p.unitPrice * (1 + (p.gst ?? 18) / 100);

  // ---- Section: product pictures (drawn, one per category) -------------------
  const G = {
    'Structure kits': `<svg viewBox="0 0 120 90" aria-hidden="true"><path d="M14 74h92" stroke="var(--mut)" stroke-width="3"/><path d="M28 74V50M92 74V30" stroke="#8d969e" stroke-width="5"/><path d="M18 56 L100 24" stroke="#aab2b9" stroke-width="5"/><path d="M20 52 L60 36 L64 46 L24 62Z" fill="var(--co)"/><path d="M60 36 L100 20 L104 30 L64 46Z" fill="var(--co)"/><path d="M40 44l4 10M80 28l4 10" stroke="#fff6" stroke-width="2"/><path d="M28 74h-8M92 74h-8" stroke="#6b737a" stroke-width="4"/></svg>`,
    Kits: `<svg viewBox="0 0 120 90" aria-hidden="true"><path d="M20 34 L60 20 L100 34 L60 48Z" fill="#c9a46a"/><path d="M20 34v34l40 14V48Z" fill="#b38b4f"/><path d="M100 34v34L60 82V48Z" fill="#d7b57f"/><path d="M30 30 L60 20 L90 30 L60 40Z" fill="var(--co)"/><circle cx="96" cy="16" r="8" fill="var(--sun)"/></svg>`,
    'ACDB / DCDB': `<svg viewBox="0 0 120 90" aria-hidden="true"><rect x="28" y="10" width="64" height="72" rx="6" fill="#d9dcdf"/><rect x="34" y="16" width="52" height="60" rx="4" fill="#ffffff" stroke="#b9bfc5"/><rect x="40" y="34" width="40" height="6" fill="#9aa3ab"/>${[42, 52, 62, 72].map(x => `<rect x="${x - 4}" y="26" width="8" height="22" rx="1.5" fill="${x === 72 ? 'var(--sun)' : 'var(--co)'}"/><rect x="${x - 2}" y="30" width="4" height="6" fill="#fff"/>`).join('')}<circle cx="46" cy="62" r="3" fill="#d23"/><circle cx="56" cy="62" r="3" fill="#eb0"/><circle cx="66" cy="62" r="3" fill="#25d"/></svg>`,
    Earthing: `<svg viewBox="0 0 120 90" aria-hidden="true"><rect x="0" y="52" width="120" height="38" fill="#a07a52"/><rect x="0" y="52" width="120" height="6" fill="#7d5c3a"/><rect x="56" y="18" width="8" height="66" rx="2" fill="#c8743a"/><rect x="50" y="48" width="20" height="8" rx="2" fill="#6b737a"/><path d="M84 6 L74 28 H84 L76 46" stroke="var(--sun)" stroke-width="4" fill="none" stroke-linejoin="round"/></svg>`,
    Cables: `<svg viewBox="0 0 120 90" aria-hidden="true"><ellipse cx="52" cy="48" rx="34" ry="30" fill="none" stroke="#1d1f22" stroke-width="12"/><ellipse cx="52" cy="48" rx="34" ry="30" fill="none" stroke="#3a3d42" stroke-width="3" stroke-dasharray="2 6"/><path d="M84 52 C96 56 100 66 104 74" stroke="#c62828" stroke-width="6" fill="none"/><rect x="98" y="72" width="14" height="10" rx="2" fill="#2b2b2b"/></svg>`,
    'Spare parts': `<svg viewBox="0 0 120 90" aria-hidden="true"><rect x="18" y="16" width="30" height="58" rx="4" fill="#f2f2f2" stroke="#b9bfc5"/><rect x="26" y="28" width="14" height="20" rx="2" fill="var(--co)"/><rect x="29" y="31" width="8" height="7" fill="#fff"/><path d="M62 40h18l6 -8h12l6 8" stroke="#1d1f22" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M62 56h44" stroke="#1d1f22" stroke-width="7" stroke-linecap="round"/><circle cx="96" cy="22" r="7" fill="var(--sun)"/></svg>`,
    Accessories: `<svg viewBox="0 0 120 90" aria-hidden="true"><path d="M30 70 L64 36" stroke="#3a3d42" stroke-width="10" stroke-linecap="round"/><path d="M60 40 L84 18 L94 28 L70 50Z" fill="#9aa3ab"/><path d="M36 64 L28 72" stroke="var(--sun)" stroke-width="12" stroke-linecap="round"/><rect x="70" y="56" width="30" height="8" rx="4" fill="var(--co)"/></svg>`,
    Enclosures: `<svg viewBox="0 0 120 90" aria-hidden="true"><path d="M24 22h72v56H24Z" fill="#e7e9eb" stroke="#b9bfc5"/><path d="M28 26h64v48H28Z" fill="#cfe2ff55" stroke="#9aa3ab"/><rect x="34" y="40" width="52" height="5" fill="#9aa3ab"/><circle cx="30" cy="80" r="0"/></svg>`
  };
  const pic = cat => G[cat] || G.Accessories;
  // A real photo when one is uploaded (WebP sizes, lazy), else the drawn picture of its category.
  const photo = (p, o) => p.images?.length ? C.picture(p.images[0], o) : pic(p.category);

  // ---- Section: price display ---------------------------------------------
  const priceHtml = p => p.unitPrice
    ? `<div class="price">${inr(p.unitPrice)} <small>+ GST per ${esc(p.unit)}</small></div><div class="small mut">${inr(Math.round(withGst(p)))} incl. ${esc(p.gst)}% GST${S.tier !== 'retail' ? ' · ' + esc(S.tier) + ' price' : ''}</div>`
    : `<div class="onreq">Price on request</div><div class="small mut">Add it to a quote and we reply with a price</div>`;
  const stockHtml = p => `<span class="stock">${p.stock > 0 ? p.stock + ' in stock' : 'Made to order'}</span>`;
  const card = p => `<article class="card"><a class="pic" href="#product-${esc(p.slug)}" aria-label="${esc(p.name)}">${photo(p, { sizes: '(max-width: 600px) 50vw, 280px' })}</a>
    <span class="small mut">${esc(p.category)} · ${esc(p.sku)}</span><h3><a href="#product-${esc(p.slug)}">${esc(p.name)}</a></h3>${priceHtml(p)}${stockHtml(p)}
    <div class="row"><button class="${p.unitPrice ? 'pri' : ''}" data-add="${esc(p.sku)}">${p.unitPrice ? 'Add to cart' : 'Add to quote'}</button></div></article>`;

  function add(sku, qty = 1) {
    const p = bySku(sku); if (!p) return;
    const list = p.unitPrice ? S.cart : S.quote, row = list.find(x => x.sku === sku);
    row ? row.qty += qty : list.push({ sku, qty });
    saveCart(); toast(`${p.name} added to ${p.unitPrice ? 'cart' : 'quote request'}`);
  }
  function badge() {
    const n = S.cart.reduce((s, x) => s + x.qty, 0) + S.quote.length;
    $('#cartbtn').textContent = n ? `Cart (${n})` : 'Cart';
    $('#tier').innerHTML = S.tier !== 'retail' ? `<span class="tierbadge">${esc(S.tier)} prices</span>` : '';
  }

  // ---- Section: views ---------------------------------------------------------
  const CATS = () => [...new Set(S.products.map(p => p.category))];
  const V = {};

  // ---- Section: home, the solar adventure ------------------------------------
  const K = C.CONFIG;
  const panelsFor = kw => Math.ceil(kw * 1000 / 540);
  const heroStats = kw => { const units = Math.round(kw * K.sunHoursPerDay * 30); return { panels: panelsFor(kw), units, save: units * 8 }; };
  // Sunrise scene: the slider moves the sun across the sky and fills the roof with panels.
  function sky(kw) {
    const t = (kw - 1) / 9, sx = 70 + t * 500, sy = 250 - Math.sin(Math.PI * (0.15 + t * 0.7)) * 190, n = panelsFor(kw);
    const panels = Array.from({ length: 20 }, (_, i) => { const r = i < 10 ? 0 : 1, c = i % 10, x = 150 + c * 38 + r * 10, y = 268 - r * 30;
      return `<g class="panel${i < n ? '' : ' off'}" data-i="${i}"><path d="M${x} ${y + 22} L${x + 34} ${y + 22} L${x + 42} ${y} L${x + 8} ${y}Z" fill="url(#pv)" stroke="#d9e2e8" stroke-width="1.5"/><path d="M${x + 17} ${y + 22} L${x + 25} ${y}M${x + 4} ${y + 11} L${x + 38} ${y + 11}" stroke="#bcd0ff" stroke-width=".8" opacity=".6"/><path d="M${x + 6} ${y + 22} v10 M${x + 34} ${y + 22} v10" stroke="#9aa3ab" stroke-width="3"/></g>`; }).join('');
    return `<svg class="sky" viewBox="0 0 640 440" role="img" aria-label="Sunrise over a flat rooftop: the solar panels fill in as the system size grows">
    <defs><linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop id="sk1" offset="0" stop-color="${t < .2 ? '#f7a64a' : '#3fa0e6'}"/><stop offset=".75" stop-color="#ffe3a3"/></linearGradient>
    <linearGradient id="pv" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e3a8a"/><stop offset="1" stop-color="#0b1650"/></linearGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#ffe27a" stop-opacity="0"/></radialGradient></defs>
    <rect width="640" height="440" fill="url(#skyg)"/>
    <g class="sun" style="transform:translate(${sx}px,${sy}px)"><circle r="80" fill="url(#glow)"/><g class="rays">${Array.from({ length: 12 }, (_, i) => `<rect x="-3" y="-62" width="6" height="18" rx="3" fill="#f2c230" transform="rotate(${i * 30})"/>`).join('')}</g><circle r="34" fill="#f27a12"/><circle r="26" fill="#ffb03a"/></g>
    <g class="cloud" fill="#fff" opacity=".85"><ellipse cx="120" cy="70" rx="38" ry="14"/><ellipse cx="146" cy="60" rx="26" ry="16"/><ellipse cx="420" cy="110" rx="34" ry="12"/><ellipse cx="444" cy="102" rx="22" ry="13"/></g>
    <path d="M0 300 Q120 250 240 290 T480 280 T640 270 V440 H0Z" fill="#1a8f4c"/>
    <path d="M520 285 V170" stroke="#1e3550" stroke-width="4"/><g transform="translate(520 170)" fill="#1e3550"><path d="M0 0 L-4 -46 L4 -46Z"/><path d="M0 0 L40 22 L36 28Z"/><path d="M0 0 L-40 22 L-36 16Z"/><circle r="5"/></g>
    <path d="M585 290 L600 200 L615 290 M590 260 H610 M594 236 H606" stroke="#1e3550" stroke-width="3" fill="none"/>
    <path d="M0 340 Q160 300 320 330 T640 320 V440 H0Z" fill="#0b6b3a"/>
    <rect x="120" y="300" width="440" height="120" fill="#f3ead8"/><rect x="120" y="292" width="440" height="12" fill="#d8ccb2"/>
    ${[160, 250, 340, 430].map(x => `<rect x="${x}" y="330" width="44" height="40" rx="3" fill="#ffe3a3" stroke="#c8b892" stroke-width="3"/>`).join('')}<rect x="505" y="340" width="36" height="80" rx="3" fill="#8a6212"/>
    ${panels}
    <path d="M0 418 H640 V440 H0Z" fill="#023d1f"/></svg>`;
  }
  function setSky(kw) {
    const t = (kw - 1) / 9, sx = 70 + t * 500, sy = 250 - Math.sin(Math.PI * (0.15 + t * 0.7)) * 190, n = panelsFor(kw), st = heroStats(kw);
    const sun = $('.sky .sun'); if (!sun) return;
    sun.style.transform = `translate(${sx}px,${sy}px)`;
    document.querySelectorAll('.sky .panel').forEach(g => g.classList.toggle('off', +g.dataset.i >= n));
    $('#sk1').setAttribute('stop-color', t < .2 ? '#f7a64a' : '#3fa0e6');
    $('#qkwv').textContent = kw + ' kW';
    $('#hs1').textContent = st.panels; $('#hs2').textContent = st.units.toLocaleString('en-IN'); $('#hs3').textContent = inr(st.save);
    const r = $('#qkw'); r.style.background = `linear-gradient(90deg,var(--sun),var(--gold) ${t * 100}%,#ffffff33 ${t * 100}%)`;
  }

  const STOPS = [
    ['Structure kits', 'Hold the panels', 'Hot-dip GI and pre-GI structures, C and U channels, built for wind and 25 years of sun.'],
    ['ACDB / DCDB', 'Guard the DC side', 'DCDB with surge protection and fuses between the panels and the inverter.'],
    ['Cables', 'Carry the power', 'Solar DC cable, MC4 connectors and cable accessories that last outdoors.'],
    ['Spare parts', 'Protect the home side', 'ACDB, MCBs and SPDs so the inverter output reaches the home safely.'],
    ['Earthing', 'Ground every surge', 'Earthing kits and lightning arresters that send faults safely to ground.']
  ];

  V.home = () => {
    const st = heroStats(S.kit.kw), ready = S.products.filter(p => p.unitPrice);
    return `
  <section class="band hero"><div>
    <span class="eyebrow">Hisar to every rooftop in India</span>
    <h1>Start your <em>solar adventure</em> on one roof</h1>
    <p>Structures, ACDB, DCDB, earthing, cables and connectors from one reliable partner. Slide the sun to size your roof.</p>
    <form class="quick" id="quick"><label for="qkw">My rooftop system <span class="kwout" id="qkwv">${esc(S.kit.kw)} kW</span></label>
      <input class="sunrange" type="range" id="qkw" min="1" max="10" step="0.5" value="${esc(S.kit.kw)}" aria-describedby="hstats" style="background:linear-gradient(90deg,var(--sun),var(--gold) ${(S.kit.kw - 1) / 9 * 100}%,#ffffff33 ${(S.kit.kw - 1) / 9 * 100}%)">
      <div class="stats" id="hstats"><div><b id="hs1">${st.panels}</b><span>panels of 540 W</span></div><div><b id="hs2">${st.units.toLocaleString('en-IN')}</b><span>units a month (est.)</span></div><div><b id="hs3">${inr(st.save)}</b><span>off the bill a month at ₹8/unit</span></div></div>
      <div class="row"><button class="sunb" type="submit">Build my parts list</button><a class="btn ghost" href="#shop">Browse all parts</a></div></form>
  </div>${sky(S.kit.kw)}</section>
  <div class="trust">${K.credentials.map(c => `<span>${esc(c)}</span>`).join('')}<span>${esc('BNI member, Pragati chapter, Urban Haryana')}</span><span>Ships across India from Hisar</span></div>

  <section class="band journey reveal"><div class="wrap"><span class="eyebrow">The sunbeam’s journey</span><h2>Five levels from sunlight to safe power</h2>
    <p>Every rooftop needs the same five things. Tap a level to see the parts.</p>
    <ol class="stops">${STOPS.map(([cat, t, d], i) => `<li><a class="stop" href="#shop" data-cat="${esc(cat)}"><span class="lv">${i + 1}</span>${pic(cat)}<b>${esc(t)}</b><p>${esc(d)}</p><span class="go">${S.products.filter(p => p.category === cat).length} parts →</span></a></li>`).join('')}</ol></div></section>

  <section class="band realindia reveal"><div class="wrap"><span class="eyebrow">Real India runs on sunlight</span><h2>From one rooftop to a whole solar park</h2>
    <p class="mut" style="max-width:62ch">The same parts hold it all together: structures, channels, clamps, cables, boxes and earthing. Tap a story to find what it needs.</p>
    <div class="stories">
      <a class="story" href="#surya-ghar">${sitePhoto('rooftops')}<span class="shade"></span><span class="txt"><span class="tag">Homes · 1 to 10 kW</span><b>Rooftops like these, street after street</b><span class="more">Small structures, DCDB, earthing and MC4 for PM Surya Ghar homes <i>→</i></span></span>${credit('rooftops')}</a>
      <a class="story" href="#contact">${sitePhoto('bhadla')}<span class="shade"></span><span class="txt"><span class="tag">EPC and utility · MW scale</span><b>Parks that stretch to the horizon</b><span class="more">Bulk GI channels, purlins, cable trays and fasteners with one invoice <i>→</i></span></span>${credit('bhadla')}</a>
    </div></div></section>
  <section class="band reveal"><div class="wrap"><span class="eyebrow">Shop by category</span><h2>Everything between the panel and the grid</h2>
    <div class="cattiles">${[
      ['structures', 'Structure kits', 'Mounting structures', 'GI channels, purlins, base plates and clamps'],
      ['mc4', 'Cables', 'DC cable and MC4', 'UV-rated solar DC cable sets with MC4 connectors'],
      ['cable', 'Cables', 'AC cable and wires', 'Flexible copper AC cable and green-yellow earthing wire'],
      ['breakers', 'ACDB / DCDB', 'ACDB and DCDB', 'Single and three phase boxes with MCB, SPD and fuses'],
      ['lightning', 'Earthing', 'Earthing and lightning protection', 'Rods, electrodes, plates, strips, backfill, pit covers and arresters'],
      ['wiring', 'Accessories', 'Installer accessories', 'Crimp tools, cable ties, MC4 packs and spares']
    ].map(([k, cat, t, d]) => { const n = cat ? S.products.filter(p => p.category === cat).length : 0;
      return `<a class="cattile" href="${cat ? '#shop' : '#contact'}"${cat ? ` data-cat="${esc(cat)}"` : ''}>${usp(k)}<span class="shade"></span><span class="txt"><b>${esc(t)}</b><span>${esc(d)}</span><em>${cat ? n + ' parts →' : 'Ask for rates →'}</em></span>${ucredit(k)}</a>`; }).join('')}</div></div></section>
  <section class="band panelband reveal"><div class="wrap slider"><div class="row" style="justify-content:space-between;align-items:end"><div><span class="eyebrow">Ready to ship</span><h2>Order online today</h2></div>
    <div class="nav2"><button data-slide="-1" aria-label="Previous products">←</button><button data-slide="1" aria-label="Next products">→</button></div></div>
    <div class="track" id="ptrack" tabindex="0" aria-label="Products with online prices">${ready.map(card).join('')}</div></div></section>

  <section class="band reveal"><div class="wrap"><span class="eyebrow">Choose your path</span><h2>Who is starting the adventure?</h2><div class="paths">
    <a class="pathcard" href="#surya-ghar">${usp('rooftopIndia', { cls: 'bg' })}<span class="tag">Homeowner</span><h3>Power my home</h3><p>1 to 3 kW PM Surya Ghar parts lists, sized from your bill, with a call back from our team.</p><span class="go">Plan my rooftop →</span></a>
    <a class="pathcard" href="#partner">${usp('installer', { cls: 'bg' })}<span class="tag">Installer or EPC</span><h3>Unlock trade prices</h3><p>Apply once. Approved partners see dealer or distributor prices on every product.</p><span class="go">Apply as a partner →</span></a>
    <a class="pathcard" href="#contact">${usp('farm', { cls: 'bg' })}<span class="tag">Dealer or bulk buyer</span><h3>Stock the whole range</h3><p>Structures, channels, boxes, earthing and cables in bulk, from one supplier and one invoice.</p><span class="go">Ask for a bulk quote →</span></a></div></div></section>

  <section class="band dark reveal"><div class="wrap founder"><img src="img/neeraj-gupta-480.webp" srcset="img/neeraj-gupta-480.webp 480w, img/neeraj-gupta-960.webp 960w" sizes="320px" width="480" height="480" alt="Neeraj Gupta, Partner, SunNext Gen LLP" loading="lazy">
    <div><span class="eyebrow">A message from our partner</span><h2>One roof for every solar part</h2>
    <p>“I saw installers calling five suppliers for one rooftop. SunNext Gen brings structures, boxes, earthing, cables and accessories under one roof, with dependable stock and honest terms.”</p>
    <p class="quote">Give value first. Build trust. Grow together.</p><p><b>Neeraj Gupta</b>, Partner</p><a class="btn gold" href="#about">Read our story</a></div></div></section>

  <section class="band reveal"><div class="wrap split"><div><span class="eyebrow">Questions</span><h2>Before you start</h2><p>Still unsure? Call <a href="tel:+919896632882">${esc(K.phone)}</a> or <a href="#contact">send us a message</a>.</p></div>
    <div class="faq">${FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>

  <section class="band sunband photoband reveal">${usp('cityDusk', { ar: '3:1', sizes: '100vw', cls: 'bg' })}<div class="wrap split"><div><h2>Need a price for a full project?</h2><p>Send your kW, location and parts list. We reply with a quote on WhatsApp or email.</p></div>
    <div class="row" style="justify-content:flex-end;align-self:center"><a class="btn" href="https://wa.me/91${esc(K.whatsapp)}" rel="noopener">WhatsApp us</a><a class="btn" href="#contact">Get a quote</a></div></div>${ucredit('cityDusk')}</section>`;
  };

  const FAQ = [
    ['What does SunNext Gen supply?', 'Solar mounting structures, GI C and U channels, ACDB and DCDB boxes, earthing kits and lightning arresters, MC4 connectors, DC cables, cable trays, clamps, fasteners and other solar accessories.'],
    ['Do you sell to homeowners as well as installers?', 'Yes. Homeowners can order parts or a full rooftop parts list. Installers, EPC companies, dealers and distributors can apply for trade prices.'],
    ['How do trade prices work?', 'Apply on the Partners page. Once approved you get an access code, and every price on the site switches to your dealer or distributor price.'],
    ['Can I pay cash on delivery?', `For part orders up to ${inr(K.codMaxOrder)} you can pay ${K.codAdvancePct}% (at least ₹${K.codAdvanceMin}) now and the rest on delivery. Structure kits are prepaid.`],
    ['Where are you based, and do you deliver?', 'We are in Rishi Nagar, Hisar, Haryana and ship across India. Freight is confirmed by PIN code before dispatch.'],
    ['Is the company certified?', 'SunNext Gen LLP is ISO 9001:2015 and ISO 14001:2015 certified, a member of BNI (Pragati chapter, Urban Haryana), an MSME (Udyam) registered micro enterprise (UDYAM-HR-06-0090345), and a DPIIT-recognised startup under Startup India (certificate DIPP275521).']
  ];

  V.about = () => `<section class="band hero photohero" style="grid-template-columns:1fr">${sitePhoto('rooftops', '100vw', true)}<div class="wrap"><span class="eyebrow">About SunNext Gen LLP</span><h1>One Roof. Multiple Solutions. <em>One Reliable Partner.</em></h1>
    <p style="max-width:70ch">A Hisar company that manufactures, trades and supplies solar structures and balance-of-system parts in bulk, for EPC companies, installers, contractors, dealers, distributors and project buyers.</p></div>${credit('rooftops')}</section>
  <section class="band"><div class="wrap founder"><img src="img/neeraj-gupta-960.webp" srcset="img/neeraj-gupta-480.webp 480w, img/neeraj-gupta-960.webp 960w" sizes="(max-width:760px) 280px, 320px" width="960" height="960" alt="Neeraj Gupta, Partner, SunNext Gen LLP" fetchpriority="high">
    <div><span class="eyebrow">Our story</span><h2>Why we built one roof for solar</h2>
    <p>The idea took shape when Neeraj Gupta returned to his hometown, Hisar. Installers, dealers and EPC companies were calling several suppliers for the materials of a single project. Inspired by stores where many brands and categories sit under one roof, he set out to do the same for solar procurement.</p>
    <p>With guidance from Pankaj Ji, in the inverter and battery trade since 2013, Neeraj started SunNext Gen LLP. A B.Com. graduate of the University of Delhi (School of Open Learning, 2021), he brought years in sales, marketing and digital marketing to the business.</p>
    <p>The company has since built proper systems for accounting, store supervision, receiving, loading and dispatch, so every purchase, order and delivery has a record from the start.</p></div></div></section>
  <section class="band dark"><div class="wrap split"><div><span class="eyebrow">Partner’s message</span><h2>Relationships before transactions</h2>
    <p>We follow the BNI idea of Givers Gain: create value for others, build trust and grow together. A customer who recommends us is worth more to us than a one-time sale, so we focus on product availability, fair commercial terms and dependable communication.</p>
    <p class="quote">You don’t need to know everything before starting a business. You need the willingness to learn, the courage to take responsibility and the patience to build the right systems.</p><p><b>Neeraj Gupta</b>, Partner</p></div>
    <div><span class="eyebrow">Where we are going</span><h2>Next on the journey</h2><ul class="plist"><li>Stronger manufacturing and a wider product range</li><li>A dealer and distributor network across India</li><li>Export to international markets, starting with Africa</li><li>A trusted name in solar supply that helps India’s renewable energy grow</li></ul>
    <a class="btn gold" href="#partner">Become a partner</a></div></div></section>
  <section class="band"><div class="wrap"><span class="eyebrow">Trust</span><h2>Certified, government-recognised, BNI member</h2>
    <p>ISO certified by QRO Certification LLP for manufacturing, assembly, trading, supply, installation and maintenance of solar structures, solar accessories, electrical assemblies and renewable energy products (valid to 5 July 2029, with yearly audits). Recognised as a startup by DPIIT, Ministry of Commerce and Industry, Government of India, in the Renewable Energy industry.</p>
    <div class="certs">
      <a class="cert" href="img/iso-9001-800.webp" target="_blank" rel="noopener"><img src="img/iso-9001-400.webp" width="400" height="565" alt="ISO 9001:2015 certificate of registration for SunNext Gen LLP, certificate number 305026070620Q" loading="lazy"><b>ISO 9001:2015</b><span class="small mut">Quality Management System · No. 305026070620Q</span></a>
      <a class="cert" href="img/iso-14001-800.webp" target="_blank" rel="noopener"><img src="img/iso-14001-400.webp" width="400" height="565" alt="ISO 14001:2015 certificate of registration for SunNext Gen LLP, certificate number 305026070621E" loading="lazy"><b>ISO 14001:2015</b><span class="small mut">Environmental Management System · No. 305026070621E</span></a>
      <a class="cert" href="img/startup-india-1600.webp" target="_blank" rel="noopener"><img src="img/startup-india-800.webp" width="800" height="565" alt="Startup India certificate of recognition from DPIIT, Government of India, for SunNext Gen LLP, certificate number DIPP275521" loading="lazy"><b>Startup India (DPIIT)</b><span class="small mut">Recognised startup, Renewable Energy · No. DIPP275521 · valid to 17 March 2036</span></a>
      <a class="cert" href="img/msme-udyam-1600.webp" target="_blank" rel="noopener"><img src="img/msme-udyam-800.webp" width="800" height="382" alt="Udyam registration certificate from the Ministry of MSME, Government of India, for SunNext Gen LLP, micro enterprise, manufacturing, number UDYAM-HR-06-0090345" loading="lazy"><b>MSME (Udyam)</b><span class="small mut">Micro enterprise, Manufacturing · No. UDYAM-HR-06-0090345</span></a>
      <div class="cert" style="align-content:center"><b>BNI member</b><span class="small mut">Pragati chapter, Urban Haryana region · Business Network International, the referral network for business owners</span></div>
    </div></div></section>`;

  // Real-world photos (Wikimedia Commons, licensed CC BY-SA; colour-adjusted and cropped). Credits: #credits.
  const PHOTOS = {
    rooftops: { src: 'img/photos/rooftops-mehsana', w: 1600, h: 772, alt: 'Rooftop solar panels on homes in Mehsana, Gujarat, India',
      by: 'Nizil Shah', lic: 'CC BY-SA 4.0', licUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', page: 'https://commons.wikimedia.org/wiki/File:Rooftop_Solar_panels_on_homes_in_Mehsana,_Gujarat,_India.jpg' },
    bhadla: { src: 'img/photos/bhadla-solar-park', w: 1600, h: 900, alt: 'Aerial view of the AMP Energy plant at Bhadla Solar Park, Rajasthan, India',
      by: 'Sarvajanik Puralekh', lic: 'CC BY-SA 2.0', licUrl: 'https://creativecommons.org/licenses/by-sa/2.0/', page: 'https://commons.wikimedia.org/wiki/File:AMP_Energy_Bhadla_Solar_Power_Plant_-_53699816551.jpg' }
  };
  const sitePhoto = (k, sizes = '(max-width:800px) 100vw, 50vw', eager) => { const p = PHOTOS[k];
    return `<img src="${p.src}-800.webp" srcset="${p.src}-800.webp 800w, ${p.src}-1600.webp 1600w" sizes="${sizes}" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`; };
  // Unsplash photos are shown from Unsplash's own image server, as its API terms require, with the photographer credited.
  const UNSPLASH = {
    rooftopIndia: { raw: 'https://images.unsplash.com/photo-1793028033309-0ffa7478c92f?ixlib=rb-4.1.0', by: "Zoshua Colah", byUrl: 'https://unsplash.com/@zoshuacolah', page: 'https://unsplash.com/photos/podar-international-school-in-navi-mumbai-K5Mw_ZUoRPc', alt: "Rooftop solar panels on a school building in Mumbai, India" },
    structures: { raw: 'https://images.unsplash.com/photo-1711884272371-cd61f372e2cb?ixlib=rb-4.1.0', by: "Vignesh K", byUrl: 'https://unsplash.com/@vgnes', page: 'https://unsplash.com/photos/a-group-of-metal-structures-in-the-middle-of-a-dirt-field-PhCh5JDmUQA', alt: "Solar mounting structures being erected at a ground-mounted plant in India" },
    installer: { raw: 'https://images.unsplash.com/photo-1719848576338-9516ba7ccd8b?ixlib=rb-4.1.0', by: "Siwawut Phoophinyo", byUrl: 'https://unsplash.com/@phoophinyo', page: 'https://unsplash.com/photos/a-man-in-a-hardhat-working-on-a-solar-panel-JlhvFEVMwng', alt: "Installer in a hard hat fixing solar panels on a rooftop array" },
    wiring: { raw: 'https://images.unsplash.com/photo-1754620906703-496ec2451744?ixlib=rb-4.1.0', by: "Florida Solar Fix", byUrl: 'https://unsplash.com/@floridasolarfix', page: 'https://unsplash.com/photos/worker-installs-electrical-components-on-a-roof-CHTCoA75aPI', alt: "Technician wiring solar components on a rooftop" },
    mc4: { raw: 'https://images.unsplash.com/photo-1754620906555-ba341e4a8c25?ixlib=rb-4.1.0', by: "Florida Solar Fix", byUrl: 'https://unsplash.com/@floridasolarfix', page: 'https://unsplash.com/photos/solar-panel-connectors-and-wiring-on-a-roof-Y2MBLfhp2-w', alt: "MC4 connectors and DC cables under a rooftop solar panel" },
    cable: { raw: 'https://images.unsplash.com/photo-1518181835702-6eef8b4b2113?ixlib=rb-4.1.0', by: "Steve A Johnson", byUrl: 'https://unsplash.com/@steve_j', page: 'https://unsplash.com/photos/gray-and-white-rolled-cable-hokONTrHIAQ', alt: "Coiled electrical cable" },
    breakers: { raw: 'https://images.unsplash.com/photo-1576446470246-499c738d1c8e?ixlib=rb-4.1.0', by: "Mark Kats", byUrl: 'https://unsplash.com/@bulava92', page: 'https://unsplash.com/photos/white-circuit-breakers-oj1zW_PNI4k', alt: "Row of MCB circuit breakers inside a distribution board" },
    lightning: { raw: 'https://images.unsplash.com/photo-1594760467013-64ac2b80b7d3?ixlib=rb-4.1.0', by: "Johannes Plenio", byUrl: 'https://unsplash.com/@jplenio', page: 'https://unsplash.com/photos/lightning-strike-on-cloudy-sky-during-night-time-ESL1rIs9j48', alt: "Lightning strikes from storm clouds at night" },
    cityDusk: { raw: 'https://images.unsplash.com/photo-1576156019435-98da96d6fce6?ixlib=rb-4.1.0', by: "Vivek Doshi", byUrl: 'https://unsplash.com/@wildandbeyondbyvivek', page: 'https://unsplash.com/photos/white-concrete-houses-during-golden-hour-CQLfs917F3Y', alt: "Houses in an Indian city at golden hour" },
    farm: { raw: 'https://images.unsplash.com/photo-1497435334941-8c899ee9e8e9?ixlib=rb-4.1.0', by: "Andreas Gücklhorn", byUrl: 'https://unsplash.com/@draufsicht', page: 'https://unsplash.com/photos/aerial-photography-of-grass-field-with-blue-solar-panels-Ilpf2eUPpUE', alt: "Aerial view of a ground-mounted solar farm" }
  };
  const UTM = 'utm_source=sunnext_gen_website&utm_medium=referral';
  const usp = (k, { ar = '3:2', sizes = '(max-width:700px) 100vw, 33vw', cls = '' } = {}) => { const p = UNSPLASH[k];
    const u = w => `${p.raw}&w=${w}&q=70&fm=webp&fit=crop&ar=${ar}`;
    return `<img${cls ? ` class="${cls}"` : ''} src="${u(800)}" srcset="${u(480)} 480w, ${u(800)} 800w, ${u(1200)} 1200w" sizes="${sizes}" alt="${esc(p.alt)}" loading="lazy" decoding="async" onerror="this.parentNode.classList.add('noimg');this.remove()">`; };
  const ucredit = k => `<span class="credit">Photo: ${esc(UNSPLASH[k].by)} / Unsplash</span>`;
  const credit = k => `<span class="credit">Photo: ${esc(PHOTOS[k].by)} · ${esc(PHOTOS[k].lic)}</span>`;

  // Drawn map card first; the live Google map loads only when asked (faster page, works where embeds are blocked).
  const MAPCARD = () => `<button class="mapcard" data-map aria-label="Show SunNext Gen LLP on the live Google map">
    <svg viewBox="0 0 800 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="800" height="380" fill="#e7efe4"/>
      <path d="M0 300 C200 280 330 340 520 300 S760 250 800 265 V380 H0Z" fill="#d4e6cf"/>
      <g stroke="#fff" stroke-width="8" fill="none"><path d="M180 -20 V400"/><path d="M620 -20 V400"/><path d="M-20 130 H820"/><path d="M-20 340 H820"/><path d="M700 -20 L780 400"/></g>
      <g stroke="#fff" stroke-width="18" fill="none" stroke-linecap="round"><path d="M-20 270 H820"/><path d="M400 -20 V400"/></g>
      <g fill="#c9dcc4"><rect x="200" y="150" width="180" height="100" rx="8"/><rect x="420" y="150" width="180" height="100" rx="8"/><rect x="200" y="20" width="180" height="90" rx="8"/><rect x="420" y="290" width="180" height="40" rx="8"/></g>
      <text x="430" y="262" font-size="15" fill="#5b6b60" font-family="Archivo,sans-serif">Dhobi Ghaat Road</text>
      <text x="430" y="122" font-size="15" fill="#5b6b60" font-family="Archivo,sans-serif">Rishi Nagar</text>
      <g transform="translate(400 270)"><circle r="40" fill="#f2c230" opacity=".25"><animate attributeName="r" values="26;50;26" dur="2.4s" repeatCount="indefinite"/></circle>
        <path d="M0 0 C-22 -30 -26 -40 -26 -52 A26 26 0 1 1 26 -52 C26 -40 22 -30 0 0Z" fill="#023d1f"/><circle cy="-52" r="10" fill="#f2c230"/></g></svg>
    <span class="maplabel"><b>SunNext Gen LLP</b><span>Shop 6G, Nigam Complex, Rishi Nagar, Hisar 125001</span><em>Tap to open the live Google map</em></span></button>
    <a class="btn gold" href="${esc(K.maps.url)}" target="_blank" rel="noopener">Get directions · reviews on Google</a>`;
  const CONTACT = () => `<div class="contact">
    <a href="tel:+919896632882"><b>Call</b><span>${esc(K.phone)}</span><span class="small mut">Neeraj Gupta, Partner</span></a>
    <a href="https://wa.me/91${esc(K.whatsapp)}" rel="noopener"><b>WhatsApp</b><span>${esc(K.phone)}</span><span class="small mut">Photos, BOQs and quotes</span></a>
    <a href="mailto:${esc(K.email)}"><b>Email</b><span>${esc(K.email)}</span><span class="small mut">Tenders and bulk enquiries</span></a>
    <a href="${esc(K.maps.url)}" rel="noopener"><b>Visit</b><span>Shop 6G, Nigam Complex</span><span class="small mut">Rishi Nagar, Dhobi Ghaat Road, Hisar, Haryana ${esc(K.address.pin)}</span></a></div>
    <p class="small mut" style="margin-top:12px">GSTIN ${esc(K.gstin)} · Udyam ${esc(K.udyam)}</p>`;

  V.credits = () => `<section class="band"><div class="wrap"><h1>Photo credits</h1><p>Real-world photos. The two below are used under Creative Commons licences; we adjusted colour and cropped them, and the adjusted versions are shared under the same licence.</p>
    <ul class="credits">${Object.values(PHOTOS).map(p => `<li><img src="${p.src}-800.webp" width="160" height="${Math.round(160 * p.h / p.w)}" alt="" loading="lazy"><span><b>${esc(p.alt)}</b><br>by ${esc(p.by)}, <a href="${p.licUrl}" rel="noopener license">${esc(p.lic)}</a> · <a href="${p.page}" rel="noopener">original on Wikimedia Commons</a></span></li>`).join('')}</ul>
    <h2>Photos from Unsplash</h2><ul class="credits">${Object.values(UNSPLASH).map(p => `<li><img src="${p.raw}&w=320&q=60&fm=webp&fit=crop&ar=3:2" width="160" height="107" alt="" loading="lazy"><span><b>${esc(p.alt)}</b><br>Photo by <a href="${p.byUrl}?${UTM}" rel="noopener">${esc(p.by)}</a> on <a href="https://unsplash.com/?${UTM}" rel="noopener">Unsplash</a></span></li>`).join('')}</ul></div></section>`;
  V.contact = () => `<section class="band"><div class="wrap"><span class="eyebrow">Contact</span><h1>Let’s plan your next project</h1>
    <p>Tell us what you are building. We reply with stock, prices and delivery time.</p>${CONTACT()}
    <div class="mapwrap reveal" id="mapbox">${MAPCARD()}</div>
    <div class="split" style="margin-top:40px"><div><h2>Send an enquiry</h2><form class="form" id="contactf" data-t="${Date.now()}">
      <p class="full small mut" style="margin:0">Fields marked <span class="req" aria-hidden="true">*</span> are required.</p>
      <label><span>Name <span class="req" aria-hidden="true">*</span></span><input id="xn" autocomplete="name" required aria-required="true"></label><label><span>Mobile number <span class="req" aria-hidden="true">*</span></span><input id="xp" type="tel" inputmode="numeric" autocomplete="tel" maxlength="13" placeholder="10-digit mobile number" required aria-required="true"></label>
      <label class="hp" aria-hidden="true">Leave this empty<input id="xw" name="website" tabindex="-1" autocomplete="off"></label>
      <label>Email (optional)<input id="xe" type="email" autocomplete="email"></label><label>City<input id="xc" autocomplete="address-level2"></label>
      <label>I am a<select id="xk"><option value="business">Business or EPC</option><option value="installer">Installer</option><option value="home">Homeowner</option><option value="quote">Dealer, bulk buyer</option></select></label>
      <label class="full">What do you need?<textarea id="xm" rows="4" placeholder="e.g. 50 kW structure, 10 DCDB, 500 m DC cable, delivery to Jaipur"></textarea></label>
      <div class="full"><button class="pri">Send enquiry</button> <span id="contactmsg"></span></div>
      <p class="full spamnote"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z" fill="#0b6b3a"/><path d="m8.5 12 2.5 2.5 4.5-5" stroke="#fff" stroke-width="2" fill="none"/></svg><span><b>Spam-protected.</b> This form blocks bots with a hidden trap and a speed check, rejects link spam, and allows 5 enquiries per 10 minutes from one connection. Your number is used only to reply to you and is never shared.</span></p></form></div>
      <div><h2>Follow us</h2><p>${esc(K.social)} on Facebook, Instagram, LinkedIn and X: the same name everywhere.</p><div class="social" style="--c:var(--ink)">${[['Facebook', 'https://www.facebook.com/sunnextgenllp'], ['Instagram', 'https://www.instagram.com/sunnextgenllp'], ['LinkedIn', 'https://www.linkedin.com/company/sunnextgenllp'], ['X', 'https://x.com/sunnextgenllp']].map(([n, u]) => `<a href="${u}" rel="noopener" style="color:var(--ink);border-color:var(--line)">${n}</a>`).join('')}</div>
      <h2 style="margin-top:28px">Visit us</h2><p>Ground Floor, Shop No. 6G, Nigam Complex, Rishi Nagar, Dhobi Ghaat Road, Hisar, Haryana 125001.</p></div></div></div></section>`;

  V.shop = () => {
    const cat = S.cat || '', q = (S.q || '').toLowerCase();
    const list = S.products.filter(p => (!cat || p.category === cat) && (!q || (p.name + p.sku + p.desc).toLowerCase().includes(q)));
    if (S.sort === 'low') list.sort((a, b) => (a.unitPrice ?? 1e9) - (b.unitPrice ?? 1e9));
    return `<section class="band"><div class="wrap"><h1>All parts</h1>
      <div class="row" style="margin-bottom:12px"><input id="q" type="search" placeholder="Search by name or SKU" value="${esc(S.q || '')}" style="max-width:360px" aria-label="Search">
      <select id="sort" style="max-width:220px" aria-label="Sort"><option value="">Sort: catalog order</option><option value="low"${S.sort === 'low' ? ' selected' : ''}>Price: low to high</option></select></div>
      <div class="chips" role="group" aria-label="Category"><button class="chip" data-cat="" aria-pressed="${!cat}">All</button>${CATS().map(c => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${c === cat}">${esc(c)}</button>`).join('')}</div>
      <p class="small mut">${list.length} of ${S.products.length} products</p>
      <div class="grid">${list.map(card).join('') || '<p>No product matches. Try another word, or ask us for a quote.</p>'}</div></div></section>`;
  };

  V.product = slug => {
    const p = S.products.find(x => x.slug === slug);
    if (!p) return `<section class="band"><h1>Product not found</h1><p><a href="#shop">Back to all parts</a></p></section>`;
    const related = p.category === 'Structure kits'
      ? ['SNG-DCDB-11', 'SNG-ACDB-1P', 'SNG-EK1', 'SNG-DCC'].map(bySku).filter(Boolean)
      : S.products.filter(x => x.category === p.category && x.sku !== p.sku).slice(0, 4);
    return `<section class="band"><div class="wrap"><p class="crumb"><a href="#shop">All parts</a> / ${esc(p.category)}</p><div class="pd">
      <div class="pic">${photo(p, { eager: true, sizes: '(max-width: 760px) 100vw, 560px' })}</div>
      <div><h1>${esc(p.name)}</h1>${priceHtml(p)}<p style="margin-top:12px">${esc(p.desc)}</p>
        <dl class="specs"><dt>SKU</dt><dd>${esc(p.sku)}</dd>${p.variants ? `<dt>Options</dt><dd>${esc(p.variants)}</dd>` : ''}<dt>Unit</dt><dd>${esc(p.unit)}</dd>${p.hsn ? `<dt>HSN</dt><dd>${esc(p.hsn)}</dd>` : ''}<dt>Stock</dt><dd>${stockHtml(p)}</dd></dl>
        <div class="row"><span class="qty"><button type="button" data-step="-1" aria-label="Less">−</button><input id="pq" type="number" min="1" value="1" aria-label="Quantity"><button type="button" data-step="1" aria-label="More">+</button></span>
        <button class="pri" id="padd" data-sku="${esc(p.sku)}">${p.unitPrice ? 'Add to cart' : 'Add to quote'}</button></div>
        ${S.tier === 'retail' && p.unitPrice ? '<p class="small mut" style="margin-top:12px">Installer? <a href="#partner">Log in</a> for trade prices.</p>' : ''}</div></div>
      <h2 style="margin-top:40px">${p.category === 'Structure kits' ? 'Needed on the same roof' : 'More ' + esc(p.category.toLowerCase())}</h2><div class="grid">${related.map(card).join('')}</div></div></section>`;
  };

  V.kit = () => `<section class="band"><div class="wrap"><h1>Rooftop kit builder</h1>
    <p>Enter the system size. You get a starting parts list with today's prices; your installer confirms quantities on site.</p>
    <form class="form" id="kitf" style="margin-bottom:24px">
      <label>System size (kW)<input id="kkw" type="number" min="1" max="10" step="0.5" value="${esc(S.kit.kw)}"></label>
      <label>Supply<select id="kph"><option value="1"${S.kit.phase == 1 ? ' selected' : ''}>Single phase</option><option value="3"${S.kit.phase == 3 ? ' selected' : ''}>Three phase</option></select></label>
      <label>Panel size (W)<select id="kpw">${[400, 450, 540, 550, 580, 600].map(w => `<option${S.kit.panelW == w ? ' selected' : ''}>${w}</option>`).join('')}</select></label>
      <label>Structure<select id="kst"><option value="hdg"${S.kit.structure === 'hdg' ? ' selected' : ''}>Hot-dip GI (long life)</option><option value="pgi"${S.kit.structure === 'pgi' ? ' selected' : ''}>Pre-GI (budget)</option></select></label>
    </form><div id="kitout"><p class="mut">Working out the list…</p></div></div></section>`;

  async function drawKit() {
    const k = await API.post('/api/kit', S.kit);
    S.kitResult = k;
    $('#kitout').innerHTML = `<div class="row" style="justify-content:space-between"><h2>${esc(k.kw)} kW: ${esc(k.panels)} panels of ${esc(k.panelW)} W</h2></div>
      <div class="scroll"><table class="stack"><thead><tr><th>Part</th><th>Why</th><th class="n">Qty</th><th class="n">Price each</th><th class="n">Amount</th></tr></thead><tbody>
      ${k.lines.map(l => `<tr><td><a href="#product-${esc(l.product?.slug)}">${esc(l.product?.name || l.sku)}</a></td><td>${esc(l.why)}</td><td class="n">${esc(l.qty)}</td>
        <td class="n">${l.product?.unitPrice ? inr(l.product.unitPrice) : '<span class="onreq">On request</span>'}</td><td class="n">${l.product?.unitPrice ? inr(l.product.unitPrice * l.qty) : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <p style="margin-top:12px"><span class="big">${inr(k.subtotal)}</span> <span class="mut">+ GST for the priced parts</span></p>
      ${k.onRequest.length ? `<p class="notice">${k.onRequest.length} part${k.onRequest.length > 1 ? 's' : ''} (${k.onRequest.map(s => esc(bySku(s)?.name || s)).join(', ')}) ${k.onRequest.length > 1 ? 'have' : 'has'} no online price yet. They go into a quote request and we reply with a price.</p>` : ''}
      <div class="row"><button class="pri" id="kitadd">Add the list to cart</button><a class="btn" href="#savings">Estimate savings</a></div>`;
  }

  V.savings = () => `<section class="band"><div class="wrap split"><div><h1>What could a rooftop system save?</h1>
    <p>Enter your monthly electricity bill and the rate per unit on it.</p>
    <form class="form" id="savf"><label>Monthly bill (₹)<input id="sbill" type="number" min="0" step="100" value="${esc(S.bill ?? 3000)}"></label>
    <label>Rate per unit (₹)<input id="stariff" type="number" min="1" step="0.5" value="${esc(S.tariff ?? 8)}"></label></form>
    <p class="small mut" style="margin-top:12px">Estimate only. It assumes about ${C.CONFIG.sunHoursPerDay} units a day per kW of panels, a common figure for Indian rooftops; your site, shading and tariff slabs change it. For current subsidy amounts see the official <a href="https://pmsuryaghar.gov.in" rel="noopener">PM Surya Ghar portal</a>.</p></div>
    <div id="savout"></div></div></section>`;

  function drawSavings() {
    const r = C.savings({ bill: S.bill ?? 3000, tariff: S.tariff ?? 8 });
    $('#savout').innerHTML = `<div class="facts"><div><span class="small mut">Suggested size</span><div class="big">${r.kw} kW</div></div>
      <div><span class="small mut">Saving a month</span><div class="big">${inr(r.monthly)}</div></div><div><span class="small mut">Saving a year</span><div class="big">${inr(r.yearly)}</div></div></div>
      <p class="mut small">Your bill is about ${r.units} units a month; ${r.kw} kW makes about ${Math.round(r.kw * r.perKw)} units a month.</p>
      <div class="row"><button class="pri" id="savkit" data-kw="${r.kw}">Build the ${r.kw} kW parts list</button></div>`;
  }

  V.partner = () => S.tier !== 'retail'
    ? `<section class="band"><div class="wrap"><h1>You are logged in</h1><p>All prices you see are <b>${esc(S.tier)}</b> prices, before GST.</p><button id="logout">Log out</button></div></section>`
    : `<section class="band"><div class="wrap split"><div><h1>Installer partner program</h1>
      <p>For solar installers, EPCs and distributors who buy structures and rooftop parts every month.</p>
      <ul><li>Dealer or distributor prices on every product, shown as soon as you log in</li><li>One parts list per rooftop from the kit builder</li><li>Price requests answered for parts without an online price</li><li>Order history and tracking by order number</li></ul>
      <h2 style="margin-top:28px">Already approved?</h2><form class="form" id="loginf"><label>Mobile number<input id="lph" inputmode="numeric" autocomplete="tel"></label><label>Access code<input id="lcode" autocapitalize="characters"></label><div class="full"><button class="pri">Log in</button> <span id="loginmsg"></span></div></form></div>
      <div><h2>Apply</h2><form class="form" id="applyf">
        <label>Your name<input id="an" autocomplete="name"></label><label>Company<input id="aco" autocomplete="organization"></label>
        <label>Mobile number<input id="aph" inputmode="numeric" autocomplete="tel"></label><label>Email<input id="aem" type="email" autocomplete="email"></label>
        <label>City<input id="aci"></label><label>State<select id="ast"><option value="">Choose</option>${C.STATES.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>
        <label>GSTIN (optional)<input id="agst" autocapitalize="characters"></label><label>kW installed a month<input id="akw" type="number" min="0"></label>
        <div class="full"><button class="pri">Send application</button> <span id="applymsg"></span></div></form></div></div></section>`;

  V['surya-ghar'] = () => `<section class="band"><div class="wrap split"><div><h1>Parts for PM Surya Ghar rooftops</h1>
    <p>Most homes under the scheme fit 1 to 3 kW. Build the parts list for the size, or leave your details and we size it from your bill.</p>
    <div class="row">${[1, 2, 3].map(k => `<button class="pri" data-kitkw="${k}">${k} kW parts list</button>`).join('')}</div>
    <p class="small mut" style="margin-top:16px">Subsidy rules and amounts are set by the government and change; check the <a href="https://pmsuryaghar.gov.in" rel="noopener">official portal</a> before you quote a customer.</p></div>
    <div><h2>Get a call back</h2><form class="form" id="leadf">
      <label>Name<input id="ln" autocomplete="name"></label><label>Mobile number<input id="lp" inputmode="numeric" autocomplete="tel"></label>
      <label>PIN code<input id="lpin" inputmode="numeric" autocomplete="postal-code"></label>
      <label>Monthly bill<select id="lbill"><option>Under ₹1,500</option><option>₹1,500 – 2,500</option><option selected>₹2,500 – 4,000</option><option>₹4,000 – 8,000</option><option>Over ₹8,000</option></select></label>
      <label>For<select id="lkind"><option value="surya-ghar">My home</option><option value="business">A business</option><option value="installer">I am an installer</option></select></label>
      <div class="full"><button class="pri">Request a call</button> <span id="leadmsg"></span></div></form></div></div></section>`;

  V.cart = () => {
    const c = S.checkout;
    const rows = S.cart.map(x => ({ ...x, p: bySku(x.sku) })).filter(x => x.p);
    const qrows = S.quote.map(x => ({ ...x, p: bySku(x.sku) })).filter(x => x.p);
    if (!rows.length && !qrows.length) return `<section class="band"><div class="wrap"><h1>Your cart is empty</h1><p>Start from the <a href="#kit">kit builder</a> or <a href="#shop">browse all parts</a>.</p></div></section>`;
    const qtyCell = (x, list) => `<span class="qty"><button data-q="${list}:${esc(x.sku)}:-1" aria-label="Less">−</button><input value="${esc(x.qty)}" data-qi="${list}:${esc(x.sku)}" inputmode="numeric" aria-label="Quantity"><button data-q="${list}:${esc(x.sku)}:1" aria-label="More">+</button></span>`;
    return `<section class="band"><div class="wrap">
    ${rows.length ? `<h1>Cart</h1><div class="scroll"><table class="stack"><thead><tr><th>Product</th><th class="n">Price each</th><th>Qty</th><th class="n">Amount</th><th></th></tr></thead><tbody>
      ${rows.map(x => `<tr><td><a href="#product-${esc(x.p.slug)}">${esc(x.p.name)}</a><br><span class="small mut">${esc(x.p.sku)}</span></td><td class="n">${inr(x.p.unitPrice)}</td><td>${qtyCell(x, 'c')}</td><td class="n">${inr(x.p.unitPrice * x.qty)}</td><td><button data-rm="c:${esc(x.sku)}">Remove</button></td></tr>`).join('')}
      </tbody></table></div>` : ''}
    ${qrows.length ? `<h2 style="margin-top:32px">Quote request</h2><p>These have no online price yet. Send them and we reply with prices on your phone.</p>
      <div class="scroll"><table class="stack"><thead><tr><th>Product</th><th>Qty</th><th></th></tr></thead><tbody>${qrows.map(x => `<tr><td>${esc(x.p.name)}</td><td>${qtyCell(x, 'q')}</td><td><button data-rm="q:${esc(x.sku)}">Remove</button></td></tr>`).join('')}</tbody></table></div>
      <form class="form" id="quotef" style="margin-top:12px"><label>Name<input id="qn" value="${esc(c.name || '')}" autocomplete="name"></label><label>Mobile number<input id="qp" value="${esc(c.phone || '')}" inputmode="numeric"></label><label>City<input id="qc" value="${esc(c.city || '')}"></label><div class="full"><button class="pri">Send quote request</button> <span id="quotemsg"></span></div></form>` : ''}
    ${rows.length ? `<div class="split" style="margin-top:40px"><div><h2>Delivery and billing</h2><form class="form" id="cof">
      <label>Full name<input id="cn" value="${esc(c.name || '')}" autocomplete="name"></label><label>Mobile number<input id="cp" value="${esc(c.phone || '')}" inputmode="numeric" autocomplete="tel"></label>
      <label>Email (optional)<input id="ce" type="email" value="${esc(c.email || '')}" autocomplete="email"></label><label>Company (optional)<input id="cco" value="${esc(c.company || '')}" autocomplete="organization"></label>
      <label>GSTIN for input credit (optional)<input id="cg" value="${esc(c.gstin || '')}" autocapitalize="characters"></label>
      <label class="full">Address<textarea id="ca" rows="2" autocomplete="street-address">${esc(c.address || '')}</textarea></label>
      <label>City<input id="cc" value="${esc(c.city || '')}" autocomplete="address-level2"></label>
      <label>State<select id="cs"><option value="">Choose</option>${C.STATES.map(s => `<option${c.state === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      <label>PIN code<input id="cpin" value="${esc(c.pin || '')}" inputmode="numeric" autocomplete="postal-code"></label>
      <label class="full">Note for us (optional)<input id="cnote" value="${esc(c.note || '')}"></label></form></div>
      <div><h2>Payment</h2><div class="seg" role="group" aria-label="Payment"><button data-pay="prepaid" aria-pressed="${(c.payMode || 'prepaid') === 'prepaid'}">Pay in full</button><button data-pay="partial-cod" aria-pressed="${c.payMode === 'partial-cod'}">Partial COD</button></div>
      <p class="small mut" id="codline"></p><div id="totals"></div><button class="pri" id="place" style="width:100%;margin-top:12px">Place order</button><p id="placemsg"></p></div></div>` : ''}
    </div></section>`;
  };

  async function drawTotals() {
    const box = $('#totals'); if (!box) return;
    const c = S.checkout;
    try {
      const t = await API.post('/api/cart/price', { items: S.cart, state: c.state, phone: c.phone, payMode: c.payMode || 'prepaid' });
      $('#codline').textContent = t.cod.reason;
      if (!t.cod.allowed && c.payMode === 'partial-cod') { S.checkout.payMode = 'prepaid'; document.querySelectorAll('[data-pay]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pay === 'prepaid')); }
      const tax = t.taxSplit.igst != null ? `<tr><td>IGST</td><td class="n">${inr(t.taxSplit.igst)}</td></tr>` : `<tr><td>CGST</td><td class="n">${inr(t.taxSplit.cgst)}</td></tr><tr><td>SGST</td><td class="n">${inr(t.taxSplit.sgst)}</td></tr>`;
      box.innerHTML = `<table class="tot"><tr><td>Parts</td><td class="n">${inr(t.subtotal)}</td></tr>${tax}${t.redeem ? `<tr><td>Points used</td><td class="n">−${inr(t.redeem)}</td></tr>` : ''}<tr><td>Total</td><td class="n">${inr(t.total)}</td></tr></table>
        ${t.payMode === 'partial-cod' ? `<p class="notice">Pay <b>${inr(t.payNow)}</b> now and <b>${inr(t.payOnDelivery)}</b> on delivery.</p>` : ''}
        <p class="small mut">${c.state ? (t.intraState ? 'Same-state supply: CGST + SGST.' : 'Inter-state supply: IGST.') : 'Choose your state to see the GST split.'} Freight is confirmed by PIN code before dispatch. You earn ${t.pointsEarned} points (₹${t.pointsEarned}) when it is delivered.</p>`;
    } catch (e) { box.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }

  V.done = () => {
    const o = S.lastOrder;
    if (!o) return `<section class="band"><div class="wrap"><h1>No recent order</h1><p><a href="#track">Track an order</a></p></div></section>`;
    return `<section class="band"><div class="wrap split"><div><p class="okm">Order placed</p><h1>${esc(o.no)}</h1>
      <p>Keep this number. With your phone number it opens the order on the <a href="#track">tracking page</a>.</p>
      <div class="facts"><div><span class="small mut">Total</span><div class="big">${inr(o.total)}</div></div><div><span class="small mut">To pay now</span><div class="big">${inr(o.payNow)}</div></div></div>
      <p class="notice">Next: we confirm freight for PIN ${esc(o.customer.pin)} and send payment details. The order shows "Awaiting payment" until the payment is matched, then "Confirmed".</p>
      <p class="small mut">GST invoice from ${esc(K.company)}, GSTIN ${esc(K.gstin)}.</p></div>
      <div><h2>What you ordered</h2><table class="stack"><thead><tr><th>Item</th><th class="n">Qty</th><th class="n">Amount</th></tr></thead><tbody>${o.items.map(i => `<tr><td>${esc(i.name)}</td><td class="n">${esc(i.qty)}</td><td class="n">${inr(i.amount)}</td></tr>`).join('')}</tbody></table></div></div></section>`;
  };

  V.track = () => `<section class="band"><div class="wrap split"><div><h1>Track an order</h1><form class="form" id="trackf">
    <label>Order number<input id="tno" placeholder="W-1001" value="${esc(S.trackNo || '')}" autocapitalize="characters"></label><label>Mobile number<input id="tph" inputmode="numeric" value="${esc(S.checkout.phone || '')}"></label>
    <div class="full"><button class="pri">Show status</button></div></form></div><div id="trackout"><p class="mut">Enter the order number from your confirmation and the phone used to order.</p></div></div></section>`;

  async function track() {
    try {
      const { order: o } = await API.get(`/api/orders/track?no=${encodeURIComponent($('#tno').value)}&phone=${encodeURIComponent($('#tph').value)}`);
      const flow = ['Awaiting payment', 'Confirmed', 'Packed', 'Shipped', 'Delivered'];
      const at = s => o.history?.find(h => h.status === s)?.at;
      const cur = flow.indexOf(o.status);
      $('#trackout').innerHTML = `<h2>${esc(o.no)}: ${esc(o.status)}</h2>${cur < 0 ? `<p class="notice">This order is ${esc(o.status.toLowerCase())}.</p>` : ''}
        <ol class="tl">${flow.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}"><span><b>${esc(s)}</b>${at(s) ? `<br><span class="small mut">${new Date(at(s)).toLocaleString('en-IN')}</span>` : ''}</span></li>`).join('')}</ol>
        ${o.awb ? `<p>Tracking number: <b>${esc(o.awb)}</b></p>` : ''}<p>Total ${inr(o.total)} · ${esc(o.payStatus)}</p>`;
    } catch (e) { $('#trackout').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  }

  // ---- Section: router and events ------------------------------------------------
  async function render() {
    const h = (location.hash || '#home').slice(1);
    const key = h.startsWith('product-') ? 'product' : V[h] ? h : 'home';
    view.innerHTML = key === 'product' ? V.product(h.slice(8)) : V[key]();
    document.querySelectorAll('#nav a').forEach(a => a.getAttribute('href') === '#' + key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    document.title = ({ home: 'Solar structures and rooftop parts', shop: 'All parts', kit: 'Rooftop kit builder', savings: 'Solar savings estimate', partner: 'Installer partner program', 'surya-ghar': 'PM Surya Ghar parts', cart: 'Cart', track: 'Track an order', done: 'Order placed', about: 'About us and our founder', credits: 'Photo credits', contact: 'Contact', product: S.products.find(p => 'product-' + p.slug === h)?.name || 'Product' })[key] + ' | SunNext Gen';
    reveal();
    if (key === 'kit') drawKit();
    if (key === 'savings') drawSavings();
    if (key === 'cart') drawTotals();
  }

  // Sections fade up as they scroll into view (skipped when the visitor prefers less motion).
  function reveal() {
    const els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) return els.forEach(e => e.classList.add('in'));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
    els.forEach(e => io.observe(e));
  }

  const kitTo = kw => { S.kit.kw = +kw; ls.set('sunnext-kit', S.kit); location.hash = 'kit'; };
  const vals = (ids) => Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, $('#' + id)?.value.trim() ?? '']));
  const busy = async (btn, fn) => { btn && (btn.disabled = true); try { await fn(); } finally { btn && (btn.disabled = false); } };

  document.addEventListener('click', e => {
    const mb = e.target.closest('[data-map]');
    if (mb) {
      e.preventDefault();
      if (API.mode() === 'server') mb.outerHTML = `<iframe src="${esc(K.maps.embed)}" title="SunNext Gen LLP on Google Maps, Nigam Complex, Hisar" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
      else window.open(K.maps.url, '_blank', 'noopener');   // preview pages block embedded maps
      return;
    }
    const t = e.target.closest('button,a'); if (!t) return;
    const d = t.dataset;
    if (d.add) add(d.add);
    if (d.cat !== undefined && t.tagName === 'A') { S.cat = d.cat; }
    if (d.cat !== undefined && t.tagName === 'BUTTON') { S.cat = d.cat; render(); }
    if (d.step) { const i = $('#pq'); i.value = Math.max(1, (+i.value || 1) + +d.step); }
    if (t.id === 'padd') add(d.sku, Math.max(1, +$('#pq').value || 1));
    if (d.q) { const [l, sku, n] = d.q.split(':'), list = l === 'c' ? S.cart : S.quote, r = list.find(x => x.sku === sku); r.qty = Math.max(1, r.qty + +n); saveCart(); render(); }
    if (d.rm) { const [l, sku] = d.rm.split(':'); if (l === 'c') S.cart = S.cart.filter(x => x.sku !== sku); else S.quote = S.quote.filter(x => x.sku !== sku); saveCart(); render(); }
    if (d.pay) { S.checkout.payMode = d.pay; ls.set('sunnext-checkout', S.checkout); document.querySelectorAll('[data-pay]').forEach(b => b.setAttribute('aria-pressed', b === t)); drawTotals(); }
    if (d.kitkw) kitTo(d.kitkw);
    if (d.slide) { const tr = $('#ptrack'); tr.scrollBy({ left: +d.slide * tr.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    if (t.id === 'savkit') kitTo(d.kw);
    if (t.id === 'kitadd') { for (const l of S.kitResult.lines) add(l.sku, l.qty); location.hash = 'cart'; }
    if (t.id === 'logout') { ls.set('sunnext-token', null); load().then(render); }
    if (t.id === 'place') busy(t, placeOrder);
  });

  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'qkw') { S.kit.kw = +t.value; ls.set('sunnext-kit', S.kit); setSky(+t.value); }
    if (t.id === 'q') { S.q = t.value; const pos = t.selectionStart; render().then(() => { const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); }); }
    if (['kkw', 'kph', 'kpw', 'kst'].includes(t.id)) { Object.assign(S.kit, { kw: +$('#kkw').value || 1, phase: +$('#kph').value, panelW: +$('#kpw').value, structure: $('#kst').value }); ls.set('sunnext-kit', S.kit); clearTimeout(drawKit.t); drawKit.t = setTimeout(drawKit, 200); }
    if (['sbill', 'stariff'].includes(t.id)) { S.bill = +$('#sbill').value; S.tariff = +$('#stariff').value; drawSavings(); }
    if (t.dataset.qi) { const [l, sku] = t.dataset.qi.split(':'), r = (l === 'c' ? S.cart : S.quote).find(x => x.sku === sku); r.qty = Math.max(1, Math.floor(+t.value) || 1); saveCart(); clearTimeout(drawTotals.t); drawTotals.t = setTimeout(drawTotals, 300); }
    if (t.closest('#cof')) { Object.assign(S.checkout, vals({ name: 'cn', phone: 'cp', email: 'ce', company: 'cco', gstin: 'cg', address: 'ca', city: 'cc', state: 'cs', pin: 'cpin', note: 'cnote' })); ls.set('sunnext-checkout', S.checkout); if (['cs', 'cp'].includes(t.id)) drawTotals(); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'sort') { S.sort = e.target.value; render(); } });

  document.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button');
    if (f.id === 'quick') kitTo($('#qkw').value);
    if (f.id === 'trackf') { S.trackNo = $('#tno').value; busy(btn, track); }
    if (f.id === 'loginf') busy(btn, async () => {
      try { const r = await API.post('/api/auth/login', { phone: $('#lph').value, code: $('#lcode').value }); ls.set('sunnext-token', r.token); await load(); toast(`Welcome ${r.name}: ${r.tier} prices are on`); location.hash = 'shop'; }
      catch (err) { $('#loginmsg').innerHTML = `<span class="err">${esc(err.message)}</span>`; }
    });
    if (f.id === 'applyf') busy(btn, async () => {
      try { await API.post('/api/dealers/apply', vals({ name: 'an', company: 'aco', phone: 'aph', email: 'aem', city: 'aci', state: 'ast', gstin: 'agst', kwPerMonth: 'akw' })); f.reset(); $('#applymsg').innerHTML = '<span class="okm">Application sent. We call you, and approved partners get an access code.</span>'; }
      catch (err) { $('#applymsg').innerHTML = `<span class="err">${esc(err.message)}</span>`; }
    });
    if (f.id === 'leadf') busy(btn, async () => {
      try { await API.post('/api/leads', { ...vals({ name: 'ln', phone: 'lp', pin: 'lpin', billBand: 'lbill', kind: 'lkind' }), source: 'surya-ghar page' }); f.reset(); $('#leadmsg').innerHTML = '<span class="okm">Thanks. We call you back.</span>'; }
      catch (err) { $('#leadmsg').innerHTML = `<span class="err">${esc(err.message)}</span>`; }
    });
    if (f.id === 'contactf') busy(btn, async () => {
      try { await API.post('/api/leads', { ...vals({ name: 'xn', phone: 'xp', email: 'xe', city: 'xc', kind: 'xk', message: 'xm', website: 'xw' }), t: Date.now() - (+f.dataset.t || 0), source: 'contact page' }); f.dataset.t = Date.now(); f.reset(); $('#contactmsg').innerHTML = '<span class="okm">Thanks. We reply within one working day.</span>'; }
      catch (err) { $('#contactmsg').innerHTML = `<span class="err">${esc(err.message)}</span>`; }
    });
    if (f.id === 'quotef') busy(btn, async () => {
      try { await API.post('/api/leads', { ...vals({ name: 'qn', phone: 'qp', city: 'qc' }), kind: 'quote', items: S.quote, source: 'cart quote' }); S.quote = []; saveCart(); toast('Quote request sent. We reply with prices.'); render(); }
      catch (err) { $('#quotemsg').innerHTML = `<span class="err">${esc(err.message)}</span>`; }
    });
  });

  async function placeOrder() {
    const c = S.checkout;
    try {
      const { order } = await API.post('/api/orders', { items: S.cart, customer: c, payMode: c.payMode || 'prepaid', note: c.note });
      S.lastOrder = order; S.cart = []; saveCart(); S.trackNo = order.no; location.hash = 'done';
    } catch (e) { $('#placemsg').innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  }

  async function load() {
    await API.detect();
    const r = await API.get('/api/products');
    S.products = r.products; S.tier = r.tier;
    S.cart = S.cart.filter(x => bySku(x.sku)?.unitPrice); S.quote = S.quote.filter(x => bySku(x.sku));
    badge();
    $('#modeline').textContent = API.mode() === 'demo' ? 'Preview mode: no server is connected, so orders, leads and applications are kept in this browser only.' : '';
    if (C.CONFIG.whatsapp && !$('.wa')) document.body.insertAdjacentHTML('beforeend', `<a class="btn wa" href="https://wa.me/91${esc(C.CONFIG.whatsapp)}" rel="noopener">WhatsApp us</a>`);
  }

  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
  load().then(render).catch(e => { view.innerHTML = `<section class="band"><h1>The catalog did not load</h1><p>${esc(e.message)}</p></section>`; });
}
