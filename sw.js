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
const CACHE_NAME = "scervellamento-v24";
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
  "assets/albero_natale.webp",
  "assets/albero_natale.png",
  "assets/mascotte_scervellamento.webp",
  "assets/mascotte_scervellamento.png",
  "assets/avatar_giullare.webp",
  "assets/avatar_giullare.png",
  "assets/impiccato_forca.webp",
  "assets/impiccato_giullare.webp",
  "assets/memory/attori/a01.webp",
  "assets/memory/attori/a02.webp",
  "assets/memory/attori/a03.webp",
  "assets/memory/attori/a04.webp",
  "assets/memory/attori/a05.webp",
  "assets/memory/attori/a06.webp",
  "assets/memory/attori/a07.webp",
  "assets/memory/attori/a08.webp",
  "assets/memory/attori/a09.webp",
  "assets/memory/attori/a10.webp",
  "assets/memory/attori/a11.webp",
  "assets/memory/attori/a12.webp",
  "assets/memory/attori/a13.webp",
  "assets/memory/attori/a14.webp",
  "assets/memory/attori/a15.webp",
  "assets/memory/attori/a16.webp",
  "assets/memory/attori/a17.webp",
  "assets/memory/attori/a18.webp",
  "assets/memory/attori/a19.webp",
  "assets/memory/attori/a20.webp",
  "assets/memory/attori/a21.webp",
  "assets/memory/attori/a22.webp",
  "assets/memory/attori/a23.webp",
  "assets/memory/attori/a24.webp",
  "assets/memory/attori/a25.webp",
  "assets/memory/attori/a26.webp",
  "assets/memory/attori/a27.webp",
  "assets/memory/attori/a28.webp",
  "assets/memory/attori/a29.webp",
  "assets/memory/attori/a30.webp",
  "assets/memory/attori/a31.webp",
  "assets/memory/attori/a32.webp",
  "assets/memory/drama/d01.webp",
  "assets/memory/drama/d02.webp",
  "assets/memory/drama/d03.webp",
  "assets/memory/drama/d04.webp",
  "assets/memory/drama/d05.webp",
  "assets/memory/drama/d06.webp",
  "assets/memory/drama/d07.webp",
  "assets/memory/drama/d08.webp",
  "assets/memory/drama/d09.webp",
  "assets/memory/drama/d10.webp",
  "assets/memory/drama/d11.webp",
  "assets/memory/drama/d12.webp",
  "assets/memory/drama/d13.webp",
  "assets/memory/drama/d14.webp",
  "assets/memory/drama/d15.webp",
  "assets/memory/drama/d16.webp",
  "assets/memory/drama/d17.webp",
  "assets/memory/drama/d18.webp",
  "assets/memory/drama/d19.webp",
  "assets/memory/drama/d20.webp",
  "assets/memory/drama/d21.webp",
  "assets/memory/drama/d22.webp",
  "assets/memory/drama/d23.webp",
  "assets/memory/drama/d24.webp",
  "assets/memory/drama/d25.webp",
  "assets/memory/drama/d26.webp",
  "assets/memory/drama/d27.webp",
  "assets/memory/drama/d28.webp",
  "assets/memory/drama/d29.webp",
  "assets/memory/drama/d30.webp",
  "assets/memory/drama/d31.webp",
  "assets/memory/drama/d32.webp",
  "assets/memory/drama/d33.webp",
  "assets/memory/drama/d34.webp",
  "assets/memory/drama/d35.webp",
  "assets/memory/drama/d36.webp",
  "assets/memory/drama/d37.webp",
  "assets/memory/kpop/k01.svg",
  "assets/memory/kpop/k02.svg",
  "assets/memory/kpop/k03.svg",
  "assets/memory/kpop/k04.svg",
  "assets/memory/kpop/k05.svg",
  "assets/memory/kpop/k06.svg",
  "assets/memory/kpop/k07.svg",
  "assets/memory/kpop/k08.svg",
  "assets/memory/kpop/k09.svg",
  "assets/memory/kpop/k10.svg",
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
