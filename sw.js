/* ==========================================================================
   PEDIASIST — sw.js
   FASE 6: Service Worker — caché de app-shell para instalación y uso
   100% offline en dispositivos móviles y de escritorio.

   Estrategia:
     - Navegación (abrir/recargar la app): red primero, con fallback a
       index.html cacheado si no hay conexión.
     - Resto de assets (CSS/JS/íconos/manifest): "stale-while-revalidate" —
       responde al instante desde caché y actualiza en segundo plano.

   IMPORTANTE: al publicar una nueva versión de la app, sube CACHE_VERSION
   (ej. 'pediasist-v2') para invalidar la caché antigua de los usuarios.
   ========================================================================== */

const CACHE_VERSION = 'pediasist-v2';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/hydration.js',
  './js/db.js',
  './js/drugs.js',
  './js/dosis.js',
  './js/history.js',
  './js/crud.js',
  './js/lib/xlsx.full.min.js',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512-maskable.png',
];

/* ------------------------------------------------------------------ */
/* INSTALL — precachea el app-shell completo                           */
/* ------------------------------------------------------------------ */
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) =>
      // addAll falla completo si un solo recurso falla; se agrega uno a uno
      // para que un archivo ausente (ej. app.js/hydration.js aún no generados)
      // no impida cachear el resto del app-shell.
      Promise.all(
        APP_SHELL.map((url) =>
          cache.add(url).catch((err) => console.warn(`PediaSist SW: no se pudo cachear ${url}`, err))
        )
      )
    )
  );
});

/* ------------------------------------------------------------------ */
/* ACTIVATE — elimina cachés de versiones anteriores                   */
/* ------------------------------------------------------------------ */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

/* ------------------------------------------------------------------ */
/* FETCH — estrategias según tipo de petición                          */
/* ------------------------------------------------------------------ */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // no interceptar escrituras/formularios

  // Navegación de página (abrir la PWA, recargar, volver de background):
  // red primero, con index.html cacheado como respaldo sin conexión.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Assets estáticos (CSS/JS/íconos): responde desde caché al instante y
  // revalida en segundo plano (stale-while-revalidate).
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && (res.type === 'basic' || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});