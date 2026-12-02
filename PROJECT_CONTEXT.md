# ShiftStore — copy-ready project context

Copy the text between the delimiters into Gemini when you want help with this
repository. This guide describes the active implementation; check the current
source before making changes because this document can become outdated.

---

## Project overview

ShiftStore (`shift.store`) is a small, single-store e-commerce application for
an India-facing storefront. It combines a customer shopping experience with a
private store administration workspace. Prices are INR and stored as integer
paise. The live catalog, inventory, orders, messages, settings, and sessions
are persisted in SQLite.

The storefront’s visual direction is considered, editorial home/lifestyle
shopping: product discovery, category campaigns, product photography, clear
delivery/payment information, and customer-care pages. Actual products and
categories are configured by the store administrator; built-in campaign copy
and demo examples are not authoritative business claims or live inventory.

### Active vs. retired code

- The running app is the React + Vite frontend in `src/`, served by the
  Express server in `server.ts`, with SQLite and integrations in `backend/`.
- `legacy/` contains the retired Next.js-style prototype and is not part of the
  active build or runtime. Do not implement new functionality there unless
  explicitly asked to work on the legacy reference.
- `/demo` is an illustrative, read-only shopping preview using static sample
  products in `src/demo.ts`. It has its own cart and wishlist storage and
  cannot place orders. It is not the live catalog.
- The database is not pre-seeded with products, orders, reviews, or messages.
  The local `data/` directory may contain private live state; do not inspect,
  copy, or expose it unless specifically necessary and authorized.

## Technology and runtime

- Node.js 22.13+; TypeScript 7; React 19; Vite 8; Express 4.
- Native `node:sqlite` (`DatabaseSync`) with WAL mode and foreign keys enabled.
- Frontend styling uses CSS, Tailwind’s Vite plugin, Lucide icons, Motion, and
  locally served fonts. Product rich text uses Tiptap and server-side
  `sanitize-html`.
- Cashfree is the current online-payment adapter. Nodemailer sends SMTP email.
- No ORM or external database is used by the active app.

Useful commands:

```sh
npm install
npm run dev       # frontend + API; http://localhost:3000
npm test          # Node test runner with temporary test databases
npm run check     # TypeScript check
npm run build     # TypeScript project build + Vite production build
npm start         # production server; serves dist/
```

`npm run preview` builds and starts the app. Image optimization and isolated
Lighthouse audit commands are also available in `package.json`. Run the
narrowest relevant check for a change.

## Architecture and key files

- `src/main.tsx`: React entry, fonts, global CSS, PWA registration.
- `src/App.tsx`: lightweight History API routing; loads admin lazily and
  otherwise renders the storefront.
- `src/storefront.tsx`: live storefront, demo preview, navigation, product
  browsing, cart/wishlist, customer-care/contact, checkout, and order tracking.
- `src/admin.tsx`: admin login and workspace: overview, products, orders,
  inbox, settings, and password changes.
- `src/checkout.tsx`: checkout form and Cashfree browser SDK launcher.
- `src/description-editor.tsx`: product rich-text editor.
- `src/lib.ts`: frontend types, INR formatting, JSON API helper, and
  same-origin client navigation.
- `src/seo.tsx`, `backend/seo.ts`, `shared/information-pages.ts`: browser and
  server-rendered metadata, public page content, sitemap, and robots rules.
- `src/pwa.ts`, `src/install-app.tsx`, `public/sw.js`,
  `public/manifest.webmanifest`: install and generic offline support.
- `server.ts`: Express middleware, API routes, payment setup, security
  headers, development Vite middleware, production static serving, and startup.
- `backend/db.ts`: database initialization, incremental schema additions,
  initial settings/admin creation, password hashing.
- `backend/payments.ts`, `backend/cashfree.ts`: gateway-neutral payment
  contract and Cashfree implementation.
- `backend/guests.ts`: guest order access and tracking.
- `backend/cancellations.ts`: gateway-aware order cancellation/refund work and
  reconciliation.
- `backend/mailer.ts`: durable admin/customer email queues and SMTP worker.
- `backend/customers.ts`: legacy customer-account API kept for compatibility;
  the current storefront checkout and tracking flow is guest-based.
