// Personal content is never stored on the device: pages and data always come from the server.
const CACHE = 'nexusfera-v2', FILES = ['/offline.html', '/brand/emblem.webp'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
  else if (new URL(e.request.url).pathname === '/brand/emblem.webp') e.respondWith(fetch(e.request).catch(() => caches.match('/brand/emblem.webp')));
});
// Web Push: the payload only ever carries a title, a short content-free body and a URL.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  const title = d.title || 'NEXUSFERA';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    // Tell open tabs so the app can chime and refresh at once, instead of waiting for the next poll.
    cs.forEach((c) => c.postMessage({ type: 'nx-push' }));
    // If the app is already on screen it will chime itself; skip the system alert so it never sounds twice.
    if (cs.some((c) => c.visibilityState === 'visible')) return;
    return self.registration.showNotification(title, {
      body: d.body || '', icon: '/brand/emblem.webp', badge: '/brand/emblem.webp',
      tag: 'nexusfera', renotify: true, vibrate: [90, 40, 90], data: { url: d.url || '/' },
    });
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if ('focus' in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
