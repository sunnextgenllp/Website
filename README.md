# SunNext Gen store

An online store for SunNext Gen's structures and rooftop parts. It has three parts:

- **Storefront:** where installers and homeowners shop.
- **Back office:** where the owner runs orders, leads, partners and prices.
- **API:** the server behind both.

The catalog is the 22 products in the SunNext CRM, with the prices set on 12 Dec 2026, plus 80 earthing, lightning protection, cable and structure products added from the supplier range (rates on request).

It needs Node 22.5 or later and uses Node's built-in web server and SQLite database. Two optional packages add extras: **sharp** turns uploaded photos into fast WebP sizes, and **nodemailer** sends email. Without them the store still runs, but photo upload and email are off.

```bash
npm install                                   # sharp + nodemailer (optional)
npm run set-admin -- you@example.com          # create the back-office login (asks for the password)
npm start                                     # http://localhost:8080   back office: /admin.html
npm test                                      # 13 end-to-end tests
```

## How it fits together

```
 Browser                                   Server (Node 22)
 ─────────────────────────                 ─────────────────────────────────────
 public/index.html  storefront  ─┐         server/server.js   HTTP, static files, limits
 public/admin.html  back office ─┤ fetch   ├─ shared/core.js  every API endpoint, once
 public/api.js      API client  ─┴──────▶  ├─ server/db.js    SQLite tables + repository
 shared/commerce.js prices, GST,           └─ server/seo.js   product + city pages,
                    COD, kit, CSV                              sitemap, robots, llms.txt
                                           ├─ server/mail.js  Gmail/SMTP alerts + reset links
 public/brand/      logo + theme.css                           data/catalog.json  seed catalog (from the CRM)
```

The key design choice is that **business rules live in one place**:

- `shared/commerce.js` holds prices, GST, partial COD, points, the kit list and the CRM CSV format.
- `shared/core.js` holds every endpoint.

Both files run on the server and in the browser, so a price can never differ between the cart and the saved order.

If no server answers, as on a static preview, `api.js` runs the same `core.js` in the browser over localStorage. Every screen still works, and a notice says the data stays in that browser.

## Frontend, section by section

| Section (URL) | What the shopper does | UX decisions |
| --- | --- | --- |
| Home `#home` | Sees what is sold, sets a system size, starts a kit | The drawn rooftop scene shows the product in use. The size slider sits in the hero because "what do I need for my roof?" is the first question. |
| Shop `#shop` | Searches, filters by category, sorts by price | Every card shows its price before GST and the GST-inclusive price. Unpriced items say "Price on request" and go to a quote, never a dead end. |
| Product `#product-<slug>` | Reads specs, sets quantity, adds to cart or quote | Structure kits suggest the parts needed on the same roof. Retail shoppers get a "log in for trade prices" prompt. |
| Kit builder `#kit` | Enters kW, phase, panel size and structure type, and gets a priced parts list | The list recalculates on every change. Parts without a price are named and go into a quote request automatically. |
| Savings `#savings` | Enters their bill and tariff, and gets a size and saving | The assumption (about 4 units per kW a day) is printed next to the result. Subsidy figures are not invented: the page links to the official portal. |
| Partners `#partner` | Installers apply, or log in with phone + access code | After login, a badge shows "dealer prices" and every price on the site switches tier. |
| PM Surya Ghar `#surya-ghar` | Opens 1, 2 or 3 kW kits, or asks for a call back | The bill band and PIN code on the form let sales size the job before the first call. |
| Cart `#cart` | Edits quantities, sends a quote for unpriced parts, checks out | The GST split (CGST+SGST or IGST) appears as soon as a state is chosen. Partial COD explains itself when it is not allowed. Form inputs are remembered. |
| Order placed `#done` | Sees the order number, the amount to pay now and the next step | The page says exactly what happens next. It never claims a payment was taken. |
| Track `#track` | Enters order number + phone, and sees a status timeline | The phone is required, so an order number alone does not reveal anyone's order. |

Accessibility and phones:
- Tap targets are 44 px and inputs use 16 px text, so iPhones do not zoom in.
- Focus outlines are visible.
- Tables become labelled stacks under 600 px, and the layout has no sideways scroll at 390 px.
- Light and dark themes are both supported.

## Back office, section by section (`/admin.html`)

| Tab | What the owner does |
| --- | --- |
| Log in | Email and password. Five wrong tries lock that email for 15 minutes. "Forgot password?" emails a link that works once, for one hour. |
| Overview | Sees counts (orders, value, awaiting payment, to ship, new leads, partner applications) and a warning listing products with no price. Downloads all orders as CSV for the CRM. |
| Orders | Sets payment status (marking it Paid moves the order to Confirmed), order status and tracking number. |
| Leads and quotes | Works call-backs, Surya Ghar enquiries and cart quote requests (New, Contacted, Quoted, Won, Lost). |
| Partners | Approves applicants as dealer or distributor. This creates the access code the partner logs in with. |
| Products and prices | Edits retail, dealer and distributor prices and stock inline. Each change saves on its own. |
| Product photos | Uploads photos (JPG, PNG or WebP, up to 8 MB) and edits each photo's description (alt text). |
| Account | Shows who is logged in, changes the password (which logs out other devices), and logs out. |

