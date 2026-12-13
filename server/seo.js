// SunNext Gen store - server-rendered pages for search engines.
// The shop itself is a single-page app; these pages give Google real HTML for
// every product and target city, plus sitemap.xml, robots.txt and llms.txt.
'use strict';
const C = require('../shared/commerce.js');

const CITIES = [
  ['hisar', 'Hisar', 'Haryana'], ['gurugram', 'Gurugram', 'Haryana'], ['jaipur', 'Jaipur', 'Rajasthan'], ['jodhpur', 'Jodhpur', 'Rajasthan'], ['ahmedabad', 'Ahmedabad', 'Gujarat'],
  ['surat', 'Surat', 'Gujarat'], ['lucknow', 'Lucknow', 'Uttar Pradesh'], ['kanpur', 'Kanpur', 'Uttar Pradesh'],
  ['indore', 'Indore', 'Madhya Pradesh'], ['bhopal', 'Bhopal', 'Madhya Pradesh'], ['nagpur', 'Nagpur', 'Maharashtra'],
  ['pune', 'Pune', 'Maharashtra']
];

const K = C.CONFIG;
const addr = () => `${K.address.street}, ${K.address.city}, ${K.address.state} ${K.address.pin}`;
// The business itself, for Google's knowledge panel and local results (on every server page).
const ORG = base => ({ '@context': 'https://schema.org', '@type': ['Organization', 'LocalBusiness'], '@id': base + '/#org', name: K.company, slogan: K.tagline,
  url: base + '/', logo: base + '/brand/badge-512.png', image: base + '/brand/badge-512.png', telephone: K.phone.replace(/\s/g, '-'), email: K.email,
  address: { '@type': 'PostalAddress', streetAddress: K.address.street, addressLocality: K.address.city, addressRegion: K.address.state, postalCode: K.address.pin, addressCountry: 'IN' },
  geo: { '@type': 'GeoCoordinates', latitude: K.maps.lat, longitude: K.maps.lng }, hasMap: K.maps.url,
  areaServed: 'IN', founder: { '@type': 'Person', name: 'Neeraj Gupta', jobTitle: 'Partner' },
  taxID: K.gstin, vatID: K.gstin,
  memberOf: K.memberships.map(m => ({ '@type': 'Organization', name: `${m.name}, ${m.chapter} chapter, ${m.region}` })),
  hasCredential: K.credentials.map(n => ({ '@type': 'EducationalOccupationalCredential', name: n })),
  sameAs: ['https://www.facebook.com/sunnextgenllp', 'https://www.instagram.com/sunnextgenllp', 'https://www.linkedin.com/company/sunnextgenllp', 'https://x.com/sunnextgenllp'] });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function shell({ title, description, canonical, body, jsonld, image, type = 'website', base }) {
  return `<!DOCTYPE html><html lang="en-IN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="${type}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:site_name" content="SunNext Gen">
${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<meta name="theme-color" content="#023d1f"><link rel="icon" href="/brand/favicon-48.png" type="image/png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700;800&family=Poppins:wght@600;700;800&display=swap">
<link rel="stylesheet" href="/store.css"><link rel="stylesheet" href="/brand/theme.css">
${[ORG(base), ...(jsonld || [])].map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('')}
</head><body><header class="top band"><a class="logo" href="/"><img src="/brand/badge-128.webp" alt="" width="48" height="48"><span class="wm"><b>Sun<span>Next</span> Gen</b><small>Solar structures &amp; BOS</small></span></a><nav class="nav"><a href="/#shop">Shop</a><a href="/#kit">Kit builder</a><a href="/#partner">Partners</a><a href="/about">About</a><a href="/contact">Contact</a></nav></header>
<main class="band seo">${body}</main>
<footer class="foot band"><p><b>${esc(K.company)}</b> · ${esc(K.tagline)}<br>${esc(addr())} · GSTIN ${esc(K.gstin)} · <a href="tel:${esc(K.phone.replace(/\s/g, ''))}">${esc(K.phone)}</a> · <a href="mailto:${esc(K.email)}">${esc(K.email)}</a></p></footer></body></html>`;
}

