/**
 * Service Worker — cache degli asset della piattaforma per l'uso offline.
 * I punteggi restano in coda locale e partono quando torna la rete.
 */
const CACHE_NAME = "scervellamento-v4";
const ASSETS = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "config.js",
  "core.js",
  "manifest.webmanifest",
  "games/memory.js",
  "games/impiccato.js",
  "games/cruciverba.js",
  "games/crittogramma.js",
  "games/puzzle.js",
  "games/rubik.js",
  "games/musica.js",
  "assets/albero_natale.webp",
  "assets/albero_natale.png",
  "assets/mascotte_scervellamento.webp",
  "assets/mascotte_scervellamento.png",
  "assets/avatar_giullare.webp",
  "assets/avatar_giullare.png",
  "assets/impiccato_forca.webp",
  "assets/impiccato_giullare.webp",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/apple-touch-icon.png",
  "assets/favicon.png",
  "assets/fonts/QGYvz_MVcBeNP4NJtEtq.woff2",
  "assets/fonts/QGYvz_MVcBeNP4NJuktqQ4E.woff2",
  "assets/fonts/co3bmX5slCNuHLi8bLeY9MK7whWMhyjYp3tKgS4.woff2",
  "assets/fonts/co3bmX5slCNuHLi8bLeY9MK7whWMhyjYqXtK.woff2",
  "assets/fonts/co3smX5slCNuHLi8bLeY9MK7whWMhyjYrGFEsdtdc62E6zd5wDD-htM8Efs.woff2",
  "assets/fonts/co3smX5slCNuHLi8bLeY9MK7whWMhyjYrGFEsdtdc62E6zd5wDD-iNM8.woff2",
  "assets/fonts/co3umX5slCNuHLi8bLeY9MK7whWMhyjypVO7abI26QOD_hg9KnTOig.woff2",
  "assets/fonts/co3umX5slCNuHLi8bLeY9MK7whWMhyjypVO7abI26QOD_hg9KnrOiss4.woff2",
  "assets/fonts/co3umX5slCNuHLi8bLeY9MK7whWMhyjypVO7abI26QOD_iE9KnTOig.woff2",
  "assets/fonts/co3umX5slCNuHLi8bLeY9MK7whWMhyjypVO7abI26QOD_iE9KnrOiss4.woff2"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k !== CACHE_NAME;
      }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  // Non intercettare l'endpoint di Google Sheets
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === "basic") {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(req, copy);
          });
        }
        return res;
      }).catch(function () {
        if (req.mode === "navigate") return caches.match("index.html");
        return cached;
      });
    })
  );
});