## Backend, section by section

### API (`shared/core.js`)

| Method and path | Who | Purpose |
| --- | --- | --- |
| `GET /api/products` | anyone | Catalog priced for the caller's tier. Dealer and distributor prices are removed for everyone else. |
| `GET /api/products/:slug` | anyone | One product |
| `POST /api/kit` | anyone | Parts list for `{kw, phase, panelW, structure}` |
| `POST /api/savings` | anyone | Size and saving estimate |
| `POST /api/cart/price` | anyone | Totals: GST split, points, partial COD |
| `POST /api/orders` | anyone | Places an order. Prices are recalculated on the server, and unpriced items are refused. |
| `GET /api/orders/track?no=&phone=` | anyone with both | Status and history, with the customer's contact details removed |
| `POST /api/leads` | anyone | Call-back, Surya Ghar enquiry or quote request |
| `POST /api/dealers/apply` | anyone | Partner application |
| `POST /api/auth/login` | approved partner | Returns a signed token (HMAC-SHA256, 30 days) |
| `POST /api/admin/login`, `/logout`, `GET /api/admin/me` | – / session | Email + password login. The session id is set as an HttpOnly cookie and never reaches page scripts. |
| `POST /api/admin/forgot`, `/reset`, `/password` | – / – / session | Reset link by email (same answer whether or not the email exists); change password |
| `POST /api/admin/products/:id/image`, `DELETE …/image?n=0` | session | Raw image body; the server makes 480, 960 and 1600 px WebP copies (`server/server.js`) |
| `GET /api/admin/summary`, `/orders`, `/leads`, `/dealers`, `/products` | session | Back-office lists |
| `PATCH /api/admin/orders/:no` | session | Status, payment, AWB. Stock is taken out once on Shipped and returned on Returned or Cancelled. Points are credited once on Delivered. |
| `POST /api/admin/dealers/:id/approve` | session | Sets the tier and issues an access code |
| `PATCH /api/admin/products/:id` | session | Prices and stock, validated |
| `GET /api/admin/export/orders.csv` | session | One row per order line, in the CRM importer's column names |

### Data (`server/db.js`)

| Table | Holds |
| --- | --- |
| products | catalog, three price tiers, stock |
| customers | one row per phone number, with points |
| orders + order_items | each order as a JSON record, plus its lines in their own table for reporting |
| leads | call-backs, enquiries, quote requests |
| dealers | applications, tier, access code |
| counters | order numbers W-1001, W-1002 … |
| admins | back-office logins: email + scrypt password hash (never the password) |
| sessions | logged-in sessions, stored as a SHA-256 of the cookie value, 8 hours |
| resets | one-hour password reset tokens, stored hashed |

On first start, the database fills itself from `data/catalog.json`.

### Rules (`shared/commerce.js`)

| Rule | Value | Where it came from |
| --- | --- | --- |
| Price tiers | retail, dealer, distributor | CRM prices |
| GST | CGST+SGST when the buyer's state matches `sellerState`, otherwise IGST | GST law |
| Partial COD | 5% or ₹45 now (whichever is higher), the rest on delivery; only up to ₹25,000 and never for structure kits | Aastha Mart's policy in the research doc |
| Points | 1% back on delivered orders; can pay up to 5% of a later order | Same |
| Kit list | 2 panels per structure kit; DCDB 1-in-1-out up to 3.5 kW; ACDB 1-phase up to 6 kW; 3 earthing pits + 1 arrester | Starting list only: the installer confirms it on site |

### SEO (`server/seo.js`)

- **Product pages:** `/p/<slug>` is server-rendered, with Product schema. Its price includes GST and it is shown only when the product has a price.
- **City pages:** `/solar-structure-manufacturer-in-<city>` covers 10 cities, with an FAQ in structured data.
- **Discovery files:** `sitemap.xml`, `robots.txt` (which blocks `/api/`) and `llms.txt`.

### Photos and speed

- **Photos:** each upload becomes WebP files at 480, 960 and 1600 px wide, named with a content hash in `public/media/`. Pages use `srcset` and `sizes` so a phone downloads the small one. Every image has a width and height (no layout jump), `loading="lazy"` except the main photo, and alt text.
- **SEO:** the first photo goes into the product's schema (`image`) and `og:image`, so Google Images and WhatsApp or Facebook link previews show it.
- **Fallback:** products without a photo show the drawn category picture.
- **Speed:** text files are gzipped and carry ETags (repeat visits get 304). Photos are cached for a year.
- **Shot list for the photographer:** each product on plain white or light grey, 3:2 landscape, at least 1600 px wide; plus one photo of the kit installed on a real roof; label close-ups of ACDB and DCDB showing the rating.

