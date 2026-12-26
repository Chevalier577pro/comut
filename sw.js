/* Comut — service worker (cache « app shell » pour le hors-ligne concept) */
const CACHE = 'comut-v8';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './icon.svg',
  './css/tokens.css', './css/ui.css', './css/screens.css', './css/screens2.css', './css/v1.css',
  './js/i18n-fr.js', './js/i18n-en.js', './js/i18n-es.js', './js/i18n-de.js',
  './js/core.js', './js/zip.js', './js/config.js', './js/cloud.js', './js/render.js', './js/owner.js', './js/main.js'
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
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  // Les appels à l'API (backend Comut, même origine) ne passent jamais par le cache.
  if (url.pathname.indexOf('/api/') !== -1) return;
  // Requêtes partielles (Range) ou avec jeton : toujours au réseau.
  if (req.headers.has('range') || url.searchParams.has('t')) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    })
  );
});
