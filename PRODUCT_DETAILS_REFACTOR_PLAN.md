# Product Details and Admin Product Editor — Refactor Plan

## Goal

Refactor the live storefront product details page into a polished,
marketplace-style product experience, then make product creation, editing, and
administrative product details use the same presentation architecture. Admins
should see an accurate, live storefront preview while entering or editing
product information.

## Updated interaction direction

The admin add and edit pages use the product details layout itself as the
form. Gallery management sits in the gallery area; name, category, price,
stock, and description are edited in their corresponding product sections.
There is no separate preview column or mobile Edit/Preview switch. The admin
read-only view uses the storefront presentation. The linked Flipkart page is
layout inspiration; ShiftStore keeps its own styling and only displays claims
backed by existing store data.

Use Flipkart as high-level UX inspiration (clear gallery, prominent purchase
information, scannable details, responsive layout), not as a pixel-for-pixel
template. Keep ShiftStore's own visual identity, wording, color palette,
components, and interaction details. Do not copy Flipkart branding, assets,
proprietary copy, or distinctive trade dress.

## Current implementation

- The active storefront product page is `ProductDetail` in
  `src/storefront.tsx`. It currently has a breadcrumb, image gallery and zoom,
  category/name/price/discount, rich/plain description, stock state, cart and
  Buy now actions, delivery PIN prompt, trust links, and delivery/returns
  disclosures.
- Its styling is in `src/marketplace.css`; shared/global styles are in
  `src/index.css`.
- Admin product creation and editing currently use the same modal-based
  `ProductEditor` in `src/admin.tsx`. The editor includes name/slug, rich text,
  SEO fields, category, image uploads and ordering, price/compare-at price,
  stock, sample/publish/featured toggles.
- There is currently no dedicated admin product details route/view. The
  product table opens the editor directly.
- The product API and validation live in `server.ts`; the product schema and
  incremental migrations live in `backend/db.ts`. Existing contracts include
  descriptions, up to 10 images, price in paise, compare-at price, stock,
  publication, featured/sample flags, and SEO values.
- Product rich text is edited by `DescriptionEditor` in
  `src/description-editor.tsx` and sanitized server-side in
  `backend/descriptions.ts`.

Treat these files as the initial implementation map, then verify the current
source and worktree before coding.

## Proposed experience

### Storefront product details

Restructure the page around familiar e-commerce information hierarchy:

1. Breadcrumb/category context.
2. Main product area with a prominent gallery and a clearly ordered purchase
   information column.
3. Product title, category, price, optional compare-at price/discount, and
   truthful availability state.
4. Prominent Add to cart and Buy now actions that preserve current cart and
   checkout behavior.
5. Delivery estimate/PIN details and store support/policy links.
6. Product description and delivery/returns information in clear,
   scannable sections.

Preserve current product gallery features (thumbnail selection, previous/next,
zoom), wishlist behavior, sample-only restrictions, stock-based disabled
actions, the existing order flow, and ShiftStore styling. Do not add ratings,
reviews, stock promises, delivery guarantees, specifications, or other
customer-facing claims unless real data and requirements are provided.

### Admin product workflows

Create one coherent product-management shell with these three states:

- **Add:** `/admin/products/new`
- **Read-only details:** `/admin/products/:id`
- **Edit:** `/admin/products/:id/edit`

The add/edit states should use the same product presentation structure and
visual hierarchy as the storefront product page, but with editable controls in
the corresponding locations. For example, the title area edits the name and
category; price area edits price and compare-at price; the gallery area manages
images; and the description area uses the rich-text editor.

Keep the preview synchronized with the form as the admin types, formats text,
reorders photos, and changes price or stock. Make the preview reflect the
storefront presentation and states, while clearly marking non-functional
purchase buttons as preview-only. On narrow screens, provide an accessible
switch between **Edit** and **Preview** rather than compressing both columns.

The read-only details state should reuse the same storefront presentation,
show administrative state (draft/published, featured/sample, inventory, and
SEO completeness) without exposing private data, and provide clear Edit and
Delete actions. Avoid maintaining a second implementation of product
presentation markup that can drift from the storefront.

Keep SEO, publishing, featured, and sample-only controls accessible in a
well-labeled editor section. Preserve current validation and product API
payloads unless a separately approved product requirement needs schema/API
changes.

## Implementation phases

### Phase 1 — Confirm behavior and interaction design

- Review the active storefront component, admin product editor/table, API
  validation, CSS breakpoints, product types, and existing tests.
