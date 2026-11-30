// Mind Games service worker: offline cache + update flow.
// BUILD is stamped automatically by the GitHub Pages workflow on each deploy,
// so every deploy produces a new service worker and shows "Update available".
// If you deploy some other way, change VERSION by hand.
const VERSION = '1.3.2';
const BUILD = 'dev';
const CACHE = `mind-games-${VERSION}-${BUILD}`;
const RUNTIME = 'mind-games-runtime';

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/games.css',
  'js/main.js',
  'js/core/db.js',
  'js/core/router.js',
  'js/core/sound.js',
  'js/core/store.js',
  'js/core/ui.js',
  'js/core/updates.js',
  'js/core/icons.js',
  'js/screens/index.js',
  'js/screens/home.js',
  'js/screens/players.js',
  'js/screens/history.js',
  'js/games/index.js',
  'js/games/registry.js',
  'js/games/memory/index.js',
  'js/games/memory/menu.js',
  'js/games/memory/settings.js',
  'js/games/memory/game.js',
  'js/games/memory/themes.js',
  'js/games/common/shell.js',
  'js/games/common/pictures.js',
  'js/games/colorpath.js',
  'js/games/onestroke.js',
  'js/games/puzzle/index.js',
  'js/games/puzzle/jigsaw.js',
  'js/games/puzzle/slide.js',
  'icons/favicon-32.png',
  'icons/apple-touch-icon.png',
  'icons/icon-48.png',
  'icons/icon-72.png',
  'icons/icon-96.png',
  'icons/icon-128.png',
  'icons/icon-144.png',
  'icons/icon-152.png',
  'icons/icon-192.png',
  'icons/icon-256.png',
  'icons/icon-384.png',
  'icons/icon-512.png',
  'icons/maskable-192.png',
  'icons/maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('mind-games-') && k !== CACHE && k !== RUNTIME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'VERSION' && event.ports[0]) event.ports[0].postMessage(VERSION);
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (BUILD === 'dev') {
      // Local development: always try the network first so edits show up on reload.
      event.respondWith(fetch(req).catch(() => caches.match(req.mode === 'navigate' ? 'index.html' : req, { ignoreSearch: true })));
      return;
    }
    if (req.mode === 'navigate') {
      event.respondWith(caches.match('index.html').then((hit) => hit || fetch(req)));
      return;
    }
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(RUNTIME).then((c) => c.put(req, copy));
        }
        return res;
      })),
    );
    return;
  }

  // Google Fonts: serve from cache, refresh in the background.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(caches.open(RUNTIME).then(async (cache) => {
      const hit = await cache.match(req);
      const net = fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
