export type PinLookup =
  | { status: "valid"; pin: string; district: string; state: string }
  | { status: "invalid"; pin: string }
  | { status: "unavailable"; pin: string };

const cache = new Map<string, { value: PinLookup; expires: number }>();
const CACHE_TTL = 24 * 60 * 60 * 1000;

export async function lookupIndianPin(
  pin: string,
  fetcher: typeof fetch = fetch,
): Promise<PinLookup> {
  if (!/^[1-9]\d{5}$/.test(pin)) return { status: "invalid", pin };
  const cached = cache.get(pin);
  if (cached && cached.expires > Date.now()) return cached.value;
  try {
    const response = await fetcher(
      `https://api.postalpincode.in/pincode/${pin}`,
      { signal: AbortSignal.timeout(4000) },
    );
    if (!response.ok) return cached?.value || { status: "unavailable", pin };
    const body: unknown = await response.json();
    if (!Array.isArray(body) || !body[0] || typeof body[0] !== "object")
      return cached?.value || { status: "unavailable", pin };
    const entry = body[0] as Record<string, unknown>;
    let value: PinLookup;
    if (entry.Status === "Error") {
      value = { status: "invalid", pin };
    } else if (entry.Status === "Success" && Array.isArray(entry.PostOffice)) {
      const offices = entry.PostOffice.filter(
        (office): office is Record<string, unknown> =>
          !!office &&
          typeof office === "object" &&
          office.Pincode === pin &&
          office.Country === "India",
      );
      const office =
        offices.find((item) => item.DeliveryStatus === "Delivery") ||
        offices[0];
      value = office
        ? {
            status: "valid",
            pin,
            district: String(office.District || "").slice(0, 80),
            state: String(office.State || "").slice(0, 80),
          }
        : { status: "unavailable", pin };
    } else {
      value = { status: "unavailable", pin };
    }
    if (value.status !== "unavailable") {
      if (cache.size >= 1000) cache.delete(cache.keys().next().value!);
      cache.set(pin, { value, expires: Date.now() + CACHE_TTL });
    }
    return value;
  } catch {
    return cached?.value || { status: "unavailable", pin };
  }
}
