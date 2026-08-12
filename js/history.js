/* ==========================================================================
   PEDIASIST — history.js
   FASE 4: Módulo 3 — Historial automático en cola FIFO (máximo 50 registros)
   e impresiones.

   Responsabilidades:
     - Escuchar los cambios de cálculo en Hidratación y Fármacos.
     - Debouncear el autoguardado (1.5 segundos) para no saturar al tipear.
     - Guardar en localStorage (clave `pediatric_calc_history`) usando cola FIFO.
     - Renderizar dinámicamente las tarjetas expansibles.
     - Funcionalidades: Reutilizar datos, eliminar ítem, vaciar historial,
       descargar TXT e imprimir PDF.
   ========================================================================== */

(function () {
  'use strict';

  const el = (id) => document.getElementById(id);
  const KEY_HISTORY = 'pediatric_calc_history';
  const MAX_ITEMS = 50;

  let lastSavedHydInputs = null;
  let lastSavedDrugInputs = null;
  let lastSavedCargaInputs = null;
  let lastSavedDosisInputs = null;

  /* ------------------------------------------------------------------ */
  /* 1. LECTURA Y ESCRITURA DE LA COLA FIFO                              */
  /* ------------------------------------------------------------------ */
  function getHistory() {
    try {
      const raw = localStorage.getItem(KEY_HISTORY);
      const list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list)) return [];
      // Descarta registros de versiones anteriores incompatibles (esquema
      // viejo) para que un dato corrupto no rompa el render de toda la lista.
      return list.filter((h) => h && h.tipo && h.inputs && h.result);
    } catch (e) {
      console.warn('PediaSist: no se pudo leer el historial.', e);
      return [];
    }
  }

  function saveHistory(list) {
    try {
      localStorage.setItem(KEY_HISTORY, JSON.stringify(list));
      return true;
    } catch (e) {
      console.warn('PediaSist: no se pudo escribir el historial.', e);
      return false;
    }
  }

  function addRecord(record) {
    let history = getHistory();
    
    // Cola FIFO: agregar al inicio
    history.unshift(record);
    
    // Si excede el máximo, eliminar el más antiguo (el último)
    if (history.length > MAX_ITEMS) {
      history = history.slice(0, MAX_ITEMS);
    }
    
    saveHistory(history);
    renderHistory();
  }

  /* ------------------------------------------------------------------ */
  /* 2. AUTO-GUARDADO DE CÁLCULOS (Debounced)                             */
  /* ------------------------------------------------------------------ */
  let hydTimeout = null;
  function debounceSaveHydration() {
    if (hydTimeout) clearTimeout(hydTimeout);
    hydTimeout = setTimeout(saveLastHydration, 1500);
  }

  let drugTimeout = null;
  function debounceSaveDrug() {
    if (drugTimeout) clearTimeout(drugTimeout);
    drugTimeout = setTimeout(saveLastDrug, 1500);
  }

  let cargaTimeout = null;
  function debounceSaveCarga() {
    if (cargaTimeout) clearTimeout(cargaTimeout);
    cargaTimeout = setTimeout(saveLastCarga, 1500);
  }

  let dosisTimeout = null;
  function debounceSaveDosis() {
    if (dosisTimeout) clearTimeout(dosisTimeout);
    dosisTimeout = setTimeout(saveLastDosis, 1500);
  }

  function saveLastHydration() {
    const data = window.__pediaLastMantenimiento;
    if (!data || !isFinite(data.inputs.pesoKg) || data.inputs.pesoKg <= 0) return;

    const inputsStr = JSON.stringify(data.inputs);
    if (inputsStr === lastSavedHydInputs) return;

    const record = {
      id: 'hyd_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      fecha: formatFecha(new Date()),
      tipo: 'hidratacion',
      peso: data.inputs.pesoKg,
      talla: data.inputs.tallaCm,
      title: `Mantenimiento (${data.inputs.horas}h): ${data.result.velocidad.toFixed(1)} mL/h`,
      inputs: data.inputs,
      result: data.result,
      inputsStr
    };

    lastSavedHydInputs = inputsStr;
    addRecord(record);
  }

  function saveLastCarga() {
    const data = window.__pediaLastCarga;
    if (!data || !isFinite(data.inputs.pesoKg) || data.inputs.pesoKg <= 0) return;

    const inputsStr = JSON.stringify(data.inputs);
    if (inputsStr === lastSavedCargaInputs) return;

    const record = {
      id: 'carga_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      fecha: formatFecha(new Date()),
      tipo: 'carga',
      peso: data.inputs.pesoKg,
      talla: null,
      title: `Carga: ${data.result.volumen.toFixed(0)} mL de ${data.result.solucionLabel}`,
      inputs: data.inputs,
      result: data.result,
      inputsStr
    };

    lastSavedCargaInputs = inputsStr;
    addRecord(record);
  }

  function saveLastDrug() {
    const data = window.__pediaLastFarmaco;
    if (!data || isNaN(data.inputs.pesoKg) || data.inputs.pesoKg <= 0) return;

    // Evitar duplicados consecutivos idénticos
    const inputsStr = JSON.stringify(data.inputs);
    if (inputsStr === lastSavedDrugInputs) return;

    const drug = window.PediaDrugs.getAll().find(d => d.codigo === data.inputs.codigo);
    if (!drug) return;

    const record = {
      id: 'drug_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      fecha: formatFecha(new Date()),
      tipo: 'farmaco',
      peso: data.inputs.pesoKg,
      talla: null,
      title: `${drug.nombre.toUpperCase()}: ${data.result.volumenDosisMl.toFixed(2)} ml (${data.result.dosisPorTomaMg.toFixed(1)} mg)`,
      inputs: data.inputs,
      result: data.result,
      inputsStr
    };

    lastSavedDrugInputs = inputsStr;
    addRecord(record);
  }

  function saveLastDosis() {
    const data = window.__pediaLastDosis;
    if (!data || !isFinite(data.inputs.pesoKg) || data.inputs.pesoKg <= 0) return;

    const inputsStr = JSON.stringify(data.inputs);
    if (inputsStr === lastSavedDosisInputs) return;

    const drug = window.PediaDrugs.getAll().find(d => d.codigo === data.inputs.codigo);
    if (!drug) return;

    const record = {
      id: 'dosis_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      fecha: formatFecha(new Date()),
      tipo: 'dosis',
      peso: data.inputs.pesoKg,
      talla: null,
      title: `${drug.nombre.toUpperCase()}: ${data.result.dosisPorTomaMg.toFixed(1)} mg c/${data.inputs.frecuencia}h (${data.result.dosisDiariaMg.toFixed(1)} mg/día)`,
      inputs: data.inputs,
      result: data.result,
      inputsStr
    };

    lastSavedDosisInputs = inputsStr;
    addRecord(record);
  }

  function formatFecha(date) {
    return date.toLocaleString('es-ES', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  /* ------------------------------------------------------------------ */
  /* 3. RENDER — LISTA DE HISTORIAL                                      */
  /* ------------------------------------------------------------------ */
  function getCriterioLabel(c) {
    switch (c) {
      case 'npo': return 'NPO (100%)';
      case 'vo': return 'Vía Oral (65%)';
      case 'alta': return 'Alta (40%)';
      case 'siadh': return 'SIADH/Infecciones (70.5%)';
      default: return 'Criterio Clínico';
    }
  }

  function buildHydrationDetails(inputs, res) {
    const formulaLabel = inputs.formula === 'holliday' ? 'Holliday-Segar' : 'Superficie Corporal';
    const naTxt = inputs.naModo === 'directo' ? `${inputs.naKgDia} mEq/kg/día (directo)` : `${inputs.naMin}-${inputs.naMax} mEq/kg/día × ${inputs.naPct}%`;
    const kTxt = inputs.kModo === 'directo' ? `${inputs.kKgDia} mEq/kg/día (directo)` : `${inputs.kMin}-${inputs.kMax} mEq/kg/día × ${inputs.kPct}%`;
    return `
      <div class="history-card__row"><span>Fórmula</span><span>${formulaLabel}</span></div>
      <div class="history-card__row"><span>Horas del turno</span><span>${inputs.horas} h</span></div>
      <div class="history-card__row"><span>Criterio clínico</span><span>${inputs.pct}%</span></div>
      <div class="history-card__row"><span>Velocidad de infusión</span><strong>${res.velocidad.toFixed(2)} mL/h</strong></div>
      <div class="history-card__row"><span>Total del turno</span><span>${res.total.toFixed(1)} mL</span></div>
      <div class="history-card__row"><span>Dextrosa 5%</span><span>${res.volPeriodo.toFixed(2)} mL</span></div>
      <div class="history-card__row"><span>Na⁺</span><span>${naTxt} → ${res.naMl.toFixed(2)} mL</span></div>
      <div class="history-card__row"><span>K⁺</span><span>${kTxt} → ${res.kMl.toFixed(2)} mL</span></div>
    `;
  }

  function buildCargaDetails(inputs, res) {
    return `
      <div class="history-card__row"><span>Solución</span><span>${res.solucionLabel}</span></div>
      <div class="history-card__row"><span>Volumen del bolo</span><strong>${res.volumen.toFixed(0)} mL</strong></div>
      <div class="history-card__row"><span>mL/kg</span><span>${inputs.mlKg} mL/kg</span></div>
      <div class="history-card__row"><span>Administración</span><span>Infusión rápida (30–60 min)</span></div>
    `;
  }

  function buildDosisDetails(inputs, res) {
    const drug = window.PediaDrugs.getAll().find(d => d.codigo === inputs.codigo) || {};
    return `
      <div class="history-card__row"><span>Fármaco</span><span>${drug.nombre || 'Desconocido'}</span></div>
      <div class="history-card__row"><span>Dosis</span><span>${inputs.dosisMgKgDia} mg/kg/día</span></div>
      <div class="history-card__row"><span>Dosis diaria total</span><span>${res.dosisDiariaMg.toFixed(1)} mg</span></div>
      <div class="history-card__row"><span>Dosis por toma</span><strong>${res.dosisPorTomaMg.toFixed(1)} mg</strong></div>
      <div class="history-card__row"><span>Frecuencia</span><span>Cada ${inputs.frecuencia} horas (${res.numTomas.toFixed(1)} tomas/día)</span></div>
      <div class="history-card__row"><span>Volumen por toma</span><strong>${res.volumenMl.toFixed(2)} mL</strong></div>
      ${res.volumenDiarioMl !== undefined ? `<div class="history-card__row"><span>Volumen total diario</span><span>${res.volumenDiarioMl.toFixed(2)} mL</span></div>` : ''}
    `;
  }

  function buildDrugDetails(inputs, res) {
    const drug = window.PediaDrugs.getAll().find(d => d.codigo === inputs.codigo) || {};
    const dilucionTxt = drug.volumen_dilucion_recomendado_ml > 0
      ? `diluir en ${drug.volumen_dilucion_recomendado_ml} ml de SF 0.9% / Dx 5%`
      : 'administrar directo';
    const paseTxt = drug.tiempo_pase_min > 0 ? `pasar en ${drug.tiempo_pase_min} min` : 'bolo EV';

    return `
      <div class="history-card__row"><span>Fármaco</span><span>${drug.nombre || 'Desconocido'}</span></div>
      <div class="history-card__row"><span>Dosis seleccionada</span><span>${inputs.dosisSeleccionada} ${drug.modo === 'toma' ? 'mg/kg/toma' : 'mg/kg/día'}</span></div>
      <div class="history-card__row"><span>Dosis por toma</span><strong>${res.dosisPorTomaMg.toFixed(1)} mg</strong></div>
      <div class="history-card__row"><span>Volumen Dosis</span><strong>${res.volumenDosisMl.toFixed(2)} ml</strong></div>
      <div class="history-card__row"><span>Frecuencia</span><span>Cada ${inputs.frecuencia} horas</span></div>
      <div class="history-card__row"><span>Instrucción</span><span style="font-size:11.5px;text-align:right;max-width:60%;font-family:var(--font-ui);line-height:1.2;">Aspirar ${res.volumenDosisMl.toFixed(2)} ml, ${dilucionTxt} y ${paseTxt}.</span></div>
    `;
  }

  function renderHistory() {
    const history = getHistory();
    const count = el('historyCount');
    if (count) count.textContent = `${history.length} / ${MAX_ITEMS}`;

    const list = el('historyList');
    if (!list) return;

    if (history.length === 0) {
      list.innerHTML = `<p class="empty-state">Todavía no hay cálculos guardados en este turno.</p>`;
      return;
    }

    list.innerHTML = history.map((h) => {
      const typeMeta = {
        hidratacion: { label: 'Mantenimiento', style: '' },
        carga: { label: 'Carga', style: 'background:#FFEDD5;color:#9A3412;' },
        farmaco: { label: 'Fármaco', style: 'background:#FEE2E2;color:#991B1B;' },
        dosis: { label: 'Dosis', style: 'background:#DBEAFE;color:#1E3A8A;' },
      }[h.tipo] || { label: h.tipo, style: '' };

      const detailsBuilders = {
        hidratacion: () => buildHydrationDetails(h.inputs, h.result),
        carga: () => buildCargaDetails(h.inputs, h.result),
        farmaco: () => buildDrugDetails(h.inputs, h.result),
        dosis: () => buildDosisDetails(h.inputs, h.result),
      };
      let detailsHtml;
      try {
        detailsHtml = (detailsBuilders[h.tipo] || (() => ''))();
      } catch (e) {
        console.warn('PediaSist: registro de historial con formato antiguo, se omite el detalle.', h.id, e);
        detailsHtml = '<p class="empty-state">Este registro es de una versión anterior y no se puede mostrar el detalle. Puedes eliminarlo.</p>';
      }
      const tallaText = h.talla ? ` · Talla: ${h.talla} cm` : '';

      return `
      <details class="history-card" data-id="${h.id}">
        <summary>
          <div class="history-card__main">
            <div class="history-card__title">${h.title}</div>
            <div class="history-card__meta">${h.fecha} · Peso: ${h.peso} kg${tallaText}</div>
          </div>
          <span class="history-card__type" style="${typeMeta.style}">${typeMeta.label}</span>
        </summary>
        <div class="history-card__body">
          ${detailsHtml}
          <div class="history-card__actions">
            <button type="button" class="btn btn--secondary btn--sm" data-action="reutilizar" data-id="${h.id}">Reutilizar datos</button>
            <button type="button" class="btn btn--danger-ghost btn--sm" data-action="eliminar" data-id="${h.id}">Eliminar</button>
          </div>
        </div>
      </details>`;
    }).join('');

    // Agregar listeners a los botones internos de las tarjetas
    list.querySelectorAll('[data-action="reutilizar"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        reutilizarDatos(btn.dataset.id);
      });
    });

    list.querySelectorAll('[data-action="eliminar"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        eliminarItem(btn.dataset.id);
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* 4. REUTILIZAR DATOS EN LOS FORMULARIOS                              */
  /* ------------------------------------------------------------------ */
  function setPillGroup(groupId, value) {
    const group = el(groupId);
    if (!group) return;
    group.querySelectorAll('.pill').forEach((p) => {
      p.setAttribute('aria-pressed', String(p.dataset.value == value));
    });
  }

  function abrirFormulario(btnId, formId) {
    const btn = el(btnId);
    const form = el(formId);
    if (!btn || !form || !form.hidden) return;
    btn.click(); // usa el propio toggle de hydration.js (mantiene labels/estado sincronizados)
  }

  function reutilizarDatos(id) {
    const history = getHistory();
    const h = history.find(item => item.id === id);
    if (!h) return;

    if (h.tipo === 'hidratacion') {
      if (window.PediaApp) window.PediaApp.switchTab('panel-hidratacion');
      abrirFormulario('btnToggleMant', 'formMant');

      el('pesoKg').value = h.inputs.pesoKg;
      if (h.inputs.tallaCm) el('tallaCm').value = h.inputs.tallaCm;

      setPillGroup('turnoHorasGroup', h.inputs.horas);
      setPillGroup('formulaGroup', h.inputs.formula);
      if (h.inputs.scRango) setPillGroup('scRangoGroup', h.inputs.scRango);

      el('criterioClinico').value = 'custom';
      el('criterioPorcentaje').value = h.inputs.pct;

      setPillGroup('naModoGroup', h.inputs.naModo);
      el('naKgDia').value = h.inputs.naKgDia;
      el('naMin').value = h.inputs.naMin;
      el('naMax').value = h.inputs.naMax;
      el('naPct').value = h.inputs.naPct;

      setPillGroup('kModoGroup', h.inputs.kModo);
      el('kKgDia').value = h.inputs.kKgDia;
      el('kMin').value = h.inputs.kMin;
      el('kMax').value = h.inputs.kMax;
      el('kPct').value = h.inputs.kPct;

      el('naclConcMant').value = h.inputs.naclConc;
      el('kclConcMant').value = h.inputs.kclConc;

      el('pesoKg').dispatchEvent(new Event('input', { bubbles: true }));
      if (window.PediaApp) window.PediaApp.showToast('Datos de mantenimiento restaurados.', 'success');

    } else if (h.tipo === 'carga') {
      if (window.PediaApp) window.PediaApp.switchTab('panel-hidratacion');
      abrirFormulario('btnToggleCarga', 'formCarga');

      el('pesoKg').value = h.inputs.pesoKg;
      const matchedPill = [...el('cargaVolGroup').querySelectorAll('.pill')]
        .some((p) => parseFloat(p.dataset.value) === h.inputs.mlKg);
      if (matchedPill) {
        setPillGroup('cargaVolGroup', h.inputs.mlKg);
        el('cargaVolManual').value = '';
      } else {
        el('cargaVolManual').value = h.inputs.mlKg;
      }
      el('cargaSolucionSelect').value = h.inputs.solucion;
      el('cargaSolucionOtroWrap').hidden = h.inputs.solucion !== 'otro';
      el('cargaSolucionOtroTexto').value = h.inputs.solucionOtro || '';

      el('pesoKg').dispatchEvent(new Event('input', { bubbles: true }));
      if (window.PediaApp) window.PediaApp.showToast('Datos de carga restaurados.', 'success');

    } else if (h.tipo === 'farmaco') {
      if (window.PediaApp) window.PediaApp.switchTab('panel-farmacos');

      el('pesoKgFarmaco').value = h.inputs.pesoKg;
      window.PediaDrugs.selectDrug(h.inputs.codigo);

      el('dosisMgKg').value = h.inputs.dosisSeleccionada;

      const freqGroup = el('frecuenciaGroup');
      let matched = false;
      freqGroup.querySelectorAll('.pill').forEach((p) => {
        const isMatch = parseFloat(p.dataset.value) === h.inputs.frecuencia;
        p.setAttribute('aria-pressed', String(isMatch));
        if (isMatch) matched = true;
      });
      el('frecuenciaManual').value = matched ? '' : h.inputs.frecuencia;

      el('pesoKgFarmaco').dispatchEvent(new Event('input', { bubbles: true }));
      if (window.PediaApp) window.PediaApp.showToast('Datos de dosificación restaurados.', 'success');

    } else if (h.tipo === 'dosis') {
      if (window.PediaApp) window.PediaApp.switchTab('panel-dosis');

      window.PediaDosis.selectDrug(h.inputs.codigo);
      el('pesoKgDosis').value = h.inputs.pesoKg;
      el('dosisMgKgDia').value = h.inputs.dosisMgKgDia;

      const freqGroup = el('dosisFrecuenciaGroup');
      let matched = false;
      freqGroup.querySelectorAll('.pill').forEach((p) => {
        const isMatch = parseFloat(p.dataset.value) === h.inputs.frecuencia;
        p.setAttribute('aria-pressed', String(isMatch));
        if (isMatch) matched = true;
      });
      el('dosisFrecuenciaManual').value = matched ? '' : h.inputs.frecuencia;

      el('pesoKgDosis').dispatchEvent(new Event('input', { bubbles: true }));
      if (window.PediaApp) window.PediaApp.showToast('Datos de dosis restaurados.', 'success');
    }
  }

  /* ------------------------------------------------------------------ */
  /* 5. ELIMINAR Y VACIAR HISTORIAL                                      */
  /* ------------------------------------------------------------------ */
  function eliminarItem(id) {
    let history = getHistory();
    history = history.filter(item => item.id !== id);
    saveHistory(history);
    renderHistory();
    if (window.PediaApp) window.PediaApp.showToast('Cálculo eliminado.', 'success');
  }

  function confirmarVaciarHistorial() {
    if (!window.PediaApp) return;
    
    el('confirmModalTitle').textContent = 'Vaciar historial';
    el('confirmModalText').textContent =
      '¿Eliminar todos los registros del historial de este turno? Esta acción no se puede deshacer.';
    
    window.PediaApp.openModal('confirmModal');

    const acceptBtn = el('confirmModalAccept');
    const onAccept = () => {
      saveHistory([]);
      renderHistory();
      window.PediaApp.closeModal('confirmModal');
      window.PediaApp.showToast('Historial vaciado.', 'success');
      cleanup();
    };
    const onCancel = () => {
      window.PediaApp.closeModal('confirmModal');
      cleanup();
    };
    function cleanup() {
      acceptBtn.removeEventListener('click', onAccept);
      el('confirmModalCancel').removeEventListener('click', onCancel);
    }
    acceptBtn.addEventListener('click', onAccept);
    el('confirmModalCancel').addEventListener('click', onCancel);
  }

  /* ------------------------------------------------------------------ */
  /* 6. EXPORTACIONES (PDF / TXT)                                        */
  /* ------------------------------------------------------------------ */
  function exportTxt() {
    const history = getHistory();
    if (history.length === 0) {
      if (window.PediaApp) window.PediaApp.showToast('No hay cálculos en el historial para exportar.', 'danger');
      return;
    }

    let txt = `=========================================\n`;
    txt += `PEDIASIST - REPORTE DE HISTORIAL DE TURNO\n`;
    txt += `Exportado el: ${new Date().toLocaleString()}\n`;
    txt += `=========================================\n\n`;

    history.forEach((h, idx) => {
      const typeName = { hidratacion: 'MANTENIMIENTO', carga: 'CARGA (BOLO)', farmaco: 'FÁRMACO', dosis: 'DOSIS' }[h.tipo] || h.tipo.toUpperCase();
      txt += `${idx + 1}. [${h.fecha}] · [${typeName}]\n`;
      txt += `   Resultado: ${h.title}\n`;
      txt += `   Peso: ${h.peso} kg${h.talla ? ` · Talla: ${h.talla} cm` : ''}\n`;
      txt += `   Detalles:\n`;

      if (h.tipo === 'hidratacion') {
        const inputs = h.inputs;
        const res = h.result;
        const formulaLabel = inputs.formula === 'holliday' ? 'Holliday-Segar' : 'Superficie Corporal';
        txt += `     - Fórmula: ${formulaLabel}\n`;
        txt += `     - Horas del turno: ${inputs.horas} h\n`;
        txt += `     - Criterio clínico aplicado: ${inputs.pct}%\n`;
        txt += `     - Velocidad de infusión: ${res.velocidad.toFixed(2)} mL/h\n`;
        txt += `     - Total del turno: ${res.total.toFixed(1)} mL\n`;
        txt += `     - Dextrosa 5%: ${res.volPeriodo.toFixed(2)} mL\n`;
        txt += `     - Na⁺: ${res.naEq.toFixed(2)} mEq → ${res.naMl.toFixed(2)} mL\n`;
        txt += `     - K⁺: ${res.kEq.toFixed(2)} mEq → ${res.kMl.toFixed(2)} mL\n`;
      } else if (h.tipo === 'carga') {
        const inputs = h.inputs;
        const res = h.result;
        txt += `     - Solución: ${res.solucionLabel}\n`;
        txt += `     - Volumen: ${res.volumen.toFixed(0)} mL (${inputs.mlKg} mL/kg)\n`;
        txt += `     - Administración: Infusión rápida (30-60 min)\n`;
      } else if (h.tipo === 'dosis') {
        const inputs = h.inputs;
        const res = h.result;
        const drug = window.PediaDrugs.getAll().find(d => d.codigo === inputs.codigo) || {};
        txt += `     - Medicamento: ${drug.nombre || 'Desconocido'} (${inputs.codigo})\n`;
        txt += `     - Dosis: ${inputs.dosisMgKgDia} mg/kg/día → Total diario: ${res.dosisDiariaMg.toFixed(1)} mg\n`;
        txt += `     - Dosis por toma: ${res.dosisPorTomaMg.toFixed(1)} mg cada ${inputs.frecuencia}h (${res.numTomas.toFixed(1)} tomas/día)\n`;
        txt += `     - Volumen por toma: ${res.volumenMl.toFixed(2)} mL\n`;
      } else {
        const inputs = h.inputs;
        const res = h.result;
        const drug = window.PediaDrugs.getAll().find(d => d.codigo === inputs.codigo) || {};
        const dilucionTxt = drug.volumen_dilucion_recomendado_ml > 0
          ? `Diluir en ${drug.volumen_dilucion_recomendado_ml} ml de SF/Dx`
          : 'Directo';
        const paseTxt = drug.tiempo_pase_min > 0 ? `Pasar en ${drug.tiempo_pase_min} min` : 'Directo';
        txt += `     - Medicamento: ${drug.nombre || 'Desconocido'} (${inputs.codigo})\n`;
        txt += `     - Presentación: ${drug.concentracion_mg} mg / ${drug.volumen_presentacion_ml} ml\n`;
        txt += `     - Dosis por toma: ${res.dosisPorTomaMg.toFixed(1)} mg (${inputs.dosisSeleccionada} mg/kg)\n`;
        txt += `     - Volumen Dosis: ${res.volumenDosisMl.toFixed(2)} ml\n`;
        txt += `     - Frecuencia: cada ${inputs.frecuencia}h\n`;
        txt += `     - Administración: ${dilucionTxt} · ${paseTxt}\n`;
      }
      txt += `\n-----------------------------------------\n\n`;
    });

    const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pediasist_historial_${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportPdf() {
    const history = getHistory();
    if (history.length === 0) {
      if (window.PediaApp) window.PediaApp.showToast('No hay cálculos en el historial para imprimir.', 'danger');
      return;
    }

    const printArea = el('printArea');
    if (!printArea) return;

    let html = `<h1>PediaSist · Historial de Cálculos Clínicos</h1>`;
    html += `<div class="print-meta">Fecha de reporte: ${new Date().toLocaleString()} · Total registros: ${history.length}</div>`;

    history.forEach((h, idx) => {
      let bodyHtml = '';
      if (h.tipo === 'hidratacion') {
        const inputs = h.inputs;
        const res = h.result;
        const formulaLabel = inputs.formula === 'holliday' ? 'Holliday-Segar' : 'Superficie Corporal';
        bodyHtml = `
          <strong>Resultados: ${res.velocidad.toFixed(2)} mL/h</strong> (Total del turno: ${res.total.toFixed(1)} mL)<br>
          Fórmula: ${formulaLabel} · Criterio: ${inputs.pct}% · Turno: ${inputs.horas}h<br>
          Composición: Dextrosa 5%: ${res.volPeriodo.toFixed(2)} mL + NaCl: ${res.naMl.toFixed(2)} mL + KCl: ${res.kMl.toFixed(2)} mL
        `;
      } else if (h.tipo === 'carga') {
        const inputs = h.inputs;
        const res = h.result;
        bodyHtml = `
          <span style="color:#C2620A;font-weight:700;">⚡ Solución de carga: ${res.volumen.toFixed(0)} mL de ${res.solucionLabel} (${inputs.mlKg} mL/kg)</span><br>
          Pasar en infusión rápida (30-60 min).
        `;
      } else if (h.tipo === 'dosis') {
        const inputs = h.inputs;
        const res = h.result;
        const drug = window.PediaDrugs.getAll().find(d => d.codigo === inputs.codigo) || {};
        bodyHtml = `
          <strong>Resultados: ${res.dosisPorTomaMg.toFixed(1)} mg por toma cada ${inputs.frecuencia}h (Total diario: ${res.dosisDiariaMg.toFixed(1)} mg)</strong><br>
          Medicamento: ${drug.nombre || 'Desconocido'} (${inputs.codigo}) · Dosis: ${inputs.dosisMgKgDia} mg/kg/día<br>
          Volumen por toma: ${res.volumenMl.toFixed(2)} mL.
        `;
      } else {
        const inputs = h.inputs;
        const res = h.result;
        const drug = window.PediaDrugs.getAll().find(d => d.codigo === inputs.codigo) || {};
        const dilucionTxt = drug.volumen_dilucion_recomendado_ml > 0
          ? `diluir en ${drug.volumen_dilucion_recomendado_ml} ml de SF 0.9% / Dx 5%`
          : 'administrar directo';
        const paseTxt = drug.tiempo_pase_min > 0 ? `pasar en ${drug.tiempo_pase_min} min` : 'Directo';

        bodyHtml = `
          <strong>Resultados: Aspirar ${res.volumenDosisMl.toFixed(2)} ml (${res.dosisPorTomaMg.toFixed(1)} mg) cada ${inputs.frecuencia} horas</strong><br>
          Medicamento: ${drug.nombre || 'Desconocido'} (${inputs.codigo}) · Presentación: ${drug.concentracion_mg} mg / ${drug.volumen_presentacion_ml} ml<br>
          Indicación: Aspirar ${res.volumenDosisMl.toFixed(2)} ml del frasco y ${dilucionTxt}. ${paseTxt}.
        `;
      }

      html += `
      <div class="print-item">
        <strong>#${idx + 1} · ${h.fecha} · Peso: ${h.peso} kg${h.talla ? ` · Talla: ${h.talla} cm` : ''}</strong>
        <p style="margin: 4px 0 0 0; line-height: 1.4;">${bodyHtml}</p>
      </div>`;
    });

    printArea.innerHTML = html;
    window.print();
  }

  /* ------------------------------------------------------------------ */
  /* 7. EVENT LISTENERS Y CONFIGURACIÓN                                  */
  /* ------------------------------------------------------------------ */
  const drugControls = el('drugControls');
  if (drugControls) {
    drugControls.addEventListener('input', debounceSaveDrug);
    drugControls.addEventListener('pill:change', debounceSaveDrug);
  }

  const dosisControlsEl = el('dosisControls');
  if (dosisControlsEl) {
    dosisControlsEl.addEventListener('input', debounceSaveDosis);
    dosisControlsEl.addEventListener('change', debounceSaveDosis);
    dosisControlsEl.addEventListener('pill:change', debounceSaveDosis);
  }

  const formCarga = el('formCarga');
  if (formCarga) {
    formCarga.addEventListener('input', debounceSaveCarga);
    formCarga.addEventListener('change', debounceSaveCarga);
    formCarga.addEventListener('pill:change', debounceSaveCarga);
  }

  const formMant = el('formMant');
  if (formMant) {
    formMant.addEventListener('input', debounceSaveHydration);
    formMant.addEventListener('change', debounceSaveHydration);
    formMant.addEventListener('pill:change', debounceSaveHydration);
  }

  // El peso y la talla son compartidos y viven FUERA de #formCarga/#formMant,
  // así que un cambio ahí no burbujea a los listeners de arriba. Se escuchan
  // aparte para no perder el autoguardado cuando el interno solo ajusta el
  // peso (con el formulario ya abierto y sus valores por defecto).
  const pesoKgHid = el('pesoKg');
  const tallaCmHid = el('tallaCm');
  if (pesoKgHid) {
    pesoKgHid.addEventListener('input', () => { debounceSaveCarga(); debounceSaveHydration(); });
  }
  if (tallaCmHid) {
    tallaCmHid.addEventListener('input', debounceSaveHydration);
  }

  // Al abrir un formulario con el peso ya cargado de antes, hydration.js ya
  // recalculó y actualizó window.__pediaLast*; se intenta guardar también
  // en ese momento (no solo en el próximo campo que se toque).
  const btnToggleCargaHist = el('btnToggleCarga');
  if (btnToggleCargaHist) btnToggleCargaHist.addEventListener('click', debounceSaveCarga);
  const btnToggleMantHist = el('btnToggleMant');
  if (btnToggleMantHist) btnToggleMantHist.addEventListener('click', debounceSaveHydration);

  // Vaciar historial
  const btnClear = el('btnClearHistory');
  if (btnClear) btnClear.addEventListener('click', confirmarVaciarHistorial);

  // Descargar TXT e Imprimir PDF
  const btnTxt = el('btnExportTxt');
  if (btnTxt) btnTxt.addEventListener('click', exportTxt);

  const btnPdf = el('btnExportPdf');
  if (btnPdf) btnPdf.addEventListener('click', exportPdf);

  // Inicializar pintado
  renderHistory();

  // Exponer API mínima
  window.PediaHistory = {
    add: addRecord,
    getAll: getHistory,
    clear: () => { saveHistory([]); renderHistory(); },
    render: renderHistory
  };

})();