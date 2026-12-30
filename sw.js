// Keeps /assets/ (photos, 3D models and engine, fonts, logos) in the browser between visits.
// The saved copy is shown at once and refreshed in the background, so a replaced file shows up on the next visit.
// Pages, styles and scripts are never cached here: site updates always arrive straight away.
const CACHE = 'fpc-assets-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('fpc-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.includes('/assets/') || e.request.headers.has('range')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request);
    const fresh = fetch(e.request).then((r) => { if (r.status === 200) cache.put(e.request, r.clone()).catch(() => {}); return r; });
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  })());
});
