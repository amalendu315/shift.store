import { createHash, randomBytes } from "node:crypto";
import type { Request, Response, NextFunction, Express } from "express";
import { db } from "./db.ts";
import { customer } from "./customers.ts";
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const raw = (req: Request) =>
  /(?:^|;\s*)shift_guest=([a-f0-9]{64})(?:;|$)/.exec(
    req.headers.cookie || "",
  )?.[1];
const session = (req: Request) => (raw(req) ? hash(raw(req)!) : "");
function ensure(req: Request, res: Response) {
  let token = raw(req);
  if (!token) {
    token = randomBytes(32).toString("hex");
    res.cookie("shift_guest", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 30 * 86400000,
    });
  }
  return hash(token);
}
export function guestCheckout(req: Request, res: Response, next: NextFunction) {
  res.locals.guest = ensure(req, res);
  res.locals.customer = customer(req);
  next();
}
export function canReadOrder(req: Request, order: any) {
  const user = customer(req);
  if (user && order.customer_id === user.id) return true;
  const token = session(req);
  return (
    !!token &&
    !!db
      .prepare(
        "SELECT 1 FROM guest_order_access WHERE session_hash=? AND order_id=? AND expires>?",
      )
      .get(token, order.id, Date.now())
  );
}
export function grantOrder(sessionHash: string, id: string) {
  db.prepare("INSERT OR REPLACE INTO guest_order_access VALUES(?,?,?)").run(
    sessionHash,
    id,
    Date.now() + 30 * 86400000,
  );
}
export function requireOrderViewer(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!session(req) && !customer(req))
    return res.status(401).json({
      error:
        "Enter your order reference and checkout email to track your order.",
    });
  next();
}
export function guestRoutes(app: Express, limiter: any) {
  app.post("/api/guest/forget", (req, res) => {
    db.prepare("DELETE FROM guest_order_access WHERE session_hash=?").run(
      session(req),
    );
    res.clearCookie("shift_guest", {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    res.json({ success: true });
  });
  app.get("/api/guest/orders", (req, res) => {
    const token = session(req);
    res.json({
      orders: token
        ? db
            .prepare(
              "SELECT o.id FROM orders o JOIN guest_order_access g ON g.order_id=o.id WHERE g.session_hash=? AND g.expires>? ORDER BY o.created_at DESC LIMIT 100",
            )
            .all(token, Date.now())
        : [],
    });
  });
  app.post("/api/orders/track", limiter, (req, res) => {
    const reference = String(req.body.reference || "")
      .trim()
      .toUpperCase();
    const email = String(req.body.email || "")
      .trim()
      .toLowerCase();
    // Only high-entropy guest references are accepted. Older sequential references cannot grant access.
    const order: any =
      /^SS-[A-F0-9]{32}$/.test(reference) && email.length <= 200
        ? db
            .prepare("SELECT id,email FROM orders WHERE number=?")
            .get(reference)
        : null;
    if (!order || order.email.toLowerCase() !== email)
      return res.status(404).json({
        error:
          "No matching order. Check your full order reference and checkout email.",
      });
    grantOrder(ensure(req, res), order.id);
    res.json({ id: order.id });
  });
}
