/* sw.js - Service Worker: caches static assets only, never data */
const CACHE = "tamween-v24";
const ASSETS = [
  "./", "./index.html", "./styles.css?v=18", "./api.js", "./auth.js", "./search.js", "./cashier.js",
  "./ui.js?v=3", "./names.js?v=2", "./sidebar.js", "./sidebar.css?v=7", "./tamween.js", "./dashboard.js?v=2", "./year-archive-page.js", "./users.js", "./log.js",
  "./manifest.webmanifest", "./icon.svg"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }));
  self.skipWaiting();
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});

self.addEventListener("fetch", function (e) {
  const req = e.request;
  if (req.method !== "GET") return;                 // never touch POST data calls
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;       // no cross-origin caching
  e.respondWith(
    caches.match(req).then(function (hit) {
      const network = fetch(req).then(function (resp) {
        if (resp && resp.status === 200) {
          caches.open(CACHE).then(function (c) { c.put(req, resp.clone()); });
        }
        return resp;
      }).catch(function () { return hit; });
      return hit || network;
    })
  );
});
