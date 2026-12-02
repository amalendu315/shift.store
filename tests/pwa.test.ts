import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
test("install manifest has correct icon sizes and standalone scope", () => {
  const manifest = JSON.parse(
    readFileSync("public/manifest.webmanifest", "utf8"),
  );
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.scope, "/");
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((i: any) => i.sizes === `${size}x${size}`);
    assert.ok(icon);
    const bytes = readFileSync("public" + icon.src);
    assert.equal(bytes.readUInt32BE(16), size);
    assert.equal(bytes.readUInt32BE(20), size);
  }
});
test("offline worker never caches API or authenticated pages and returns only a generic fallback", async () => {
  const listeners: Record<string, Function> = {};
  const cached: string[] = [];
  const context = {
    self: {
      location: { origin: "https://shop.example" },
      addEventListener: (name: string, handler: Function) =>
        (listeners[name] = handler),
    },
    URL,
    fetch: async () => {
      throw Error("offline");
    },
    caches: {
      open: async () => ({
        addAll: async (urls: string[]) => cached.push(...urls),
      }),
      match: async (path: string) => path,
    },
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), context);
  let pending: Promise<any> | undefined;
  listeners.install({ waitUntil: (p: Promise<any>) => (pending = p) });
  await pending;
  assert.deepEqual(cached, [
    "/offline.html",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
  ]);
  let intercepted = false;
  listeners.fetch({
    request: {
      url: "https://shop.example/api/customer/orders",
      method: "GET",
      mode: "cors",
    },
    respondWith: () => {
      intercepted = true;
    },
  });
  assert.equal(intercepted, false);
  listeners.fetch({
    request: {
      url: "https://shop.example/orders/private-order",
      method: "GET",
      mode: "navigate",
    },
    respondWith: (p: Promise<any>) => (pending = p),
  });
  assert.equal(await pending, "/offline.html");
});

test("worker leaves private data and uploaded media out of runtime caching", () => {
  const listeners: Record<string, Function> = {};
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), {
    URL,
    self: {
      location: { origin: "https://shop.example" },
      addEventListener: (name: string, fn: Function) => (listeners[name] = fn),
    },
  });
  for (const pathname of [
    "/api/orders/123/status",
    "/uploads/photo.jpg",
    "/orders/123",
    "/admin",
    "/assets/file.js?token=secret",
  ]) {
    let handled = false;
    listeners.fetch({
      request: {
        url: "https://shop.example" + pathname,
        method: "GET",
        mode: "cors",
      },
      respondWith: () => (handled = true),
    });
    assert.equal(handled, false, pathname);
  }
});
