const CACHE_NAME = "tgm-shell-v7";
const SHELL = [
  "./",
  "./index.html",
  "./app.html",
  "./download.html",
  "./tutorial.html",
  "./offline.html",
  "./manifest.json",
  "./css/techie-gamer-ui.css",
  "./css/tgm-features.css",
  "./js/site-config.js",
  "./js/api.js",
  "./js/data.js",
  "./js/main.js",
  "./js/download.js",
  "./js/security.js",
  "./js/pwa.js",
  "./js/site-ui.js",
  "./js/home-sections.js",
  "./js/live-catalog.js",
  "./images/logo.png",
  "./images/techie-gamer-icon.webp",
  "./images/techie-gamer-icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first navigation keeps published pages fresh. If the network
  // drops out, match the cached page by pathname even when the URL contains
  // an app ID, search term, or other query string (for example app.html?id=...).
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cache = await caches.open(CACHE_NAME);
        const cachedPage = await cache.match(request, { ignoreSearch: true });
        if (cachedPage) return cachedPage;

        const fallback = await cache.match("./offline.html");
        if (fallback) return fallback;

        return new Response("Techie Gamer Mods is temporarily unavailable. Please reconnect and retry.", {
          status: 503,
          headers: { "content-type": "text/plain; charset=utf-8" }
        });
      }
    })());
    return;
  }

  // Versioned assets such as style.css?v=... should also use the cached
  // pathname if a request fails, rather than missing due only to its query.
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      const cache = await caches.open(CACHE_NAME);
      return await cache.match(request, { ignoreSearch: true }) || Response.error();
    }
  })());
});
