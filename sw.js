'use strict';
/* Offline-Kopie der App. Rührt deine Daten nicht an.
   Bei neuen Dateien: Liste ergänzen und Nummer erhöhen. */
const CACHE = 'gartenjahr-v11';
const FILES = ['./', 'index.html', 'style.css', 'store.js', 'backup.js', 'catalog.js', 'plants.js', 'calendar.js', 'beddata.js', 'beds.js', 'app.js', 'pflanzen.webp', 'manifest.webmanifest', 'icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('gartenjahr-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* Zuerst aus dem Netz (für Updates), nach 3 Sekunden oder ohne Netz aus der Kopie. */
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(request.url, { cache: 'no-cache' }).then(response => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    });
    const timeout = new Promise((_, reject) => setTimeout(reject, 3000));
    try {
      const response = await Promise.race([network, timeout]);
      if (response.ok) return response;
      throw new Error('Fehler');
    } catch (e) {
      const saved = await cache.match(request, { ignoreSearch: true });
      return saved || (request.mode === 'navigate' && await cache.match('index.html')) || network;
    }
  })());
});
