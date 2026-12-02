import { useState } from "react";
import DOMPurify from "dompurify";
import { ProductReviews, type ReviewSummary } from "./product-reviews";
import { productPalette } from "./product-palette";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  Headphones,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingCart,
  Star,
  ZoomIn,
} from "lucide-react";
import { money, type DeliveryPinResult, type Product, type Settings } from "./lib";
import { StoreImage } from "./store-image";
import { Link, Modal } from "./ui";

export type ProductView = Pick<
  Product,
  | "name"
  | "category"
  | "price"
  | "compare_price"
  | "stock"
  | "image"
  | "images"
  | "description"
  | "description_html"
  | "is_sample"
> & { id?: string };

export function ProductGallery({
  name,
  images,
  mode = "admin",
  wished = false,
  onWish,
  children,
}: {
  name: string;
  images: string[];
  mode?: "store" | "admin";
  wished?: boolean;
  onWish?: () => void;
  children?: React.ReactNode;
}) {
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);
  const selected = Math.min(active, Math.max(0, images.length - 1));
  return (
    <div className="m-gallery">
      <div className="m-pdp-image">
        {images.length ? (
          <button
            type="button"
            className="m-gallery-open"
            onClick={() => setZoom(true)}
            aria-label={`Enlarge ${name || "product"} photo ${selected + 1}`}
          >
            <StoreImage
              src={images[selected]}
              loading={mode === "store" ? "eager" : "lazy"}
              fetchPriority={mode === "store" ? "high" : undefined}
              sizes="(max-width: 760px) 100vw, 550px"
              alt={`${name || "Product"} — photo ${selected + 1}`}
            />
            <span>
              <ZoomIn size={16} /> Enlarge photo
            </span>
          </button>
        ) : (
          <div className="product-photo-empty">
            <Package size={64} />
            <span>No product images yet</span>
          </div>
        )}
        {mode === "store" && (
          <button
            type="button"
            className="m-heart"
            aria-label="Save product to wishlist"
            aria-pressed={wished}
            onClick={onWish}
          >
            <Heart fill={wished ? "currentColor" : "none"} />
          </button>
        )}
      </div>
      {images.length > 1 && (
        <>
          <div className="m-gallery-controls">
            <button
              type="button"
              aria-label="Previous product photo"
              onClick={() =>
                setActive((selected + images.length - 1) % images.length)
              }
            >
              <ChevronLeft size={18} />
            </button>
            <span>
              Photo {selected + 1} of {images.length}
            </span>
            <button
              type="button"
              aria-label="Next product photo"
              onClick={() => setActive((selected + 1) % images.length)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="m-gallery-thumbs">
            {images.map((url, i) => (
              <button
                type="button"
                key={url + i}
                aria-label={`View product photo ${i + 1}`}
                aria-pressed={i === selected}
                onClick={() => setActive(i)}
              >
                <StoreImage
                  src={url}
                  alt={`${name || "Product"} thumbnail ${i + 1}`}
                />
              </button>
            ))}
          </div>
        </>
      )}
      {children}
      {zoom && (
        <Modal
          title={`${name || "Product"} · Photo ${selected + 1} of ${images.length}`}
          onClose={() => setZoom(false)}
          wide
        >
          <StoreImage
            className="m-gallery-zoom"
            src={images[selected]}
            loading="eager"
            alt={`${name || "Product"} photo ${selected + 1}`}
          />
        </Modal>
      )}
    </div>
  );
}

