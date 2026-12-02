const CACHE = 'shiftstore-offline-v2';
const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE, '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('shiftstore-offline-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  // Never persist API responses, navigation HTML, uploads, orders or payment data.
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE)));
    return;
  }
  const staticAsset = PRECACHE.includes(url.pathname) || /^\/assets\/[\w.-]+\.(js|css|woff2)$/.test(url.pathname);
  if (!staticAsset || url.search) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (response.ok && response.type === 'basic') {
      await cache.put(event.request, response.clone());
      const keys = await cache.keys();
      const dynamic = keys.filter(key => !PRECACHE.includes(new URL(key.url).pathname));
      for (const key of dynamic.slice(0, Math.max(0, dynamic.length - 60))) await cache.delete(key);
    }
    return response;
  }));
});
