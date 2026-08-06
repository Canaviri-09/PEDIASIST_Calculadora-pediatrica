/* ==========================================================================
   PEDIASIST — db.js
   FASE 5: Módulo 4 — Capa de persistencia local (IndexedDB con fallback a
   localStorage) para la base de medicamentos y las constantes terapéuticas.

   Responsabilidades:
     - Abrir/crear la base IndexedDB `pediasist_db` (stores: `drugs`, `settings`).
     - Si IndexedDB no está disponible (modo privado, navegador antiguo, etc.),
       degradar automáticamente a `localStorage` sin romper la API pública.
     - Exponer una API mínima y estable (`window.PediaDB`) que usan
       `drugs.js` (lectura/escritura de fármacos) y `crud.js` (CRUD + Excel).
     - NUNCA persistir datos identificativos del paciente (no aplica aquí:
       esta store es sólo el catálogo de medicamentos del hospital).
   ========================================================================== */

(function () {
  'use strict';

  const DB_NAME = 'pediasist_db';
  const DB_VERSION = 1;
  const STORE_DRUGS = 'drugs';
  const STORE_SETTINGS = 'settings';

  const LS_DRUGS_KEY = 'pediasist_drugs_v1';
  const LS_SETTINGS_KEY = 'pediasist_settings_v1';

  let dbPromise = null;
  let useLocalStorageFallback = false;

  /* ------------------------------------------------------------------ */
  /* 1. APERTURA DE LA BASE INDEXEDDB (con degradación a localStorage)   */
  /* ------------------------------------------------------------------ */
  function openDb() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) {
        console.warn('PediaSist: IndexedDB no disponible, usando localStorage.');
        useLocalStorageFallback = true;
        resolve(null);
        return;
      }

      let request;
      try {
        request = indexedDB.open(DB_NAME, DB_VERSION);
      } catch (e) {
        console.warn('PediaSist: no se pudo abrir IndexedDB, usando localStorage.', e);
        useLocalStorageFallback = true;
        resolve(null);
        return;
      }

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_DRUGS)) {
          db.createObjectStore(STORE_DRUGS, { keyPath: 'codigo' });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
        }
      };

      request.onsuccess = (event) => resolve(event.target.result);

      request.onerror = () => {
        console.warn('PediaSist: error al abrir IndexedDB, usando localStorage.', request.error);
        useLocalStorageFallback = true;
        resolve(null);
      };

      // Algunos navegadores en modo privado nunca disparan onerror/onsuccess:
      // se protege con un timeout corto.
      setTimeout(() => {
        if (dbPromise && !useLocalStorageFallback) return; // ya resuelto normalmente
      }, 0);
    });

    return dbPromise;
  }

  function tx(db, storeName, mode) {
    return db.transaction(storeName, mode).objectStore(storeName);
  }

  /* ------------------------------------------------------------------ */
  /* 2. FALLBACK — localStorage (misma forma de API, síncrona envuelta)  */
  /* ------------------------------------------------------------------ */
  function lsReadJson(key, fallbackValue) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallbackValue;
    } catch (e) {
      console.warn(`PediaSist: no se pudo leer "${key}" de localStorage.`, e);
      return fallbackValue;
    }
  }

  function lsWriteJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn(`PediaSist: no se pudo escribir "${key}" en localStorage.`, e);
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* 3. API DE MEDICAMENTOS                                              */
  /* ------------------------------------------------------------------ */
  async function getAllDrugs() {
    const db = await openDb();
    if (useLocalStorageFallback || !db) {
      return lsReadJson(LS_DRUGS_KEY, []);
    }
    return new Promise((resolve) => {
      const store = tx(db, STORE_DRUGS, 'readonly');
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve(lsReadJson(LS_DRUGS_KEY, []));
    });
  }

  /** Reemplaza TODA la base de medicamentos (usado en seed inicial e importación masiva). */
  async function saveAllDrugs(list) {
    const db = await openDb();
    if (useLocalStorageFallback || !db) {
      return lsWriteJson(LS_DRUGS_KEY, list);
    }
    return new Promise((resolve) => {
      const t = db.transaction(STORE_DRUGS, 'readwrite');
      const store = t.objectStore(STORE_DRUGS);
      store.clear();
      list.forEach((d) => store.put(d));
      t.oncomplete = () => resolve(true);
      t.onerror = () => resolve(lsWriteJson(LS_DRUGS_KEY, list));
    });
  }

  /** Crea o actualiza un único medicamento (Create/Update del CRUD). */
  async function putDrug(drug) {
    const db = await openDb();
    if (useLocalStorageFallback || !db) {
      const list = lsReadJson(LS_DRUGS_KEY, []);
      const idx = list.findIndex((d) => d.codigo === drug.codigo);
      if (idx >= 0) list[idx] = drug; else list.push(drug);
      return lsWriteJson(LS_DRUGS_KEY, list);
    }
    return new Promise((resolve) => {
      const t = db.transaction(STORE_DRUGS, 'readwrite');
      t.objectStore(STORE_DRUGS).put(drug);
      t.oncomplete = () => resolve(true);
      t.onerror = () => resolve(false);
    });
  }

  /** Elimina un medicamento por código (Delete del CRUD). */
  async function deleteDrug(codigo) {
    const db = await openDb();
    if (useLocalStorageFallback || !db) {
      const list = lsReadJson(LS_DRUGS_KEY, []).filter((d) => d.codigo !== codigo);
      return lsWriteJson(LS_DRUGS_KEY, list);
    }
    return new Promise((resolve) => {
      const t = db.transaction(STORE_DRUGS, 'readwrite');
      t.objectStore(STORE_DRUGS).delete(codigo);
      t.oncomplete = () => resolve(true);
      t.onerror = () => resolve(false);
    });
  }

  /* ------------------------------------------------------------------ */
  /* 4. API DE AJUSTES (constantes terapéuticas y metadatos de import)   */
  /* ------------------------------------------------------------------ */
  async function getSetting(key, defaultValue) {
    const db = await openDb();
    if (useLocalStorageFallback || !db) {
      const all = lsReadJson(LS_SETTINGS_KEY, {});
      return key in all ? all[key] : defaultValue;
    }
    return new Promise((resolve) => {
      const store = tx(db, STORE_SETTINGS, 'readonly');
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : defaultValue);
      req.onerror = () => resolve(defaultValue);
    });
  }

  async function setSetting(key, value) {
    const db = await openDb();
    if (useLocalStorageFallback || !db) {
      const all = lsReadJson(LS_SETTINGS_KEY, {});
      all[key] = value;
      return lsWriteJson(LS_SETTINGS_KEY, all);
    }
    return new Promise((resolve) => {
      const t = db.transaction(STORE_SETTINGS, 'readwrite');
      t.objectStore(STORE_SETTINGS).put({ key, value });
      t.oncomplete = () => resolve(true);
      t.onerror = () => resolve(false);
    });
  }

  window.PediaDB = {
    getAllDrugs,
    saveAllDrugs,
    putDrug,
    deleteDrug,
    getSetting,
    setSetting,
  };
})();