- `backend/descriptions.ts`: product rich-text sanitizing and plain-text
  extraction.
- `tests/`: API/store behavior, Cashfree, descriptions, and PWA checks.
- `artifacts/`: screenshots and performance audit outputs, not runtime data.

Routing is implemented in the app rather than with React Router. Navigation
uses `history.pushState` and a `popstate` listener. The Express server injects
route-specific SEO and useful public HTML into the HTML shell before serving
the React app.

## Customer-facing storefront

### Public routes

- `/`: home page with hero campaigns, category discovery, featured and
  budget-friendly products, service assurances, and footer.
- `/shop`: searchable catalog with category, price, and availability filters;
  sorting by featured, price, or discount.
- `/products/:slug`: product details, image gallery, description, stock/price,
  add-to-cart and Buy now actions.
- `/orders`, `/account`: guest order tracking; `/account` is a compatibility
  alias.
- `/orders/:id`: order details, item/total/payment/delivery information,
  fulfillment progress, tracking reference, and eligible cancellation action.
- `/payment-return?order_id=...`: verifies/reconciles the order from the
  server and shows its current status; a redirect by itself does not prove
  payment.
- `/contact`: contact form stored in the admin inbox.
- `/about`: store-provided information and business contact details.
- `/policies`: customer-care hub.
- `/return-policy`, `/shipping-policy`, `/privacy-policy`,
  `/terms-and-conditions`, `/cancellation-policy`, `/faq`: individual policy
  and help pages.
- `/demo` and corresponding demo routes: sample-only preview, no real order
  submission.

The shared navigation/footer also exposes search, cart, track-order, contact,
install-app, and wishlist actions. The cart, wishlist, and delivery PIN are
browser-local; demo cart/wishlist use distinct localStorage keys. Store
settings and products are fetched from `/api/store`; only published products
are returned to customers.

### Checkout, payment, and orders

- No customer account is required. Checkout collects name, email, Indian
  mobile number, street address, city, state, and PIN code.
- The browser sends product IDs and quantities, never authoritative prices.
  The server validates published/available products, re-calculates totals and
  shipping, reserves stock inside a SQLite transaction, and stores item
  snapshots so later catalog edits/deletions do not rewrite old orders.
- Amounts sent/stored internally are integer paise. Shipping is zero when a
  configured non-zero free-shipping threshold is reached; otherwise the
  configured shipping fee is added.
- Checkout uses an idempotency key. Retrying the same request must not create
  another order or reserve inventory twice.
- Cash on delivery is configurable. Cashfree is the online gateway, with
  sandbox and production modes. Its hosted/client checkout uses a server-made
  payment session; secrets stay on the server. Payment return and webhook
  events are validated against order reference, amount, INR currency, and
  provider verification. Webhook event IDs are deduplicated.
- An order reference is `SS-` plus 32 uppercase hexadecimal characters.
  Guest tracking requires the full reference and checkout email. A matching
  order grants this browser a 30-day HttpOnly guest cookie scoped to that
  order. The reference/email pair is not email-inbox verification; keep the
  reference private. The tracking page can forget browser access.
- Order states used by the app: `NEW`, `CONFIRMED`, `SHIPPED`, `DELIVERED`,
  `CANCELLED`. Typical transitions are NEW → CONFIRMED → SHIPPED → DELIVERED;
  cancellation is available only before shipping. Unverified online payments
  cannot be confirmed by an admin.
- COD orders are confirmed on placement; delivered COD orders are marked paid.
  An unpaid COD order can be cancelled by the customer before shipment, with
  inventory restored once. Online/paid cancellation is a request for admin
  review. The admin may reject it, use the gateway to terminate/refund, or
  manually record completion only after performing the required gateway work.
  Refund/termination jobs are reconciled periodically. Shipped/delivered
  orders require support assistance.
- Product galleries support up to 10 PNG/JPEG/WebP uploads (5 MB each) or
  HTTPS image URLs. First image is the cover. Sample products are not
  purchasable and are excluded from indexing/sitemap.

