// Personal content is never stored on the device: pages and data always come from the server.
const CACHE = 'nexusfera-v1', FILES = ['/offline.html', '/brand/emblem.webp'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
  else if (new URL(e.request.url).pathname === '/brand/emblem.webp') e.respondWith(fetch(e.request).catch(() => caches.match('/brand/emblem.webp')));
});
