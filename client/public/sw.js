/* Raiyani Agro Seeds service worker.
   - Pages: try the network first; if it has not answered in 4 seconds (free server waking up) or the phone is
     offline, show the saved copy of the shop so the page appears at once. The page then shows
     "Server is waking up, please wait…" until the product data arrives.
   - Built files (/assets/…, names change on every release) and product photos (/uploads/…): saved after the
     first download and reused, so they are not downloaded again on slow 3G.
   - /api/ data is never cached here (prices and stock must be current).
   To switch this off, replace this file with one that calls self.registration.unregister(). */
const VERSION = 'ras-v1';
const SHELL = `${VERSION}-shell`, FILES = `${VERSION}-files`, PHOTOS = `${VERSION}-photos`;
const MAX_PHOTOS = 150;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.add(new Request('/', { cache: 'reload' }))).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => !key.startsWith(VERSION)).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName), keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
async function page(request) {
  const cache = await caches.open(SHELL);
  const network = fetch(request).then(response => {
    // Keep one copy of the app page (every route serves the same app).
    if (response.ok && (response.headers.get('content-type') || '').includes('text/html')) cache.put('/', response.clone());
    return response;
  });
  const saved = await cache.match('/');
  if (!saved) return network;
  const timeout = new Promise(resolve => setTimeout(() => resolve(null), 4000));
  try {
    const first = await Promise.race([network, timeout]);
    return first || saved;
  } catch { return saved; }
}
async function cacheFirst(request, cacheName, max) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') { cache.put(request, response.clone()); if (max) trim(cacheName, max); }
  return response;
}
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health' || url.pathname === '/sw.js' || url.pathname.endsWith('.apk')) return;
  if (request.mode === 'navigate') {
    // Admin pages always come from the server.
    if (url.pathname.startsWith('/admin')) return;
    event.respondWith(page(request));
    return;
  }
  if (url.pathname.startsWith('/assets/')) { event.respondWith(cacheFirst(request, FILES, 400)); return; }
  if (url.pathname.startsWith('/uploads/')) { event.respondWith(cacheFirst(request, PHOTOS, MAX_PHOTOS)); return; }
});
