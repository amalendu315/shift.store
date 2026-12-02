import {
  informationPages,
  informationPage,
} from "../shared/information-pages.ts";
import { db, getSettings } from "./db.ts";
import { cleanDescription } from "./descriptions.ts";
export const escapeHtml = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const encodeJSON = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
export function seoForPath(raw: string) {
  const path = raw.split("?")[0],
    s = getSettings(),
    origin = s.siteUrl || "";
  const privatePath =
    /^\/(admin|account|orders|payment-return|demo)(\/|$)/.test(path);
  const p = path.startsWith("/products/")
    ? (db
        .prepare("SELECT * FROM products WHERE slug=? AND published=1")
        .get(decodeURIComponent(path.slice(10))) as any)
    : null;
  const known =
    ["/", "/shop", "/about", "/contact", "/policies"].includes(path) ||
    !!p ||
    privatePath ||
    !!informationPage(path, s);
  const label: Record<string, string> = {
    "/shop": "Shop",
    "/about": "About",
    "/contact": "Contact",
    "/policies": "Customer care & store policies",
    ...Object.fromEntries(
      Object.entries(informationPages).map(([url, info]) => [url, info.title]),
    ),
  };
  const title = p
    ? p.seo_title || `${p.name} | ${s.name}`
    : path === "/"
      ? s.seoTitle || `${s.name} | Home décor & seasonal finds`
      : `${label[path] || (known ? "Order tracking" : "Page not found")} | ${s.name}`;
  const description = (
    p
      ? p.seo_description || p.description
      : informationPage(path, s)?.description ||
        s.seoDescription ||
        s.description ||
        `Explore ${s.name}.`
  ).slice(0, 320);
  const robots =
    !known || privatePath || p?.is_sample || !s.seoIndexingEnabled || !origin
      ? "noindex, nofollow"
      : "index, follow";
  const canonical = origin && known && !privatePath ? origin + path : "";
  const json: any[] = [];
  if (p && !p.is_sample && origin) {
    json.push({
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      description: p.description,
      sku: p.id,
      url: canonical,
      image: JSON.parse(p.images || "[]").length
        ? JSON.parse(p.images).map((u: string) => new URL(u, origin).href)
        : p.image
          ? [new URL(p.image, origin).href]
          : [],
      offers: {
        "@type": "Offer",
        price: (p.price / 100).toFixed(2),
        priceCurrency: "INR",
        availability:
          "https://schema.org/" + (p.stock > 0 ? "InStock" : "OutOfStock"),
        url: canonical,
        seller: { "@type": "Organization", name: s.name },
      },
    });
    json.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: origin + "/" },
        {
          "@type": "ListItem",
          position: 2,
          name: "Shop",
          item: origin + "/shop",
        },
        { "@type": "ListItem", position: 3, name: p.name, item: canonical },
      ],
    });
  }
  if (path === "/" && origin)
    json.push({
      "@context": "https://schema.org",
      "@type": "Organization",
      name: s.name,
      url: origin,
      ...(s.email ? { email: s.email } : {}),
      ...(s.phone ? { telephone: s.phone } : {}),
      ...(s.businessAddress ? { address: s.businessAddress } : {}),
    });
  let content = "";
  const navigation = `<nav><a href="/">${escapeHtml(s.name)}</a> · <a href="/shop">Shop</a> · <a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/policies">Policies</a></nav>`;
  if (p)
    content = `<article><h1>${escapeHtml(p.name)}</h1>${p.image ? `<img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" width="400" loading="lazy">` : ""}<p>${p.is_sample ? "Sample product — not for sale" : `₹${(p.price / 100).toFixed(2)} · ${p.stock > 0 ? "In stock" : "Out of stock"}`}</p>${p.description_html ? cleanDescription(p.description_html) : `<p>${escapeHtml(p.description)}</p>`}<h2>Delivery & returns</h2><p>${escapeHtml(s.shippingPolicy)}</p><p>${escapeHtml(s.returnPolicy)}</p></article>`;
  else if (path === "/" || path === "/shop") {
    const products = db
      .prepare(
        "SELECT name,slug,description FROM products WHERE published=1 AND is_sample=0 ORDER BY featured DESC,created_at DESC",
      )
      .all() as any[];
    content = `<h1>${escapeHtml(path === "/" ? s.name : "Shop " + s.name)}</h1><p>${escapeHtml(s.description)}</p><ul>${products.map((item) => `<li><a href="/products/${escapeHtml(item.slug)}">${escapeHtml(item.name)}</a><p>${escapeHtml(item.description.slice(0, 180))}</p></li>`).join("")}</ul>`;
  } else if (path === "/about")
    content = `<h1>About ${escapeHtml(s.name)}</h1><p>${escapeHtml(s.aboutText || s.description)}</p>`;
  else if (path === "/contact")
    content = `<h1>Contact ${escapeHtml(s.name)}</h1><p>${escapeHtml(s.email)}</p><p>${escapeHtml(s.phone)}</p><p>${escapeHtml(s.businessAddress)}</p>`;
  else if (path === "/policies")
    content = `<h1>Customer care & store policies</h1><ul>${Object.entries(
      informationPages,
    )
      .map(
        ([url, info]) =>
          `<li><a href="${url}">${escapeHtml(info.title)}</a><p>${escapeHtml(info.description)}</p></li>`,
      )
      .join("")}</ul>`;
  else if (informationPage(path, s)) {
    const info = informationPage(path, s)!;
    content = `<h1>${escapeHtml(info.title)}</h1><p>${escapeHtml(info.description)}</p>${info.sections.map((section) => `<section>${section.title ? `<h2>${escapeHtml(section.title)}</h2>` : ""}${section.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}</section>`).join("")}<p><a href="/contact">Contact ${escapeHtml(s.name)}</a></p>${s.grievanceContact ? `<h2>Grievance contact</h2><p>${escapeHtml(s.grievanceContact)}</p>` : ""}`;
    if (origin)
      json.push({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: origin + "/",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Customer care",
            item: origin + "/policies",
          },
          {
            "@type": "ListItem",
            position: 3,
            name: info.title,
            item: canonical,
          },
        ],
      });
  }
  return {
    preloadHero: path === "/" || path === "/demo",
    title,
    description,
    robots,
    canonical,
    json,
    status: known ? 200 : 404,
    image: p?.image ? (origin ? new URL(p.image, origin).href : p.image) : "",
    content: !privatePath
      ? `<main>${navigation}${content || "<h1>Page not found</h1>"}</main>`
      : "",
  };
}
export function renderSeoHTML(
  template: string,
  seo: ReturnType<typeof seoForPath>,
) {
  const html = template
    .replace(/<title>[\s\S]*?<\/title>/i, "")
    .replace(
      /<meta\s+[^>]*(?:name|property)=["'](?:description|robots|og:[^"']*|twitter:[^"']*)["'][^>]*>/gi,
      "",
    );
  const head = `${seo.preloadHero ? '<link rel="preload" as="image" href="/images/interior-960.webp" imagesrcset="/images/interior-480.webp 480w, /images/interior-960.webp 960w" imagesizes="(max-width: 760px) 55vw, 650px" fetchpriority="high">' : ""}<title>${escapeHtml(seo.title)}</title><meta name="description" content="${escapeHtml(seo.description)}"><meta name="robots" content="${seo.robots}">${seo.canonical ? `<link rel="canonical" href="${escapeHtml(seo.canonical)}">` : ""}<meta property="og:title" content="${escapeHtml(seo.title)}"><meta property="og:description" content="${escapeHtml(seo.description)}"><meta property="og:type" content="website">${seo.canonical ? `<meta property="og:url" content="${escapeHtml(seo.canonical)}">` : ""}${seo.image ? `<meta property="og:image" content="${escapeHtml(seo.image)}">` : ""}<meta name="twitter:card" content="summary_large_image"><script type="application/ld+json" id="store-schema">${encodeJSON(seo.json)}</script>`;
  return html
    .replace("</head>", head + "</head>")
    .replace('<div id="root"></div>', `<div id="root">${seo.content}</div>`);
}
export function sitemap() {
  const s = getSettings();
  if (!s.siteUrl || !s.seoIndexingEnabled)
    return '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"/>';
  const routes = [
    "/",
    "/shop",
    "/about",
    "/contact",
    "/policies",
    ...Object.keys(informationPages),
    ...(
      db
        .prepare("SELECT slug FROM products WHERE published=1 AND is_sample=0")
        .all() as any[]
    ).map((p) => "/products/" + p.slug),
  ];
  return (
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    routes
      .map((p) => `<url><loc>${escapeHtml(s.siteUrl + p)}</loc></url>`)
      .join("") +
    "</urlset>"
  );
}
