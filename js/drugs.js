/* ==========================================================================
   PEDIASIST — drugs.js
   FASE 3: Módulo 2 — Buscador de fármacos, dosificación y dilución neta.

   Este archivo:
     - Mantiene una base de datos semilla de fármacos (se reemplaza/amplía
       vía Excel en la Fase 5, a través de db.js + crud.js).
     - Implementa el buscador predictivo + barra alfabética A-Z.
     - Calcula dosis diaria, dosis por toma y volumen neto a aspirar,
       siguiendo exactamente el algoritmo de la sección 3.3 del brief.
     - Pinta el Hero Result, la instrucción de enfermería y el desglose.

   NOTA sobre "modo" de dosis:
     - modo: 'dia'  → dosis_default_mg_kg_dia es un total diario (ej. antibióticos)
     - modo: 'toma' → dosis_default_mg_kg_dia es en realidad mg/kg POR TOMA
       (ej. antipiréticos como Metamizol/Paracetamol), tal como indica 3.2.
   ========================================================================== */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. BASE DE DATOS SEMILLA DE FÁRMACOS                                 */
  /*    Reemplazable/ampliable en la Fase 5 vía importación de Excel.     */
  /* ------------------------------------------------------------------ */
  const SEED_DRUGS = [
    {
      codigo: 'J0122', nombre: 'Cefotaxima', presentacion: 'Inyectable',
      concentracion_mg: 1000, volumen_presentacion_ml: 10,
      dosis_min_mg_kg_dia: 100, dosis_max_mg_kg_dia: 200, dosis_default_mg_kg_dia: 150, modo: 'dia',
      frecuencia_default_horas: 6, volumen_dilucion_recomendado_ml: 20, tiempo_pase_min: 30,
      saldo: 'CON STOCK'
    },
    {
      codigo: 'J0169', nombre: 'Ceftriaxona', presentacion: 'Inyectable',
      concentracion_mg: 1000, volumen_presentacion_ml: 10,
      dosis_min_mg_kg_dia: 50, dosis_max_mg_kg_dia: 100, dosis_default_mg_kg_dia: 80, modo: 'dia',
      frecuencia_default_horas: 12, volumen_dilucion_recomendado_ml: 50, tiempo_pase_min: 30,
      saldo: 'CON STOCK'
    },
    {
      codigo: 'A06B1', nombre: 'Ampicilina', presentacion: 'Inyectable',
      concentracion_mg: 1000, volumen_presentacion_ml: 5,
      dosis_min_mg_kg_dia: 100, dosis_max_mg_kg_dia: 200, dosis_default_mg_kg_dia: 150, modo: 'dia',
      frecuencia_default_horas: 6, volumen_dilucion_recomendado_ml: 20, tiempo_pase_min: 30,
      saldo: '0'
    },
    {
      codigo: 'M0245', nombre: 'Metamizol (Dipirona)', presentacion: 'Inyectable',
      concentracion_mg: 1000, volumen_presentacion_ml: 2,
      dosis_min_mg_kg_dia: 10, dosis_max_mg_kg_dia: 20, dosis_default_mg_kg_dia: 15, modo: 'toma',
      frecuencia_default_horas: 8, volumen_dilucion_recomendado_ml: 10, tiempo_pase_min: 15,
      saldo: 'CON STOCK'
    },
    {
      codigo: 'P0110', nombre: 'Paracetamol', presentacion: 'Jarabe',
      concentracion_mg: 120, volumen_presentacion_ml: 5,
      dosis_min_mg_kg_dia: 10, dosis_max_mg_kg_dia: 15, dosis_default_mg_kg_dia: 12.5, modo: 'toma',
      frecuencia_default_horas: 6, volumen_dilucion_recomendado_ml: 0, tiempo_pase_min: 0,
      saldo: 'CON STOCK'
    },
    {
      codigo: 'G0310', nombre: 'Gentamicina', presentacion: 'Inyectable',
      concentracion_mg: 80, volumen_presentacion_ml: 2,
      dosis_min_mg_kg_dia: 5, dosis_max_mg_kg_dia: 7.5, dosis_default_mg_kg_dia: 5, modo: 'dia',
      frecuencia_default_horas: 24, volumen_dilucion_recomendado_ml: 50, tiempo_pase_min: 30,
      saldo: 'CON STOCK'
    },
    {
      codigo: 'V0088', nombre: 'Vancomicina', presentacion: 'Inyectable',
      concentracion_mg: 500, volumen_presentacion_ml: 10,
      dosis_min_mg_kg_dia: 40, dosis_max_mg_kg_dia: 60, dosis_default_mg_kg_dia: 40, modo: 'dia',
      frecuencia_default_horas: 6, volumen_dilucion_recomendado_ml: 100, tiempo_pase_min: 60,
      saldo: '1 UNIDAD'
    },
    {
      codigo: 'M0459', nombre: 'Metronidazol', presentacion: 'Inyectable',
      concentracion_mg: 500, volumen_presentacion_ml: 100,
      dosis_min_mg_kg_dia: 22.5, dosis_max_mg_kg_dia: 40, dosis_default_mg_kg_dia: 30, modo: 'dia',
      frecuencia_default_horas: 8, volumen_dilucion_recomendado_ml: 0, tiempo_pase_min: 30,
      saldo: 'CON STOCK'
    },
    {
      codigo: 'D0021', nombre: 'Dexametasona', presentacion: 'Inyectable',
      concentracion_mg: 8, volumen_presentacion_ml: 2,
      dosis_min_mg_kg_dia: 0.15, dosis_max_mg_kg_dia: 0.6, dosis_default_mg_kg_dia: 0.3, modo: 'dia',
      frecuencia_default_horas: 6, volumen_dilucion_recomendado_ml: 10, tiempo_pase_min: 10,
      saldo: 'CON STOCK'
    },
    {
      codigo: 'I0075', nombre: 'Ibuprofeno', presentacion: 'Jarabe',
      concentracion_mg: 100, volumen_presentacion_ml: 5,
      dosis_min_mg_kg_dia: 5, dosis_max_mg_kg_dia: 10, dosis_default_mg_kg_dia: 7.5, modo: 'toma',
      frecuencia_default_horas: 8, volumen_dilucion_recomendado_ml: 0, tiempo_pase_min: 0,
      saldo: '0'
    },
    {
      codigo: 'F0033', nombre: 'Fenobarbital', presentacion: 'Inyectable',
      concentracion_mg: 200, volumen_presentacion_ml: 2,
      dosis_min_mg_kg_dia: 15, dosis_max_mg_kg_dia: 20, dosis_default_mg_kg_dia: 20, modo: 'dia',
      frecuencia_default_horas: 12, volumen_dilucion_recomendado_ml: 10, tiempo_pase_min: 15,
      saldo: '2 unidades'
    },
    {
      codigo: 'A0512', nombre: 'Amikacina', presentacion: 'Inyectable',
      concentracion_mg: 500, volumen_presentacion_ml: 2,
      dosis_min_mg_kg_dia: 15, dosis_max_mg_kg_dia: 22.5, dosis_default_mg_kg_dia: 15, modo: 'dia',
      frecuencia_default_horas: 24, volumen_dilucion_recomendado_ml: 50, tiempo_pase_min: 30,
      saldo: 'CON STOCK'
    }
  ];

  // Estado local mutable — respaldado por IndexedDB/localStorage (js/db.js) desde la Fase 5
  let drugsDB = SEED_DRUGS.slice();
  let selectedDrug = null;
  let activeFilterLetter = 'TODOS';
  let searchTerm = '';

  function notifyChange() {
    document.dispatchEvent(new CustomEvent('pedia:drugs-changed', { detail: { drugs: drugsDB } }));
  }

  window.PediaDrugs = {
    getAll: () => drugsDB,
    /** Reemplaza toda la lista en memoria + la vista. No persiste por sí sola (ver setAllAndPersist). */
    setAll: (arr) => { drugsDB = arr; renderList(); renderAzBar(); },
    /** Reemplaza toda la lista en memoria, la vista, Y la persiste en la base local (usado por importación Excel). */
    setAllAndPersist: async (arr) => {
      drugsDB = arr;
      renderList();
      renderAzBar();
      notifyChange();
      await window.PediaDB.saveAllDrugs(arr);
    },
    /** Crea o actualiza un fármaco (CRUD) y persiste. */
    upsert: async (drug) => {
      const idx = drugsDB.findIndex((d) => d.codigo === drug.codigo);
      if (idx >= 0) drugsDB[idx] = drug; else drugsDB.push(drug);
      renderList();
      renderAzBar();
      notifyChange();
      await window.PediaDB.putDrug(drug);
    },
    /** Elimina un fármaco (CRUD) y persiste. */
    remove: async (codigo) => {
      drugsDB = drugsDB.filter((d) => d.codigo !== codigo);
      if (selectedDrug && selectedDrug.codigo === codigo) {
        selectedDrug = null;
        el('drugControls').hidden = true;
      }
      renderList();
      renderAzBar();
      notifyChange();
      await window.PediaDB.deleteDrug(codigo);
    },
    isStockOk: (saldo) => isStockOk(saldo),
    selectDrug: (codigo) => selectDrug(codigo),
  };

  /* ------------------------------------------------------------------ */
  /* 1B. CARGA INICIAL DESDE LA BASE LOCAL (IndexedDB/localStorage)      */
  /*     Si la base está vacía (primer uso), se siembra con SEED_DRUGS.  */
  /* ------------------------------------------------------------------ */
  async function initFromDb() {
    if (!window.PediaDB) return; // db.js no cargado: se sigue usando SEED_DRUGS en memoria
    const stored = await window.PediaDB.getAllDrugs();
    if (stored && stored.length > 0) {
      drugsDB = stored;
    } else {
      drugsDB = SEED_DRUGS.slice();
      await window.PediaDB.saveAllDrugs(drugsDB);
    }
    renderAzBar();
    renderList();
    notifyChange();
  }

  /* ------------------------------------------------------------------ */
  /* 2. FUNCIONES DE CÁLCULO PURAS                                       */
  /* ------------------------------------------------------------------ */
  function calcularDosificacion(drug, pesoKg, dosisMgKgSeleccionada, frecuenciaHoras) {
    const numTomas = 24 / frecuenciaHoras;
    const concentracionMgMl = drug.concentracion_mg / drug.volumen_presentacion_ml;

    let dosisDiariaMg, dosisPorTomaMg;
    if (drug.modo === 'toma') {
      dosisPorTomaMg = pesoKg * dosisMgKgSeleccionada;
      dosisDiariaMg = dosisPorTomaMg * numTomas;
    } else {
      dosisDiariaMg = pesoKg * dosisMgKgSeleccionada;
      dosisPorTomaMg = dosisDiariaMg / numTomas;
    }

    const volumenDosisMl = dosisPorTomaMg / concentracionMgMl;

    const steps = [
      { label: 'Concentración del fármaco', value: `${concentracionMgMl.toFixed(2)} mg/ml`, formula: '' },
      drug.modo === 'toma'
        ? { label: 'Dosis por toma', value: `${dosisPorTomaMg.toFixed(2)} mg`, formula: 'Peso × dosis mg/kg/dosis' }
        : { label: 'Dosis diaria total', value: `${dosisDiariaMg.toFixed(2)} mg`, formula: 'Peso × dosis mg/kg/día' },
      { label: 'Número de tomas al día', value: `${numTomas.toFixed(2)}`, formula: '24 / frecuencia seleccionada' },
      drug.modo === 'toma'
        ? { label: 'Dosis diaria total', value: `${dosisDiariaMg.toFixed(2)} mg`, formula: 'Dosis por toma × número de tomas' }
        : { label: 'Dosis por toma', value: `${dosisPorTomaMg.toFixed(2)} mg`, formula: 'Dosis diaria / número de tomas' },
      { label: 'Volumen neto a aspirar', value: `${volumenDosisMl.toFixed(2)} ml`, formula: 'Dosis por toma / concentración mg/ml' }
    ];

    return { dosisDiariaMg, dosisPorTomaMg, concentracionMgMl, volumenDosisMl, numTomas, steps };
  }

  window.PediaDrugs.calcularDosificacion = calcularDosificacion;

  /* ------------------------------------------------------------------ */
  /* 3. RENDER — BARRA A-Z                                               */
  /* ------------------------------------------------------------------ */
  const el = (id) => document.getElementById(id);

  function renderAzBar() {
    const bar = el('azBar');
    const lettersInUse = new Set(drugsDB.map((d) => d.nombre.trim().charAt(0).toUpperCase()));
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

    let html = `<button type="button" class="az-btn ${activeFilterLetter === 'TODOS' ? 'az-btn--active' : ''}" data-letter="TODOS">TODOS</button>`;
    alphabet.forEach((letter) => {
      const disabled = !lettersInUse.has(letter);
      html += `<button type="button" class="az-btn ${activeFilterLetter === letter ? 'az-btn--active' : ''}"
                 data-letter="${letter}" ${disabled ? 'disabled' : ''}
                 style="${disabled ? 'opacity:.3;cursor:not-allowed;' : ''}">${letter}</button>`;
    });
    bar.innerHTML = html;

    bar.querySelectorAll('.az-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilterLetter = btn.dataset.letter;
        renderAzBar();
        renderList();
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* 4. RENDER — LISTA DE FÁRMACOS FILTRADA                              */
  /* ------------------------------------------------------------------ */
  function isStockOk(saldo) {
    const s = String(saldo).trim();
    if (/SIN STOCK/i.test(s) || s === '0') return false;
    return /CON STOCK/i.test(s) || /^\d+/.test(s); // "CON STOCK", "1 UNIDAD", "2 unidades", etc.
  }

  function stockBadge(saldo) {
    const ok = isStockOk(saldo);
    return ok
      ? `<span class="badge badge--success">EN STOCK</span>`
      : `<span class="badge badge--danger">SIN STOCK</span>`;
  }

  function filteredDrugs() {
    return drugsDB.filter((d) => {
      const matchLetter = activeFilterLetter === 'TODOS' || d.nombre.trim().charAt(0).toUpperCase() === activeFilterLetter;
      const term = searchTerm.trim().toLowerCase();
      const matchSearch = !term || d.nombre.toLowerCase().includes(term) || d.codigo.toLowerCase().includes(term);
      return matchLetter && matchSearch;
    });
  }

  function renderList() {
    const list = el('drugList');
    const items = filteredDrugs();

    if (items.length === 0) {
      list.innerHTML = `<p class="empty-state">Ningún fármaco coincide con la búsqueda.</p>`;
      return;
    }

    list.innerHTML = items.map((d) => `
      <button type="button" class="drug-card ${selectedDrug && selectedDrug.codigo === d.codigo ? 'drug-card--active' : ''}" data-codigo="${d.codigo}">
        <div class="drug-card__info">
          <span class="drug-card__name">${d.nombre}</span>
          <span class="drug-card__meta">${d.presentacion} · ${d.concentracion_mg} mg / ${d.volumen_presentacion_ml} ml</span>
          <span class="drug-card__code">${d.codigo}</span>
        </div>
        ${stockBadge(String(d.saldo))}
      </button>
    `).join('');

    list.querySelectorAll('.drug-card').forEach((card) => {
      card.addEventListener('click', () => selectDrug(card.dataset.codigo));
    });
  }

  /* ------------------------------------------------------------------ */
  /* 5. SELECCIÓN DE FÁRMACO Y CONTROLES                                 */
  /* ------------------------------------------------------------------ */
  function selectDrug(codigo) {
    selectedDrug = drugsDB.find((d) => d.codigo === codigo) || null;
    if (!selectedDrug) return;

    el('drugControls').hidden = false;
    el('selectedDrugName').textContent = selectedDrug.nombre;
    el('selectedDrugMeta').textContent =
      `${selectedDrug.codigo} · ${selectedDrug.presentacion} · ${selectedDrug.concentracion_mg} mg / ${selectedDrug.volumen_presentacion_ml} ml`;
    const stockOk = isStockOk(selectedDrug.saldo);
    const stockBadgeEl = el('selectedDrugStockBadge');
    stockBadgeEl.textContent = stockOk ? 'EN STOCK' : 'SIN STOCK';
    stockBadgeEl.className = `badge ${stockOk ? 'badge--success' : 'badge--danger'}`;

    const notaEl = el('farmacoNotaClinica');
    if (selectedDrug.nota_clinica) {
      notaEl.hidden = false;
      notaEl.textContent = `⚠ ${selectedDrug.nota_clinica}`;
    } else {
      notaEl.hidden = true;
    }

    el('dosisMgKg').value = selectedDrug.dosis_default_mg_kg_dia;
    el('dosisRangoHint').textContent =
      `${selectedDrug.modo === 'toma' ? 'mg/kg/dosis' : 'mg/kg/día'} · rango ${selectedDrug.dosis_min_mg_kg_dia}-${selectedDrug.dosis_max_mg_kg_dia}`;

    // Activar el pill de frecuencia más cercano a la frecuencia por defecto del fármaco
    const freqGroup = el('frecuenciaGroup');
    let matched = false;
    freqGroup.querySelectorAll('.pill').forEach((p) => {
      const isMatch = parseFloat(p.dataset.value) === selectedDrug.frecuencia_default_horas;
      p.setAttribute('aria-pressed', String(isMatch));
      if (isMatch) matched = true;
    });
    el('frecuenciaManual').value = matched ? '' : selectedDrug.frecuencia_default_horas;

    renderList(); // refresca el estado "activo" visual en la tarjeta
    recalcular();
    el('drugControls').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ------------------------------------------------------------------ */
  /* 6. CÁLCULO Y RENDER DE RESULTADOS                                   */
  /* ------------------------------------------------------------------ */
  function activeFrecuencia() {
    const manual = parseFloat(el('frecuenciaManual').value);
    if (isFinite(manual) && manual > 0) return manual;
    const active = el('frecuenciaGroup').querySelector('.pill[aria-pressed="true"]');
    return active ? parseFloat(active.dataset.value) : 6;
  }

  function renderHero(drug, calc, esRiesgo) {
    const hero = el('heroFarmaco');
    const value = hero.querySelector('.hero-result__value');
    const sub = hero.querySelector('.hero-result__sub');
    const eyebrow = hero.querySelector('.hero-result__eyebrow');

    hero.classList.remove('hero-result--empty', 'hero-result--danger', 'hero-result--success');

    if (!drug || !calc) {
      hero.classList.add('hero-result--empty');
      eyebrow.textContent = 'Resultado';
      value.textContent = 'Selecciona un fármaco';
      sub.textContent = 'El resultado se mostrará aquí';
      return;
    }

    eyebrow.textContent = drug.nombre.toUpperCase();
    value.textContent = `${calc.volumenDosisMl.toFixed(2)} ml (${calc.dosisPorTomaMg.toFixed(1)} mg)`;
    const via = drug.presentacion.toLowerCase().includes('inyect') ? 'EV' : 'VO';
    sub.textContent = `${via} cada ${activeFrecuencia()} horas`;

    hero.classList.add(esRiesgo ? 'hero-result--danger' : 'hero-result--success');
  }

  function renderDoseRangeBadge(drug, dosisSeleccionada) {
    const badge = el('doseRangeBadge');
    const fuera = dosisSeleccionada < drug.dosis_min_mg_kg_dia || dosisSeleccionada > drug.dosis_max_mg_kg_dia;
    badge.textContent = fuera ? '⚠ Fuera del rango publicado' : '✓ Dentro de rango';
    badge.className = `dose-range-badge ${fuera ? 'dose-range-badge--danger' : 'dose-range-badge--ok'}`;
    return fuera;
  }

  function renderBreakdown(drug, calc, pesoKg, frecuencia) {
    const body = document.querySelector('#breakdownFarmaco .breakdown__body');
    const dilucionTxt = drug.volumen_dilucion_recomendado_ml > 0
      ? `diluir en <strong>${drug.volumen_dilucion_recomendado_ml} ml</strong> de Solución Fisiológica 0.9% (o Dextrosa 5%)`
      : 'administrar directo según indicación del fabricante';
    const pasarTxt = drug.tiempo_pase_min > 0 ? `Pasar por bomba de infusión en ${drug.tiempo_pase_min} minutos.` : '';

    const instruccion = `
      <p class="nursing-instruction">
        <strong>Instrucción de enfermería:</strong> Aspirar <strong>${calc.volumenDosisMl.toFixed(2)} ml</strong>
        del frasco/ampolla y ${dilucionTxt}. ${pasarTxt}
      </p>`;

    const stepsHtml = calc.steps.map((s) => `
      <div class="breakdown__step">
        <span>${s.label}</span>
        <span>${s.value}</span>
      </div>
      ${s.formula ? `<span class="breakdown__formula-name">${s.formula}</span>` : ''}
    `).join('');

    const datosUsados = `
      <div class="breakdown__step" style="border-top:none; margin-top:10px;">
        <span>Datos usados</span>
        <span>Peso ${pesoKg} kg · Frecuencia ${frecuencia}h</span>
      </div>`;

    body.innerHTML = instruccion + stepsHtml + datosUsados;
  }

  function recalcular() {
    if (!selectedDrug) { renderHero(null, null, false); return; }

    const pesoKg = parseFloat(el('pesoKgFarmaco').value);
    const dosisSeleccionada = parseFloat(el('dosisMgKg').value);
    const frecuencia = activeFrecuencia();

    if (!isFinite(pesoKg) || pesoKg <= 0 || !isFinite(dosisSeleccionada) || !isFinite(frecuencia) || frecuencia <= 0) {
      renderHero(selectedDrug, null, false);
      document.querySelector('#breakdownFarmaco .breakdown__body').innerHTML =
        '<p class="breakdown__empty">Completa peso, dosis y frecuencia para calcular.</p>';
      return;
    }

    const calc = calcularDosificacion(selectedDrug, pesoKg, dosisSeleccionada, frecuencia);
    const fueraDeRango = renderDoseRangeBadge(selectedDrug, dosisSeleccionada);
    const sinStock = !isStockOk(selectedDrug.saldo);

    renderHero(selectedDrug, calc, fueraDeRango || sinStock);
    renderBreakdown(selectedDrug, calc, pesoKg, frecuencia);

    window.__pediaLastFarmaco = {
      inputs: { codigo: selectedDrug.codigo, pesoKg, dosisSeleccionada, frecuencia },
      result: calc
    };
  }

  /* ------------------------------------------------------------------ */
  /* 7. WIRING DE EVENTOS                                                */
  /* ------------------------------------------------------------------ */
  const searchInput = el('drugSearch');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchTerm = searchInput.value;
      renderList();
    });
  }

  const drugControls = el('drugControls');
  if (drugControls) {
    drugControls.addEventListener('input', recalcular);
    drugControls.addEventListener('pill:change', recalcular);
  }

  // Primer pintado inmediato con el seed en memoria (percepción de velocidad),
  // luego se reemplaza por los datos persistidos (o se siembra la base si es la primera vez).
  renderAzBar();
  renderList();
  initFromDb();

})();
