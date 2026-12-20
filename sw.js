const CACHE = "riku10-v2-156";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./sound-engine.js",
  "./order-gym-model.js",
  "./order-gym.js",
  "./order-gym.css",
  "./sequence-gym-model.js",
  "./sequence-gym.js",
  "./sequence-gym.css",
  "./card-battle-model.js",
  "./card-battle.js",
  "./card-battle.css",
  "./battle-art/25.png",
  "./battle-art/7.png",
  "./battle-art/4.png",
  "./battle-art/1.png",
  "./battle-art/133.png",
  "./rock-run.js",
  "./rock-run-data.js",
  "./rock-run.css",
  "./run-trail.svg",
  "./visual-model.js",
  "./visual-gym.js",
  "./block-bag.svg",
  "./hero-title.png",
  "./hero-bg.jpg",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
