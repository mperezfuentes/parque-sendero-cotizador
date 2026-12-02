/* ============================================================
   SERVICE WORKER · Cotizador Parque del Sendero
   - Cache de assets para modo offline
   - Cola de cotizaciones pendientes de sincronizar
   - No intercepta llamadas a Google Apps Script
   ============================================================ */
const CACHE_NAME = 'sendero-cot-v11';

// Assets base (el HTML principal se cachea al navegar)
const ASSETS = [
  './',
  './index.html',
  './sw.js'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Network first, cache fallback. Nunca interceptar GAS.
self.addEventListener('fetch', e => {
  const url = e.request.url || '';
  if (url.includes('script.google.com') || url.includes('googleapis.com')) return;
  if (e.request.method !== 'GET') return;

  e.respondWith(
    fetch(e.request)
      .then(resp => {
        if (resp && resp.status === 200 && (e.request.mode === 'navigate' || e.request.destination === 'document' || e.request.destination === 'script' || e.request.destination === 'style')) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});

// Background Sync → avisa a la página para procesar cola offline
self.addEventListener('sync', e => {
  if (e.tag === 'sync-cotizaciones') {
    e.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
        clients.forEach(c => c.postMessage({ type: 'PROCESS_QUEUE' }));
      })
    );
  }
});

// Mensaje manual desde la app
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data && e.data.type === 'PROCESS_QUEUE') {
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      clients.forEach(c => c.postMessage({ type: 'PROCESS_QUEUE' }));
    });
  }
});
