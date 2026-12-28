// The page itself comes from the network first; everything it loads is kept, so the game also starts offline.
const KEEP = 'ripple-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== KEEP).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const store = (r) => { if (r.ok && r.status === 200) { const c = r.clone(); e.waitUntil(caches.open(KEEP).then((s) => s.put(e.request, c))); } return r; };
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).then(store).catch(() => caches.match(e.request, { ignoreSearch: true }))); return; }
  // Built files carry a hash in their name and never change; the rest is refreshed behind the scenes.
  e.respondWith(caches.match(e.request).then((hit) => { const net = fetch(e.request).then(store); if (hit) { if (!u.pathname.includes('/assets/')) e.waitUntil(net.catch(() => undefined)); return hit; } return net; }));
});