export function ProductPresentation({
  product: p,
  settings,
  mode = "store",
  prefix = "",
  pin = "",
  pinResult,
  onPin,
  onAdd,
  wished = false,
  onWish,
  related = [],
}: {
  product: ProductView;
  settings: Settings;
  mode?: "store" | "preview" | "details";
  prefix?: string;
  pin?: string;
  pinResult?: DeliveryPinResult | null;
  onPin?: () => void;
  onAdd?: (buy: boolean) => void;
  wished?: boolean;
  onWish?: () => void;
  related?: Product[];
}) {
  const [reviewSummary, setReviewSummary] = useState<ReviewSummary>({
    count: 0,
    average: 0,
  });
  const photos = p.images?.length ? p.images : p.image ? [p.image] : [];
  const verifiedPin = pinResult?.pin === pin ? pinResult : null;
  const deliveryDate = (days: number) =>
    new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    }).format(new Date(Date.now() + days * 86400000));
  const discount =
    p.compare_price > p.price && p.price > 0
      ? Math.round((1 - p.price / p.compare_price) * 100)
      : 0;
  const html = p.description_html
    ? DOMPurify.sanitize(p.description_html, {
        ALLOWED_TAGS: [
          "p",
          "br",
          "h2",
          "h3",
          "h4",
          "strong",
          "b",
          "em",
          "i",
          "u",
          "s",
          "ul",
          "ol",
          "li",
          "blockquote",
          "span",
          "div",
          "table",
          "thead",
          "tbody",
          "tfoot",
          "tr",
          "td",
          "th",
          "colgroup",
          "col",
          "a",
        ],
        ALLOWED_ATTR: [
          "style",
          "href",
          "title",
          "colspan",
          "rowspan",
          "colwidth",
          "span",
          "width",
        ],
      })
    : "";
  return (
    <div className="product-experience" style={productPalette(p.category || "")}>
      {mode === "store" && (
        <div className="m-breadcrumb">
          <Link to={prefix || "/"}>Home</Link>
          <ChevronRight size={12} />
          <Link to={prefix + "/shop"}>Products</Link>
          <ChevronRight size={12} />
          {p.category || "Product"}
        </div>
      )}
      <section
        className={`m-pdp product-presentation ${mode !== "store" ? "product-presentation-admin" : ""}`}
        aria-label={mode === "preview" ? "Storefront preview" : undefined}
      >
        <ProductGallery
          name={p.name}
          images={photos}
          mode={mode === "store" ? "store" : "admin"}
          wished={wished}
          onWish={onWish}
        />
        <div className="m-pdp-info">
          {mode === "preview" && (
            <span className="product-preview-label">
              Live storefront preview
            </span>
          )}
          <span className="m-small-tag">{p.category || "Category"}</span>
          <h1>{p.name || "Product name"}</h1>
          {reviewSummary.count > 0 && (
            <a className="pdp-rating-line" href="#reviews">
              <span>
                <Star size={15} fill="currentColor" />{" "}
                {reviewSummary.average.toFixed(1)}
              </span>{" "}
              {prefix.startsWith("/demo")
                ? "Demo rating"
                : `${reviewSummary.count} ${reviewSummary.count === 1 ? "review" : "reviews"}`}
              <ChevronRight size={14} />
            </a>
          )}
          {reviewSummary.count === 0 && mode === "store" && !p.is_sample && !prefix.startsWith("/demo") && (
            <a className="pdp-rating-line pdp-rating-empty" href="#reviews">
              <span aria-hidden="true">☆☆☆☆☆</span> Be the first to review
              <ChevronRight size={14} />
            </a>
          )}
          <div className="m-pdp-price">
            <strong>{p.price > 0 ? money(p.price) : "Set a price"}</strong>
            {discount > 0 && (
              <>
                <del>{money(p.compare_price)}</del>
                <span>{discount}% off</span>
              </>
            )}
          </div>
          {discount > 0 && (
            <p className="pdp-savings">
              You save {money(p.compare_price - p.price)}
            </p>
          )}
          <small>Prices in INR. Delivery calculated at checkout.</small>
          {!!p.is_sample && (
            <div className="notice">
              SAMPLE PRODUCT · Illustrative content, not available for purchase.
            </div>
          )}
          <p className="m-stock">
            {!p.is_sample && p.stock > 0 && <span />}
            {p.is_sample
              ? "Sample preview — not for sale"
              : p.stock > 0
                ? "In stock"
                : "Currently out of stock"}
          </p>
          <div className="m-pdp-actions">
            <button
              type="button"
              className="m-outline"
              disabled={mode !== "store" || !p.stock || !!p.is_sample}
              onClick={() => onAdd?.(false)}
            >
              <ShoppingCart size={19} /> Add to cart
            </button>
            <button
              type="button"
              className="m-primary"
              disabled={mode !== "store" || !p.stock || !!p.is_sample}
              onClick={() => onAdd?.(true)}
            >
              Buy now <ArrowRight size={18} />
            </button>
          </div>
          {mode !== "store" && (
            <small className="product-preview-note">
              Purchase actions are disabled{" "}
              {mode === "preview" ? "in preview" : "in the admin workspace"}.
            </small>
          )}
          <div className="m-delivery-box">
            <MapPin size={20} />
            <div>
              <strong>Delivery details</strong>
              {mode === "store" && verifiedPin ? (
                <>
                  <p className="pdp-delivery-location">
                    PIN {pin} · {verifiedPin.district}, {verifiedPin.state}
                  </p>
                  <p className="pdp-delivery-estimate">
                    Estimated delivery: {deliveryDate(verifiedPin.minDays)}–{deliveryDate(verifiedPin.maxDays)}
                    <span> ({verifiedPin.minDays}–{verifiedPin.maxDays} calendar days)</span>
                  </p>
                  <p className="pdp-delivery-note">Indicative window; courier coverage is confirmed after ordering.</p>
                </>
              ) : (
                <p>
                  {mode === "store"
                    ? pin
                      ? "Check your saved PIN to see a delivery estimate"
                      : "Check your PIN for an estimated delivery date"
                    : "Customers can check their PIN for a delivery estimate"}
                </p>
              )}
              {settings.deliveryEstimate && !verifiedPin && <p>{settings.deliveryEstimate}</p>}
            </div>
            {mode === "store" && (
              <button type="button" onClick={onPin}>
                {verifiedPin ? "Change PIN" : "Check PIN"}
              </button>
            )}
          </div>
          <div className="m-pdp-trust">
            <span>
              <ShieldCheck size={21} />
              Secure checkout
            </span>
            <span>
              <Package size={21} />
              Store policies
            </span>
            <span>
              <Headphones size={21} />
              Customer support
            </span>
          </div>
        </div>
        <div className="product-presentation-sections">
          <section className="product-description-section">
            <h2>Product description</h2>
            {html ? (
              <div
                className="product-rich-text"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            ) : (
              <p className="plain-description">
                {p.description ||
                  "Add a description to tell customers about this product."}
              </p>
            )}
          </section>
          <details open>
            <summary>Delivery &amp; returns</summary>
            <p className="plain-description">{settings.shippingPolicy}</p>
            <p className="plain-description">{settings.returnPolicy}</p>
          </details>
        </div>
      </section>
      {p.id && mode !== "preview" && (
        <ProductReviews
          productId={p.id}
          mode={
            prefix.startsWith("/demo")
              ? "demo"
              : mode === "details"
                ? "details"
                : "store"
          }
          sample={p.is_sample}
          onSummary={setReviewSummary}
        />
      )}
      {mode !== "preview" && (
        <section className="pdp-related" aria-labelledby="related-title">
          <div className="pdp-section-heading">
            <div>
              <span className="pdp-eyebrow">CONTINUE EXPLORING</span>
              <h2 id="related-title">You may also like</h2>
            </div>
            <Link
              to={mode === "details" ? "/admin/products" : prefix + "/shop"}
            >
              View all products <ArrowRight size={16} />
            </Link>
          </div>
          {related.length ? (
            <div className="pdp-related-grid">
              {related.map((item) => (
                <Link
                  className="pdp-related-card"
                  to={
                    mode === "details"
                      ? `/admin/products/${item.id}`
                      : `${prefix}/products/${item.slug}`
                  }
                  key={item.id}
                >
                  <div className="pdp-related-image">
                    {item.image ? (
                      <StoreImage
                        src={item.image}
                        alt={item.name}
                        loading="eager"
                      />
                    ) : (
                      <Package size={36} />
                    )}
                  </div>
                  <div>
                    <span>{item.category || "Product"}</span>
                    <h3>{item.name}</h3>
                    <strong>{money(item.price)}</strong>
                    {item.compare_price > item.price && (
                      <del>{money(item.compare_price)}</del>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="pdp-related-empty">
              More products will appear here as the collection grows.
            </p>
          )}
        </section>
      )}
      {mode === "store" && !p.is_sample && (
        <div className="pdp-mobile-buybar" role="region" aria-label="Purchase options">
          <div className="pdp-mobile-price">
            <small>Price</small>
            <strong>{money(p.price)}</strong>
          </div>
          <button type="button" className="pdp-mobile-add" disabled={!p.stock} onClick={() => onAdd?.(false)}>
            <ShoppingCart size={16} /> Add to cart
          </button>
          <button type="button" className="pdp-mobile-buy" disabled={!p.stock} onClick={() => onAdd?.(true)}>
            Buy now <ArrowRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