function productPage(p, base) {
  const url = `${base}/p/${p.slug}`;
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: p.name, sku: p.sku, category: p.category,
    description: p.desc, brand: { '@type': 'Brand', name: 'SunNext Gen' }, manufacturer: { '@id': base + '/#org' } };
  const abs = i => i.base.startsWith('/') ? i : { ...i, base: '/' + i.base };
  const img = p.images?.[0] && abs(p.images[0]);
  const imgUrl = img ? `${base}${img.base}-${img.widths[img.widths.length - 1]}.webp` : null;
  if (img) ld.image = p.images.map(abs).map(i => `${base}${i.base}-${i.widths[i.widths.length - 1]}.webp`);
  if (p.price > 0) ld.offers = { '@type': 'Offer', priceCurrency: 'INR', price: C.round2(p.price * (1 + (p.gst ?? 18) / 100)),
    availability: 'https://schema.org/' + (p.stock > 0 ? 'InStock' : 'PreOrder'), url };
  return shell({
    title: `${p.name} | SunNext Gen`, description: `${p.name}. ${p.desc || ''}`.slice(0, 158), canonical: url, jsonld: [ld], image: imgUrl || base + '/brand/badge-512.png', type: 'product', base,
    body: `${img ? `<figure class="seo-photo">${C.picture(img, { eager: true, sizes: '(max-width: 700px) 100vw, 640px' })}</figure>` : ''}<p class="crumb"><a href="/#shop">Shop</a> / ${esc(p.category)}</p><h1>${esc(p.name)}</h1>
<p class="lede">${esc(p.desc)}</p><dl class="specs"><dt>SKU</dt><dd>${esc(p.sku)}</dd>${p.variants ? `<dt>Options</dt><dd>${esc(p.variants)}</dd>` : ''}
<dt>Price</dt><dd>${p.price > 0 ? `${C.inr(p.price)} + GST per ${esc(p.unit)}` : 'On request'}</dd>${p.hsn ? `<dt>HSN</dt><dd>${esc(p.hsn)}</dd>` : ''}</dl>
<p><a class="btn pri" href="/#product-${esc(p.slug)}">${p.price > 0 ? 'Buy or add to quote' : 'Ask for a price'}</a></p>`
  });
}

function cityPage([key, city, state], products, base) {
  const url = `${base}/solar-structure-manufacturer-in-${key}`;
  const kits = products.filter(p => ['Structure kits', 'Kits', 'ACDB / DCDB', 'Earthing'].includes(p.category));
  const faq = [
    [`Do you deliver solar structures to ${city}?`, `Yes. Orders ship to any PIN code in ${state}; freight is confirmed by PIN before dispatch.`],
    ['Can installers get trade prices?', 'Yes. Approved installers and EPCs see dealer prices after logging in with their access code.'],
    ['Which structure suits a flat RCC roof?', 'The hot-dip galvanised 2-panel kit, with three purlins for wind. Elevated designs are quoted on request.']
  ];
  return shell({
    title: `Solar structure manufacturer in ${city} | SunNext Gen`,
    description: `Hot-dip GI solar mounting structures, ACDB, DCDB and earthing kits for installers in ${city}, ${state}, shipped from Hisar, Haryana. Trade prices for approved partners.`,
    canonical: url, base, image: base + '/brand/badge-512.png',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }],
    body: `<h1>Solar structures and rooftop parts for installers in ${esc(city)}</h1>
<p class="lede">SunNext Gen supplies mounting structures and balance-of-system parts to solar installers and EPCs across ${esc(state)}.</p>
<h2>What installers in ${esc(city)} order</h2><ul class="plist">${kits.map(p => `<li><a href="/p/${esc(p.slug)}">${esc(p.name)}</a> ${p.price > 0 ? C.inr(p.price) + ' + GST' : '(price on request)'}</li>`).join('')}</ul>
<h2>Questions</h2>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}
<p><a class="btn pri" href="/#partner">Become a partner</a></p>`
  });
}

