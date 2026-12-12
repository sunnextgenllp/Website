/* SunNext Gen store - shared commerce rules.
   One file, used by the Node backend and by the browser, so a price or a tax
   figure can never differ between what the shopper sees and what is saved. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Commerce = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Business settings. Values left null are not known yet: set them before going live.
  const CONFIG = {
    company: 'SunNext Gen LLP',
    tagline: 'One Roof. Multiple Solutions. One Reliable Partner.',
    sellerState: 'Haryana',     // decides CGST+SGST (Haryana buyers) vs IGST (other states)
    gstin: '06AFXFS0395C1ZN',   // printed on invoices and the site footer
    udyam: 'UDYAM-HR-06-0090345',
    whatsapp: '9896632882',     // 10-digit number for the chat button
    phone: '+91 98966 32882',
    email: 'info@sunnextgen.com',
    website: 'https://www.sunnextgen.com',
    address: { street: 'Ground Floor, Shop No. 6G, Nigam Complex, Rishi Nagar, Dhobi Ghaat Road', city: 'Hisar', state: 'Haryana', pin: '125001' },
    // Google Business Profile (Maps listing) for the Hisar shop
    maps: { lat: 29.2089423, lng: 75.5969869, url: 'https://maps.google.com/?cid=14298327436145088769',
      embed: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3482.496662896437!2d75.59698689999999!3d29.208942299999997!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x391233231f7f2f8f%3A0xc66ddd0c21a65901!2sSunnext%20Gen%20LLP%20%7C%20Solar%20Structure%20and%20Accessories%20Manufacturer!5e0!3m2!1sen!2sin!4v1797109585779!5m2!1sen!2sin' },
    social: '@sunnextgenllp',   // same handle on Facebook, Instagram, LinkedIn and X (check each link in the footer)
    credentials: ['ISO 9001:2015 (Quality Management)', 'ISO 14001:2015 (Environmental Management)', 'MSME (Udyam) registered micro enterprise, UDYAM-HR-06-0090345', 'DPIIT-recognised startup (Startup India, DIPP275521)'],
    memberships: [{ name: 'BNI (Business Network International)', chapter: 'Pragati', region: 'Urban Haryana' }],
    codAdvancePct: 5,           // partial COD: pay this % now ...
    codAdvanceMin: 45,          // ... or at least this many rupees
    codMaxOrder: 25000,         // partial COD only up to this order total
    codBlockedCategories: ['Structure kits', 'Kits'], // heavy items: prepaid only
    pointsEarnPct: 1,           // loyalty points earned on delivered orders (1 point = Rs 1)
    pointsRedeemPct: 5,         // points may pay up to this % of an order
    sunHoursPerDay: 4,          // typical Indian rooftop output: about 4 units per kW per day
    tiers: { retail: 'price', dealer: 'dealerPrice', distributor: 'distPrice' }
  };

  const STATES = ['Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Delhi','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu and Kashmir','Jharkhand','Karnataka','Kerala','Ladakh','Madhya Pradesh','Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab','Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh','Uttarakhand','West Bengal','Chandigarh','Puducherry'];

  const round2 = n => Math.round(n * 100) / 100;
  const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN', n % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 });

  /** Price a shopper of this tier pays per unit, before GST. null = price on request. */
  function unitPrice(p, tier) {
    const field = CONFIG.tiers[tier] || 'price';
    const v = p[field] ?? p.price;
    return v > 0 ? v : null;
  }

  /** Strip the prices a tier must not see. */
  /** A product photo as <picture> HTML: WebP sizes via srcset, fixed width and height (no layout jump),
      lazy unless it is the main image of the page. img: {base, widths, w, h, alt} */
  function picture(img, { sizes = '(max-width: 700px) 100vw, 50vw', eager = false, cls = '' } = {}) {
    if (!img || !img.base || !img.widths?.length) return '';
    const e = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const set = img.widths.map(w => `${e(img.base)}-${w}.webp ${w}w`).join(', ');
    const big = img.widths[img.widths.length - 1];
    return `<img class="${e(cls)}" src="${e(img.base)}-${img.widths.length > 1 ? img.widths[1] : big}.webp" srcset="${set}" sizes="${e(sizes)}" width="${img.w}" height="${img.h}" alt="${e(img.alt || '')}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  }

  function publicProduct(p, tier) {
    const { dealerPrice, distPrice, ...rest } = p;
    return { ...rest, images: p.images || [], unitPrice: unitPrice(p, tier), listPrice: p.price > 0 ? p.price : null, tier: tier || 'retail' };
  }

  /**
   * Order totals.
   * lines: [{product, qty}]; buyerState; redeemPoints; pointsAvailable; payMode 'prepaid' | 'partial-cod'
   */
  function totals({ lines, tier = 'retail', buyerState = '', redeemPoints = 0, pointsAvailable = 0, payMode = 'prepaid' }) {
    const items = lines.map(({ product, qty }) => {
      const price = unitPrice(product, tier);
      const q = Math.max(1, Math.floor(+qty || 1));
      return { sku: product.sku, name: product.name, qty: q, unit: product.unit, price, gst: product.gst ?? 18,
               amount: price == null ? null : round2(price * q), category: product.category };
    });
    const onRequest = items.filter(i => i.price == null);
    const priced = items.filter(i => i.price != null);
    const subtotal = round2(priced.reduce((s, i) => s + i.amount, 0));
    const tax = round2(priced.reduce((s, i) => s + i.amount * i.gst / 100, 0));
    const gross = round2(subtotal + tax);
    const cap = Math.floor(gross * CONFIG.pointsRedeemPct / 100);
    const redeem = Math.max(0, Math.min(Math.floor(+redeemPoints || 0), Math.floor(pointsAvailable), cap));
    const total = round2(gross - redeem);
    const intra = !!CONFIG.sellerState && buyerState === CONFIG.sellerState;
    const taxSplit = intra ? { cgst: round2(tax / 2), sgst: round2(tax / 2) } : { igst: tax };
    const cod = codRule(items, total);
    const advance = payMode === 'partial-cod' && cod.allowed
      ? Math.max(CONFIG.codAdvanceMin, Math.ceil(total * CONFIG.codAdvancePct / 100)) : total;
    return { items, onRequest: onRequest.map(i => i.sku), subtotal, tax, taxSplit, intraState: intra,
             redeem, redeemCap: cap, total, cod, payMode: cod.allowed ? payMode : 'prepaid',
             payNow: Math.min(advance, total), payOnDelivery: round2(total - Math.min(advance, total)),
             pointsEarned: Math.floor(total * CONFIG.pointsEarnPct / 100) };
  }

  function codRule(items, total) {
    if (!items.length) return { allowed: false, reason: 'Cart is empty' };
    if (items.some(i => CONFIG.codBlockedCategories.includes(i.category)))
      return { allowed: false, reason: 'Structure kits ship prepaid only' };
    if (total > CONFIG.codMaxOrder)
      return { allowed: false, reason: 'Partial COD is for orders up to ' + inr(CONFIG.codMaxOrder) };
    return { allowed: true, reason: 'Pay ' + CONFIG.codAdvancePct + '% (min ' + inr(CONFIG.codAdvanceMin) + ') now, rest on delivery' };
  }

  /**
   * Starting parts list for a rooftop system. Quantities are typical, not a design:
   * the installer confirms them on site.
   */
  function kitBOM({ kw = 3, phase = 1, panelW = 540, structure = 'hdg' }) {
    kw = Math.min(10, Math.max(1, +kw || 3));
    const panels = Math.ceil(kw * 1000 / (+panelW || 540));
    const lines = [
      [structure === 'pgi' ? 'SNG-KIT2-PGI' : 'SNG-KIT2-HDG', Math.ceil(panels / 2), panels + ' panels, 2 per kit'],
      [kw <= 3.5 ? 'SNG-DCDB-11' : 'SNG-DCDB-22', 1, kw <= 3.5 ? 'One string' : 'Two strings'],
      [phase == 1 && kw <= 6 ? 'SNG-ACDB-1P' : 'SNG-ACDB-3P', 1, phase == 1 && kw <= 6 ? 'Single phase' : 'Three phase'],
      ['SNG-DCC', Math.ceil(kw / 2) + 1, '10 m pairs, panel to DCDB to inverter'],
      ['SNG-EK1', 3, 'Separate pits for DC, AC and lightning arrester'],
      ['SNG-LA-ESE', 1, 'One per roof'],
      ['SNG-SP-MC4', 4, 'Spares for site']
    ];
    return { kw, phase: +phase, panels, panelW: +panelW || 540, lines: lines.map(([sku, qty, why]) => ({ sku, qty, why })) };
  }

  /** Rough size and saving from a monthly bill. All figures are estimates. */
  function savings({ bill = 3000, tariff = 8 }) {
    tariff = Math.max(1, +tariff || 8);
    const units = Math.max(0, +bill || 0) / tariff;
    const perKw = CONFIG.sunHoursPerDay * 30;
    const kw = Math.min(10, Math.max(1, Math.round(units / perKw * 2) / 2));
    const covered = Math.min(units, kw * perKw);
    return { units: Math.round(units), kw, monthly: Math.round(covered * tariff), yearly: Math.round(covered * tariff * 12), perKw };
  }

  /** One CSV row per order line, in the column names the SunNext CRM importer recognises. */
  function ordersCsv(orders) {
    const head = ['Order number','Order date','Customer name','Phone','Email','GSTIN','City','State','SKU','Product name','Quantity','Unit price','Tax rate %','Order tax amount','Order total','Payment status','Payment method','Order status','Tracking number','Customer note','Source'];
    const esc = v => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [head];
    for (const o of orders) for (const i of o.items)
      rows.push([o.no, o.createdAt.slice(0, 10), o.customer.name, o.customer.phone, o.customer.email, o.customer.gstin,
        o.customer.city, o.customer.state, i.sku, i.name, i.qty, i.price, i.gst, o.tax, o.total,
        o.payStatus, o.payMode === 'partial-cod' ? 'Partial COD' : 'Prepaid', o.status, o.awb, o.note, 'Website']);
    return rows.map(r => r.map(esc).join(',')).join('\n');
  }

  const ORDER_STATUSES = ['Awaiting payment', 'Confirmed', 'Packed', 'Shipped', 'Delivered', 'Cancelled', 'Returned'];
  const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  return { picture, CONFIG, STATES, ORDER_STATUSES, unitPrice, publicProduct, totals, codRule, kitBOM, savings, ordersCsv, inr, slug, round2 };
});
