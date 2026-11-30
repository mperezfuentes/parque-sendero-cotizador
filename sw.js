/* ============================================================
   SERVICE WORKER · Cotizador Parque del Sendero
   - Cache de assets para modo offline
   - Cola de cotizaciones pendientes de sincronizar
   ============================================================ */
const CACHE_NAME   = 'sendero-cot-v6';
const QUEUE_KEY    = 'sendero_sync_queue';

// Assets que se cachean al instalar
const ASSETS = [
  '/',
  '/index.html'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Fetch: network first, cache fallback
self.addEventListener('fetch', e => {
  // No interceptar peticiones a GAS (externas)
  if (e.request.url.includes('script.google.com')) return;
  e.respondWith(
    fetch(e.request)
      .then(resp => {
        // Cachear respuestas exitosas de navegación
        if (resp && resp.status === 200 && e.request.method === 'GET') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(e.request))
  );
});

// Background Sync — procesa la cola cuando vuelve la conexión
self.addEventListener('sync', e => {
  if (e.tag === 'sync-cotizaciones') {
    e.waitUntil(procesarCola());
  }
});

async function procesarCola() {
  // Lee la cola desde IndexedDB (vía mensaje al cliente)
  const clients = await self.clients.matchAll();
  clients.forEach(c => c.postMessage({ type: 'PROCESS_QUEUE' }));
}
