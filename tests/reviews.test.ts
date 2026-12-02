import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.NODE_ENV = "test";
process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "shift-reviews-test-"));
process.env.ADMIN_EMAIL = "reviews-admin@example.test";
process.env.ADMIN_DEFAULT_PASSWORD = "reviews-admin-password";
const { app } = await import("../server.ts");
const { db } = await import("../backend/db.ts");
let server: any;
let base: string;
let customerCookie = "";
let adminCookie = "";
const request = async (
  url: string,
  method = "GET",
  body?: unknown,
  cookie = "",
) => {
  const response = await fetch(base + "/api" + url, {
    method,
    headers: { "Content-Type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    data: await response.json(),
    cookie: response.headers.get("set-cookie") || "",
  };
};
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = "http://127.0.0.1:" + server.address().port;
  for (const [id, published, sample] of [
    ["review-product", 1, 0],
    ["draft-product", 0, 0],
    ["sample-product", 1, 1],
  ] as const)
    db.prepare(
      "INSERT INTO products(id,slug,name,description,category,price,stock,image,published,created_at,is_sample) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    ).run(
      id,
      id,
      id,
      "",
      "Home",
      10000,
      2,
      "",
      published,
      new Date().toISOString(),
      sample,
    );
});
after(async () => {
  await new Promise<void>((resolve) => server.close(resolve));
  db.close();
  rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
});
test("reviews require a customer and never expose draft products", async () => {
  assert.equal(
    (await request("/products/review-product/reviews")).data.summary.count,
    0,
  );
  assert.equal((await request("/products/draft-product/reviews")).status, 404);
  assert.equal(
    (
      await request("/products/review-product/reviews", "POST", {
        rating: 5,
        title: "Great find",
        body: "A useful review with enough detail.",
      })
    ).status,
    401,
  );
  const registered = await request("/customer/register", "POST", {
    name: "Review Buyer",
    email: "buyer@example.test",
    password: "customer-review-password",
  });
  assert.equal(registered.status, 200);
  customerCookie = registered.cookie.split(";")[0];
  assert.equal(
    (
      await request(
        "/products/sample-product/reviews",
        "POST",
        {
          rating: 5,
          title: "Sample",
          body: "A review that should never be published.",
        },
        customerCookie,
      )
    ).status,
    400,
  );
});
test("one customer review can be updated and removed by admin", async () => {
  const body = {
    rating: 5,
    title: "Well presented",
    body: "The product page has clear details and photos.",
  };
  assert.equal(
    (
      await request(
        "/products/review-product/reviews",
        "POST",
        body,
        customerCookie,
      )
    ).status,
    200,
  );
  let result = await request(
    "/products/review-product/reviews",
    "GET",
    undefined,
    customerCookie,
  );
  assert.equal(result.data.summary.count, 1);
  assert.equal(result.data.summary.average, 5);
  assert.equal(result.data.reviews[0].author, "Review");
  assert.equal(result.data.reviews[0].mine, true);
  const reviewId = result.data.reviews[0].id;
  assert.equal(
    (
      await request(
        "/products/review-product/reviews",
        "POST",
        { ...body, rating: 4 },
        customerCookie,
      )
    ).status,
    200,
  );
  result = await request("/products/review-product/reviews");
  assert.equal(result.data.summary.count, 1);
  assert.equal(result.data.summary.average, 4);
  assert.equal(result.data.reviews[0].id, reviewId);
  assert.equal(result.data.reviews[0].mine, false);
  assert.equal(
    (await request(`/admin/reviews/${reviewId}`, "DELETE")).status,
    401,
  );
  const loggedIn = await request("/admin/login", "POST", {
    email: "reviews-admin@example.test",
    password: "reviews-admin-password",
  });
  adminCookie = loggedIn.cookie.split(";")[0];
  assert.equal(
    (
      await request(
        `/admin/reviews/${reviewId}`,
        "DELETE",
        undefined,
        adminCookie,
      )
    ).status,
    200,
  );
  assert.equal(
    (await request("/products/review-product/reviews")).data.summary.count,
    0,
  );
});
