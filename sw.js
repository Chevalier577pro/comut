/* Comut — service worker (cache « app shell » pour le hors-ligne concept) */
const CACHE = 'comut-v5';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './icon.svg',
  './css/tokens.css', './css/ui.css', './css/screens.css', './css/screens2.css', './css/v1.css',
  './js/i18n-fr.js', './js/i18n-en.js', './js/i18n-es.js', './js/i18n-de.js',
  './js/core.js', './js/zip.js', './js/render.js', './js/owner.js', './js/main.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
