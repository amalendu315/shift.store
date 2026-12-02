import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import type { Request, Response, NextFunction, Express } from "express";
import { db, hashPassword } from "./db.ts";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const cookie = (req: Request) =>
  /(?:^|;\s*)shift_customer=([^;]+)/.exec(req.headers.cookie || "")?.[1] || "";
export function customer(req: Request): any {
  return db
    .prepare(
      "SELECT c.id,c.name,c.email FROM customers c JOIN customer_sessions s ON s.customer_id=c.id WHERE s.token=? AND s.expires>?",
    )
    .get(hash(cookie(req)), Date.now());
}
export function requireCustomer(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const user = customer(req);
  if (!user)
    return res
      .status(401)
      .json({ error: "Please sign in to view your orders or check out." });
  res.locals.customer = user;
  next();
}
export function customerRoutes(app: Express, limiter: any) {
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
  function session(req: Request, res: Response, user: any) {
    db.prepare("DELETE FROM customer_sessions WHERE token=? OR expires<=?").run(
      hash(cookie(req)),
      Date.now(),
    );
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO customer_sessions VALUES (?,?,?)").run(
      hash(token),
      user.id,
      Date.now() + 7 * 86400000,
    );
    res.cookie("shift_customer", token, { ...options, maxAge: 7 * 86400000 });
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  }
  app.get("/api/customer/me", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ user: customer(req) || null });
  });
  app.post("/api/customer/register", limiter, (req, res) => {
    const email = String(req.body.email || "")
        .trim()
        .toLowerCase(),
      name = String(req.body.name || "").trim(),
      password = req.body.password;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 200 ||
      name.length < 2 ||
      name.length > 120 ||
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128
    )
      return res.status(400).json({
        error:
          "Enter your name, valid email, and a password of 12–128 characters.",
      });
    if (db.prepare("SELECT id FROM customers WHERE email=?").get(email))
      return res.status(409).json({
        error:
          "Unable to create this account. If you already have an account, sign in.",
      });
    const user = { id: randomUUID(), name, email };
    db.prepare("INSERT INTO customers VALUES (?,?,?,?,?)").run(
      user.id,
      email,
      name,
      hashPassword(password),
      new Date().toISOString(),
    );
    session(req, res, user);
  });
  const dummy = hashPassword(randomBytes(32).toString("hex"));
  app.post("/api/customer/login", limiter, (req, res) => {
    const user: any = db.prepare("SELECT * FROM customers WHERE email=?").get(
      String(req.body.email || "")
        .trim()
        .toLowerCase(),
    );
    const [salt, digest] = (user?.password || dummy).split(":");
    const password =
      typeof req.body.password === "string" ? req.body.password : "";
    const valid =
      password.length <= 128 &&
      timingSafeEqual(
        scryptSync(password, salt, 64),
        Buffer.from(digest, "hex"),
      );
    if (!user || !valid)
      return res.status(401).json({ error: "Email or password is incorrect." });
    session(req, res, user);
  });
  app.post("/api/customer/logout", (req, res) => {
    db.prepare("DELETE FROM customer_sessions WHERE token=?").run(
      hash(cookie(req)),
    );
    res.clearCookie("shift_customer", options);
    res.json({ ok: true });
  });
  app.get("/api/customer/orders", requireCustomer, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      orders: db
        .prepare(
          "SELECT id FROM orders WHERE customer_id=? ORDER BY created_at DESC",
        )
        .all(res.locals.customer.id),
    });
  });
}