function aboutPage(base) {
  return shell({ base, title: 'About SunNext Gen LLP | Solar structure manufacturer in Hisar', canonical: base + '/about', image: base + '/img/neeraj-gupta-960.webp', type: 'profile',
    description: 'SunNext Gen LLP, Hisar: one roof for solar structures, ACDB, DCDB, earthing, MC4 connectors and cables. ISO 9001 and ISO 14001 certified. Founded by Neeraj Gupta.',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'AboutPage', name: 'About SunNext Gen LLP', url: base + '/about', mainEntity: { '@id': base + '/#org' } },
             { '@context': 'https://schema.org', '@type': 'Person', name: 'Neeraj Gupta', jobTitle: 'Partner', worksFor: { '@id': base + '/#org' }, image: base + '/img/neeraj-gupta-960.webp', alumniOf: 'School of Open Learning, University of Delhi' }],
    body: `<h1>One Roof. Multiple Solutions. One Reliable Partner.</h1>
<p class="lede">SunNext Gen LLP, based in Hisar, Haryana, manufactures, trades and supplies solar structures and balance-of-system parts in bulk for EPC companies, installers, contractors, dealers, distributors and project buyers.</p>
<img src="/img/neeraj-gupta-480.webp" width="240" height="240" alt="Neeraj Gupta, Partner, SunNext Gen LLP" style="border-radius:18px;border:4px solid var(--gold)">
<h2>Our story</h2><p>The idea took shape when Neeraj Gupta returned to his hometown, Hisar, and saw installers, dealers and EPC companies calling several suppliers for the materials of one project. Inspired by stores that keep many brands under one roof, and with guidance from Pankaj Ji, in the inverter and battery trade since 2013, he started SunNext Gen LLP to do the same for solar procurement.</p>
<h2>What we supply</h2><p>GI C and U channels, solar mounting structures, MC4 connectors, ACDB and DCDB boxes, earthing products, cable trays, clamps, fasteners and other solar accessories.</p>
<h2>Partner’s message</h2><blockquote class="quote">You don’t need to know everything before starting a business. You need the willingness to learn, the courage to take responsibility and the patience to build the right systems. Give value first. Build trust. Grow together.</blockquote><p>Neeraj Gupta, Partner</p>
<h2>Certifications and memberships</h2><ul><li>ISO 9001:2015 Quality Management System, certificate 305026070620Q</li><li>ISO 14001:2015 Environmental Management System, certificate 305026070621E</li><li>MSME: Udyam registered micro enterprise (manufacturing), Ministry of MSME, registration UDYAM-HR-06-0090345</li><li>Member of BNI (Business Network International), Pragati chapter, Urban Haryana</li><li>Startup India: recognised by DPIIT, Government of India, Renewable Energy industry, certificate DIPP275521, valid to 17 March 2036</li></ul>
<p><a class="btn pri" href="/#about">See the full story</a> <a class="btn" href="/contact">Contact us</a></p>` });
}

function contactPage(base) {
  return shell({ base, title: 'Contact SunNext Gen LLP | Hisar, Haryana', canonical: base + '/contact', image: base + '/brand/badge-512.png',
    description: `Call ${K.phone}, email ${K.email} or visit Shop 6G, Nigam Complex, Rishi Nagar, Hisar for solar structures, ACDB, DCDB, earthing and cables.`,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'ContactPage', name: 'Contact SunNext Gen LLP', url: base + '/contact', mainEntity: { '@id': base + '/#org' } }],
    body: `<h1>Contact SunNext Gen LLP</h1><p class="lede">Tell us what you are building. We reply with stock, prices and delivery time.</p>
<dl class="specs"><dt>Phone and WhatsApp</dt><dd><a href="tel:${esc(K.phone.replace(/\s/g, ''))}">${esc(K.phone)}</a></dd><dt>Email</dt><dd><a href="mailto:${esc(K.email)}">${esc(K.email)}</a></dd>
<dt>Address</dt><dd>${esc(addr())}</dd><dt>GSTIN</dt><dd>${esc(K.gstin)}</dd><dt>Udyam (MSME)</dt><dd>${esc(K.udyam)}</dd><dt>Social</dt><dd>${esc(K.social)} on ${ORG(base).sameAs.map(u => `<a href="${esc(u)}" rel="noopener">${esc(u.replace(/^https:\/\/(www\.)?/, '').split('.')[0].replace(/^./, c => c.toUpperCase()).replace('Linkedin', 'LinkedIn').replace('X', 'X'))}</a>`).join(', ')}</dd></dl>
<h2>Find us on Google Maps</h2><iframe class="map" src="${esc(K.maps.embed)}" title="SunNext Gen LLP on Google Maps, Nigam Complex, Hisar" width="600" height="450" style="border:0;width:100%;max-width:100%;border-radius:16px" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
<p><a class="btn" href="${esc(K.maps.url)}" rel="noopener">Open in Google Maps and get directions</a> <a class="btn pri" href="/#contact">Send an enquiry</a></p>` });
}

function sitemap(products, base) {
  const urls = ['/', '/about', '/contact', ...products.map(p => '/p/' + p.slug), ...CITIES.map(c => '/solar-structure-manufacturer-in-' + c[0])];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(base + u)}</loc></url>`).join('\n')}\n</urlset>`;
}

const robots = base => `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin.html\nSitemap: ${base}/sitemap.xml\n`;

function llms(products, base) {
  return `# SunNext Gen LLP\n\n> ${K.tagline} Solar structure manufacturer and BOS supplier in Hisar, Haryana, India, selling to installers, EPCs, dealers and homeowners. ISO 9001:2015 and ISO 14001:2015 certified.\n\nContact: ${K.phone}, ${K.email}, ${addr()}\n\n- [About](${base}/about)\n- [Contact](${base}/contact)\n\n## Products\n${products.map(p => `- [${p.name}](${base}/p/${p.slug}): ${p.price > 0 ? C.inr(p.price) + ' + GST' : 'price on request'}`).join('\n')}\n`;
}

module.exports = { CITIES, productPage, cityPage, aboutPage, contactPage, sitemap, robots, llms };
