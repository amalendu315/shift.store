# ShiftStore

A React + Vite storefront with an Express API and a persistent SQLite database. There are two distinct areas:

- `/` — public store, collection, product pages, bag, checkout, contact, and policies.
- `/admin` — authenticated store workspace: products, inventory, orders, inbox, settings, and password management.

## Run locally

Requires **Node 22.13+** (uses Node's built-in `node:sqlite`).

```sh
npm install
npm run dev
```

Open http://localhost:3000. `npm run dev` starts both the frontend and the backend.

The first launch creates `data/shiftstore.sqlite` and one administrator. There are **no seeded products, orders, reviews, or customer messages**. Initial credentials are in `data/bootstrap-admin.txt`, a local file with owner-only permissions. Sign in at `/admin` and change the password in Settings. Credentials are never included in the frontend bundle or Git.

Copy `.env.example` to `.env.local` if you want to configure the port, storage directory, admin email, or initial password before first launch. Environment admin settings only apply to an empty database. An existing administrator is never silently reset on restart.

## Working with the store

Product pages let shoppers verify an Indian PIN code and see an indicative delivery date range. Admin → Settings controls the minimum and maximum calendar days (initially 3–7). The lookup uses the free, public PostalPincode.in API through the server; successful lookups are cached for a day. A valid postal PIN does not prove that a courier serves the address. If the lookup is unavailable, the store asks the shopper to retry instead of showing an unverified estimate. The mobile product page keeps price and purchase actions visible at the bottom of the screen.

Demo product pages contain clearly labeled example ratings and reviews. Live products show ratings only from submitted customer reviews.

1. Sign in and add your contact details, delivery charges, and policies under Settings.
2. Create products with descriptions, categories, prices, stock, and images. Upload PNG/JPEG/WebP images up to 5 MB, or use HTTPS image URLs.
3. Save products as drafts or publish them to the collection. Featured products appear first.
4. Customers add published products to their bag and place COD orders. Prices are calculated on the server in integer paise. Stock is reserved atomically, and duplicate requests with the same checkout key do not create duplicate orders.
5. Manage confirmed orders through Shipped → Delivered. Delivered COD orders are recorded as paid. Cancelling an unpaid order restores inventory once.
6. Customer contact messages are saved to Inbox. The app does not send email or SMS notifications.

## Storage and authentication

- SQLite runs in WAL mode. The database, uploaded images, and initial credential file live inside `DATA_DIR` (default `./data`). Keep this directory on a persistent disk.
- Passwords use salted scrypt. Sessions use random tokens stored hashed in the database and HttpOnly/SameSite cookies. Sessions expire after 24 hours; production cookies require HTTPS.
- Every admin data and mutation endpoint requires authentication. Browser mutations enforce same-origin requests.
- Login, checkout, contact, and password changes have basic per-process rate limits. Run one Node instance with this SQLite setup.
- Orders retain product snapshots even if the product is later edited or deleted.
- To back up, stop the app and copy the entire data directory. Restore it before restarting. Do not commit it.

## Payments

Cashfree sandbox and COD are integrated. Add `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, and `CASHFREE_ENV=sandbox` to the ignored `.env.local`. Credentials remain on the server. Cashfree is selected on first configuration; thereafter Admin → Settings controls whether it is offered.

Checkout creates the order server-side, reserves inventory, and opens Cashfree’s hosted checkout for UPI/cards/net banking. `/payment-return` verifies the result through Cashfree’s order API; a redirect alone never marks an order paid. Receipts and shipping details are available through `/orders` using the full order reference and checkout email, with no customer account required.

For deployed testing, set `APP_ORIGIN` to the store origin and `CASHFREE_NOTIFY_URL=https://your-domain/api/payments/webhook/cashfree`. Configure/whitelist the checkout domain in Cashfree as required. The webhook verifies the raw-body HMAC signature, order/reference/amount/currency, and deduplicates payment events. Failed payment attempts can be retried. Checkout retries reuse the same payment session.

Cashfree sessions expire after 30 minutes. An order-status check reconciles expired sessions and restores inventory once. Pending Cashfree orders cannot be manually cancelled while their remote payment session may still accept payment. Admin cancellation now verifies the remote payment, terminates unpaid sessions or requests a full refund. Pending cancellation/refund work is reconciled every 30 seconds with a persisted idempotency key. Before selling live, complete Cashfree onboarding/domain setup, configure HTTPS webhooks, replace sandbox keys with production credentials, and test the full live lifecycle.

`backend/payments.ts` keeps the integration replaceable: adapters implement `createPayment`, `verifyWebhook`, and optionally `getPayment`. Providers can return a hosted HTTPS redirect URL or a session ID with their checkout mode. Register another adapter in `paymentProviders`, add its client SDK launcher when required, and select it in Admin Settings. See `backend/cashfree.ts` for the working reference.

## Demo preview

`/` and `/shop` read only published products from SQLite. `/admin` manages the real catalog. `/demo` is a separate illustrative storefront: its eight sample products live in `src/demo.ts`, never in SQLite. Demo carts/wishlists are separate and order submission is disabled. Search, category/price filters, sorting, product pages, cart, and checkout preview can be explored there. Replace illustrative photography with your own product images when publishing your catalog.

## Checks and production

```sh
npm test
npm run build
npm start
```

Tests run against a temporary database and do not touch your store. They cover authentication, product publication, server-side totals, duplicate requests, inventory handling, order transitions, settings, inbox, and provider webhook checks. Browser QA was performed with a separate test store, including create/publish → bag → COD checkout → admin order receipt.

For production, set `APP_ORIGIN=https://your-domain`, run behind HTTPS, and preserve `DATA_DIR`. Set `HOST=0.0.0.0` only if your hosting environment requires it. Use a persistent Node host; this SQLite server is not a static-only or ephemeral serverless deployment. If using one trusted reverse proxy, set `TRUST_PROXY=1` so rate limiting uses the forwarded client IP. Keep the Node process inaccessible to untrusted direct traffic in that configuration.

The former Next.js/demo implementation is retained under `legacy/` for reference and is not routed, imported, built, or served. The active implementation is `src/App.tsx`, `src/admin.tsx`, `server.ts`, and `backend/`.

## Guest checkout and private order tracking

Customers use Add to cart or Buy now, enter their name, checkout email, phone and delivery address, then choose online payment or COD. No signup, login or password is required. The header links to `/orders` (Track order); `/account` is a compatibility alias for the tracking page.

Each new order receives a cryptographically random 128-bit reference (`SS-` plus 32 hexadecimal characters). The confirmation and order detail screens offer a downloadable reference file. Keep the reference private: together with the checkout email, it grants access to that individual order from another browser. This verifies possession of the reference, not ownership of the email inbox. Lost references require contacting the store for manual verification; no email-only lookup reveals orders.

A hashed, HttpOnly/SameSite guest cookie grants access to orders placed or explicitly tracked on that browser for up to 30 days (Secure in production). Customers can forget browser access on the tracking page. Order reads, payment sessions, cancellation and idempotent retries enforce per-order access server-side. Tracking is rate-limited. Existing products, orders and legacy customer records remain intact; legacy authenticated APIs remain for compatibility. Older short references cannot grant guest access and require store assistance when no legacy session is available.

## Product galleries and order alerts

Products support up to ten images. In Admin → Products, upload multiple PNG/JPEG/WebP files (5 MB each) or add HTTPS image URLs. Reorder photos with the arrows; the first is the cover. Existing single-image products remain compatible. Product pages have thumbnails, previous/next controls and an enlarged view. Add to cart displays a toast; Buy now opens checkout.

The storefront header provides Track order and Cart. Checkout does not display customer sign-in or account-creation controls. Admin authentication remains unchanged.

Order email uses Nodemailer SMTP. Add `SMTP_HOST`, `SMTP_PORT` (usually 587 or 465), `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` to `.env.local`. Port 465 uses implicit TLS; other ports require STARTTLS. Restart the server, then set the recipient and enable alerts in Admin → Settings → Order email notifications. SMTP secrets are never sent to the browser. See https://nodemailer.com/smtp for provider configuration.

A durable SQLite outbox queues one notification per newly confirmed order (COD at placement; online after verified payment). The worker checks every 30 seconds, retries failures with backoff up to eight attempts, and reports sent/pending/retry counts in admin. Retry pending emails resets unsuccessful jobs. Checkout never waits for SMTP. Completed jobs are not sent again; SMTP delivery is at-least-once across a crash between remote acceptance and saving the result, with a stable Message-ID. Queued recipients are snapshots of the address configured at order confirmation. Existing orders are not emailed retroactively. No messages are sent until credentials and recipient/enabled settings are configured.

## Formatted descriptions, order details and installation

The product description editor uses Tiptap and supports headings, paragraphs, bold/italic/underline, lists, fonts, sizes, colours and tables. Pasting HTML from Office retains supported text and table formatting; slide layouts, embedded objects and pasted images are not retained. Formatting is sanitized on the server; scripts, event handlers, external embeds and arbitrary styling are removed. Existing plain descriptions keep their line breaks. Each customer order links to `/orders/:id`, with items, total, placement time, shipping details, payment state and tracking. Ownership is enforced on every read and cancellation endpoint.

Customers can immediately cancel an unshipped, unpaid COD order; inventory is restored only once. Online or paid orders create a cancellation request and block shipping until it is resolved. Admin can decline with a note or use automatic gateway cancellation with a full-refund confirmation. A manual fallback can record completion **after** refunding a paid order or terminating its unpaid session in the gateway dashboard; manual changes are blocked during automatic processing. Recording completion does not call a refund API. The admin must acknowledge gateway handling and supply a reference/note. Shipped/delivered orders require support assistance. Existing pre-account orders remain admin-only.

The production build includes a web manifest, 192/512 icons, an install action in the footer, and a service worker with a generic offline page. Run `npm run build` and `npm start` behind HTTPS (localhost is allowed for local testing). Supporting browsers offer installation; Safari uses Share → Add to Home Screen. The in-app browser may not support installation. The worker caches only the offline page and icons; orders, customer details, API responses and payment pages are never cached. Shopping, orders and payments still need a connection.

## Search and launch setup

Admin → Settings contains the public business name, support contacts, business address, delivery/return/privacy text, public HTTPS origin, homepage search title/description and an indexing switch. Each product has optional SEO title/description. Public pages render useful initial HTML, canonical metadata and applicable Product/Breadcrumb/Organization structured data. `/sitemap.xml` excludes drafts, private pages and sample products. Indexing stays disabled until a public origin and the indexing switch are configured. No ratings, business facts or delivery promises are fabricated.

The local sample at `/products/sample-ceramic-vase-guide` demonstrates headings, lists and a specifications table. It is marked sample-only, blocked from checkout and excluded from indexing. Existing products and orders are preserved. To create a real listing: open Admin → Products → Add product, add accurate details/photos, paste the description, set price and stock, review SEO, and publish after previewing.

## Security scope and operations

Tests cover customer ownership, authenticated admin access, price/stock tampering, webhook verification, idempotency, cancellation/refund retries, upload restrictions, HTML sanitization and cross-site writes. Cookies are HttpOnly/SameSite with Secure enabled in production, session tokens are hashed, private API responses use no-store, and passwords use scrypt. The local development file server denies environment files and the private data directory. Rate-limit maps are bounded. Admin code and the rich-text editor load separately from the storefront.

Deploy the production build behind HTTPS with APP_ORIGIN set to its exact origin and configure TRUST_PROXY only for your trusted reverse proxy. This is a scoped application review, not a penetration-test certification. Live hosted payment/refund settlement and real SMTP delivery require separately configured services and end-to-end acceptance testing. Customer email verification and password recovery are not implemented.

## Dedicated policy and customer-care pages

`/return-policy`, `/shipping-policy`, `/privacy-policy`, `/terms-and-conditions`, `/cancellation-policy` and `/faq` share a customer-care layout, linked from `/policies` and the footer. About/contact pages remain available. Content is rendered in initial HTML as well as React, with individual titles/descriptions, canonical URLs and breadcrumb structured data. Published public routes enter the sitemap when domain/indexing are configured. Settings accepts plain text with `## Heading` and blank-line-separated paragraphs; HTML is escaped. Existing customised shipping/return text is preserved. The original first-collection placeholders use the new starter copy until edited.

Review the policy drafts in Admin → Settings and supply real return windows/eligibility, shipping timeframes/coverage, refund timelines/costs, retention details and grievance contacts before launch. The application cannot determine these business decisions or certify legal compliance. The drafts describe implemented flows without inventing commercial promises.

Admin, account, order, payment-return and demo responses send `X-Robots-Tag: noindex, nofollow, noarchive`; their HTML also contains noindex, and they have no sitemap entry or canonical. On an index-enabled public site, robots.txt allows fetching those public shells so crawlers can read noindex; authenticated APIs remain protected and disallowed. A robots.txt Disallow alone does not guarantee removal from search. Local/staging indexing remains disabled until explicitly enabled with a public domain. If URLs were previously indexed, use Search Console URL Inspection/removal tools; changes do not cause immediate removal or guarantee rankings.

## Performance audits and PWA deployment

The app registers its service worker on secure origins (including localhost), captures the install event before React loads, and explains registration failures in the install dialog. The worker provides a generic offline page and a bounded cache of public build assets/icons. It never stores API responses, authenticated page HTML, uploaded product media or payment data. Existing workers update when their old tabs are closed; there is no forced reload during checkout.

For a real installable deployment:
1. Point your domain to the server and configure a browser-trusted TLS certificate. A remote HTTP IP or untrusted certificate cannot provide the required secure context; changing manifest settings cannot bypass this.
2. Run `npm run build`, then `npm start` behind your HTTPS reverse proxy. Set `APP_ORIGIN` to the exact HTTPS origin and `TRUST_PROXY=1` only for your trusted single proxy. Do not expose the Vite development server as production.
3. Set the public domain and enable search indexing in Admin → Settings when ready to launch. Admin/account/order pages remain noindex. Staging deliberately stays noindex even if this lowers its Lighthouse SEO score.
4. Check DevTools → Application for the manifest and active worker. Reload once, use Install app in a supporting Chrome/Edge browser (Safari: Add to Home Screen), then test offline navigation. Shopping and payment still require a connection.

Built-in photos have 480/960 WebP variants (`npm run images:optimize`). The hero is preloaded and high priority; other images are lazy-loaded. Fonts are served locally, HTTP text responses are compressed, hashed build assets use immutable caching, and the heavy admin/editor bundle is separate. Uploaded photos should also be sized appropriately before upload; remote or large merchant images can change performance.

To reproduce audits without changing real data: build, run `npm run audit:serve` in one terminal, then run `npm run audit:mobile` and `npm run audit:desktop` sequentially. These use an isolated production database on port 3003, six fixture products and enabled indexing only in that disposable database. Reports go to `artifacts/`. Compare like-for-like runs; network, hardware, real catalogue and server configuration affect scores. Never disable security or private-page noindex rules to improve a score.


## Customer confirmation emails

New confirmed orders now queue a separate customer receipt automatically: COD at placement, online only after the gateway verifies payment. Each includes the full reference, purchased items/quantities, total, delivery information and a Track order link. Customers enter their reference and checkout email there; private references are deliberately excluded from URLs. Admin alerts remain optional and independent. Existing orders are not backfilled.

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` and restart the server. Set `APP_ORIGIN` to the publicly reachable store URL before going live so email links work on customers’ devices. Customer receipts use the same durable retry queue behavior as admin alerts; Admin → Settings shows combined delivery counts and retries both queues. Until SMTP is configured, receipts remain queued. The receipt never claims an unverified online payment was successful.

For an explicit unpaid sandbox checkout diagnostic (temporary database and dummy customer only), run `npx tsx scripts/check-sandbox-checkout.ts` with sandbox credentials configured. This contacts Cashfree but never submits a payment. Payment setup failures log only order ID, provider status/code and network error code; secret headers and customer data are not logged.