- Record current behavior that must not regress: price units, slug rules,
  discount calculation, published/draft visibility, sample restrictions,
  multi-image upload/reordering, stock constraints, and deletion behavior.
- Establish responsive wireframes for desktop and mobile, including
  storefront, editor, preview, and read-only admin details.
- Agree on original ShiftStore styling and do not copy exact Flipkart
  components, branding, copy, or trade dress.

### Phase 2 — Build a shared product presentation foundation

- Extract or reshape the product presentation so storefront and admin preview
  share the same gallery, price/availability, description, and delivery
  sections.
- Define typed product draft data for the preview, including incomplete new
  products; avoid unsafe casts and avoid requiring a saved database record just
  to preview.
- Support display states for no photos, one photo, multiple photos, plain or
  rich description, no compare price, out of stock, draft, and sample-only.
- Keep actions injectable/configurable: real cart/wishlist actions in the
  storefront, clearly disabled or preview-only actions in admin.
- Preserve semantic headings, image alt text, keyboard navigation, focus
  visibility, and accessible names for gallery controls.

### Phase 3 — Refactor storefront product page

- Apply the new shared presentation and responsive hierarchy to
  `ProductDetail`.
- Preserve its existing route, metadata/SEO behavior, wishlist/cart behavior,
  payment/checkout entry points, delivery PIN preference, and sample
  restrictions.
- Tune desktop and mobile layouts independently; prevent gallery, title,
  price, and purchase controls from becoming crowded or hidden on small
  screens.
- Check image sizing/loading behavior so the main product image remains
  performant and thumbnails do not cause layout shifts.

### Phase 4 — Replace admin modal editing with page-based workflows

- Add admin route handling for new product, product details, and product edit.
- Replace the modal-only workflow with dedicated pages, while retaining
  confirmation safeguards for destructive deletion and unsaved changes.
- Put editable inputs into the storefront-matched layout and connect each
  field to one draft state model.
- Keep the preview live and ensure rich-text preview uses the same sanitized
  rendering rules as the saved public product.
- Keep uploads limited to current PNG/JPEG/WebP, 5 MB per file, and ten
  images total; preserve HTTPS image URL validation and cover-photo ordering.
- Keep the current server endpoint contracts and validation unless the
  implementation uncovers an approved requirement that cannot fit them.
- Ensure direct loading and refresh of admin product routes work through the
  existing Express SPA fallback.

### Phase 5 — Verify and polish

- Add focused tests for any new routing, draft preview mapping, or
  shared-presentation behavior that can be tested reliably.
- Run existing product, description, and store/API tests; run TypeScript
  checks and production build.
- Manually verify desktop and mobile layouts for storefront and admin.
- Check add/edit/details flows, image upload/reorder/remove, formatting,
  draft/publish, sample-only, stock/price edge cases, delete safeguards, and
  old product compatibility.
- Confirm public product page SEO and metadata still work, and admin routes
  remain private/noindex.
- Review screenshots at representative viewport sizes and iterate on
  alignment, overflow, legibility, and focus states.

## Acceptance criteria

- Storefront product details has the intended modern marketplace information
  hierarchy while clearly remaining ShiftStore's own design.
- Admin can create a product, see a matching live preview while editing, save
  it, open a read-only details view, and edit it again.
- The admin preview and saved storefront page agree on gallery order, title,
  category, price/discount, stock/sample state, and description formatting.
- No preview action can add an item to the real cart or submit a real order.
- Existing product fields, images, descriptions, database contents, checkout,
  and server-side validation continue to work.
- Desktop and mobile experiences are usable, keyboard accessible, and do not
  introduce horizontal overflow.
- Tests, type-check, and production build pass.

## Out of scope unless separately requested

- Copying Flipkart's exact UI, branding, visual assets, wording, or distinctive
  trade dress.
- Adding product variants, reviews/ratings, Q&A, coupons, seller comparisons,
  delivery serviceability APIs, new inventory rules, or new product schema
  fields.
- Changing checkout, payment processing, order policy, or public commercial
  promises.
- Rewriting the retired `legacy/` implementation.

## Questions to resolve before implementation

1. Confirm whether the proposed dedicated admin routes (`new`, `:id`, and
   `:id/edit`) are preferred over keeping create/edit in a modal.
2. Confirm whether the admin preview should appear side-by-side on desktop and
   as an Edit/Preview toggle on mobile (recommended).
3. Provide any product fields or content sections beyond the current schema
   that should be visible in the storefront; do not infer them from a visual
   reference.

