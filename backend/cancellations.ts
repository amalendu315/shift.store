import { randomUUID } from "node:crypto";
import { db } from "./db.ts";
import { paymentProviders } from "./payments.ts";
const locks = new Map<string, Promise<any>>();
function fail(message: string): never {
  throw Object.assign(new Error(message), { status: 400 });
}
function finish(id: string, paymentStatus: string, note: string) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const row: any = db.prepare("SELECT * FROM orders WHERE id=?").get(id);
    if (row.status !== "CANCELLED")
      for (const item of JSON.parse(row.items))
        db.prepare("UPDATE products SET stock=stock+? WHERE id=?").run(
          item.quantity,
          item.productId,
        );
    db.prepare(
      "UPDATE orders SET status='CANCELLED',payment_status=?,cancellation_requested_at=NULL,cancellation_resolution=? WHERE id=?",
    ).run(paymentStatus, note, id);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
export function cancelOrder(id: string, note: string) {
  if (locks.has(id)) return locks.get(id)!;
  const pending = perform(id, note).finally(() => locks.delete(id));
  locks.set(id, pending);
  return pending;
}
async function perform(id: string, note: string) {
  let order: any = db.prepare("SELECT * FROM orders WHERE id=?").get(id);
  if (!order) fail("Order not found.");
  if (!["NEW", "CONFIRMED", "CANCELLED"].includes(order.status))
    fail("This order has shipped or been delivered. Use the returns process.");
  if (
    order.status === "CANCELLED" &&
    !["PENDING", "FAILED"].includes(order.refund_status)
  )
    return { cancelled: true };
  if (note.trim().length < 3) fail("Add a cancellation reason.");
  if (order.payment_method === "COD" && order.payment_status !== "PAID") {
    finish(id, order.payment_status, "Cancelled: " + note);
    return { cancelled: true };
  }
  const provider = paymentProviders.get(order.payment_method);
  if (!provider?.getPayment || !provider.refund || !provider.terminate)
    fail(
      "This provider does not support automatic cancellation. Record the completed gateway refund/termination using the manual option.",
    );
  db.prepare(
    "UPDATE orders SET cancellation_requested_at=COALESCE(cancellation_requested_at,?),cancellation_reason=?,cancellation_key=COALESCE(cancellation_key,?) WHERE id=?",
  ).run(new Date().toISOString(), note, randomUUID(), id);
  order = db.prepare("SELECT * FROM orders WHERE id=?").get(id);
  const payment = await provider.getPayment(id);
  if (
    payment.reference !== order.payment_reference ||
    payment.amount !== order.total ||
    payment.currency !== "INR"
  )
    fail(
      "Gateway payment does not match this order. No cancellation was recorded.",
    );
  if (payment.status === "PAID") {
    db.prepare(
      "UPDATE orders SET refund_status='PENDING',refund_reference=? WHERE id=?",
    ).run(order.cancellation_key, id);
    try {
      const result = await provider.refund({
        orderId: id,
        amount: order.total,
        refundId: order.cancellation_key,
        note,
      });
      db.prepare("UPDATE orders SET refund_status=? WHERE id=?").run(
        result.status,
        id,
      );
      if (result.status === "FAILED")
        fail(
          "The gateway rejected this refund. Review it in the Cashfree dashboard before retrying.",
        );
      finish(
        id,
        result.status === "SUCCESS" ? "REFUNDED" : "REFUND_PENDING",
        result.status === "SUCCESS"
          ? "Cancelled; refund confirmed by payment provider."
          : "Cancelled; refund is processing with the payment provider.",
      );
      return { cancelled: true, refundStatus: result.status };
    } catch (error) {
      throw error;
    }
  }
  if (payment.status !== "EXPIRED") {
    db.prepare("UPDATE orders SET refund_status='TERMINATING' WHERE id=?").run(
      id,
    );
    await provider.terminate(id);
    const result = await provider.getPayment(id);
    if (
      result.reference !== id ||
      result.amount !== order.total ||
      result.currency !== "INR"
    )
      fail("Unable to verify payment-session termination.");
    if (result.status !== "EXPIRED")
      return {
        cancelled: false,
        pending: true,
        message: "Gateway cancellation is processing. Do not ship this order.",
      };
  }
  finish(id, "FAILED", "Cancelled; payment session closed by provider.");
  db.prepare("UPDATE orders SET refund_status='' WHERE id=?").run(id);
  return { cancelled: true };
}
export function startCancellationReconciliation() {
  const timer = setInterval(async () => {
    const rows = db
      .prepare(
        "SELECT id,cancellation_reason FROM orders WHERE cancellation_key IS NOT NULL AND refund_status IN ('PENDING','TERMINATING') LIMIT 20",
      )
      .all() as any[];
    for (const row of rows)
      try {
        await cancelOrder(row.id, row.cancellation_reason);
      } catch {}
  }, 30000);
  timer.unref();
}
