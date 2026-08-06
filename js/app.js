/* ==========================================================================
   PEDIASIST — app.js
   FASE 1: Arquitectura General, Tab Routing, Eventos Globales y Estado PWA.

   Responsabilidades:
     - Enrutamiento de pestañas (Tab System) superior/inferior.
     - Sincronización de peso en tiempo real entre calculadoras (Hidratación y Fármacos).
     - Manejador de clics universal para grupos de botones preseleccionables (Pills).
     - Detección de conectividad (onLine/offLine) y actualización visual de estado.
     - Exponer utilidades globales estables para modales y notificaciones (toasts).
   ========================================================================== */

(function () {
  'use strict';

  const el = (id) => document.getElementById(id);

  /* ------------------------------------------------------------------ */
  /* 1. SISTEMA DE PESTAÑAS (TAB ROUTING)                                */
  /* ------------------------------------------------------------------ */
  function switchTab(targetPanelId) {
    const panels = document.querySelectorAll('.tab-panel');
    const tabButtons = document.querySelectorAll('.tabbar__btn');
    
    let targetButton = null;
    tabButtons.forEach(btn => {
      const isTarget = btn.dataset.target === targetPanelId;
      btn.classList.toggle('tabbar__btn--active', isTarget);
      btn.setAttribute('aria-selected', String(isTarget));
      if (isTarget) targetButton = btn;
    });

    panels.forEach(panel => {
      panel.hidden = panel.id !== targetPanelId;
    });

    // Desencadenar eventos específicos al conmutar pestañas
    if (targetPanelId === 'panel-historial') {
      if (window.PediaHistory) window.PediaHistory.render();
    }

    // Scroll al inicio suave
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function initTabs() {
    const tabButtons = document.querySelectorAll('.tabbar__btn');
    tabButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.target;
        if (target) switchTab(target);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* 2. SINCRONIZACIÓN DE PESO ENTRE CALCULADORAS                       */
  /* ------------------------------------------------------------------ */
  function initWeightSync() {
    const pesoHyd = el('pesoKg');
    const pesoDrug = el('pesoKgFarmaco');

    if (pesoHyd && pesoDrug) {
      pesoHyd.addEventListener('input', () => {
        if (pesoDrug.value !== pesoHyd.value) {
          pesoDrug.value = pesoHyd.value;
          // Dispara el evento input en la pestaña de fármacos para recalcular
          pesoDrug.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });

      pesoDrug.addEventListener('input', () => {
        if (pesoHyd.value !== pesoDrug.value) {
          pesoHyd.value = pesoDrug.value;
          // Dispara el evento input en la pestaña de hidratación para recalcular
          pesoHyd.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* 3. MANEJADOR GLOBAL DE PILLS (BOTONES CON VALOR)                   */
  /* ------------------------------------------------------------------ */
  function initPillClickHandlers() {
    document.addEventListener('click', (e) => {
      const pill = e.target.closest('.pill-group .pill');
      if (!pill) return;

      const group = pill.closest('.pill-group');
      if (!group) return;

      // No conmutar si el botón está desactivado
      if (pill.disabled || pill.getAttribute('aria-disabled') === 'true') return;

      // Desactivar todas las pills del grupo y activar la seleccionada
      group.querySelectorAll('.pill').forEach(btn => {
        btn.setAttribute('aria-pressed', 'false');
      });
      pill.setAttribute('aria-pressed', 'true');

      // Lanzar un evento personalizado de cambio que burbujea
      group.dispatchEvent(new CustomEvent('pill:change', {
        bubbles: true,
        detail: { value: pill.dataset.value }
      }));
    });
  }

  /* ------------------------------------------------------------------ */
  /* 4. SEGUIMIENTO DE CONEXIÓN E INSTALABILIDAD (PWA)                  */
  /* ------------------------------------------------------------------ */
  function updateConnectionStatus() {
    const statusChip = el('connStatus');
    if (!statusChip) return;

    const label = statusChip.querySelector('.status-chip__label');
    
    if (navigator.onLine) {
      statusChip.classList.remove('status-chip--offline');
      if (label) label.textContent = 'En línea · PWA activa';
    } else {
      statusChip.classList.add('status-chip--offline');
      if (label) label.textContent = 'Sin conexión · Modo local';
    }
  }

  function initPwaStatus() {
    window.addEventListener('online', updateConnectionStatus);
    window.addEventListener('offline', updateConnectionStatus);
    updateConnectionStatus(); // Estado inicial
  }

  /* ------------------------------------------------------------------ */
  /* 5. CAPA DE PRESENTACIÓN DE MODALES Y TOASTS                         */
  /* ------------------------------------------------------------------ */
  function openModal(id) {
    const modal = el(id);
    if (!modal) return;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    const focusTarget = modal.querySelector('input:not([disabled]), button');
    if (focusTarget) focusTarget.focus();
  }

  function closeModal(id) {
    const modal = el(id);
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
  }

  function showToast(message, type) {
    const container = el('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast--${type || 'neutral'}`;
    toast.textContent = message;
    container.appendChild(toast);

    // Animación de entrada
    requestAnimationFrame(() => {
      toast.classList.add('toast--visible');
    });

    // Desvanecer y remover
    setTimeout(() => {
      toast.classList.remove('toast--visible');
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, 4200);
  }

  function initModalOverlayClose() {
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay:not([hidden])').forEach((m) => {
          closeModal(m.id);
        });
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* 6. INICIALIZACIÓN GENERAL AL CARGAR EL DOM                         */
  /* ------------------------------------------------------------------ */
  function init() {
    initTabs();
    initWeightSync();
    initPillClickHandlers();
    initPwaStatus();
    initModalOverlayClose();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Exponer API global de la app
  window.PediaApp = {
    switchTab,
    openModal,
    closeModal,
    showToast
  };

})();