import nodemailer from "nodemailer";
import { db, getSettings } from "./db.ts";
export function smtpConfigured() {
  return !!(
    process.env.SMTP_HOST &&
    process.env.SMTP_FROM &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  );
}
export function enqueueOrderEmail(id: string) {
  const settings = getSettings();
  const order: any = db.prepare("SELECT * FROM orders WHERE id=?").get(id);
  if (
    order?.status !== "CONFIRMED" ||
    (order.payment_method !== "COD" && order.payment_status !== "PAID")
  )
    return;
  if (settings.orderEmailsEnabled && settings.orderEmail) {
    db.prepare(
      "INSERT OR IGNORE INTO order_emails (order_id,recipient) VALUES (?,?)",
    ).run(id, settings.orderEmail);
  }
  if (order.email) {
    db.prepare(
      "INSERT OR IGNORE INTO customer_order_emails (order_id,recipient) VALUES (?,?)",
    ).run(id, order.email);
  }
}

export function mailStatus() {
  return {
    configured: smtpConfigured(),
    pending: (
      db
        .prepare(
          "SELECT COUNT(*) n FROM (SELECT * FROM order_emails UNION ALL SELECT * FROM customer_order_emails) WHERE sent_at IS NULL AND order_id IN (SELECT id FROM orders WHERE status!='CANCELLED')",
        )
        .get() as any
    ).n,
    failed: (
      db
        .prepare(
          "SELECT COUNT(*) n FROM (SELECT * FROM order_emails UNION ALL SELECT * FROM customer_order_emails) WHERE sent_at IS NULL AND attempts>0 AND order_id IN (SELECT id FROM orders WHERE status!='CANCELLED')",
        )
        .get() as any
    ).n,
    sent: (
      db
        .prepare(
          "SELECT COUNT(*) n FROM (SELECT * FROM order_emails UNION ALL SELECT * FROM customer_order_emails) WHERE sent_at IS NOT NULL",
        )
        .get() as any
    ).n,
  };
}
export function orderMail(order: any, storeName: string) {
  const money = (n: number) => "INR " + (n / 100).toFixed(2);
  return {
    subject: `${storeName.replace(/[\r\n]/g, " ")} — New order ${order.number}`,
    text: [
      `New order: ${order.number}`,
      `Payment: ${order.payment_method} / ${order.payment_status}`,
      `Status: ${order.status}`,
      "",
      ...JSON.parse(order.items).map(
        (i: any) =>
          `${i.name} × ${i.quantity} — ${money(i.price * i.quantity)}`,
      ),
      `Total including shipping: ${money(order.total)}`,
      "",
      "Deliver to:",
      order.customer,
      order.address,
      `${order.city}, ${order.state} ${order.pincode}`,
      `Phone: ${order.phone}`,
      `Email: ${order.email}`,
      "",
      "Open the admin console to manage this order.",
    ].join("\n"),
  };
}
export function customerOrderMail(order: any, storeName: string) {
  const settings = getSettings();
  const origin =
    process.env.APP_ORIGIN ||
    settings.siteUrl ||
    `http://localhost:${process.env.PORT || 3000}`;
  // Do not put the private reference or email in URLs, where they could enter analytics/logs.
  const trackingUrl = new URL("/orders", origin).href;
  const detail = orderMail(order, storeName).text;
  return {
    subject: `${storeName.replace(/[\r\n]/g, " ")} — Order confirmed ${order.number}`,
    text: [
      `Thank you for your order, ${order.customer}!`,
      `Your order reference: ${order.number}`,
      order.payment_method === "COD"
        ? "Payment: cash on delivery. Pay when your order arrives."
        : "Payment received and verified.",
      "",
      detail
        .slice(detail.indexOf("\n\n") + 2)
        .replace("Open the admin console to manage this order.", ""),
      `Track your order: ${trackingUrl}`,
      "Enter your full order reference and the email address used at checkout. No account or password is needed.",
      "Keep this email and your order reference private.",
    ].join("\n"),
  };
}
let running = false;
export async function processOrderEmails(
  send?: (message: any) => Promise<any>,
) {
  if (running || (!send && !smtpConfigured())) return;
  running = true;
  try {
    const transport = send
      ? null
      : nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 587),
          secure:
            process.env.SMTP_SECURE === "true" ||
            process.env.SMTP_PORT === "465",
          requireTLS: true,
          auth: { user: process.env.SMTP_USER!, pass: process.env.SMTP_PASS! },
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 20000,
          disableFileAccess: true,
          disableUrlAccess: true,
        });
    for (const table of ["order_emails", "customer_order_emails"] as const) {
      if (table === "order_emails" && !getSettings().orderEmailsEnabled)
        continue;
      const jobs = db
        .prepare(
          `SELECT * FROM ${table} WHERE sent_at IS NULL AND attempts<8 AND next_attempt<=? AND order_id IN (SELECT id FROM orders WHERE status!='CANCELLED') LIMIT 10`,
        )
        .all(Date.now()) as any[];
      for (const job of jobs) {
        const order: any = db
          .prepare("SELECT * FROM orders WHERE id=?")
          .get(job.order_id);
        if (!order || order.status === "CANCELLED") continue;
        try {
          const message = {
            from: process.env.SMTP_FROM,
            to: job.recipient,
            messageId: `<${table}-${order.id}@shiftstore.local>`,
            ...(table === "customer_order_emails"
              ? customerOrderMail(order, getSettings().name)
              : orderMail(order, getSettings().name)),
          };
          if (send) await send(message);
          else await transport!.sendMail(message);
          db.prepare(
            `UPDATE ${table} SET sent_at=?,last_error=NULL WHERE order_id=?`,
          ).run(new Date().toISOString(), job.order_id);
        } catch {
          db.prepare(
            `UPDATE ${table} SET attempts=attempts+1,next_attempt=?,last_error=? WHERE order_id=?`,
          ).run(
            Date.now() + Math.min(3600000, 30000 * 2 ** job.attempts),
            "SMTP delivery failed. Check server SMTP configuration and recipient.",
            job.order_id,
          );
        }
      }
    }
  } finally {
    running = false;
  }
}
export function retryOrderEmails() {
  for (const table of ["order_emails", "customer_order_emails"] as const)
    db.prepare(
      `UPDATE ${table} SET attempts=0,next_attempt=0 WHERE sent_at IS NULL AND order_id IN (SELECT id FROM orders WHERE status!='CANCELLED')`,
    ).run();
}
export function startMailer() {
  const timer = setInterval(() => {
    void processOrderEmails().catch(() => {});
  }, 30000);
  timer.unref();
  void processOrderEmails().catch(() => {});
}
