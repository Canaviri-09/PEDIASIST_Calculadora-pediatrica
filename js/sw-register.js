/* ==========================================================================
   PEDIASIST — sw-register.js
   FASE 6: Registro del Service Worker (js/../sw.js) para habilitar la
   instalación como PWA y el funcionamiento 100% offline.
   ========================================================================== */

(function () {
  'use strict';

  if (!('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then((registration) => {
      // Si hay una versión nueva del Service Worker esperando, se activa
      // automáticamente al recargar (ver CACHE_VERSION en sw.js).
      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'activated') {
            console.info('PediaSist: nueva versión offline lista.');
          }
        });
      });
    }).catch((err) => {
      console.warn('PediaSist: no se pudo registrar el Service Worker.', err);
    });
  });
})();