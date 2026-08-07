/* ==========================================================================
   PEDIASIST — hydration.js (reescrito)
   FASE 2 (revisión): Lógica de Solución de Carga y Solución de Mantenimiento,
   alineada al criterio clínico real (ver calculadora-fluidos-pediatria.html):

     - Na⁺/K⁺ se dosifican en mEq/kg/día, en modo "valor directo" o
       "% de un rango" (mín + (máx-mín) × %) — NO como mEq por cada 100 mL
       del volumen basal.
     - El volumen de Dextrosa 5% del período = volumen ajustado × (horas/24).
     - NaCl y KCl se SUMAN al volumen de Dextrosa — nunca se restan de él.
     - Velocidad (mL/h) = (Dextrosa + NaCl + KCl) / horas del turno.
     - La Solución de Carga (bolo) es un módulo aparte, independiente del
       mantenimiento, con mL/kg y solución de criterio médico explícito.
     - Ambos resultados son siempre visibles; su formulario sólo se abre si
       el interno lo solicita, y una sección nunca calculada muestra "Sin
       calcular" sin forzar la apertura del formulario de la otra.
   ========================================================================== */

(function () {
  'use strict';

  const el = (id) => document.getElementById(id);

  function fmt(n, decimals) {
    if (!isFinite(n)) return '—';
    const d = decimals === undefined ? 2 : decimals;
    return n.toLocaleString('es-BO', { minimumFractionDigits: 0, maximumFractionDigits: d });
  }

  function activePillVal(groupId) {
    const group = el(groupId);
    if (!group) return null;
    const active = group.querySelector('.pill[aria-pressed="true"]');
    return active ? active.dataset.value : null;
  }

  function pesoValido() {
    const v = parseFloat(el('pesoKg') ? el('pesoKg').value : NaN);
    return isFinite(v) && v > 0 ? v : null;
  }

  let cargaAbierta = false;
  let mantAbierta = false;

  const SOLUCION_LABELS = {
    sf09: 'Fisiológica 0.9%',
    rl: 'Ringer Lactato',
    glucosalina: 'Solución Glucosalina',
    dx5: 'Dextrosa al 5%',
  };

  function buildBreakdownCarga(rows) {
    const el2 = el('breakdownCarga');
    if (!el2) return;
    const body = el2.querySelector('.breakdown__body');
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

  /* ------------------------------------------------------------------ */
  /* 1. SOLUCIÓN DE CARGA (BOLO) — independiente del mantenimiento       */
  /* ------------------------------------------------------------------ */
  function recalcCarga() {
    const cargaValue = el('cargaValue');
    const cargaSub = el('cargaSub');
    const peso = pesoValido();

    const solucionSel = el('cargaSolucionSelect');
    const otroWrap = el('cargaSolucionOtroWrap');
    if (solucionSel && otroWrap) otroWrap.hidden = solucionSel.value !== 'otro';

    if (!cargaAbierta) {
      cargaValue.textContent = 'Sin calcular';
      cargaValue.setAttribute('data-placeholder', '');
      cargaSub.textContent = 'Ábrela solo si el paciente requiere una carga rápida';
      return;
    }
    if (!peso) {
      cargaValue.textContent = 'Falta el peso';
      cargaValue.setAttribute('data-placeholder', '');
      cargaSub.textContent = 'Ingresa el peso del paciente arriba';
      return;
    }

    const mlKgManual = parseFloat(el('cargaVolManual').value);
    const mlKg = isFinite(mlKgManual) && mlKgManual > 0 ? mlKgManual : parseFloat(activePillVal('cargaVolGroup') || '20');
    const solucion = solucionSel ? solucionSel.value : 'sf09';
    const solucionLabel = solucion === 'otro'
      ? ((el('cargaSolucionOtroTexto').value || '').trim() || 'solución sin especificar')
      : SOLUCION_LABELS[solucion];
    const volumen = peso * mlKg;

    cargaValue.removeAttribute('data-placeholder');
    cargaValue.textContent = `${fmt(volumen, 0)} mL de ${solucionLabel}`;
    cargaSub.textContent = `${fmt(mlKg, 1)} mL/kg · Pasar en infusión rápida (30–60 min) · No se descuenta del mantenimiento`;

    buildBreakdownCarga([
      { label: 'Volumen del bolo', formula: `${fmt(peso)} kg × ${fmt(mlKg, 1)} mL/kg`, value: `${fmt(volumen, 1)} mL` },
      { label: 'Solución indicada', formula: 'Criterio médico explícito', value: solucionLabel },
      { label: 'Administración', formula: 'Infusión rápida', value: '30–60 min' },
    ]);

    window.__pediaLastCarga = {
      inputs: { pesoKg: peso, mlKg, solucion, solucionOtro: solucion === 'otro' ? solucionLabel : null },
      result: { volumen, solucionLabel },
    };
  }

  /* ------------------------------------------------------------------ */
  /* 2. SOLUCIÓN DE MANTENIMIENTO                                        */
  /* ------------------------------------------------------------------ */
  function holliday(peso) {
    if (peso <= 10) return peso * 100;
    if (peso <= 20) return 1000 + (peso - 10) * 50;
    return 1500 + (peso - 20) * 20;
  }

  function buildBreakdown(rows) {
    const body = el('breakdownHidratacion').querySelector('.breakdown__body');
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

  function recalcMantenimiento() {
    const mantEmpty = el('mantEmpty');
    const mantSubgrid = el('mantSubgrid');
    const statGrid = el('statGridHidratacion');
    const peso = pesoValido();
    const talla = parseFloat(el('tallaCm') ? el('tallaCm').value : NaN);
    const tallaValida = isFinite(talla) && talla > 0;

    const formula = activePillVal('formulaGroup') || 'holliday';
    el('scRangoGroupWrap').hidden = formula !== 'sc';

    const naModo = activePillVal('naModoGroup') || 'rango';
    el('naDirectoWrap').hidden = naModo !== 'directo';
    el('naRangoWrap').hidden = naModo === 'directo';

    const kModo = activePillVal('kModoGroup') || 'rango';
    el('kDirectoWrap').hidden = kModo !== 'directo';
    el('kRangoWrap').hidden = kModo === 'directo';

    if (!mantAbierta) {
      mantEmpty.hidden = false;
      mantEmpty.textContent = 'Sin calcular — abre el formulario para indicarla';
      mantSubgrid.hidden = true;
      statGrid.hidden = true;
      return;
    }

    if (!peso || (formula === 'sc' && !tallaValida)) {
      mantEmpty.hidden = false;
      mantEmpty.textContent = (formula === 'sc' && peso && !tallaValida)
        ? 'Falta la talla del paciente para calcular por superficie corporal'
        : 'Ingresa el peso del paciente arriba';
      mantSubgrid.hidden = true;
      statGrid.hidden = true;
      return;
    }

    const horas = parseFloat(activePillVal('turnoHorasGroup') || '12');
    const pct = parseFloat(el('criterioPorcentaje').value) || 0;

    // 1. Basal 24h
    let basal24, basalLabel, basalFormula;
    if (formula === 'holliday') {
      basal24 = holliday(peso);
      basalLabel = 'Mantenimiento basal (24h) — Holliday-Segar';
      basalFormula = peso <= 10 ? `${fmt(peso)} kg × 100 mL/kg`
        : peso <= 20 ? `1000 + (${fmt(peso)}-10) × 50`
        : `1500 + (${fmt(peso)}-20) × 20`;
    } else {
      const scRango = parseFloat(activePillVal('scRangoGroup') || '1500');
      const bsa = Math.sqrt((peso * talla) / 3600);
      basal24 = bsa * scRango;
      basalLabel = 'Mantenimiento basal (24h) — Superficie corporal';
      basalFormula = `√(${fmt(peso)}×${fmt(talla)}/3600)=${fmt(bsa, 3)} m² × ${scRango} mL/m²`;
    }

    // 2. Ajuste por criterio clínico (%)
    const ajustado24 = basal24 * (pct / 100);

    // 3. Volumen de Dextrosa del período = ajustado × (horas/24)
    const volPeriodo = ajustado24 * (horas / 24);

    // 4. Na⁺
    let naKgDia, naFormulaTexto;
    if (naModo === 'directo') {
      naKgDia = parseFloat(el('naKgDia').value) || 0;
      naFormulaTexto = `${fmt(naKgDia, 2)} mEq/kg/día (valor directo)`;
    } else {
      const naMin = parseFloat(el('naMin').value) || 0;
      const naMax = parseFloat(el('naMax').value) || 0;
      const naPct = parseFloat(el('naPct').value) || 0;
      naKgDia = naMin + (naMax - naMin) * (naPct / 100);
      naFormulaTexto = `${naMin} + (${naMax}-${naMin}) × ${naPct}% = ${fmt(naKgDia, 3)} mEq/kg/día`;
    }
    const naEq = peso * naKgDia * (horas / 24);
    const naclConc = parseFloat(el('naclConcMant').value) || 1;
    const naMl = naEq / naclConc;

    // 5. K⁺
    let kKgDia, kFormulaTexto;
    if (kModo === 'directo') {
      kKgDia = parseFloat(el('kKgDia').value) || 0;
      kFormulaTexto = `${fmt(kKgDia, 2)} mEq/kg/día (valor directo)`;
    } else {
      const kMin = parseFloat(el('kMin').value) || 0;
      const kMax = parseFloat(el('kMax').value) || 0;
      const kPct = parseFloat(el('kPct').value) || 0;
      kKgDia = kMin + (kMax - kMin) * (kPct / 100);
      kFormulaTexto = `${kMin} + (${kMax}-${kMin}) × ${kPct}% = ${fmt(kKgDia, 3)} mEq/kg/día`;
    }
    const kEq = peso * kKgDia * (horas / 24);
    const kclConc = parseFloat(el('kclConcMant').value) || 1;
    const kMl = kEq / kclConc;

    // 6. Total y velocidad — Dextrosa + NaCl + KCl (SUMA, nunca resta)
    const total = volPeriodo + naMl + kMl;
    const velocidad = total / horas;

    // ---- Pintar tarjeta azul ----
    el('mantEmpty').hidden = true;
    mantSubgrid.hidden = false;
    el('mantTag').textContent = `💧 Solución de mantenimiento (${horas} h)`;
    el('mantVelocidad').textContent = fmt(velocidad, 1);
    el('mantTotal').textContent = fmt(total, 1);
    el('mantTotalLabel').textContent = `mL en ${horas} h`;

    // ---- Composición ----
    statGrid.hidden = false;
    el('statBasal24').textContent = `${fmt(basal24, 0)} mL`;
    el('statAjustado24').textContent = `${fmt(ajustado24, 0)} mL`;
    el('statDextrosaVol').textContent = `${fmt(volPeriodo, 1)} mL`;
    el('statNa').textContent = `${fmt(naEq, 2)} mEq`;
    el('statNaClVol').textContent = `${fmt(naMl, 2)} mL`;
    el('statK').textContent = `${fmt(kEq, 2)} mEq`;
    el('statKClVol').textContent = `${fmt(kMl, 2)} mL`;

    // ---- Desglose ----
    buildBreakdown([
      { label: basalLabel, formula: basalFormula, value: `${fmt(basal24, 2)} mL` },
      { label: 'Ajustado 24h = basal × % criterio', formula: `${fmt(basal24, 1)} × ${pct}%`, value: `${fmt(ajustado24, 2)} mL` },
      { label: 'Dextrosa 5% del período = ajustado × (horas/24)', formula: `${fmt(ajustado24, 2)} × (${horas}/24)`, value: `${fmt(volPeriodo, 2)} mL` },
      { label: 'Na⁺ mEq/kg/día', formula: naFormulaTexto, value: `${fmt(naKgDia, 3)} mEq/kg/día` },
      { label: 'Na⁺ necesario en el período', formula: `${fmt(peso)} kg × ${fmt(naKgDia, 3)} × (${horas}/24)`, value: `${fmt(naEq, 2)} mEq` },
      { label: 'Volumen de NaCl', formula: `${fmt(naEq, 2)} mEq ÷ ${naclConc} mEq/mL`, value: `${fmt(naMl, 2)} mL` },
      { label: 'K⁺ mEq/kg/día', formula: kFormulaTexto, value: `${fmt(kKgDia, 3)} mEq/kg/día` },
      { label: 'K⁺ necesario en el período', formula: `${fmt(peso)} kg × ${fmt(kKgDia, 3)} × (${horas}/24)`, value: `${fmt(kEq, 2)} mEq` },
      { label: 'Volumen de KCl', formula: `${fmt(kEq, 2)} mEq ÷ ${kclConc} mEq/mL`, value: `${fmt(kMl, 2)} mL` },
      { label: 'Total = Dextrosa + NaCl + KCl (se suman, no se restan)', formula: `${fmt(volPeriodo, 2)} + ${fmt(naMl, 2)} + ${fmt(kMl, 2)}`, value: `${fmt(total, 2)} mL` },
      { label: 'Velocidad de infusión', formula: `${fmt(total, 2)} mL ÷ ${horas} h`, value: `${fmt(velocidad, 2)} mL/h` },
    ]);

    window.__pediaLastMantenimiento = {
      inputs: {
        pesoKg: peso, tallaCm: talla, horas, formula, pct,
        naModo, naKgDia, naMin: parseFloat(el('naMin').value) || 0, naMax: parseFloat(el('naMax').value) || 0, naPct: parseFloat(el('naPct').value) || 0,
        kModo, kKgDia, kMin: parseFloat(el('kMin').value) || 0, kMax: parseFloat(el('kMax').value) || 0, kPct: parseFloat(el('kPct').value) || 0,
        naclConc, kclConc,
        scRango: formula === 'sc' ? parseFloat(activePillVal('scRangoGroup') || '1500') : null,
      },
      result: { basal24, ajustado24, volPeriodo, naEq, naMl, kEq, kMl, total, velocidad },
    };
  }

  /* ------------------------------------------------------------------ */
  /* 3. TOGGLES DE FORMULARIO (Carga / Mantenimiento)                    */
  /* ------------------------------------------------------------------ */
  function wireToggle(btnId, formId, openFlag, onOpenChange, onRecalc) {
    const btn = el(btnId);
    const form = el(formId);
    if (!btn || !form) return;
    btn.addEventListener('click', () => {
      const abrir = form.hidden;
      form.hidden = !abrir;
      btn.setAttribute('aria-expanded', String(abrir));
      btn.textContent = abrir ? btn.dataset.labelOpen : btn.dataset.labelClosed;
      onOpenChange(abrir || openFlag()); // una vez abierta, queda "usada" aunque se colapse de nuevo
      onRecalc();
    });
  }

  /* ------------------------------------------------------------------ */
  /* 4. CRITERIO CLÍNICO — precarga el % sugerido (editable)             */
  /* ------------------------------------------------------------------ */
  function wireCriterioClinico() {
    const select = el('criterioClinico');
    if (!select) return;
    select.addEventListener('change', () => {
      const opt = select.options[select.selectedIndex];
      const pct = opt ? opt.dataset.pct : '';
      if (pct !== '' && pct !== undefined) {
        el('criterioPorcentaje').value = pct;
      }
      recalcMantenimiento();
    });
  }

  /* ------------------------------------------------------------------ */
  /* 5. INICIALIZACIÓN                                                   */
  /* ------------------------------------------------------------------ */
  function init() {
    const btnCarga = el('btnToggleCarga');
    const btnMant = el('btnToggleMant');
    if (btnCarga) {
      btnCarga.dataset.labelOpen = '– Cerrar solución de carga';
      btnCarga.dataset.labelClosed = '+ Calcular solución de carga';
    }
    if (btnMant) {
      btnMant.dataset.labelOpen = '– Cerrar solución de mantenimiento';
      btnMant.dataset.labelClosed = '+ Calcular solución de mantenimiento';
    }

    wireToggle('btnToggleCarga', 'formCarga', () => cargaAbierta, (v) => { cargaAbierta = v; }, recalcCarga);
    wireToggle('btnToggleMant', 'formMant', () => mantAbierta, (v) => { mantAbierta = v; }, recalcMantenimiento);

    const formCarga = el('formCarga');
    if (formCarga) {
      formCarga.addEventListener('input', recalcCarga);
      formCarga.addEventListener('change', recalcCarga);
      formCarga.addEventListener('pill:change', recalcCarga);
    }

    const formMant = el('formMant');
    if (formMant) {
      formMant.addEventListener('input', recalcMantenimiento);
      formMant.addEventListener('change', recalcMantenimiento);
      formMant.addEventListener('pill:change', recalcMantenimiento);
    }

    const pesoInput = el('pesoKg');
    const tallaInput = el('tallaCm');
    if (pesoInput) pesoInput.addEventListener('input', () => { recalcCarga(); recalcMantenimiento(); });
    if (tallaInput) tallaInput.addEventListener('input', recalcMantenimiento);

    wireCriterioClinico();

    recalcCarga();
    recalcMantenimiento();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
