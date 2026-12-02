// Explicit diagnostic: temporary database, dummy customer, unpaid Cashfree sandbox session.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
process.env.NODE_ENV = "test";
process.env.DATA_DIR = mkdtempSync(path.join(tmpdir(), "shift-payment-check-"));
const { app } = await import("../server.ts");
const { db, getSettings } = await import("../backend/db.ts");
db.prepare("UPDATE settings SET value=? WHERE id=1").run(
  JSON.stringify({ ...getSettings(), paymentProvider: "cashfree" }),
);
const { paymentProviders } = await import("../backend/payments.ts");
const { createCashfreeProvider } = await import("../backend/cashfree.ts");
paymentProviders.set(
  "cashfree",
  createCashfreeProvider({
    appId: process.env.CASHFREE_APP_ID!,
    secret: process.env.CASHFREE_SECRET_KEY!,
    mode: "sandbox",
  }),
);
db.prepare(
  "INSERT INTO products(id,slug,name,description,category,price,stock,published,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
).run(
  "probe",
  "probe",
  "Sandbox test",
  "Diagnostic only",
  "Test",
  100,
  1,
  1,
  new Date().toISOString(),
);
const preview = process.argv.includes("--preview");
if (preview) {
  const { default: express } = await import("express");
  app.use(express.static(path.resolve("public")));
  app.use(express.static(path.resolve("dist")));
  app.get("*", (_req, res) => res.sendFile(path.resolve("dist/index.html")));
}
const server = app.listen(preview ? 3002 : 0, "127.0.0.1");
await new Promise<void>((r) => server.once("listening", r));
if (preview) {
  console.log(
    "Isolated Cashfree sandbox preview: http://localhost:3002/products/probe",
  );
} else
  try {
    const response = await fetch(
      `http://127.0.0.1:${(server.address() as any).port}/api/orders`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": randomUUID(),
        },
        body: JSON.stringify({
          customer: "Sandbox Test",
          email: "test@example.com",
          phone: "9999999999",
          address: "123 Test Street",
          city: "Test City",
          state: "Test State",
          pincode: "700001",
          paymentMethod: "cashfree",
          items: [{ productId: "probe", quantity: 1 }],
        }),
      },
    );
    const data: any = await response.json();
    console.log({
      httpStatus: response.status,
      error: data.error,
      paymentSessionCreated: !!data.payment?.sessionId,
      mode: data.payment?.mode,
    });
    if (response.status !== 201 || !data.payment?.sessionId)
      process.exitCode = 1;
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    db.close();
  }
