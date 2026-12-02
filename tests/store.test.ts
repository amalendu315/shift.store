import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
process.env.NODE_ENV = "test";
process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "shiftstore-test-"));
process.env.ADMIN_EMAIL = "test@example.com";
process.env.ADMIN_DEFAULT_PASSWORD = "test-only-password-2026";
const { app } = await import("../server.ts");
const { db } = await import("../backend/db.ts");
const { paymentProviders } = await import("../backend/payments.ts");
let server: any,
  base: string,
  cookie: string,
  id: string,
  customerCookie: string;
async function request(
  route: string,
  method = "GET",
  body?: any,
  authorized = false,
  headers: Record<string, string> = {},
) {
  const res = await fetch(base + "/api" + route, {
    method,
    headers: {
      "Content-Type": "application/json",
      cookie: authorized
        ? `${cookie}; ${customerCookie}`
        : customerCookie || "",
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json(), headers: res.headers };
}
const product = {
  name: "Test object",
  slug: "test-object",
  description: "Only a test",
  category: "Objects",
  price: 279900,
  compare_price: 300000,
  stock: 5,
  image: "",
  published: true,
  featured: false,
};
const delivery = {
  customer: "Test Customer",
  email: "test@example.com",
  phone: "9000000000",
  address: "Test address 123",
  city: "Test City",
  state: "Test State",
  pincode: "700001",
  paymentMethod: "COD",
};
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  const registered = await request("/customer/register", "POST", {
    name: "Test Buyer",
    email: "buyer@example.com",
    password: "customer-test-password",
  });
  assert.equal(registered.status, 200);
  customerCookie = registered.headers.get("set-cookie")!.split(";")[0];
});
after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});
test("starts empty and denies unauthenticated admin access", async () => {
  assert.equal((await request("/store")).data.products.length, 0);
  assert.equal((await request("/admin/data")).status, 401);
  assert.equal((await request("/admin/products", "POST", product)).status, 401);
  assert.equal(
    (
      await request("/admin/login", "POST", {
        email: "test@example.com",
        password: "wrong",
      })
    ).status,
    401,
  );
});
test("admin login, create product and public catalog read", async () => {
  const login = await request("/admin/login", "POST", {
    email: "test@example.com",
    password: "test-only-password-2026",
  });
  assert.equal(login.status, 200);
  assert.match(login.headers.get("set-cookie")!, /HttpOnly/);
  cookie = login.headers.get("set-cookie")!.split(";")[0];
  const result = await request("/admin/products", "POST", product, true);
  assert.equal(result.status, 201);
  id = result.data.id;
  assert.equal((await request("/store")).data.products[0].price, 279900);
  assert.equal(
    (await request("/admin/products", "POST", product, true)).status,
    409,
  );
});
test("server prices ignore client tampering, reserves inventory, and deduplicates checkout", async () => {
  const key = randomUUID(),
    payload = {
      ...delivery,
      items: [{ productId: id, quantity: 2, price: 1 }],
    };
  const order = await request("/orders", "POST", payload, false, {
    "Idempotency-Key": key,
  });
  assert.equal(order.status, 201);
  assert.equal(order.data.order.total, 559800);
  assert.equal((await request("/store")).data.products[0].stock, 3);
  const retry = await request("/orders", "POST", payload, false, {
    "Idempotency-Key": key,
  });
  assert.equal(retry.data.order.id, order.data.order.id);
  assert.equal((await request("/store")).data.products[0].stock, 3);
});
test("rejects invalid quantities, stock overruns, unpublished products and unknown payment providers", async () => {
  for (const quantity of [-1, 0, 4, 51, 1.5])
    assert.equal(
      (
        await request(
          "/orders",
          "POST",
          { ...delivery, items: [{ productId: id, quantity }] },
          false,
          { "Idempotency-Key": randomUUID() },
        )
      ).status,
      400,
    );
  assert.equal(
    (
      await request(
        "/orders",
        "POST",
        {
          ...delivery,
          paymentMethod: "FAKE",
          items: [{ productId: id, quantity: 1 }],
        },
        false,
        { "Idempotency-Key": randomUUID() },
      )
    ).status,
    400,
  );
  assert.equal((await request("/store")).data.products[0].stock, 3);
  await request(
    "/admin/products/" + id,
    "PATCH",
    { ...product, stock: 3, published: false },
    true,
  );
  assert.equal((await request("/store")).data.products.length, 0);
  assert.equal(
    (
      await request(
        "/orders",
        "POST",
        { ...delivery, items: [{ productId: id, quantity: 1 }] },
        false,
        { "Idempotency-Key": randomUUID() },
      )
    ).status,
    400,
  );
  await request(
    "/admin/products/" + id,
    "PATCH",
    { ...product, stock: 3 },
    true,
  );
});
test("invalid order transitions fail, cancellation restores stock once", async () => {
  const orders = (await request("/admin/data", "GET", undefined, true)).data
    .orders;
  const idOrder = orders[0].id;
  assert.equal(
    (
      await request(
        "/admin/orders/" + idOrder,
        "PATCH",
        { status: "DELIVERED" },
        true,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        "/admin/orders/" + idOrder,
        "PATCH",
        { status: "CANCELLED" },
        true,
      )
    ).status,
    200,
  );
  assert.equal((await request("/store")).data.products[0].stock, 5);
  await request(
    "/admin/orders/" + idOrder,
    "PATCH",
    { status: "CANCELLED" },
    true,
  );
  assert.equal((await request("/store")).data.products[0].stock, 5);
  assert.equal(
    (
      await request(
        "/admin/orders/" + idOrder,
        "PATCH",
        { status: "CONFIRMED" },
        true,
      )
    ).status,
    400,
  );
});
test("cross-origin writes are blocked and messages are persistent", async () => {
  assert.equal(
    (
      await request("/admin/settings", "PATCH", {}, true, {
        Origin: "https://evil.example",
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await request("/contact", "POST", {
        name: "Test Person",
        email: "test@example.com",
        message: "A customer message for the team.",
      })
    ).status,
    201,
  );
  assert.equal(
    (await request("/admin/data", "GET", undefined, true)).data.messages.length,
    1,
  );
});
test("online provider verifies matching payments, deduplicates webhooks and never downgrades paid orders", async () => {
  paymentProviders.set("test", {
    id: "test",
    label: "Test provider",
    async createPayment(input) {
      return {
        reference: "ref-" + input.orderId,
        redirectUrl: "https://example.com/checkout",
      };
    },
    async verifyWebhook(body, headers) {
      if (headers["x-signature"] !== "valid")
        throw Object.assign(new Error("Invalid signature"), { status: 400 });
      return JSON.parse(body.toString());
    },
  });
  const settings = (await request("/admin/data", "GET", undefined, true)).data
    .settings;
  await request(
    "/admin/settings",
    "PATCH",
    { ...settings, paymentProvider: "test" },
    true,
  );
  const checkout = await request(
    "/orders",
    "POST",
    {
      ...delivery,
      paymentMethod: "test",
      items: [{ productId: id, quantity: 1 }],
    },
    false,
    { "Idempotency-Key": randomUUID() },
  );
  assert.equal(checkout.status, 201);
  assert.equal(checkout.data.redirectUrl, "https://example.com/checkout");
  const orderId = checkout.data.order.id;
  assert.equal(
    (
      await request(
        "/admin/orders/" + orderId,
        "PATCH",
        { status: "CONFIRMED" },
        true,
      )
    ).status,
    400,
  );
  const event = {
    eventId: "event-1",
    orderId,
    reference: "ref-" + orderId,
    amount: 279900,
    currency: "INR",
    status: "PAID",
  };
  assert.equal(
    (await request("/payments/webhook/test", "POST", event)).status,
    400,
  );
  assert.equal(
    (
      await request(
        "/payments/webhook/test",
        "POST",
        { ...event, amount: 1 },
        false,
        { "x-signature": "valid" },
      )
    ).status,
    500,
  );
  assert.equal(
    (
      await request("/payments/webhook/test", "POST", event, false, {
        "x-signature": "valid",
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request("/payments/webhook/test", "POST", event, false, {
        "x-signature": "valid",
      })
    ).status,
    200,
  );
  await request(
    "/payments/webhook/test",
    "POST",
    { ...event, eventId: "event-2", status: "FAILED" },
    false,
    { "x-signature": "valid" },
  );
  const order = (
    await request("/admin/data", "GET", undefined, true)
  ).data.orders.find((o: any) => o.id === orderId);
  assert.equal(order.payment_status, "PAID");
  assert.equal(order.status, "CONFIRMED");
});
test("uploads require authentication and reject executable file types", async () => {
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=";
  assert.equal(
    (await request("/admin/uploads", "POST", { data: png })).status,
    401,
  );
  assert.equal(
    (
      await request(
        "/admin/uploads",
        "POST",
        {
          data: Buffer.from('<svg onload="alert(1)"></svg>').toString("base64"),
        },
        true,
      )
    ).status,
    400,
  );
  const upload = await request("/admin/uploads", "POST", { data: png }, true);
  assert.equal(upload.status, 201);
  assert.match(upload.data.url, /^\/uploads\/.*\.png$/);
  const imageResponse = await fetch(base + upload.data.url);
  assert.equal(imageResponse.status, 200);
  assert.match(imageResponse.headers.get("content-type")!, /image\/png/);
});
test("online checkout retries reuse the provider payment URL", async () => {
  const row: any = db
    .prepare("SELECT * FROM orders WHERE payment_method='test' LIMIT 1")
    .get();
  db.prepare(
    "UPDATE orders SET status='NEW', payment_status='PENDING' WHERE id=?",
  ).run(row.id);
  const result = await request("/orders", "POST", {}, false, {
    "Idempotency-Key": row.idempotency_key,
  });
  assert.equal(result.data.redirectUrl, "https://example.com/checkout");
  db.prepare(
    "UPDATE orders SET status='CONFIRMED',payment_status='PAID' WHERE id=?",
  ).run(row.id);
});
test("partial invalid carts roll back inventory and concurrent orders cannot oversell", async () => {
  const before = (await request("/store")).data.products[0].stock;
  const invalid = await request(
    "/orders",
    "POST",
    {
      ...delivery,
      items: [
        { productId: id, quantity: 1 },
        { productId: "does-not-exist", quantity: 1 },
      ],
    },
    false,
    { "Idempotency-Key": randomUUID() },
  );
  assert.equal(invalid.status, 400);
  assert.equal((await request("/store")).data.products[0].stock, before);
  const results = await Promise.all(
    [1, 2].map(() =>
      request(
        "/orders",
        "POST",
        { ...delivery, items: [{ productId: id, quantity: 3 }] },
        false,
        { "Idempotency-Key": randomUUID() },
      ),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 400]);
  assert.equal((await request("/store")).data.products[0].stock, before - 3);
});
test("provider creation failure cancels the order and releases inventory", async () => {
  paymentProviders.set("broken", {
    id: "broken",
    label: "Broken gateway",
    async createPayment() {
      throw new Error("provider offline");
    },
    async verifyWebhook() {
      throw new Error("not called");
    },
  });
  const settings = (await request("/admin/data", "GET", undefined, true)).data
    .settings;
  await request(
    "/admin/settings",
    "PATCH",
    { ...settings, paymentProvider: "broken" },
    true,
  );
  const before = (await request("/store")).data.products[0].stock;
  const result = await request(
    "/orders",
    "POST",
    {
      ...delivery,
      paymentMethod: "broken",
      items: [{ productId: id, quantity: 1 }],
    },
    false,
    { "Idempotency-Key": randomUUID() },
  );
  assert.equal(result.status, 502);
  assert.equal((await request("/store")).data.products[0].stock, before);
  const row: any = db
    .prepare("SELECT * FROM orders WHERE payment_method='broken'")
    .get();
  assert.equal(row.status, "CANCELLED");
  assert.equal(row.payment_status, "FAILED");
});
test("settings and products are durable SQLite records, logout revokes the session", async () => {
  assert.equal(
    (db.prepare("SELECT COUNT(*) as n FROM products").get() as any).n,
    1,
  );
  assert.ok(
    (db.prepare("SELECT COUNT(*) as n FROM orders").get() as any).n > 0,
  );
  assert.equal(
    (await request("/admin/logout", "POST", undefined, true)).status,
    200,
  );
  assert.equal(
    (await request("/admin/data", "GET", undefined, true)).status,
    401,
  );
});

test("customer orders require a session and cannot cross account boundaries", async () => {
  const own = await request("/customer/orders");
  assert.equal(own.status, 200);
  assert.ok(own.data.orders.length);
  const orderId = own.data.orders[0].id;
  const row: any = db.prepare("SELECT * FROM orders WHERE id=?").get(orderId);
  const status = await request("/orders/" + orderId + "/status");
  assert.equal(status.status, 200);
  assert.ok(status.data.order.delivery.address);
  assert.equal(
    (await request("/customer/orders", "GET", undefined, false, { cookie: "" }))
      .status,
    401,
  );
  assert.equal(
    (
      await request("/orders/" + orderId + "/status", "GET", undefined, false, {
        cookie: "",
        "X-Order-Token": row.idempotency_key,
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await request(
        "/orders",
        "POST",
        { ...delivery, email: "", items: [{ productId: id, quantity: 1 }] },
        false,
        { cookie: "", "Idempotency-Key": randomUUID() },
      )
    ).status,
    400,
  );
  const other = await request("/customer/register", "POST", {
    name: "Another Buyer",
    email: "another@example.com",
    password: "another-test-password",
  });
  const otherCookie = other.headers.get("set-cookie")!.split(";")[0];
  assert.deepEqual(
    (
      await request("/customer/orders", "GET", undefined, false, {
        cookie: otherCookie,
      })
    ).data.orders,
    [],
  );
  assert.equal(
    (
      await request("/orders/" + orderId + "/status", "GET", undefined, false, {
        cookie: otherCookie,
        "X-Order-Token": row.idempotency_key,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request("/orders", "POST", delivery, false, {
        cookie: otherCookie,
        "Idempotency-Key": row.idempotency_key,
      })
    ).status,
    404,
  );
  await request("/customer/logout", "POST", {}, false, { cookie: otherCookie });
  assert.equal(
    (
      await request("/customer/orders", "GET", undefined, false, {
        cookie: otherCookie,
      })
    ).status,
    401,
  );
});
test("customer login persists identity, rejects bad passwords, and never claims legacy orders by email", async () => {
  assert.equal(
    (
      await request("/customer/login", "POST", {
        email: "buyer@example.com",
        password: "wrong",
      })
    ).status,
    401,
  );
  const login = await request("/customer/login", "POST", {
    email: "BUYER@example.com",
    password: "customer-test-password",
  });
  assert.equal(login.status, 200);
  assert.ok(!("password" in login.data.user));
  assert.match(login.headers.get("set-cookie")!, /HttpOnly/);
  assert.match(login.headers.get("set-cookie")!, /SameSite=Lax/);
  const fresh = login.headers.get("set-cookie")!.split(";")[0];
  const row: any = db.prepare("SELECT id FROM orders LIMIT 1").get();
  db.prepare("UPDATE orders SET customer_id=NULL,email=? WHERE id=?").run(
    "buyer@example.com",
    row.id,
  );
  assert.equal(
    (
      await request("/orders/" + row.id + "/status", "GET", undefined, false, {
        cookie: fresh,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request("/customer/register", "POST", {
        name: "Test Buyer",
        email: "buyer@example.com",
        password: "customer-test-password",
      })
    ).status,
    409,
  );
});

test("product galleries persist photo order, preserve cover compatibility, and reject unsafe images", async () => {
  const login = await request("/admin/login", "POST", {
    email: "test@example.com",
    password: "test-only-password-2026",
  });
  cookie = login.headers.get("set-cookie")!.split(";")[0];
  const images = [
    "https://example.com/front.jpg",
    "https://example.com/side.jpg",
  ];
  const created = await request(
    "/admin/products",
    "POST",
    { ...product, slug: "gallery-object", images },
    true,
  );
  assert.equal(created.status, 201);
  const stored = (await request("/store")).data.products.find(
    (p: any) => p.id === created.data.id,
  );
  assert.deepEqual(stored.images, images);
  assert.equal(stored.image, images[0]);
  const updated = await request(
    "/admin/products/" + created.data.id,
    "PATCH",
    { ...product, slug: "gallery-object", images: [images[1], images[0]] },
    true,
  );
  assert.equal(updated.status, 200);
  assert.equal(
    (await request("/store")).data.products.find(
      (p: any) => p.id === created.data.id,
    ).image,
    images[1],
  );
  assert.equal(
    (
      await request(
        "/admin/products",
        "POST",
        { ...product, slug: "unsafe", images: ["javascript:alert(1)"] },
        true,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        "/admin/products",
        "POST",
        { ...product, slug: "too-many", images: Array(11).fill(images[0]) },
        true,
      )
    ).status,
    400,
  );
});

test("order mail is private, queued once, retries failures and does not resend successful jobs", async () => {
  db.exec("DELETE FROM customer_order_emails");
  const { enqueueOrderEmail, processOrderEmails, retryOrderEmails } =
    await import("../backend/mailer.ts");
  const settings = JSON.parse(
    (db.prepare("SELECT value FROM settings WHERE id=1").get() as any).value,
  );
  db.prepare("UPDATE settings SET value=? WHERE id=1").run(
    JSON.stringify({
      ...settings,
      orderEmail: "orders@example.com",
      orderEmailsEnabled: true,
    }),
  );
  const row: any = db
    .prepare("SELECT * FROM orders WHERE payment_method='COD' LIMIT 1")
    .get();
  db.prepare("UPDATE orders SET status='CONFIRMED' WHERE id=?").run(row.id);
  enqueueOrderEmail(row.id);
  enqueueOrderEmail(row.id);
  assert.equal(
    (db.prepare("SELECT COUNT(*) n FROM order_emails").get() as any).n,
    1,
  );
  assert.equal((await request("/store")).data.settings.orderEmail, undefined);
  let attempts = 0;
  await processOrderEmails(async () => {
    attempts++;
    throw new Error("Test SMTP outage");
  });
  assert.equal(
    (db.prepare("SELECT attempts FROM order_emails").get() as any).attempts,
    1,
  );
  assert.equal(
    (db.prepare("SELECT sent_at FROM order_emails").get() as any).sent_at,
    null,
  );
  retryOrderEmails();
  await processOrderEmails(async (message) => {
    attempts++;
    assert.ok(["orders@example.com", row.email].includes(message.to));
    if (message.to === row.email) {
      assert.match(message.subject, /Order confirmed/);
      assert.match(
        message.text,
        /Track your order: http:\/\/localhost:3001\/orders/,
      );
      assert.doesNotMatch(message.text, /admin console/);
    }
    assert.ok(message.text.includes(row.number));
    assert.ok(message.text.includes(row.address));
  });
  await processOrderEmails(async () => {
    attempts++;
  });
  assert.equal(attempts, 4);
  assert.ok(
    (db.prepare("SELECT sent_at FROM order_emails").get() as any).sent_at,
  );
});

test("customer cancellation is owner-only, restores COD stock once, and requires gateway handling for paid orders", async () => {
  const register = await request("/customer/register", "POST", {
    name: "Cancel Buyer",
    email: "cancel@example.test",
    password: "cancel-test-password",
  });
  const buyer = register.headers.get("set-cookie")!.split(";")[0];
  const p: any = db
    .prepare("SELECT * FROM products WHERE slug='gallery-object'")
    .get();
  const checkout = async (method = "COD") =>
    request(
      "/orders",
      "POST",
      {
        ...delivery,
        paymentMethod: method,
        items: [{ productId: p.id, quantity: 1 }],
      },
      false,
      { cookie: buyer, "Idempotency-Key": randomUUID() },
    );
  const placed = await checkout();
  assert.equal(placed.status, 201);
  const id = placed.data.order.id;
  assert.equal(
    (
      await request(
        "/orders/" + id + "/cancel",
        "POST",
        { reason: "Changed mind" },
        false,
        { cookie: "" },
      )
    ).status,
    401,
  );
  const other = await request("/customer/register", "POST", {
    name: "Other Cancel Buyer",
    email: "othercancel@example.test",
    password: "cancel-test-password",
  });
  const otherCookie = other.headers.get("set-cookie")!.split(";")[0];
  assert.equal(
    (
      await request(
        "/orders/" + id + "/cancel",
        "POST",
        { reason: "Changed mind" },
        false,
        { cookie: otherCookie },
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        "/orders/" + id + "/cancel",
        "POST",
        { reason: "Changed mind" },
        false,
        { cookie: buyer },
      )
    ).data.cancelled,
    true,
  );
  await request(
    "/orders/" + id + "/cancel",
    "POST",
    { reason: "Retry" },
    false,
    { cookie: buyer },
  );
  assert.equal(
    (db.prepare("SELECT stock FROM products WHERE id=?").get(p.id) as any)
      .stock,
    p.stock,
  );
  const shipped = await checkout();
  db.prepare("UPDATE orders SET status='SHIPPED' WHERE id=?").run(
    shipped.data.order.id,
  );
  assert.equal(
    (
      await request(
        "/orders/" + shipped.data.order.id + "/cancel",
        "POST",
        { reason: "Too late" },
        false,
        { cookie: buyer },
      )
    ).status,
    400,
  );
  const paid = await checkout();
  db.prepare(
    "UPDATE orders SET payment_method='cashfree',payment_status='PAID' WHERE id=?",
  ).run(paid.data.order.id);
  const req = await request(
    "/orders/" + paid.data.order.id + "/cancel",
    "POST",
    { reason: "Please refund" },
    false,
    { cookie: buyer },
  );
  assert.equal(req.data.requested, true);
  assert.equal(
    (
      db
        .prepare("SELECT status FROM orders WHERE id=?")
        .get(paid.data.order.id) as any
    ).status,
    "CONFIRMED",
  );
  assert.equal(
    (
      await request(
        "/admin/orders/" + paid.data.order.id,
        "PATCH",
        { status: "SHIPPED" },
        true,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        "/admin/orders/" + paid.data.order.id + "/cancellation",
        "POST",
        { action: "complete", note: "refund-test" },
        true,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await request(
        "/admin/orders/" + paid.data.order.id + "/cancellation",
        "POST",
        { action: "complete", note: "refund-test", gatewayHandled: true },
        true,
      )
    ).status,
    200,
  );
  const final: any = db
    .prepare("SELECT * FROM orders WHERE id=?")
    .get(paid.data.order.id);
  assert.equal(final.status, "CANCELLED");
  assert.equal(final.payment_status, "REFUNDED");
  assert.equal(final.refund_reference, "refund-test");
  assert.equal(
    (
      await request(
        "/admin/orders/" + paid.data.order.id + "/cancellation",
        "POST",
        { action: "complete", note: "refund-test", gatewayHandled: true },
        true,
      )
    ).status,
    400,
  );
});

test("rich description is sanitized and persisted through the product API", async () => {
  const p: any = db
    .prepare("SELECT * FROM products WHERE slug='gallery-object'")
    .get();
  const result = await request(
    "/admin/products/" + p.id,
    "PATCH",
    {
      ...product,
      slug: "gallery-object",
      description_html:
        "<h2>Details</h2><ul><li>Easy care</li></ul><script>bad()</script>",
    },
    true,
  );
  assert.equal(result.status, 200);
  const stored = (await request("/store")).data.products.find(
    (x: any) => x.id === p.id,
  );
  assert.match(stored.description_html, /<h2>Details/);
  assert.doesNotMatch(stored.description_html, /script|bad\(\)/);
  assert.match(stored.description, /Easy care/);
});

test("cross-site browser writes are refused even without an Origin header", async () => {
  const result = await request(
    "/contact",
    "POST",
    {
      name: "Test",
      email: "test@example.test",
      message: "A valid test message",
    },
    false,
    { "Sec-Fetch-Site": "cross-site" },
  );
  assert.equal(result.status, 403);
});

test("automatic paid cancellation reuses the refund key and restores stock only once", async () => {
  const { cancelOrder } = await import("../backend/cancellations.ts");
  const original: any = db.prepare("SELECT * FROM orders LIMIT 1").get();
  const oid = randomUUID();
  const copy = {
    ...original,
    id: oid,
    number: oid,
    idempotency_key: oid,
    status: "CONFIRMED",
    payment_method: "refund-fixture",
    payment_status: "PAID",
    payment_reference: oid,
    cancellation_key: null,
    refund_status: "",
    cancellation_requested_at: null,
  };
  const columns = Object.keys(copy);
  db.prepare(
    `INSERT INTO orders (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})`,
  ).run(...columns.map((k) => copy[k]));
  let status: "PENDING" | "SUCCESS" = "PENDING";
  const keys: string[] = [];
  paymentProviders.set("refund-fixture", {
    id: "refund-fixture",
    label: "Fixture",
    mode: "sandbox",
    createPayment: async () => {
      throw new Error("unused");
    },
    verifyWebhook: async () => null,
    getPayment: async () => ({
      reference: oid,
      amount: copy.total,
      currency: "INR",
      status: "PAID",
    }),
    terminate: async () => {},
    refund: async (input) => {
      keys.push(input.refundId);
      return { reference: input.refundId, status };
    },
  });
  const items = JSON.parse(copy.items);
  const stock = (
    db
      .prepare("SELECT stock FROM products WHERE id=?")
      .get(items[0].productId) as any
  ).stock;
  await Promise.all([
    cancelOrder(oid, "Customer requested cancellation"),
    cancelOrder(oid, "Customer requested cancellation"),
  ]);
  assert.equal(keys.length, 1);
  assert.equal(
    (db.prepare("SELECT payment_status FROM orders WHERE id=?").get(oid) as any)
      .payment_status,
    "REFUND_PENDING",
  );
  status = "SUCCESS";
  await cancelOrder(oid, "Customer requested cancellation");
  await cancelOrder(oid, "Retry completed cancellation");
  assert.equal(new Set(keys).size, 1);
  assert.equal(keys.length, 2);
  assert.equal(
    (
      db
        .prepare("SELECT stock FROM products WHERE id=?")
        .get(items[0].productId) as any
    ).stock,
    stock + items[0].quantity,
  );
  assert.equal(
    (db.prepare("SELECT payment_status FROM orders WHERE id=?").get(oid) as any)
      .payment_status,
    "REFUNDED",
  );
  paymentProviders.delete("refund-fixture");
});

test("SEO does not expose private order data or index sample products", async () => {
  const { seoForPath, renderSeoHTML } = await import("../backend/seo.ts");
  const privatePage = seoForPath("/orders/private-order-id");
  assert.match(privatePage.robots, /noindex/);
  const html = renderSeoHTML(
    '<html><head><title>Old</title></head><body><div id="root"></div></body></html>',
    privatePage,
  );
  assert.doesNotMatch(html, /9000000000|Test address 123/);
  assert.equal(seoForPath("/products/nonexistent").status, 404);
});

test("public policy pages render safely, enter the sitemap and keep admin excluded", async () => {
  const { seoForPath, sitemap, renderSeoHTML } =
    await import("../backend/seo.ts");
  const { getSettings } = await import("../backend/db.ts");
  const original = getSettings();
  try {
    db.prepare("UPDATE settings SET value=? WHERE id=1").run(
      JSON.stringify({
        ...original,
        siteUrl: "https://shop.example.test",
        seoIndexingEnabled: true,
        termsPolicy: "## Example terms\nSafe text <script>alert(1)</script>",
      }),
    );
    for (const path of [
      "/return-policy",
      "/privacy-policy",
      "/terms-and-conditions",
      "/shipping-policy",
      "/cancellation-policy",
      "/faq",
    ]) {
      const seo = seoForPath(path);
      assert.equal(seo.status, 200);
      assert.equal(seo.robots, "index, follow");
      assert.equal(seo.canonical, "https://shop.example.test" + path);
      assert.match(sitemap(), new RegExp(path));
    }
    assert.match(seoForPath("/terms-and-conditions").content, /&lt;script&gt;/);
    for (const path of [
      "/admin",
      "/admin/products",
      "/account",
      "/orders/example",
    ]) {
      const seo = seoForPath(path);
      assert.match(seo.robots, /noindex/);
      assert.equal(seo.content, "");
      assert.equal(seo.canonical, "");
      assert.doesNotMatch(sitemap(), new RegExp(path));
      assert.match(
        renderSeoHTML(
          '<html><head></head><body><div id="root"></div></body></html>',
          seo,
        ),
        /name="robots" content="noindex/,
      );
    }
    const apiResponse = await request("/admin/products");
    assert.match(apiResponse.headers.get("x-robots-tag") || "", /noindex/);
    const robots = await (await fetch(base + "/robots.txt")).text();
    assert.doesNotMatch(robots, /Disallow: \/admin/);
    assert.match(robots, /Sitemap: https:\/\/shop.example.test\/sitemap.xml/);
  } finally {
    db.prepare("UPDATE settings SET value=? WHERE id=1").run(
      JSON.stringify(original),
    );
  }
});

test("guest checkout creates no account and tracking grants access to only one verified order", async () => {
  const count = (db.prepare("SELECT COUNT(*) n FROM customers").get() as any).n;
  const p: any = db
    .prepare("SELECT * FROM products WHERE slug='gallery-object'")
    .get();
  db.prepare("UPDATE products SET stock=stock+5 WHERE id=?").run(p.id);
  const key = randomUUID();
  const body = {
    ...delivery,
    email: "guest@example.test",
    items: [{ productId: p.id, quantity: 1 }],
  };
  const created = await request("/orders", "POST", body, false, {
    cookie: "",
    "Idempotency-Key": key,
  });
  assert.equal(created.status, 201);
  assert.match(created.data.order.number, /^SS-[A-F0-9]{32}$/);
  const guest = created.headers.get("set-cookie")!.split(";")[0];
  const oid = created.data.order.id;
  assert.equal(
    (db.prepare("SELECT COUNT(*) n FROM customers").get() as any).n,
    count,
  );
  assert.equal(
    (db.prepare("SELECT customer_id FROM orders WHERE id=?").get(oid) as any)
      .customer_id,
    null,
  );
  assert.equal(
    (
      await request("/orders/" + oid + "/status", "GET", undefined, false, {
        cookie: guest,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request("/orders/" + oid + "/status", "GET", undefined, false, {
        cookie: "",
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await request("/orders", "POST", body, false, {
        cookie: "",
        "Idempotency-Key": key,
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request("/orders", "POST", body, false, {
        cookie: guest,
        "Idempotency-Key": key,
      })
    ).data.order.id,
    oid,
  );
  const wrong = await request(
    "/orders/track",
    "POST",
    { reference: created.data.order.number, email: "wrong@example.test" },
    false,
    { cookie: "" },
  );
  assert.equal(wrong.status, 404);
  const tracked = await request(
    "/orders/track",
    "POST",
    {
      reference: created.data.order.number.toLowerCase(),
      email: "GUEST@example.test",
    },
    false,
    { cookie: "" },
  );
  assert.equal(tracked.status, 200);
  const otherBrowser = tracked.headers.get("set-cookie")!.split(";")[0];
  assert.equal(
    (
      await request("/orders/" + oid + "/status", "GET", undefined, false, {
        cookie: otherBrowser,
      })
    ).status,
    200,
  );
  const second = await request("/orders", "POST", body, false, {
    cookie: guest,
    "Idempotency-Key": randomUUID(),
  });
  assert.equal(second.status, 201);
  assert.equal(
    (
      await request(
        "/orders/" + second.data.order.id + "/status",
        "GET",
        undefined,
        false,
        { cookie: otherBrowser },
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        "/orders/" + second.data.order.id + "/cancel",
        "POST",
        { reason: "Not mine" },
        false,
        { cookie: otherBrowser },
      )
    ).status,
    404,
  );
  assert.equal(
    (
      await request(
        "/orders/" + oid + "/cancel",
        "POST",
        { reason: "Guest cancellation" },
        false,
        { cookie: otherBrowser },
      )
    ).data.cancelled,
    true,
  );
  assert.equal(
    (
      await request("/guest/forget", "POST", {}, false, {
        cookie: otherBrowser,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request("/orders/" + oid + "/status", "GET", undefined, false, {
        cookie: otherBrowser,
      })
    ).status,
    404,
  );
});

test("guest online checkout verifies payment and accepts an owner cancellation request", async () => {
  const { getSettings } = await import("../backend/db.ts");
  const original = getSettings();
  const providerId = "guest-online-fixture";
  paymentProviders.set(providerId, {
    id: providerId,
    label: "Guest payment fixture",
    mode: "sandbox",
    async createPayment(input) {
      assert.equal(input.customer?.email, "guest-online@example.test");
      return {
        reference: input.orderId,
        sessionId: "fixture-session",
        mode: "sandbox",
      };
    },
    async getPayment(orderId) {
      const row: any = db
        .prepare("SELECT total FROM orders WHERE id=?")
        .get(orderId);
      return {
        reference: orderId,
        amount: row.total,
        currency: "INR",
        status: "PAID",
      };
    },
    async verifyWebhook() {
      return null;
    },
  });
  try {
    db.prepare("UPDATE settings SET value=? WHERE id=1").run(
      JSON.stringify({ ...original, paymentProvider: providerId }),
    );
    const p: any = db
      .prepare("SELECT id FROM products WHERE slug='gallery-object'")
      .get();
    db.prepare("UPDATE products SET stock=stock+1 WHERE id=?").run(p.id);
    const created = await request(
      "/orders",
      "POST",
      {
        ...delivery,
        email: "guest-online@example.test",
        paymentMethod: providerId,
        items: [{ productId: p.id, quantity: 1 }],
      },
      false,
      { cookie: "", "Idempotency-Key": randomUUID() },
    );
    assert.equal(created.status, 201);
    assert.equal(created.data.payment.sessionId, "fixture-session");
    const guest = created.headers.get("set-cookie")!.split(";")[0];
    const oid = created.data.order.id;
    const verified = await request(
      `/orders/${oid}/status`,
      "GET",
      undefined,
      false,
      { cookie: guest },
    );
    assert.equal(verified.status, 200);
    assert.equal(verified.data.order.paymentStatus, "PAID");
    assert.equal(
      (
        await request(`/orders/${oid}/status`, "GET", undefined, false, {
          cookie: "",
        })
      ).status,
      401,
    );
    const cancelled = await request(
      `/orders/${oid}/cancel`,
      "POST",
      { reason: "Guest test request" },
      false,
      { cookie: guest },
    );
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.requested, true);
  } finally {
    db.prepare("UPDATE settings SET value=? WHERE id=1").run(
      JSON.stringify(original),
    );
    paymentProviders.delete(providerId);
  }
});

test("customer confirmations queue only confirmed orders and send independently of admin alerts", async () => {
  const { enqueueOrderEmail, processOrderEmails } =
    await import("../backend/mailer.ts");
  const { getSettings } = await import("../backend/db.ts");
  const original = getSettings();
  db.exec("DELETE FROM customer_order_emails");
  try {
    db.prepare("UPDATE settings SET value=? WHERE id=1").run(
      JSON.stringify({ ...original, orderEmailsEnabled: false }),
    );
    const row: any = db
      .prepare(
        "SELECT * FROM orders WHERE payment_method='cashfree' OR payment_method='test' LIMIT 1",
      )
      .get();
    const previous = { status: row.status, payment: row.payment_status };
    try {
      db.prepare(
        "UPDATE orders SET status='NEW',payment_status='PENDING' WHERE id=?",
      ).run(row.id);
      enqueueOrderEmail(row.id);
      assert.equal(
        (
          db
            .prepare("SELECT COUNT(*) n FROM customer_order_emails")
            .get() as any
        ).n,
        0,
      );
      db.prepare(
        "UPDATE orders SET status='CONFIRMED',payment_status='PAID' WHERE id=?",
      ).run(row.id);
      enqueueOrderEmail(row.id);
      enqueueOrderEmail(row.id);
      assert.equal(
        (
          db
            .prepare("SELECT COUNT(*) n FROM customer_order_emails")
            .get() as any
        ).n,
        1,
      );
      let sent = 0;
      await processOrderEmails(async (message) => {
        sent++;
        assert.equal(message.to, row.email);
        assert.match(message.text, /Payment received and verified/);
        assert.ok(message.text.includes(row.number));
        assert.ok(message.text.includes(JSON.parse(row.items)[0].name));
        assert.match(message.text, /No account or password/);
      });
      await processOrderEmails(async () => {
        sent++;
      });
      assert.equal(sent, 1);
    } finally {
      db.prepare("UPDATE orders SET status=?,payment_status=? WHERE id=?").run(
        previous.status,
        previous.payment,
        row.id,
      );
    }
  } finally {
    db.prepare("UPDATE settings SET value=? WHERE id=1").run(
      JSON.stringify(original),
    );
  }
});