## Admin workspace

The workspace is under `/admin`, `/admin/products`, `/admin/orders`,
`/admin/messages`, and `/admin/settings`. Authentication is server-side; all
admin API data/mutation endpoints require an authenticated session.

- **Overview:** paid revenue, order counts/fulfillment backlog, published and
  draft catalog counts, low stock, recent orders, and launch checklist.
- **Products:** create/edit/delete; name and URL slug; category; plain or
  formatted description; selling and compare-at price; inventory; up to ten
  images with reorder/remove; SEO title/description; sample-only marker;
  draft/published state; featured state. Product descriptions accept
  supported rich formatting and are sanitized server-side.
- **Orders:** search by order number/customer/phone, filter by state, inspect
  customer and delivery snapshot, item snapshot, amount, payment/refund and
  cancellation state, enter tracking reference, and perform allowed status
  transitions. Cancellation review has separate reject, automatic cancel, and
  guarded manual-completion paths.
- **Inbox:** view customer-submitted name/email/message and contact them by
  email. There is no built-in reply or outbound support messaging tool.
- **Settings:** store name/tagline/introduction, support contacts, business
  address/about details, delivery estimate and grievance contact; shipping
  fee/free-shipping threshold; COD and installed online payment provider;
  shipping/return and other policy/FAQ content; canonical public HTTPS origin,
  home/product SEO and search indexing; admin order email recipient/enable
  switch; SMTP queue counts/retry; admin password change.
- Password changes require the current password and at least 12 characters;
  other admin sessions are invalidated.

Policy settings are plain text. Use `## Heading` and blank lines for
sections. Starter policy text is a draft and does not establish real
commercial terms, legal compliance, delivery coverage, return windows, or
refund timing. Replace it with accurate business-specific information before
launch.

## API overview

All JSON application APIs are rooted at `/api`.

### Public and guest routes

- `GET /api/store`: public store settings (with private settings omitted),
  published products, currently enabled payment methods.
- `GET /api/seo?path=...`: route metadata for client SEO.
- `POST /api/orders`: guest checkout; requires `Idempotency-Key`.
- `GET /api/guest/orders`: orders available to this guest browser.
- `POST /api/guest/forget`: remove this browser’s guest order access.
- `POST /api/orders/track`: exchange matching order reference + checkout email
  for browser access.
- `GET /api/orders/:id/status`: authorized order details and online payment
  reconciliation.
- `POST /api/orders/:id/cancel`: cancel eligible COD order or request online
  cancellation.
- `POST /api/contact`: validate and persist a customer message.
- `POST /api/payments/webhook/:provider`: raw-body provider webhook endpoint.
- Legacy account endpoints remain in `backend/customers.ts`:
  `/api/customer/me`, `/register`, `/login`, `/logout`, `/orders`. Do not
  mistake these for the current guest checkout UX.
- `GET /sitemap.xml`, `GET /robots.txt`.

### Admin routes

- `POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/me`.
- `GET /api/admin/data`: products, all orders, settings, mail status, installed
  providers, and inbox messages.
- `POST /api/admin/uploads`: authenticated image upload.
- `POST /api/admin/products`, `PATCH /api/admin/products/:id`,
  `DELETE /api/admin/products/:id`.
- `PATCH /api/admin/settings`, `POST /api/admin/password`,
  `POST /api/admin/mail/retry`.
- `PATCH /api/admin/orders/:id` for order updates;
  `POST /api/admin/orders/:id/cancellation` for cancellation review.

The backend validates request values and applies rate limits to sensitive
flows. Browser write requests are protected against cross-site writes; payment
webhooks use their own signature verification. Preserve these server-side
checks when changing frontend behavior.

## Persistence and data concepts

Database schema is initialized/migrated in `backend/db.ts`. Main tables:

- `admins`, `sessions`: admin credentials and hashed-token session records.
- `customers`, `customer_sessions`: legacy customer-account compatibility.
- `products`: slug, text/rich descriptions, category, price/compare price,
  stock, cover/images, publish/feature/sample flags, SEO, creation time.
