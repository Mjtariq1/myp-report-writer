/* TeachersHub Report Writer service worker */
const VERSION = "4.2.1";
const CACHE = "teachershub-report-writer-v" + VERSION;
const FILES = ["./", "index.html", "manifest.webmanifest", "privacy.html",
  "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png",
  "fonts/atkinson-hyperlegible-latin-400-normal.woff2", "fonts/atkinson-hyperlegible-latin-700-normal.woff2",
  "fonts/bricolage-grotesque-latin-600-normal.woff2", "fonts/bricolage-grotesque-latin-800-normal.woff2"];

/* Install: cache everything the app needs to run offline */
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

/* Activate: remove old caches, turn on navigation preload */
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    if (self.registration.navigationPreload) { try { await self.registration.navigationPreload.enable(); } catch (_) {} }
    await self.clients.claim();
  })());
});

/* Refresh the cached app files from the network */
async function refreshCache() {
  const c = await caches.open(CACHE);
  await Promise.all(FILES.map(async f => {
    try { const r = await fetch(f, { cache: "no-store" }); if (r.ok) await c.put(f, r); } catch (_) {}
  }));
}

/* Fetch:
   - pages: network first (so updates show at once), cached copy when offline
   - everything else on this site: cache first, then network */
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const pre = await e.preloadResponse;
        const res = pre || await fetch(req);
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put("index.html", copy)); }
        return res;
      } catch (_) {
        return (await caches.match("index.html")) || (await caches.match("./")) || Response.error();
      }
    })());
    return;
  }

  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match("index.html"))));
});

/* Background sync: when the connection comes back, refresh the offline copy */
self.addEventListener("sync", e => {
  if (e.tag === "refresh-app") e.waitUntil(refreshCache());
});

/* Periodic background sync: keep the offline copy up to date (Chrome/Edge, installed app) */
self.addEventListener("periodicsync", e => {
  if (e.tag === "refresh-app") e.waitUntil(refreshCache());
});

/* Let the page ask a waiting worker to take over */
self.addEventListener("message", e => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});
