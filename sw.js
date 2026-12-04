const CACHE_NAME = "tgm-storefront-20261204-2";
const SHELL = [
  "./",
  "./index.html",
  "./css/style.css?v=20261204-2",
  "./js/site-config.js",
  "./js/api.js?v=20261204-2",
  "./js/storefront.js?v=20261204-2",
  "./data/apps.json",
  "./data/games.json",
  "./data/tutorials.json",
  "./manifest.json",
  "./offline.html",
  "./images/techie-gamer-icon.svg",
  "./images/techie-gamer-icon.webp"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("tgm-") && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.includes("/admin/") || url.pathname.includes("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put("./index.html", copy));
        }
        return response;
      }).catch(() => caches.match("./index.html").then(response => response || caches.match("./offline.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request).then(response => {
        if (response.ok && (url.pathname.includes("/css/") || url.pathname.includes("/js/") || url.pathname.includes("/data/") || url.pathname.includes("/images/"))) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(() => cached);
      return cached || network;
    })
  );
});