- `orders`: opaque ID and high-entropy public reference; customer and delivery
  snapshot; serialized item snapshot; total; payment method/status; fulfillment
  status and tracking; unique idempotency key; provider reference/session;
  cancellation/refund metadata; optional legacy customer ID.
- `settings`: singleton JSON settings document.
- `payment_events`: provider event deduplication.
- `guest_order_access`: hashed guest-browser token scoped to one order and
  expiration.
- `messages`: contact form submissions.
- `order_emails`, `customer_order_emails`: durable separate outboxes for
  admin alerts and customer receipts.

The DB, uploads, and initial admin bootstrap credential file live under
`DATA_DIR` (default `./data`). Keep that directory persistent and private.
Backups should copy the full data directory after a clean stop. Never commit,
paste into Gemini, or otherwise share `.env.local`, `data/`, SQLite files,
`data/bootstrap-admin.txt`, credentials, customer records, or payment secrets.

## Email, SEO, security, and PWA

- SMTP config is server-only: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASS`, `SMTP_FROM` (optional `SMTP_SECURE`). Admin chooses the recipient
  and whether admin alerts are enabled. Customer receipts are queued for
  confirmed COD and verified online orders independently. Email sending is
  asynchronous and retried with bounded backoff; checkout does not wait for
  SMTP. Existing orders are not backfilled.
- Cashfree config is server-only: `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`,
  `CASHFREE_ENV`, optional `CASHFREE_NOTIFY_URL`. Use sandbox for testing.
  Set `APP_ORIGIN` to the exact public HTTPS origin for deployed payment return
  and email links.
- Search indexing requires both a valid HTTPS `siteUrl` and the admin indexing
  switch. Private/admin/order/payment-return/demo/sample URLs stay noindex.
  Sitemap contains public pages and published non-sample product pages only.
  SEO includes canonical/meta/initial HTML and applicable Product,
  Breadcrumb, and Organization structured data.
- Passwords use salted scrypt. Admin/guest tokens are random and stored
  hashed; cookies are HttpOnly/SameSite and Secure in production. Private
  APIs use no-store where appropriate. Security headers, same-origin write
  checks, upload validation, sanitized product HTML, rate limits, and payment
  provider verification are intentional design constraints.
- PWA includes manifest/icons/install affordance and a service worker with a
  generic offline page and bounded public asset/icon cache. It does not cache
  API responses, authenticated pages, order/customer data, product uploads,
  or payment pages. Shopping, order access, and payments need a connection.
- Deploy as a persistent Node process behind HTTPS, not as static-only or
  ephemeral serverless hosting. SQLite setup expects one Node instance. Set
  `TRUST_PROXY=1` only behind one trusted reverse proxy; set `HOST=0.0.0.0`
  only if the hosting environment requires it.

## Tests and known product limits

Tests use temporary databases and should not touch the live store. Existing
coverage includes authentication, catalog publication, server-side totals,
idempotency, inventory reservation/restoration, order transitions, settings,
inbox, payment/webhook/refund verification, guest access, HTML sanitization,
and PWA behavior. Cashfree live settlement and real SMTP delivery need
separately configured end-to-end acceptance testing.

Current product limitations include no customer email verification or
password recovery; guest reference + email proves possession of those values,
not email ownership. No SMS notification, built-in review/rating system,
carrier integration, or automated shipping-label flow is provided. Contact
messages are stored for the admin; there is no support ticket/reply system.
Policy content, taxes, shipping promises, and legal requirements are not
automatically determined by the app.

## Guidance for helping with this repository

Act as a careful engineering partner for ShiftStore. Before editing, inspect
the current relevant source and `git status`; the worktree may contain user
changes. Treat the active `src/`, `server.ts`, and `backend/` as authoritative,
not `legacy/`, screenshots, generated `dist/`, or this context file.

Make focused changes, preserve existing UX and server-side validation, and
update directly related documentation. Never expose or request secrets or
customer data. For payment, inventory, order ownership, cancellation/refund,
or authentication changes, trace the complete server flow and add focused
tests. Validate with the smallest relevant test/check, then build when
appropriate. Ask before making business-policy decisions or changing
customer-visible commercial promises.

---
