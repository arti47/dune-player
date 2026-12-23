// service-worker.js — network-first PWA cache. Bump CACHE_VERSION on ANY shipped-file change.

const CACHE_VERSION = 'imperium-v0.151.0';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icon.svg',
  './fonts/josefin-sans-latin-400-normal.woff2',
  './fonts/josefin-sans-latin-600-normal.woff2',
  './data.js',
  './data-npcs.js',
  './data-pregens.js',
  './data-sand-and-dust.js',
  './data-great-game.js',
  './data-power-and-pawns.js',
  './data-masters-of-dune.js',
  './data-fall-of-imperium.js',
  './data-oracle.js',
  './data-help.js',
  './firebase-config.js',
  './src/core.js',
  './src/ui.js',
  './src/help.js',
  './src/icons.js',
  './src/crests.js',
  './src/banner.js',
  './src/rules.js',
  './src/derived.js',
  './src/settings.js',
  './src/store.js',
  './src/sync.js',
  './src/cloud.js',
  './src/oracle.js',
  './src/journal.js',
  './src/play.js',
  './src/wizard.js',
  './src/roller.js',
  './src/cite.js',
  './src/content.js',
  './src/sheet.js',
  './src/combat.js',
  './src/gm.js',
  './src/house.js',
  './src/tutorial.js',
  './src/screens.js',
  './src/hubs.js',
  './src/feed.js',
  './src/ritual.js', './src/spark.js', './src/cast.js',
  './src/palette.js',
  './src/swipe.js',
  './src/router.js',
  './src/main.js',
  './src/report.js',
  './src/taplog.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    // cache: 'reload' — fetch every shell file fresh from the server, never from the browser's HTTP
    // cache (GitHub Pages lets browsers keep files 10 minutes, so a new worker could store old files).
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' }))))
  );
  // No auto skipWaiting: the new worker waits until the page's "Reload to update"
  // prompt is accepted (posts SKIP_WAITING below), so updates never disrupt a live session.
});

// The page posts this when the user accepts the update prompt.
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING' || event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network-first: fresh when online, cached when offline.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  // Same-origin files are revalidated with the server (cache: 'no-cache') so an update never arrives
  // half new, half old from the browser's 10-minute HTTP cache (play session 2026-12-23).
  const req = event.request;
  const same = new URL(req.url).origin === self.location.origin;
  const fresh = !same ? req
    : req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })
    : new Request(req, { cache: 'no-cache' });
  event.respondWith(
    fetch(fresh)
      .then((resp) => {
        const copy = resp.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, copy)).catch(() => {});
        return resp;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
