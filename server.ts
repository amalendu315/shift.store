import {
  guestCheckout,
  guestRoutes,
  canReadOrder,
  grantOrder,
  requireOrderViewer,
} from "./backend/guests.ts";
import compression from "compression";
import { seoForPath, renderSeoHTML, sitemap } from "./backend/seo.ts";
import {
  cancelOrder,
  startCancellationReconciliation,
} from "./backend/cancellations.ts";
import { cleanDescription, descriptionText } from "./backend/descriptions.ts";
import { lookupIndianPin } from "./backend/delivery.ts";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ quiet: true });
const { db, getSettings, hashPassword, dataDir } =
  await import("./backend/db.ts");
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import path from "node:path";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import {
  enqueueOrderEmail,
  mailStatus,
  startMailer,
  retryOrderEmails,
} from "./backend/mailer.ts";
import { customer, customerRoutes } from "./backend/customers.ts";
import { paymentProviders } from "./backend/payments.ts";
import { createCashfreeProvider } from "./backend/cashfree.ts";
const cashfreeConfigured = !!(
  process.env.CASHFREE_APP_ID && process.env.CASHFREE_SECRET_KEY
);
if (cashfreeConfigured && process.env.NODE_ENV !== "test") {
  const mode =
    process.env.CASHFREE_ENV === "production" ? "production" : "sandbox";
  paymentProviders.set(
    "cashfree",
    createCashfreeProvider({
      appId: process.env.CASHFREE_APP_ID!,
      secret: process.env.CASHFREE_SECRET_KEY!,
      mode,
      notifyUrl: process.env.CASHFREE_NOTIFY_URL,
    }),
  );
  const settings = getSettings();
  if (!settings.cashfreeInitialized) {
    settings.paymentProvider ||= "cashfree";
    settings.cashfreeInitialized = true;
    db.prepare("UPDATE settings SET value=? WHERE id=1").run(
      JSON.stringify(settings),
    );
  }
}
export const app = express();
app.disable("x-powered-by");
app.use(compression());
if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);
const production = process.env.NODE_ENV === "production";
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  if (production && req.secure)
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (
    /^\/(admin|account|orders|payment-return|demo|api)(\/|$)/i.test(req.path)
  ) {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Cache-Control", "no-store");
  }
  if (
    ["POST", "PATCH", "DELETE", "PUT"].includes(req.method) &&
    !req.path.startsWith("/api/payments/webhook/")
  ) {
    if (req.headers["sec-fetch-site"] === "cross-site")
      return res
        .status(403)
        .json({ error: "Cross-site requests are not allowed." });
    const origin = req.headers.origin;
    if (
      origin &&
      origin !==
        (process.env.APP_ORIGIN || `${req.protocol}://${req.get("host")}`)
    )
      return res.status(403).json({ error: "Request origin is not allowed." });
  }
  next();
});
const wrap = (fn: any) => (req: Request, res: Response, next: NextFunction) =>
  Promise.resolve(fn(req, res, next)).catch(next);
