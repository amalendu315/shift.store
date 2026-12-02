import { test } from "node:test";
import assert from "node:assert/strict";
import { lookupIndianPin } from "../backend/delivery.ts";

const reply = (body: unknown) =>
  (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;

test("PIN lookup validates a real postal response and prefers a delivery office", async () => {
  const result = await lookupIndianPin(
    "110001",
    reply([
      {
        Status: "Success",
        PostOffice: [
          { Pincode: "110001", Country: "India", District: "Central Delhi", State: "Delhi", DeliveryStatus: "Non-Delivery" },
          { Pincode: "110001", Country: "India", District: "New Delhi", State: "Delhi", DeliveryStatus: "Delivery" },
        ],
      },
    ]),
  );
  assert.deepEqual(result, {
    status: "valid",
    pin: "110001",
    district: "New Delhi",
    state: "Delhi",
  });
});

test("PIN lookup distinguishes invalid codes from provider outages", async () => {
  assert.deepEqual(await lookupIndianPin("000000"), {
    status: "invalid",
    pin: "000000",
  });
  assert.deepEqual(
    await lookupIndianPin("999999", reply([{ Status: "Error", PostOffice: null }])),
    { status: "invalid", pin: "999999" },
  );
  const outage = (async () => { throw new Error("offline"); }) as typeof fetch;
  assert.deepEqual(await lookupIndianPin("888888", outage), {
    status: "unavailable",
    pin: "888888",
  });
});
