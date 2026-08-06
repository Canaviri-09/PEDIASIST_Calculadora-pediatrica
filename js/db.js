/* ==========================================================================
   PEDIASIST — db.js (Persistencia Completa y Búsqueda Universal)
   ========================================================================== */

(function () {
  'use strict';

  const DB_NAME = 'pediasist_db';
  const DB_VERSION = 1;
  const STORE_DRUGS = 'drugs';

  let dbPromise = null;
  let useLocalStorageFallback = false;

  function openDb() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) {
        useLocalStorageFallback = true;
        resolve(null);
        return;
      }

      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_DRUGS)) {
          db.createObjectStore(STORE_DRUGS, { keyPath: 'codigo' });
        }
      };

      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => {
        useLocalStorageFallback = true;
        resolve(null);
      };
    });

    return dbPromise;
  }

  /* ------------------------------------------------------------------ */
  /* API DE LECTURA Y ESCRITURA                                         */
  /* ------------------------------------------------------------------ */
  async function getAllDrugs() {
    const db = await openDb();
    if (useLocalStorageFallback || !db) {
      try {
        const raw = localStorage.getItem('pediasist_drugs_all');
        return raw ? JSON.parse(raw) : [];
      } catch (e) {
        return [];
      }
    }

    return new Promise((resolve) => {
      const tx = db.transaction(STORE_DRUGS, 'readonly');
      const store = tx.objectStore(STORE_DRUGS);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
  }

  async function saveAllDrugs(drugsArray) {
    // Garantizar que todos tengan un código válido
    const cleaned = drugsArray.map((item, index) => ({
      codigo: item.codigo || item.id || `MED_${index}_${Date.now()}`,
      nombre: item.nombre || item.medicamento || item.FARMACIO || 'Sin nombre',
      concentracion: item.concentracion || item.presentacion || item.CONCENTRACION || '',
      concMg: parseFloat(item.concMg || item.concentracion_mg || 0),
      concMl: parseFloat(item.concMl || item.concentracion_ml || 1),
      dosisHabitualMgKg: parseFloat(item.dosisHabitualMgKg || item.dosis_mg_kg || 0),
      dosisMaxMg: parseFloat(item.dosisMaxMg || item.dosis_max || 0)
    }));

    const db = await openDb();
    if (useLocalStorageFallback || !db) {
      localStorage.setItem('pediasist_drugs_all', JSON.stringify(cleaned));
      return true;
    }

    return new Promise((resolve) => {
      const tx = db.transaction(STORE_DRUGS, 'readwrite');
      const store = tx.objectStore(STORE_DRUGS);
      store.clear();
      cleaned.forEach((drug) => store.put(drug));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  }

  window.PediaDB = {
    getAllDrugs,
    saveAllDrugs
  };

})();