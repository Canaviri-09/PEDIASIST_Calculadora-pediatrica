/* ==========================================================================
   PEDIASIST — dosis.js
   Pestaña "Dosis": Cálculo de Dosis Medicamentosa Pediátrica basada en Peso
   Corporal (mg/kg/día), conectada a la base de medicamentos (PediaDB/PediaDrugs).

   Fórmula (igual a la orden médica real):
     Dosis Diaria Total (mg)  = Peso (kg) × Dosis elegida (mg/kg/día)
     Nº de tomas al día       = 24 / frecuencia (horas)
     Dosis por Toma (mg)      = Dosis Diaria Total / Nº de tomas
     Volumen por Toma (ml)    = Dosis por Toma / Concentración (mg/ml)

   Resultados:
     - Azul (blanco): Dosis por Toma + "cada X horas" (lo que el interno
       administra en cada aplicación).
     - Blanco (azul), al lado: Dosis Total Diaria.
     - Desglose matemático completo en un <details> colapsable.
     - Se expone window.__pediaLastDosis para que history.js lo autoguarde.
   ========================================================================== */

(function () {
  'use strict';

  const el = (id) => document.getElementById(id);

  let dosisSearchTerm = '';
  let dosisSelectedDrug = null;

  function fmt(n, decimals) {
    if (!isFinite(n)) return '—';
    const d = decimals === undefined ? 2 : decimals;
    return n.toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: d });
  }

  /* ------------------------------------------------------------------ */
  /* 1. BUSCADOR Y LISTA DE FÁRMACOS (independiente de la pestaña Fármacos) */
  /* ------------------------------------------------------------------ */
  function getDrugs() {
    return (window.PediaDrugs && window.PediaDrugs.getAll()) || [];
  }

  function renderDosisList() {
    const container = el('dosisDrugList');
    if (!container) return;
    const term = dosisSearchTerm.trim().toLowerCase();
    const all = getDrugs();

    if (!term) {
      container.innerHTML = '<p class="empty-state">Escribe para buscar un fármaco de la base de datos.</p>';
      return;
    }

    const matches = all.filter((d) =>
      d.nombre.toLowerCase().includes(term) || d.codigo.toLowerCase().includes(term));

    if (matches.length === 0) {
      container.innerHTML = '<p class="empty-state">Ningún fármaco coincide con la búsqueda.</p>';
      return;
    }

    container.innerHTML = matches.slice(0, 30).map((d) => `
      <button type="button" class="drug-card ${dosisSelectedDrug && dosisSelectedDrug.codigo === d.codigo ? 'drug-card--active' : ''}" data-codigo="${d.codigo}">
        <div class="drug-card__info">
          <span class="drug-card__name">${d.nombre}</span>
          <span class="drug-card__meta">${d.presentacion || ''} · ${d.concentracion_mg} mg / ${d.volumen_presentacion_ml} ml</span>
          <span class="drug-card__code">${d.codigo}</span>
        </div>
      </button>
    `).join('');

    container.querySelectorAll('.drug-card').forEach((card) => {
      card.addEventListener('click', () => selectDosisDrug(card.dataset.codigo));
    });
  }

  const dosisSearchInput = el('dosisSearch');
  if (dosisSearchInput) {
    dosisSearchInput.addEventListener('input', () => {
      dosisSearchTerm = dosisSearchInput.value;
      renderDosisList();
    });
  }

  document.addEventListener('pedia:drugs-changed', () => {
    renderDosisList();
    if (dosisSelectedDrug) {
      const fresh = getDrugs().find((d) => d.codigo === dosisSelectedDrug.codigo);
      if (fresh) { dosisSelectedDrug = fresh; recalcDosis(); }
    }
  });

  /* ------------------------------------------------------------------ */
  /* 2. SELECCIÓN DE FÁRMACO                                             */
  /* ------------------------------------------------------------------ */
  function selectDosisDrug(codigo) {
    const drug = getDrugs().find((d) => d.codigo === codigo);
    if (!drug) return;
    dosisSelectedDrug = drug;

    el('dosisControls').hidden = false;
    el('dosisDrugName').textContent = drug.nombre;
    el('dosisDrugMeta').textContent =
      `${drug.codigo} · ${drug.presentacion || ''} · ${drug.concentracion_mg} mg / ${drug.volumen_presentacion_ml} ml`;

    const stockOk = window.PediaDrugs.isStockOk(drug.saldo);
    const badge = el('dosisDrugStockBadge');
    badge.textContent = stockOk ? 'EN STOCK' : 'SIN STOCK';
    badge.className = `badge ${stockOk ? 'badge--success' : 'badge--danger'}`;

    const notaEl = el('dosisNotaClinica');
    if (drug.nota_clinica) {
      notaEl.hidden = false;
      notaEl.textContent = `⚠ ${drug.nota_clinica}`;
    } else {
      notaEl.hidden = true;
    }

    el('dosisMgKgDia').value = drug.dosis_default_mg_kg_dia || '';
    el('dosisMgKgHint').textContent =
      `mg/kg/día · rango ${drug.dosis_min_mg_kg_dia}-${drug.dosis_max_mg_kg_dia}`;

    const freqGroup = el('dosisFrecuenciaGroup');
    let matched = false;
    freqGroup.querySelectorAll('.pill').forEach((p) => {
      const isMatch = parseFloat(p.dataset.value) === drug.frecuencia_default_horas;
      p.setAttribute('aria-pressed', String(isMatch));
      if (isMatch) matched = true;
    });
    el('dosisFrecuenciaManual').value = matched ? '' : (drug.frecuencia_default_horas || '');

    renderDosisList();
    recalcDosis();
    el('dosisControls').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ------------------------------------------------------------------ */
  /* 3. FRECUENCIA ACTIVA (pill seleccionado o manual)                   */
  /* ------------------------------------------------------------------ */
  function activeFrecuencia() {
    const manual = parseFloat(el('dosisFrecuenciaManual').value);
    if (isFinite(manual) && manual > 0) return manual;
    const activePill = el('dosisFrecuenciaGroup').querySelector('.pill[aria-pressed="true"]');
    return activePill ? parseFloat(activePill.dataset.value) : null;
  }

  /* ------------------------------------------------------------------ */
  /* 4. CÁLCULO Y RENDER DE RESULTADOS                                   */
  /* ------------------------------------------------------------------ */
  function buildBreakdown(rows) {
    const body = el('breakdownDosis').querySelector('.breakdown__body');
    body.innerHTML = rows.map((r) => `
      <div class="breakdown__step">
        <div>
          <span>${r.label}</span>
          <span class="breakdown__formula-name">${r.formula}</span>
        </div>
        <strong>${r.value}</strong>
      </div>
    `).join('');
  }

  function recalcDosis() {
    const resultsBox = el('dosisResults');
    const volumenNote = el('dosisVolumenNote');

    if (!dosisSelectedDrug) {
      resultsBox.hidden = true;
      el('dosisResultsVolumen').hidden = true;
      volumenNote.hidden = true;
      return;
    }

    const peso = parseFloat(el('pesoKgDosis').value);
    const dosisMgKgDia = parseFloat(el('dosisMgKgDia').value);
    const frecuencia = activeFrecuencia();

    if (!isFinite(peso) || peso <= 0 || !isFinite(dosisMgKgDia) || dosisMgKgDia <= 0 || !frecuencia) {
      resultsBox.hidden = true;
      el('dosisResultsVolumen').hidden = true;
      volumenNote.hidden = true;
      return;
    }

    const drug = dosisSelectedDrug;
    const concentracionMgMl = drug.concentracion_mg / drug.volumen_presentacion_ml;
    const dosisDiariaMg = peso * dosisMgKgDia;
    const numTomas = 24 / frecuencia;
    const dosisPorTomaMg = dosisDiariaMg / numTomas;
    const volumenMl = dosisPorTomaMg / concentracionMgMl;
    const volumenDiarioMl = dosisDiariaMg / concentracionMgMl;

    // El volumen en mL es lo que el interno realmente aspira/administra: va primero y destacado.
    el('dosisResultsVolumen').hidden = false;
    el('dosisVolumenTomaValue').textContent = `${fmt(volumenMl, 2)} mL`;
    el('dosisVolumenFrecuenciaSub').textContent = `Cada ${fmt(frecuencia, 0)} horas · ${fmt(numTomas, 1)} tomas/día`;
    el('dosisVolumenTotalValue').textContent = `${fmt(volumenDiarioMl, 2)} mL`;

    resultsBox.hidden = false;
    el('dosisPorTomaValue').textContent = `${fmt(dosisPorTomaMg, 1)} mg`;
    el('dosisFrecuenciaSub').textContent = `Cada ${fmt(frecuencia, 0)} horas · ${fmt(numTomas, 1)} tomas/día`;
    el('dosisTotalValue').textContent = `${fmt(dosisDiariaMg, 1)} mg`;

    volumenNote.hidden = false;
    volumenNote.textContent =
      `${drug.nombre} · concentración ${fmt(concentracionMgMl, 2)} mg/mL`;

    buildBreakdown([
      { label: 'Dosis Diaria Total', formula: `${fmt(peso)} kg × ${fmt(dosisMgKgDia, 2)} mg/kg/día`, value: `${fmt(dosisDiariaMg, 2)} mg/día` },
      { label: 'Número de tomas al día', formula: `24 ÷ ${fmt(frecuencia, 0)} horas`, value: fmt(numTomas, 2) },
      { label: 'Dosis por Toma', formula: `${fmt(dosisDiariaMg, 2)} mg ÷ ${fmt(numTomas, 2)} tomas`, value: `${fmt(dosisPorTomaMg, 2)} mg` },
      { label: 'Concentración del fármaco', formula: `${drug.concentracion_mg} mg ÷ ${drug.volumen_presentacion_ml} mL`, value: `${fmt(concentracionMgMl, 2)} mg/mL` },
      { label: 'Volumen a administrar por toma', formula: `${fmt(dosisPorTomaMg, 2)} mg ÷ ${fmt(concentracionMgMl, 2)} mg/mL`, value: `${fmt(volumenMl, 2)} mL` },
      { label: 'Volumen total diario', formula: `${fmt(dosisDiariaMg, 2)} mg ÷ ${fmt(concentracionMgMl, 2)} mg/mL`, value: `${fmt(volumenDiarioMl, 2)} mL` },
    ]);

    // Snapshot para el historial (ver history.js)
    window.__pediaLastDosis = {
      inputs: { codigo: drug.codigo, pesoKg: peso, dosisMgKgDia, frecuencia },
      result: { dosisDiariaMg, numTomas, dosisPorTomaMg, concentracionMgMl, volumenMl, volumenDiarioMl },
    };
  }

  /* ------------------------------------------------------------------ */
  /* 5. EVENTOS                                                           */
  /* ------------------------------------------------------------------ */
  const dosisControls = el('dosisControls');
  if (dosisControls) {
    dosisControls.addEventListener('input', recalcDosis);
    dosisControls.addEventListener('change', recalcDosis);
    dosisControls.addEventListener('pill:change', recalcDosis);
  }

  window.PediaDosis = { selectDrug: selectDosisDrug };

})();
