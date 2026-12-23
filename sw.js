// Cache hors ligne. Changer VERSION à chaque mise à jour de l'appli.
const VERSION = "jardin-3";
const FICHIERS = ["./", "index.html", "donnees.js", "app.js", "sync.js", "style.css", "manifest.webmanifest", "icone-180.png", "icone-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("jardin-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))));
});