### Email (`server/mail.js`)

Set these environment variables on the server:

| Variable | Value |
| --- | --- |
| `SMTP_USER` | the Gmail address that sends (e.g. the owner's) |
| `SMTP_PASS` | a Gmail **App Password**: Google Account → Security → 2-Step Verification → App passwords. Never the normal Gmail password. |
| `ALERT_TO` | where alerts go (default: `ADMIN_EMAIL`, else the first back-office login) |
| `SMTP_HOST`, `SMTP_PORT` | only for a provider other than Gmail (defaults `smtp.gmail.com`, `465`) |

The owner gets an email for each new order, enquiry or quote request, and partner application. Reset links go to the login email. Without SMTP settings, the server prints these emails to its log instead.

### Brand (`public/brand/`, `public/img/`)

The brand comes from the SunNext Gen LLP logo and visiting card: forest green `#023d1f`, brand green `#0b6b3a`, gold `#f2c230`, sun orange `#f27a12` and navy `#1e3550`, with Poppins headings and Archivo text. All of these live in `public/brand/theme.css`.

- `badge-128/256/512.webp` and `badge-512.png` are the round logo, cut from the card artwork. Replace them with the original vector logo file when you have it.
- `favicon-48.png` and `apple-touch-icon.png` are the browser and phone icons.
- `public/img/` holds the partner's portrait, the ISO 9001 and ISO 14001 certificates and the Startup India (DPIIT) certificate, used on the About page.

Company details (phone, email, address, GST state, social handle, credentials) are in `CONFIG` in `shared/commerce.js`.

### Website pages (solar adventure design)

| Page | What it does |
| --- | --- |
| Home `#home` | A sunrise slider sizes the rooftop: the sun climbs, panels appear, and panels, units and savings update live. Then come the credentials strip, a five-level "sunbeam's journey" (structure, DCDB, cables, ACDB, earthing, each linking to its parts), a product slider, three customer paths (homeowner, installer, bulk buyer), the partner's message, an FAQ and a quote band. |
| About `#about` and `/about` | Company story, partner's message, next steps, ISO certificates. `/about` is server-rendered for Google. |
| Contact `#contact` and `/contact` | Call, WhatsApp, email and map cards, plus an enquiry form that lands in Leads and emails the owner. |

Motion (hover lifts, button shine, rotating sun rays, sections fading in) switches off for visitors who choose reduced motion. Every page carries Organization and LocalBusiness data (address, phone, founder, ISO credentials) for Google.

### Security

- **Back-office login:**
  - passwords are hashed with scrypt; the plaintext is never stored
  - the session cookie is HttpOnly, SameSite=Strict, and Secure on HTTPS
  - back-office changes from another site are refused (Origin check)
  - five wrong passwords lock the email for 15 minutes
- **Partner logins:** dealer tokens are signed, and a forged token falls back to retail prices.
- **Pricing:** prices and totals are always recalculated on the server.
- **Limits:**
  - request bodies are capped at 100 KB
  - each IP address can send 60 changes every 10 minutes
  - static files can't be read outside their folders
- **Page safety:**
  - security headers are set on every response
  - every value that reaches the page is escaped

## Connecting to the CRM

Back office → Overview → **Download orders CSV**. Then, in the CRM, go to Orders → **Import store orders (CSV)**.

The column names match what the importer recognises, and the CRM matches customers by phone and products by SKU. This is phase 1 of the order sync plan; a live webhook would be phase 2.

## Before going live

1. Company details in `shared/commerce.js` → `CONFIG` are filled in: GSTIN 06AFXFS0395C1ZN, Udyam UDYAM-HR-06-0090345, state Haryana, phone, WhatsApp, email and address. Check them once more before launch.
2. Price the 6 products still "on request": both earthing kits, the ESE arrester, the pipe-in-pipe rod, the ACDB with NVR, and the rooftop BOS kit. The kit builder includes earthing kits and the arrester, so until they have prices every kit sends part of its list to a quote.
3. Connect a payment gateway such as Razorpay or Cashfree. Today an order is saved as "Awaiting payment" and the owner marks it Paid.
4. Run behind HTTPS with `SECRET`, `BASE_URL` and `DB_FILE` set, plus the email variables. Create the login with `npm run set-admin -- <email>` on the server. Back up the SQLite file and `public/media/` daily.
5. Send WhatsApp order updates through the WhatsApp Business API. This is not built in yet.
6. Upload real product photos in Back office → Product photos (shot list above).
7. Swap the logo cut from the card for the original vector logo file, and check the Facebook, Instagram and X links in the footer.
