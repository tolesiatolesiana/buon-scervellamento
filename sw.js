/**
 * Service Worker — cache degli asset per l'uso offline.
 * I punteggi restano in coda locale e partono quando torna la rete.
 *
 * Aggiornamento: all'installazione prende il posto del vecchio SW (skipWaiting),
 * reclama le schede aperte (clients.claim) e la pagina si ricarica una volta
 * (controllerchange in app.js), così non restano file vecchi e nuovi mescolati.
 *
 * I file "vivi" (html, js, css) arrivano prima dalla rete (con cache: no-store,
 * per bypassare la cache HTTP di 10 minuti di GitHub Pages). Immagini e font
 * restano cache-first, per giocare anche offline.
 */
const CACHE_NAME = "scervellamento-v41";
const ASSETS = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "config.js",
  "core.js",
  "manifest.webmanifest",
  "data/memory_archivio.js",
  "games/memory.js",
  "games/impiccato.js",
  "games/cruciverba.js",
  "games/crittogramma.js",
  "games/puzzle.js",
  "games/dadi.js",
  "games/musica.js",
  "games/bowling.js",
  "data/bowling_domande.js",
  "games/scacco.js",
  "data/scacco_domande.js",
  "games/botole.js",
  "data/botole_brani.js",
  "data/flotta_archivio.js",
  "games/flotta.js",
  "data/gratta_archivio.js",
  "games/gratta.js",
  "assets/gratta/fenice.webp",
  "data/ruota_archivio.js",
  "games/ruota.js",
  "assets/albero_natale.webp",
  "assets/albero_natale.png",
  "assets/mascotte_scervellamento.webp",
  "assets/mascotte_scervellamento.png",
  "assets/avatar_giullare.webp",
  "assets/avatar_giullare.png",
  "assets/impiccato_forca.webp",
  "assets/impiccato_giullare.webp",
  "assets/puzzle/puzzle-1.webp",
  "assets/puzzle/puzzle-2.webp",
  "assets/puzzle/puzzle-3.webp",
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

function isShellRequest(url) {
  var path = url.pathname || "";
  if (path.charAt(path.length - 1) === "/") return true;
  if (/\/index\.html$/i.test(path)) return true;
  if (/\/(styles\.css|app\.js|config\.js|core\.js|sw\.js|manifest\.webmanifest)$/i.test(path)) return true;
  if (/\/games\/[^/]+\.js$/i.test(path)) return true;
  return false;
}

function putInCache(req, res) {
  if (res && res.status === 200 && res.type === "basic") {
    var copy = res.clone();
    caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
  }
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      /* Un file mancante non deve far fallire tutta l'installazione. */
      return Promise.all(ASSETS.map(function (a) {
        return fetch(a, { cache: "no-store" }).then(function (res) {
          if (res && res.ok) return cache.put(a, res);
        }).catch(function () {});
      }));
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
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate" || isShellRequest(url)) {
    event.respondWith(
      fetch(req, { cache: "no-store" }).then(function (res) {
        putInCache(req, res);
        return res;
      }).catch(function () {
        return caches.match(req).then(function (cached) {
          if (cached) return cached;
          return caches.match("./").then(function (root) {
            return root || caches.match("index.html");
          });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(function (cached) {
      if (cached) return cached;
      return fetch(req).then(function (res) {
        putInCache(req, res);
        return res;
      }).catch(function () {
        return cached;
      });
    })
  );
});