app.post(
  "/api/payments/webhook/:provider",
  express.raw({ type: "application/json", limit: "256kb" }),
  wrap(async (req: Request, res: Response) => {
    const provider = paymentProviders.get(String(req.params.provider));
    if (!provider)
      return res.status(404).json({ error: "Provider not configured." });
    const event = await provider.verifyWebhook(req.body, req.headers);
    if (!event) return res.json({ received: true });
    db.exec("BEGIN IMMEDIATE");
    try {
      const order: any = db
        .prepare("SELECT * FROM orders WHERE id=?")
        .get(event.orderId);
      if (
        !order ||
        order.payment_method !== provider.id ||
        order.payment_reference !== event.reference ||
        event.amount !== order.total ||
        event.currency !== "INR"
      )
        throw new Error("Payment does not match order.");
      if (
        !db
          .prepare("SELECT id FROM payment_events WHERE id=?")
          .get(provider.id + ":" + event.eventId)
      ) {
        db.prepare("INSERT INTO payment_events VALUES (?,?)").run(
          provider.id + ":" + event.eventId,
          new Date().toISOString(),
        );
        if (
          !["PAID", "REFUNDED", "REFUND_PENDING"].includes(order.payment_status)
        )
          db.prepare(
            "UPDATE orders SET payment_status=?, status=? WHERE id=?",
          ).run(
            event.status,
            event.status === "PAID"
              ? order.status === "CANCELLED"
                ? "CANCELLED"
                : "CONFIRMED"
              : order.status,
            order.id,
          );
      }
      enqueueOrderEmail(event.orderId);
      db.exec("COMMIT");
      res.json({ received: true });
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }),
);
const uploadDir = path.join(dataDir, "uploads");
mkdirSync(uploadDir, { recursive: true });
app.use(
  "/uploads",
  express.static(uploadDir, { dotfiles: "deny", maxAge: "1d" }),
);
app.post(
  "/api/admin/uploads",
  admin,
  express.json({ limit: "8mb" }),
  (req, res, next) => {
    try {
      if (typeof req.body.data !== "string") fail("Choose an image file.");
      const bytes = Buffer.from(req.body.data, "base64");
      if (!bytes.length || bytes.length > 5 * 1024 * 1024)
        fail("Images must be smaller than 5 MB.");
      let extension = "";
      if (
        bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      )
        extension = "png";
      else if (bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])))
        extension = "jpg";
      else if (
        bytes.toString("ascii", 0, 4) === "RIFF" &&
        bytes.toString("ascii", 8, 12) === "WEBP"
      )
        extension = "webp";
      if (!extension) fail("Choose a PNG, JPEG, or WebP image.");
      const name = randomUUID() + "." + extension;
      writeFileSync(path.join(uploadDir, name), bytes, { mode: 0o600 });
      res.status(201).json({ url: "/uploads/" + name });
    } catch (error) {
      next(error);
    }
  },
);
app.use(express.json({ limit: "128kb" }));
const tokenHash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
function token(req: Request) {
  return (
    /(?:^|;\s*)shift_session=([^;]+)/.exec(req.headers.cookie || "")?.[1] || ""
  );
}
function admin(req: Request, res: Response, next: NextFunction) {
  const session = db
    .prepare("SELECT admin_id FROM sessions WHERE token=? AND expires>?")
    .get(tokenHash(token(req)), Date.now());
  if (!session)
    return res.status(401).json({ error: "Please sign in to continue." });
  next();
}
const attempts = new Map<string, { count: number; until: number }>();
function rateLimit(req: Request, res: Response, next: NextFunction) {
  const key =
    req.ip +
    ":" +
    (req.route?.path || req.path) +
    ":" +
    (res.locals.customer?.id || "anonymous");
  const now = Date.now();
  if (attempts.size > 5000)
    for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
  const entry = attempts.get(key);
  if (entry && entry.until > now && entry.count >= 15)
    return res
      .status(429)
      .json({ error: "Too many attempts. Please try again in 15 minutes." });
  if (!entry && attempts.size >= 10000)
    return res.status(429).json({ error: "Please try again later." });
  attempts.set(
    key,
    entry && entry.until > now
      ? { ...entry, count: entry.count + 1 }
      : { count: 1, until: now + 900000 },
  );
  next();
}
customerRoutes(app, rateLimit);
guestRoutes(app, rateLimit);
const text = (value: unknown, max = 300) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";
const fail = (message: string): never => {
  const e: any = new Error(message);
  e.status = 400;
  throw e;
};
function product(row: any) {
  return {
    ...row,
    images: JSON.parse(row.images || "[]").length
      ? JSON.parse(row.images)
      : row.image
        ? [row.image]
        : [],
    is_sample: !!row.is_sample,
    published: !!row.published,
    featured: !!row.featured,
    related_product_ids: JSON.parse(row.related_product_ids || "[]"),
  };
}
function order(row: any) {
  return { ...row, items: JSON.parse(row.items), idempotency_key: undefined };
}
app.get("/api/seo", (req, res) => {
  try {
    const { content, ...seo } = seoForPath(String(req.query.path || "/"));
    res.json(seo);
  } catch {
    res.status(400).json({ error: "Invalid path" });
  }
});
app.get("/sitemap.xml", (_req, res) =>
  res.type("application/xml").send(sitemap()),
);
app.get("/robots.txt", (_req, res) => {
  const s = getSettings();
  res
    .type("text/plain")
    .send(
      s.siteUrl && s.seoIndexingEnabled
        ? `User-agent: *\nDisallow: /api/\nSitemap: ${s.siteUrl}/sitemap.xml\n`
        : "User-agent: *\nDisallow: /\n",
    );
});
app.get("/api/store", (_req, res) => {
  const settings = getSettings();
  res.json({
    settings: {
      ...settings,
      paymentProvider: undefined,
      orderEmail: undefined,
      orderEmailsEnabled: undefined,
    },
    products: db
      .prepare(
        "SELECT * FROM products WHERE published=1 ORDER BY featured DESC, created_at DESC",
      )
      .all()
      .map(product),
    paymentMethods: [
      ...(settings.codEnabled
        ? [{ id: "COD", label: "Cash on delivery" }]
        : []),
      ...(paymentProviders.has(settings.paymentProvider)
        ? [
            {
              id: settings.paymentProvider,
              label: paymentProviders.get(settings.paymentProvider)!.label,
              mode: paymentProviders.get(settings.paymentProvider)!.mode,
            },
          ]
        : []),
    ],
  });
});
app.get("/api/delivery/pincode/:pin", rateLimit, async (req, res) => {
  const pin = String(req.params.pin);
  if (!/^[1-9]\d{5}$/.test(pin))
    return res.status(400).json({ error: "Enter a valid 6-digit Indian PIN code." });
  const result = await lookupIndianPin(pin);
  if (result.status === "invalid")
    return res.status(404).json({ error: "This PIN code was not found." });
  if (result.status === "unavailable")
    return res.status(503).json({ error: "PIN verification is temporarily unavailable. Please try again." });
  const settings = getSettings();
  res.json({
    ...result,
    minDays: Number.isInteger(settings.deliveryMinDays)
      ? settings.deliveryMinDays
      : 3,
    maxDays: Number.isInteger(settings.deliveryMaxDays)
      ? settings.deliveryMaxDays
      : 7,
  });
});
function reviewsForProduct(productId: string, viewerId?: string) {
  const rows = db
    .prepare(
      `SELECT r.id,r.rating,r.title,r.body,r.created_at,r.customer_id,c.name
    FROM product_reviews r JOIN customers c ON c.id=r.customer_id
    WHERE r.product_id=? ORDER BY r.created_at DESC LIMIT 100`,
    )
    .all(productId) as any[];
  return rows.map((row) => ({
    id: row.id,
    rating: row.rating,
    title: row.title,
    body: row.body,
    created_at: row.created_at,
    author: String(row.name).trim().split(/\s+/)[0] || "Customer",
    mine: !!viewerId && row.customer_id === viewerId,
  }));
}
function reviewSummary(productId: string) {
  const row = db
    .prepare(
      "SELECT COUNT(*) AS count, AVG(rating) AS average FROM product_reviews WHERE product_id=?",
    )
    .get(productId) as { count: number; average: number | null };
  return {
    count: row.count,
    average: row.average ? Math.round(row.average * 10) / 10 : 0,
  };
}
app.get("/api/products/:id/reviews", (req, res) => {
  const found = db
    .prepare("SELECT id FROM products WHERE id=? AND published=1")
    .get(String(req.params.id));
  if (!found) return res.status(404).json({ error: "Product not found." });
  res.json({
    reviews: reviewsForProduct(String(req.params.id), customer(req)?.id),
    summary: reviewSummary(String(req.params.id)),
  });
});
app.post("/api/products/:id/reviews", rateLimit, (req, res) => {
  const user = customer(req);
  if (!user)
    return res.status(401).json({ error: "Sign in to write a review." });
  const found: any = db
    .prepare("SELECT id,is_sample FROM products WHERE id=? AND published=1")
    .get(String(req.params.id));
  if (!found) return res.status(404).json({ error: "Product not found." });
  if (found.is_sample)
    return res
      .status(400)
      .json({ error: "Sample products cannot be reviewed." });
  const rating = req.body.rating;
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const body = typeof req.body.body === "string" ? req.body.body.trim() : "";
  if (
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    title.length < 3 ||
    title.length > 80 ||
    body.length < 20 ||
    body.length > 1000
  )
    return res
      .status(400)
      .json({
        error:
          "Enter 1–5 stars, a short title, and a review of 20–1,000 characters.",
      });
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO product_reviews(id,product_id,customer_id,rating,title,body,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(product_id,customer_id) DO UPDATE SET rating=excluded.rating,title=excluded.title,body=excluded.body,updated_at=excluded.updated_at`,
  ).run(randomUUID(), found.id, user.id, rating, title, body, now, now);
  res.json({ success: true });
});
app.post("/api/admin/login", rateLimit, (req, res) => {
  const account: any = db
    .prepare("SELECT * FROM admins WHERE email=?")
    .get(text(req.body.email).toLowerCase());
  const [salt, stored] = (
    account?.password || hashPassword("invalid-password")
  ).split(":");
  const supplied = scryptSync(text(req.body.password, 256), salt, 64);
  if (!account || !timingSafeEqual(Buffer.from(stored, "hex"), supplied))
    return res.status(401).json({ error: "Incorrect email or password." });
  db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now());
  const session = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
    tokenHash(session),
    account.id,
    Date.now() + 86400000,
  );
  res.cookie("shift_session", session, {
    httpOnly: true,
    secure: production,
    sameSite: "strict",
    maxAge: 86400000,
    path: "/",
  });
  res.json({ email: account.email });
});
app.post("/api/admin/logout", (req, res) => {
  db.prepare("DELETE FROM sessions WHERE token=?").run(tokenHash(token(req)));
  res.clearCookie("shift_session", { path: "/" });
  res.json({ success: true });
});
app.use("/api/admin", admin);
app.get("/api/admin/products/:id/reviews", (req, res) => {
  const found = db
    .prepare("SELECT id FROM products WHERE id=?")
    .get(String(req.params.id));
  if (!found) return res.status(404).json({ error: "Product not found." });
  res.json({
    reviews: reviewsForProduct(String(req.params.id)),
    summary: reviewSummary(String(req.params.id)),
  });
});
app.delete("/api/admin/reviews/:id", (req, res) => {
  const result = db
    .prepare("DELETE FROM product_reviews WHERE id=?")
    .run(String(req.params.id));
  if (!result.changes)
    return res.status(404).json({ error: "Review not found." });
  res.json({ success: true });
});
app.get("/api/admin/me", (_req, res) => res.json({ authenticated: true }));
app.get("/api/admin/data", (_req, res) =>
  res.json({
    products: db
      .prepare("SELECT * FROM products ORDER BY created_at DESC")
      .all()
      .map(product),
    orders: db
      .prepare("SELECT * FROM orders ORDER BY created_at DESC")
      .all()
      .map(order),
    settings: getSettings(),
    mail: mailStatus(),
    providers: [...paymentProviders.values()].map((p) => ({
      id: p.id,
      label: p.label,
      mode: p.mode,
    })),
    messages: db
      .prepare("SELECT * FROM messages ORDER BY created_at DESC")
      .all(),
  }),
);
function validateProduct(body: any, currentId?: string) {
  const name = text(body.name, 140),
    slug = text(body.slug, 160).toLowerCase();
  if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
    fail("A name and valid URL slug are required.");
  if (
    !Number.isSafeInteger(body.price) ||
    body.price <= 0 ||
    body.price > 100000000
  )
    fail("Enter a valid price.");
  if (
    !Number.isSafeInteger(body.stock) ||
    body.stock < 0 ||
    body.stock > 1000000
  )
    fail("Stock must be a non-negative whole number.");
  const compare = body.compare_price || 0;
  if (!Number.isSafeInteger(compare) || (compare !== 0 && compare < body.price))
    fail("Compare-at price must be at least the selling price.");
  const requested =
    body.images === undefined ? (body.image ? [body.image] : []) : body.images;
  if (!Array.isArray(requested) || requested.length > 10)
    fail("Choose up to 10 product images.");
  const images = [
    ...new Set(
      requested.map((url: unknown) => {
        if (
          typeof url !== "string" ||
          url.length > 2000 ||
          (!/^https:\/\//.test(url) &&
            !/^\/uploads\/[a-f0-9-]+\.(png|jpg|webp)$/.test(url))
        )
          fail("Use uploaded images or HTTPS image URLs.");
        if (String(url).startsWith("https://")) {
          try {
            const parsed = new URL(String(url));
            if (!parsed.hostname || parsed.username || parsed.password)
              fail("Use a public image URL without credentials.");
          } catch {
            fail("Enter a valid HTTPS image URL.");
          }
        }
        return url;
      }),
    ),
  ];
  const image = images[0] || "";
  const rawHtml = body.description_html;
  if (
    rawHtml !== undefined &&
    (typeof rawHtml !== "string" || rawHtml.length > 30000)
  )
    fail("Description is too long.");
  const html = rawHtml === undefined ? "" : cleanDescription(rawHtml);
  const description =
    rawHtml === undefined
      ? text(body.description, 5000)
      : descriptionText(html);
  if (description.length > 5000)
    fail("Description must be under 5,000 characters.");
  const relatedIds = body.related_product_ids ?? [];
  if (
    !Array.isArray(relatedIds) ||
    relatedIds.length > 4 ||
    relatedIds.some((id) => typeof id !== "string" || id === currentId) ||
    new Set(relatedIds).size !== relatedIds.length
  )
    fail("Choose up to four different related products.");
  for (const id of relatedIds)
    if (!db.prepare("SELECT id FROM products WHERE id=?").get(id))
      fail("A selected related product no longer exists.");
  return [
    slug,
    name,
    description,
    text(body.category, 80),
    body.price,
    compare,
    body.stock,
    image,
    body.published ? 1 : 0,
    body.featured ? 1 : 0,
    JSON.stringify(images),
    html,
    text(body.seo_title, 70),
    text(body.seo_description, 180),
    body.is_sample ? 1 : 0,
    JSON.stringify(relatedIds),
  ];
}
app.post("/api/admin/products", (req, res, next) => {
  try {
    const values = validateProduct(req.body);
    const id = randomUUID();
    db.prepare(
      "INSERT INTO products (id,slug,name,description,category,price,compare_price,stock,image,published,featured,images,description_html,seo_title,seo_description,is_sample,related_product_ids,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    ).run(id, ...values, new Date().toISOString());
    res.status(201).json({ id });
  } catch (e) {
    next(e);
  }
});
app.patch("/api/admin/products/:id", (req, res, next) => {
  try {
    const values = validateProduct(req.body, String(req.params.id));
    const result = db
      .prepare(
        "UPDATE products SET slug=?,name=?,description=?,category=?,price=?,compare_price=?,stock=?,image=?,published=?,featured=?,images=?,description_html=?,seo_title=?,seo_description=?,is_sample=?,related_product_ids=? WHERE id=?",
      )
      .run(...values, String(req.params.id));
    if (!result.changes)
      return res.status(404).json({ error: "Product not found." });
    res.json({ success: true });
  } catch (e) {
    next(e);
  }
});
app.delete("/api/admin/products/:id", (req, res) => {
  db.prepare("DELETE FROM products WHERE id=?").run(String(req.params.id));
  res.json({ success: true });
});
app.patch("/api/admin/settings", (req, res, next) => {
  try {
    const b = req.body,
      old = getSettings();
    for (const k of ["shippingFee", "freeShippingThreshold"])
      if (!Number.isSafeInteger(b[k]) || b[k] < 0 || b[k] > 100000000)
        fail("Enter valid shipping amounts.");
    const deliveryMinDays = Number(b.deliveryMinDays ?? old.deliveryMinDays ?? 3);
    const deliveryMaxDays = Number(b.deliveryMaxDays ?? old.deliveryMaxDays ?? 7);
    if (
      !Number.isInteger(deliveryMinDays) ||
      !Number.isInteger(deliveryMaxDays) ||
      deliveryMinDays < 1 ||
      deliveryMaxDays > 60 ||
      deliveryMaxDays < deliveryMinDays
    )
      fail("Set a delivery window of 1–60 calendar days, with the maximum after the minimum.");
    if (b.paymentProvider && !paymentProviders.has(b.paymentProvider))
      fail("Payment provider is not installed.");
    const orderEmail = text(b.orderEmail ?? old.orderEmail, 200);
    if (orderEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(orderEmail))
      fail("Enter a valid order notification email.");
    if (b.orderEmailsEnabled && !orderEmail)
      fail("Enter an order notification email first.");
    if (!text(b.name, 80)) fail("Store name is required.");
    let siteUrl = text(b.siteUrl ?? old.siteUrl, 300);
    if (siteUrl) {
      try {
        const url = new URL(siteUrl);
        if (
          url.protocol !== "https:" ||
          url.username ||
          url.password ||
          url.pathname !== "/" ||
          url.search ||
          url.hash
        )
          fail(
            "Use your public HTTPS website origin, e.g. https://shop.example.com",
          );
        siteUrl = url.origin;
      } catch {
        fail("Enter a valid HTTPS website origin.");
      }
    }
    if (b.seoIndexingEnabled && !siteUrl)
      fail("Set your public HTTPS domain before enabling indexing.");
    const settings = {
      ...old,
      siteUrl,
      seoIndexingEnabled: !!b.seoIndexingEnabled,
      seoTitle: text(b.seoTitle ?? old.seoTitle, 70),
      seoDescription: text(b.seoDescription ?? old.seoDescription, 180),
      businessAddress: text(b.businessAddress ?? old.businessAddress, 500),
      aboutText: text(b.aboutText ?? old.aboutText, 5000),
      privacyPolicy: text(b.privacyPolicy ?? old.privacyPolicy, 10000),
      termsPolicy: text(b.termsPolicy ?? old.termsPolicy, 10000),
      cancellationPolicy: text(
        b.cancellationPolicy ?? old.cancellationPolicy,
        10000,
      ),
      faqText: text(b.faqText ?? old.faqText, 10000),
      grievanceContact: text(b.grievanceContact ?? old.grievanceContact, 1000),
      deliveryEstimate: text(b.deliveryEstimate ?? old.deliveryEstimate, 200),
      deliveryMinDays,
      deliveryMaxDays,
      orderEmail,
      orderEmailsEnabled: !!b.orderEmailsEnabled,
      name: text(b.name, 80),
      tagline: text(b.tagline, 160),
      description: text(b.description, 1000),
      email: text(b.email),
      phone: text(b.phone, 30),
      shippingPolicy: text(b.shippingPolicy, 5000),
      returnPolicy: text(b.returnPolicy, 5000),
      shippingFee: b.shippingFee,
      freeShippingThreshold: b.freeShippingThreshold,
      codEnabled: !!b.codEnabled,
      paymentProvider: b.paymentProvider || "",
      cashfreeInitialized: getSettings().cashfreeInitialized,
    };
    db.prepare("UPDATE settings SET value=? WHERE id=1").run(
      JSON.stringify(settings),
    );
    res.json({ success: true });
  } catch (e) {
    next(e);
  }
});
app.post("/api/admin/mail/retry", (req, res) => {
  retryOrderEmails();
  res.json({ success: true });
});
app.post("/api/admin/password", rateLimit, (req, res) => {
  const account: any = db.prepare("SELECT * FROM admins LIMIT 1").get();
  const [salt, hash] = account.password.split(":");
  if (
    !timingSafeEqual(
      Buffer.from(hash, "hex"),
      scryptSync(text(req.body.current, 256), salt, 64),
    )
  )
    return res.status(400).json({ error: "Current password is incorrect." });
  const password = text(req.body.password, 256);
  if (password.length < 12)
    return res.status(400).json({ error: "Use at least 12 characters." });
  db.prepare("UPDATE admins SET password=? WHERE id=?").run(
    hashPassword(password),
    account.id,
  );
  db.prepare("DELETE FROM sessions WHERE token!=?").run(tokenHash(token(req)));
  res.json({ success: true });
});
app.post("/api/admin/orders/:id/cancellation", async (req, res, next) => {
  if (req.body.action === "cancel") {
    try {
      return res.json(
        await cancelOrder(String(req.params.id), text(req.body.note, 500)),
      );
    } catch (error) {
      return next(error);
    }
  }
  try {
    db.exec("BEGIN IMMEDIATE");
    const o: any = db
      .prepare("SELECT * FROM orders WHERE id=?")
      .get(String(req.params.id));
    if (
      !o ||
      (req.body.action === "reject" && !o.cancellation_requested_at) ||
      !["NEW", "CONFIRMED"].includes(o.status)
    )
      fail("No active cancellation request for this order.");
    if (["PENDING", "TERMINATING"].includes(o.refund_status))
      fail(
        "Automatic gateway processing is in progress. Check its status before making a manual change.",
      );
    const note = text(req.body.note, 500);
    if (note.length < 3) fail("Add a resolution note or provider reference.");
    if (req.body.action === "reject")
      db.prepare(
        "UPDATE orders SET cancellation_requested_at=NULL,cancellation_resolution=? WHERE id=?",
      ).run("Request declined: " + note, o.id);
    else if (req.body.action === "complete") {
      if (o.payment_method !== "COD" && req.body.gatewayHandled !== true)
        fail(
          "Confirm the refund or payment-session termination in the gateway dashboard first.",
        );
      for (const item of JSON.parse(o.items))
        db.prepare("UPDATE products SET stock=stock+? WHERE id=?").run(
          item.quantity,
          item.productId,
        );
      db.prepare(
        "UPDATE orders SET status='CANCELLED',payment_status=?,cancellation_requested_at=NULL,cancellation_resolution=?,refund_reference=? WHERE id=?",
      ).run(
        o.payment_status === "PAID" ? "REFUNDED" : o.payment_status,
        "Cancellation completed by store: " + note,
        o.payment_status === "PAID" ? note : "",
        o.id,
      );
    } else fail("Choose a valid resolution.");
    db.exec("COMMIT");
    res.json({ success: true });
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {}
    next(error);
  }
});
app.patch("/api/admin/orders/:id", async (req, res, next) => {
  if (req.body.status === "CANCELLED") {
    try {
      return res.json(
        await cancelOrder(
          String(req.params.id),
          text(req.body.note, 500) || "Cancelled by store administrator",
        ),
      );
    } catch (error) {
      return next(error);
    }
  }
  try {
    db.exec("BEGIN IMMEDIATE");
    const o: any = db
      .prepare("SELECT * FROM orders WHERE id=?")
      .get(String(req.params.id));
    if (!o) fail("Order not found.");
    const transitions: Record<string, string[]> = {
      NEW: ["CONFIRMED", "CANCELLED"],
      CONFIRMED: ["SHIPPED", "CANCELLED"],
      SHIPPED: ["DELIVERED"],
      DELIVERED: [],
      CANCELLED: [],
    };
    const status = req.body.status || o.status;
    if (o.cancellation_requested_at && status === "SHIPPED")
      fail("Resolve the customer cancellation request before shipping.");
    if (status !== o.status && !transitions[o.status]?.includes(status))
      fail("This order status transition is not allowed.");
    if (
      status === "CONFIRMED" &&
      o.payment_method !== "COD" &&
      o.payment_status !== "PAID"
    )
      fail("Online payment has not been verified.");
    if (
      status === "CANCELLED" &&
      o.payment_method === "cashfree" &&
      o.status !== "CANCELLED"
    )
      fail(
        "Cashfree orders can only be cancelled after the gateway confirms expiry. Refresh their payment status first.",
      );
    if (status === "CANCELLED" && o.payment_status === "PAID")
      fail(
        "Paid orders require a refund through the payment provider before cancellation.",
      );
    if (status === "CANCELLED" && o.status !== "CANCELLED")
      for (const item of JSON.parse(o.items))
        db.prepare("UPDATE products SET stock=stock+? WHERE id=?").run(
          item.quantity,
          item.productId,
        );
    db.prepare(
      "UPDATE orders SET status=?,tracking=?,payment_status=? WHERE id=?",
    ).run(
      status,
      text(req.body.tracking, 200),
      status === "DELIVERED" && o.payment_method === "COD"
        ? "PAID"
        : o.payment_status,
      o.id,
    );
    db.exec("COMMIT");
    res.json({ success: true });
  } catch (e) {
    db.exec("ROLLBACK");
    next(e);
  }
});
app.post(
  "/api/orders",
  guestCheckout,
  rateLimit,
  wrap(async (req: Request, res: Response) => {
    const b = req.body,
      key = text(req.headers["idempotency-key"], 100);
    if (!/^[a-zA-Z0-9-]{16,100}$/.test(key))
      fail("A valid checkout request key is required.");
    const existing: any = db
      .prepare("SELECT * FROM orders WHERE idempotency_key=?")
      .get(key);
    if (existing && !canReadOrder(req, existing))
      return res.status(404).json({ error: "Order not found." });
    if (existing) {
      if (
        existing.status === "NEW" &&
        !existing.payment_url &&
        !existing.payment_session
      )
        return res.status(409).json({
          error: "Payment setup is still pending. Please wait before retrying.",
        });
      return res.json({
        order: {
          id: existing.id,
          number: existing.number,
          total: existing.total,
          status: existing.status,
        },
        redirectUrl: existing.status === "NEW" ? existing.payment_url : null,
        payment:
          existing.payment_session &&
          existing.payment_status !== "PAID" &&
          existing.status !== "CANCELLED"
            ? {
                provider: existing.payment_method,
                sessionId: existing.payment_session,
                mode: existing.payment_mode,
              }
            : null,
      });
    }
    const customer = text(b.customer, 120),
      phone = text(b.phone, 10),
      address = text(b.address, 500),
      city = text(b.city, 100),
      state = text(b.state, 100),
      pincode = text(b.pincode, 6),
      email = text(b.email, 200).toLowerCase();
    if (
      customer.length < 2 ||
      !/^[6-9]\d{9}$/.test(phone) ||
      address.length < 8 ||
      !city ||
      !state ||
      !/^[1-9]\d{5}$/.test(pincode) ||
      !email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    )
      fail("Please provide valid delivery details.");
    if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30)
      fail("Your bag is empty or too large.");
    const settings = getSettings(),
      method = text(b.paymentMethod, 80),
      provider = paymentProviders.get(method);
    if (
      method === "COD"
        ? !settings.codEnabled
        : !provider || settings.paymentProvider !== method
    )
      fail("This payment method is unavailable.");
    const id = randomUUID(),
      number = "SS-" + randomBytes(16).toString("hex").toUpperCase();
    let total = 0;
    db.exec("BEGIN IMMEDIATE");
    try {
      const quantities = new Map<string, number>();
      for (const item of b.items) {
        if (
          !Number.isInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > 50
        )
          fail("Quantity must be between 1 and 50.");
        quantities.set(
          String(item.productId),
          (quantities.get(String(item.productId)) || 0) + item.quantity,
        );
      }
      const items = [...quantities].map(([productId, quantity]) => {
        const p: any = db
          .prepare("SELECT * FROM products WHERE id=? AND published=1")
          .get(productId);
        if (!p || p.is_sample || quantity > 50 || p.stock < quantity)
          fail("An item is no longer available in the requested quantity.");
        db.prepare("UPDATE products SET stock=stock-? WHERE id=?").run(
          quantity,
          productId,
        );
        total += p.price * quantity;
        return {
          productId,
          name: p.name,
          price: p.price,
          quantity,
          image: p.image,
        };
      });
      total +=
        settings.freeShippingThreshold > 0 &&
        total >= settings.freeShippingThreshold
          ? 0
          : settings.shippingFee;
      db.prepare(
        "INSERT INTO orders (id,number,customer,email,phone,address,city,state,pincode,items,total,payment_method,payment_status,status,created_at,idempotency_key,customer_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      ).run(
        id,
        number,
        customer,
        email,
        phone,
        address,
        city,
        state,
        pincode,
        JSON.stringify(items),
        total,
        method,
        "PENDING",
        method === "COD" ? "CONFIRMED" : "NEW",
        new Date().toISOString(),
        key,
        res.locals.customer?.id || null,
      );
      grantOrder(res.locals.guest, id);
      enqueueOrderEmail(id);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    let redirectUrl: string | null = null;
    let onlinePayment: any = null;
    if (provider) {
      try {
        const payment = await provider.createPayment({
          orderId: id,
          amount: total,
          currency: "INR",
          idempotencyKey: key,
          customer: { name: customer, email, phone },
          returnUrl: `${process.env.APP_ORIGIN || "http://localhost:" + (process.env.PORT || 3000)}/payment-return?order_id=${id}`,
        });
        if (
          !payment.reference ||
          (!payment.sessionId && !payment.redirectUrl?.startsWith("https://"))
        )
          throw new Error("Invalid payment response");
        db.prepare(
          "UPDATE orders SET payment_reference=?,payment_url=?,payment_session=?,payment_mode=? WHERE id=?",
        ).run(
          payment.reference,
          payment.redirectUrl || null,
          payment.sessionId || null,
          payment.mode || null,
          id,
        );
        redirectUrl = payment.redirectUrl || null;
        if (payment.sessionId)
          onlinePayment = {
            provider: method,
            sessionId: payment.sessionId,
            mode: payment.mode,
          };
      } catch (paymentError: any) {
        const networkCode = paymentError?.cause?.code;
        console.error("Payment session creation failed", {
          provider: method,
          orderId: id,
          gatewayStatus: paymentError?.gatewayStatus,
          gatewayCode: paymentError?.gatewayCode,
          networkCode:
            typeof networkCode === "string" ? networkCode : undefined,
          errorType: paymentError?.name,
        });
        db.exec("BEGIN IMMEDIATE");
        try {
          const o: any = db.prepare("SELECT * FROM orders WHERE id=?").get(id);
          for (const item of JSON.parse(o.items))
            db.prepare("UPDATE products SET stock=stock+? WHERE id=?").run(
              item.quantity,
              item.productId,
            );
          db.prepare(
            "UPDATE orders SET status='CANCELLED',payment_status='FAILED' WHERE id=?",
          ).run(id);
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
        return res.status(502).json({
          error:
            (paymentError?.publicMessage ||
              "Could not connect to the payment provider. Please try again shortly or choose COD.") +
            " This checkout attempt was cancelled and its stock reservation released.",
        });
      }
    }
    res.status(201).json({
      order: {
        id,
        number,
        total,
        status: method === "COD" ? "CONFIRMED" : "NEW",
      },
      redirectUrl,
      payment: onlinePayment,
    });
  }),
);
const paymentChecks = new Map<string, number>();
app.get(
  "/api/orders/:id/status",
  requireOrderViewer,
  wrap(async (req: Request, res: Response) => {
    let o: any = db
      .prepare("SELECT * FROM orders WHERE id=?")
      .get(String(req.params.id));
    res.setHeader("Cache-Control", "no-store");
    if (!o || !canReadOrder(req, o))
      return res.status(404).json({ error: "Order not found." });
    const provider = paymentProviders.get(o.payment_method);
    if (
      provider?.getPayment &&
      o.payment_status !== "PAID" &&
      o.status !== "CANCELLED" &&
      Date.now() - (paymentChecks.get(o.id) || 0) > 4000
    ) {
      if (paymentChecks.size >= 10000) {
        for (const [id, checked] of paymentChecks)
          if (Date.now() - checked > 4000) paymentChecks.delete(id);
      }
      if (paymentChecks.size >= 10000)
        return res.status(429).json({ error: "Please try again shortly." });
      paymentChecks.set(o.id, Date.now());
      const result = await provider.getPayment(o.id);
      if (
        result.reference !== o.payment_reference ||
        result.amount !== o.total ||
        result.currency !== "INR"
      )
        fail("Gateway order verification failed.");
      db.exec("BEGIN IMMEDIATE");
      try {
        o = db.prepare("SELECT * FROM orders WHERE id=?").get(o.id);
        if (result.status === "PAID" && o.payment_status !== "PAID")
          db.prepare(
            "UPDATE orders SET payment_status='PAID',status=CASE WHEN status='CANCELLED' THEN status ELSE 'CONFIRMED' END WHERE id=?",
          ).run(o.id);
        else if (
          result.status === "EXPIRED" &&
          o.payment_status !== "PAID" &&
          o.status !== "CANCELLED"
        ) {
          for (const item of JSON.parse(o.items))
            db.prepare("UPDATE products SET stock=stock+? WHERE id=?").run(
              item.quantity,
              item.productId,
            );
          db.prepare(
            "UPDATE orders SET status='CANCELLED',payment_status='FAILED' WHERE id=?",
          ).run(o.id);
        }
        enqueueOrderEmail(o.id);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      o = db.prepare("SELECT * FROM orders WHERE id=?").get(o.id);
    }
    res.json({
      order: {
        id: o.id,
        number: o.number,
        total: o.total,
        status: o.status,
        paymentStatus: o.payment_status,
        paymentMethod: o.payment_method,
        tracking: o.tracking,
        cancellationRequestedAt: o.cancellation_requested_at,
        cancellationReason: o.cancellation_reason,
        cancellationResolution: o.cancellation_resolution,
        refundReference: o.refund_reference,
        refundStatus: o.refund_status,
        delivery: {
          name: o.customer,
          phone: o.phone,
          address: o.address,
          city: o.city,
          state: o.state,
          pincode: o.pincode,
        },
        createdAt: o.created_at,
        items: JSON.parse(o.items),
      },
      payment:
        o.payment_session &&
        o.status !== "CANCELLED" &&
        o.payment_status !== "PAID"
          ? {
              provider: o.payment_method,
              sessionId: o.payment_session,
              mode: o.payment_mode,
            }
          : null,
    });
  }),
);
app.post(
  "/api/orders/:id/cancel",
  requireOrderViewer,
  rateLimit,
  (req, res, next) => {
    try {
      db.exec("BEGIN IMMEDIATE");
      const o: any = db
        .prepare("SELECT * FROM orders WHERE id=?")
        .get(String(req.params.id));
      if (!o || !canReadOrder(req, o)) {
        db.exec("ROLLBACK");
        return res.status(404).json({ error: "Order not found." });
      }
      if (o.status === "CANCELLED") {
        db.exec("COMMIT");
        return res.json({ cancelled: true });
      }
      if (!["NEW", "CONFIRMED"].includes(o.status))
        fail(
          "This order has already shipped or been delivered. Contact support for help.",
        );
      const reason = text(req.body.reason, 500);
      if (reason.length < 3) fail("Please provide a cancellation reason.");
      if (o.payment_method === "COD" && o.payment_status !== "PAID") {
        for (const item of JSON.parse(o.items))
          db.prepare("UPDATE products SET stock=stock+? WHERE id=?").run(
            item.quantity,
            item.productId,
          );
        db.prepare(
          "UPDATE orders SET status='CANCELLED',cancellation_reason=? WHERE id=?",
        ).run(reason, o.id);
        db.exec("COMMIT");
        return res.json({ cancelled: true });
      }
      db.prepare(
        "UPDATE orders SET cancellation_requested_at=COALESCE(cancellation_requested_at,?),cancellation_reason=?,cancellation_resolution='' WHERE id=?",
      ).run(new Date().toISOString(), reason, o.id);
      db.exec("COMMIT");
      res.json({ cancelled: false, requested: true });
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {}
      next(error);
    }
  },
);
app.post("/api/contact", rateLimit, (req, res) => {
  const name = text(req.body.name, 120),
    email = text(req.body.email, 200),
    message = text(req.body.message, 4000);
  if (
    name.length < 2 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    message.length < 10
  )
    return res.status(400).json({
      error:
        "Enter your name, valid email, and a message of at least 10 characters.",
    });
  db.prepare("INSERT INTO messages VALUES (?,?,?,?,?)").run(
    randomUUID(),
    name,
    email,
    message,
    new Date().toISOString(),
  );
  res.status(201).json({ success: true });
});
app.use("/api", (_req, res) =>
  res.status(404).json({ error: "Endpoint not found." }),
);
app.use((error: any, _req: Request, res: Response, _next: NextFunction) => {
  if (String(error.message).includes("UNIQUE constraint"))
    return res
      .status(409)
      .json({ error: "That URL slug or request already exists." });
  res.status(error.status || 500).json({
    error: error.status
      ? error.message
      : "Something went wrong. Please try again.",
  });
});
if (process.env.NODE_ENV !== "test") {
  startMailer();
  startCancellationReconciliation();
  if (!production) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: {
        middlewareMode: true,
        fs: {
          deny: [
            ".env",
            ".env.*",
            "*.{crt,pem}",
            "**/.git/**",
            "**/data/**",
            dataDir + "/**",
            "**/bootstrap-admin.txt",
          ],
        },
      },
      appType: "custom",
    });
    app.use(vite.middlewares);
    app.get("*", async (req, res, next) => {
      try {
        const seo = seoForPath(req.path);
        const template = await vite.transformIndexHtml(
          req.originalUrl,
          readFileSync("index.html", "utf8"),
        );
        res.status(seo.status).type("html").send(renderSeoHTML(template, seo));
      } catch (error) {
        next(error);
      }
    });
  } else {
    app.use(
      express.static(path.resolve("dist"), {
        index: false,
        setHeaders(res, file) {
          if (file.endsWith("/sw.js") || file.endsWith(".webmanifest"))
            res.setHeader("Cache-Control", "no-cache");
          else if (file.includes("/assets/"))
            res.setHeader(
              "Cache-Control",
              "public, max-age=31536000, immutable",
            );
          else if (/\.(webp|jpg|png|ico|woff2)$/.test(file))
            res.setHeader("Cache-Control", "public, max-age=86400");
        },
      }),
    );
    app.get("*", (req, res) => {
      const seo = seoForPath(req.path);
      res
        .status(seo.status)
        .type("html")
        .send(renderSeoHTML(readFileSync("dist/index.html", "utf8"), seo));
    });
  }
  app.listen(
    Number(process.env.PORT) || 3000,
    process.env.HOST || "127.0.0.1",
    () =>
      console.log(
        "ShiftStore running at http://localhost:" + (process.env.PORT || 3000),
      ),
  );
}
