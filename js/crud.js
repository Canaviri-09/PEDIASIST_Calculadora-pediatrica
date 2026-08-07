/* ==========================================================================
   PEDIASIST — crud.js
   FASE 5: Módulo 4 — CRUD de medicamentos + importación/exportación de Excel
   (hoja "CON  SIN STOCK SUS") + edición de constantes terapéuticas.

   Responsabilidades:
     - Pintar la pestaña Ajustes: tabla/lista editable con buscador y paginación.
     - Modal Crear/Editar y confirmación de Eliminar (Create/Read/Update/Delete).
     - Importar el Excel oficial del hospital vía SheetJS, ignorando las hojas
       "VENTA" y "ANESTÉSICOS…", leyendo sólo "CON  SIN STOCK SUS".
     - Exportar un Excel limpio con la misma estructura oficial de 5 columnas.
     - Persistir y sincronizar todo a través de window.PediaDrugs (drugs.js)
       y window.PediaDB (db.js) — nunca toca el storage directamente.
   ========================================================================== */

(function () {
  'use strict';

  const el = (id) => document.getElementById(id);
  const PAGE_SIZE = 10;

  let crudSearchTerm = '';
  let crudPage = 1;
  let editingCodigo = null; // null => modo "crear"

  /* ------------------------------------------------------------------ */
  /* 0. UTILIDADES                                                       */
  /* ------------------------------------------------------------------ */
  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  /** Texto de concentración a mostrar/exportar: usa el texto original del hospital si existe. */
  function concentracionRaw(d) {
    if (d.concentracion_raw) return d.concentracion_raw;
    if (d.concentracion_mg && d.volumen_presentacion_ml) {
      return `${d.concentracion_mg} mg / ${d.volumen_presentacion_ml} ml`;
    }
    return '—';
  }

  function showToast(message, type) {
    const container = el('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast--${type || 'neutral'}`;
    toast.textContent = message;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('toast--visible'));
    setTimeout(() => {
      toast.classList.remove('toast--visible');
      setTimeout(() => toast.remove(), 300);
    }, 4200);
  }

  function openModal(id) {
    const modal = el(id);
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    const focusTarget = modal.querySelector('input:not([disabled]), button');
    if (focusTarget) focusTarget.focus();
  }

  function closeModal(id) {
    el(id).hidden = true;
    document.body.style.overflow = '';
  }

  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(overlay.id); });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.modal-overlay:not([hidden])').forEach((m) => closeModal(m.id));
  });

  function setPillGroup(groupId, value) {
    el(groupId).querySelectorAll('.pill').forEach((p) => {
      p.setAttribute('aria-pressed', String(p.dataset.value === value));
    });
  }
  function activePillValue(groupId) {
    const active = el(groupId).querySelector('.pill[aria-pressed="true"]');
    return active ? active.dataset.value : null;
  }

  /* ------------------------------------------------------------------ */
  /* 1. TABLA — BUSCADOR + PAGINACIÓN + ACCIONES                         */
  /* ------------------------------------------------------------------ */
  function filteredCrudDrugs() {
    const all = window.PediaDrugs.getAll();
    const term = crudSearchTerm.trim().toLowerCase();
    if (!term) return all;
    return all.filter((d) =>
      d.nombre.toLowerCase().includes(term) || d.codigo.toLowerCase().includes(term));
  }

  function renderCrudTable() {
    const all = window.PediaDrugs.getAll();
    const items = filteredCrudDrugs();
    el('crudCount').textContent = String(all.length);

    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    if (crudPage > totalPages) crudPage = totalPages;
    const pageItems = items.slice((crudPage - 1) * PAGE_SIZE, crudPage * PAGE_SIZE);

    const wrap = el('crudTableWrap');
    if (items.length === 0) {
      wrap.innerHTML = `<p class="empty-state">${all.length === 0 ? 'Aún no hay medicamentos cargados.' : 'Ningún medicamento coincide con la búsqueda.'}</p>`;
    } else {
      wrap.innerHTML = pageItems.map((d) => {
        const stockOk = window.PediaDrugs.isStockOk(d.saldo);
        return `
        <div class="crud-card">
          <div class="crud-card__info">
            <p class="crud-card__name">${escapeHtml(d.nombre)}</p>
            <p class="crud-card__meta">${escapeHtml(d.codigo)} · ${escapeHtml(d.presentacion || '—')} · ${escapeHtml(concentracionRaw(d))}</p>
            <div class="crud-card__badges">
              <span class="badge ${stockOk ? 'badge--success' : 'badge--danger'}">${stockOk ? 'EN STOCK' : 'SIN STOCK'}</span>
              ${d.incompleto ? '<span class="badge badge--warning">Completar dosificación</span>' : ''}
              ${d.nota_clinica ? '<span class="badge badge--warning">⚠ Nota clínica</span>' : ''}
            </div>
          </div>
          <div class="crud-card__actions">
            <button type="button" class="btn btn--secondary btn--sm" data-action="edit" data-codigo="${escapeHtml(d.codigo)}">Editar</button>
            <button type="button" class="btn btn--danger-ghost btn--sm" data-action="delete" data-codigo="${escapeHtml(d.codigo)}">Eliminar</button>
          </div>
        </div>`;
      }).join('');
    }

    wrap.querySelectorAll('[data-action="edit"]').forEach((btn) => {
      btn.addEventListener('click', () => openEditModal(btn.dataset.codigo));
    });
    wrap.querySelectorAll('[data-action="delete"]').forEach((btn) => {
      btn.addEventListener('click', () => confirmDelete(btn.dataset.codigo));
    });

    const pag = el('crudPagination');
    pag.hidden = items.length <= PAGE_SIZE;
    el('crudPageLabel').textContent = `${crudPage} / ${totalPages}`;
    el('crudPrevPage').disabled = crudPage <= 1;
    el('crudNextPage').disabled = crudPage >= totalPages;
  }

  const crudSearchInput = el('crudSearch');
  if (crudSearchInput) {
    crudSearchInput.addEventListener('input', () => {
      crudSearchTerm = crudSearchInput.value;
      crudPage = 1;
      renderCrudTable();
    });
  }
  el('crudPrevPage').addEventListener('click', () => { if (crudPage > 1) { crudPage--; renderCrudTable(); } });
  el('crudNextPage').addEventListener('click', () => { crudPage++; renderCrudTable(); });

  // Se re-pinta cada vez que drugs.js confirma un cambio persistido (CRUD, import, carga inicial).
  document.addEventListener('pedia:drugs-changed', renderCrudTable);

  /* ------------------------------------------------------------------ */
  /* 2. MODAL CREAR / EDITAR                                             */
  /* ------------------------------------------------------------------ */
  function resetForm() {
    el('drugForm').reset();
    setPillGroup('fModoGroup', 'dia');
    el('fVolumenDilucion').value = 0;
    el('fTiempoPase').value = 0;
    el('fNotaClinica').value = '';
  }

  function openAddModal() {
    editingCodigo = null;
    el('drugFormModalTitle').textContent = 'Añadir medicamento';
    resetForm();
    el('fCodigo').disabled = false;
    openModal('drugFormModal');
  }

  function openEditModal(codigo) {
    const d = window.PediaDrugs.getAll().find((x) => x.codigo === codigo);
    if (!d) return;
    editingCodigo = codigo;
    el('drugFormModalTitle').textContent = 'Editar medicamento';
    el('fCodigo').value = d.codigo;
    el('fCodigo').disabled = true; // el código es la clave; no se cambia en edición
    el('fSaldo').value = d.saldo || '';
    el('fNombre').value = d.nombre || '';
    el('fPresentacion').value = d.presentacion || '';
    el('fConcentracionTexto').value = concentracionRaw(d) === '—' ? '' : concentracionRaw(d);
    setPillGroup('fModoGroup', d.modo === 'toma' ? 'toma' : 'dia');
    el('fDosisMin').value = d.dosis_min_mg_kg_dia ?? 0;
    el('fDosisMax').value = d.dosis_max_mg_kg_dia ?? 0;
    el('fDosisDefault').value = d.dosis_default_mg_kg_dia ?? 0;
    el('fConcentracionMg').value = d.concentracion_mg ?? '';
    el('fVolumenPresentacion').value = d.volumen_presentacion_ml ?? '';
    el('fFrecuenciaDefault').value = d.frecuencia_default_horas ?? '';
    el('fVolumenDilucion').value = d.volumen_dilucion_recomendado_ml ?? 0;
    el('fTiempoPase').value = d.tiempo_pase_min ?? 0;
    el('fNotaClinica').value = d.nota_clinica || '';
    openModal('drugFormModal');
  }

  el('btnAddDrug').addEventListener('click', openAddModal);
  el('drugFormModalClose').addEventListener('click', () => closeModal('drugFormModal'));
  el('drugFormCancel').addEventListener('click', () => closeModal('drugFormModal'));

  el('fModoGroup').querySelectorAll('.pill').forEach((p) => {
    p.addEventListener('click', () => setPillGroup('fModoGroup', p.dataset.value));
  });
  el('fSaldoQuick').querySelectorAll('[data-set-saldo]').forEach((btn) => {
    btn.addEventListener('click', () => { el('fSaldo').value = btn.dataset.setSaldo; });
  });

  el('drugForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const codigo = el('fCodigo').value.trim();
    if (!codigo) return;

    if (!editingCodigo && window.PediaDrugs.getAll().some((d) => d.codigo === codigo)) {
      showToast(`Ya existe un medicamento con el código "${codigo}".`, 'danger');
      return;
    }

    const drug = {
      codigo,
      nombre: el('fNombre').value.trim(),
      presentacion: el('fPresentacion').value.trim(),
      concentracion_raw: el('fConcentracionTexto').value.trim(),
      saldo: el('fSaldo').value.trim(),
      modo: activePillValue('fModoGroup') || 'dia',
      dosis_min_mg_kg_dia: parseFloat(el('fDosisMin').value) || 0,
      dosis_max_mg_kg_dia: parseFloat(el('fDosisMax').value) || 0,
      dosis_default_mg_kg_dia: parseFloat(el('fDosisDefault').value) || 0,
      concentracion_mg: parseFloat(el('fConcentracionMg').value) || 0,
      volumen_presentacion_ml: parseFloat(el('fVolumenPresentacion').value) || 0,
      frecuencia_default_horas: parseFloat(el('fFrecuenciaDefault').value) || 6,
      volumen_dilucion_recomendado_ml: parseFloat(el('fVolumenDilucion').value) || 0,
      tiempo_pase_min: parseFloat(el('fTiempoPase').value) || 0,
      nota_clinica: el('fNotaClinica').value.trim(),
      fuente_dosis: (window.PediaDrugs.getAll().find((x) => x.codigo === codigo) || {}).fuente_dosis || '',
      incompleto: false,
    };

    await window.PediaDrugs.upsert(drug);
    closeModal('drugFormModal');
    showToast(editingCodigo ? 'Medicamento actualizado.' : 'Medicamento añadido.', 'success');
  });

  /* ------------------------------------------------------------------ */
  /* 3. ELIMINAR (con confirmación)                                      */
  /* ------------------------------------------------------------------ */
  function confirmDelete(codigo) {
    const d = window.PediaDrugs.getAll().find((x) => x.codigo === codigo);
    if (!d) return;

    el('confirmModalTitle').textContent = 'Eliminar medicamento';
    el('confirmModalText').textContent =
      `¿Eliminar "${d.nombre}" (${d.codigo}) de la base local? Esta acción no se puede deshacer.`;
    openModal('confirmModal');

    const acceptBtn = el('confirmModalAccept');
    const onAccept = async () => {
      await window.PediaDrugs.remove(codigo);
      closeModal('confirmModal');
      showToast('Medicamento eliminado.', 'success');
      cleanup();
    };
    const onCancel = () => cleanup();
    function cleanup() {
      acceptBtn.removeEventListener('click', onAccept);
      el('confirmModalCancel').removeEventListener('click', onCancel);
    }
    acceptBtn.addEventListener('click', onAccept);
    el('confirmModalCancel').addEventListener('click', onCancel);
  }

  /* ------------------------------------------------------------------ */
  /* 3B. VACIAR TODOS LOS FÁRMACOS (con confirmación)                     */
  /* ------------------------------------------------------------------ */
  function confirmClearAllDrugs() {
    const total = window.PediaDrugs.getAll().length;
    if (total === 0) { showToast('La base de medicamentos ya está vacía.', 'neutral'); return; }

    el('confirmModalTitle').textContent = 'Vaciar fármacos';
    el('confirmModalText').textContent =
      `¿Eliminar los ${total} medicamentos guardados en la base local? Esta acción no se puede deshacer.`;
    openModal('confirmModal');

    const acceptBtn = el('confirmModalAccept');
    const onAccept = async () => {
      await window.PediaDrugs.setAllAndPersist([]);
      crudPage = 1;
      closeModal('confirmModal');
      showToast('Base de medicamentos vaciada.', 'success');
      cleanup();
    };
    const onCancel = () => cleanup();
    function cleanup() {
      acceptBtn.removeEventListener('click', onAccept);
      el('confirmModalCancel').removeEventListener('click', onCancel);
    }
    acceptBtn.addEventListener('click', onAccept);
    el('confirmModalCancel').addEventListener('click', onCancel);
  }

  const btnClearDrugs = el('btnClearDrugs');
  if (btnClearDrugs) btnClearDrugs.addEventListener('click', confirmClearAllDrugs);

  /* ------------------------------------------------------------------ */
  /* 4. IMPORTACIÓN DE EXCEL (SheetJS)                                    */
  /*    Detecta las columnas por su ENCABEZADO (no por posición fija), así */
  /*    lee tanto el Excel de inventario del hospital (5 columnas: Código, */
  /*    MEDICAMENTO, Forma Farm./Present., Concentración, Saldo) como los  */
  /*    Excel de dosis pediátrica de referencia (con columnas extra: Dosis */
  /*    mín/máx/sugerida, Frecuencia, Observación, Fuente). El Saldo/Stock  */
  /*    es siempre OPCIONAL — cambia a diario y no debe bloquear el import. */
  /* ------------------------------------------------------------------ */
  function normalizeSheetName(name) {
    return String(name).trim().toUpperCase().replace(/\s+/g, ' ');
  }
  function normalizeHeader(text) {
    return String(text || '').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quita tildes
      .trim();
  }

  /** Columnas reconocidas por texto de encabezado (parcial, sin tildes, minúsculas). */
  const HEADER_PATTERNS = {
    codigo: ['codigo'],
    nombre: ['medicamento', 'nombre'],
    presentacion: ['forma', 'presentac'],
    concentracion: ['concentrac'],
    saldo: ['saldo', 'stock'],
    dosis_min: ['dosis min'],
    dosis_max: ['dosis max'],
    dosis_default: ['dosis sugerida', 'dosis default', 'dosis suger'],
    frecuencia: ['frecuencia'],
    nota: ['observac', 'restricc', 'nota'],
    fuente: ['fuente'],
  };

  /** Ignora explícitamente hojas de VENTA / ANESTÉSICOS en cualquier archivo del hospital. */
  function candidateSheetNames(workbook) {
    return (workbook.SheetNames || []).filter((n) => {
      const norm = normalizeSheetName(n);
      return !norm.includes('VENTA') && !norm.includes('ANESTES') && normalizeHeader(n) !== 'leeme' && normalizeHeader(n) !== 'léeme';
    });
  }

  /**
   * Busca, entre las primeras filas de una hoja, la fila de encabezados y arma
   * un mapa {campo: índiceDeColumna}. Acepta encabezados en cualquier orden y
   * con o sin fila de título arriba (formato hospital vs. formato lote-dosis).
   */
  function locateHeaderMap(sheet) {
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
    for (let r = 0; r < Math.min(rows.length, 5); r++) {
      const row = rows[r];
      const norm = row.map(normalizeHeader);
      const codigoCol = norm.findIndex((h) => HEADER_PATTERNS.codigo.some((p) => h.includes(p)));
      const nombreCol = norm.findIndex((h) => HEADER_PATTERNS.nombre.some((p) => h.includes(p)));
      if (codigoCol === -1 || nombreCol === -1) continue; // esta fila no es el encabezado

      const map = { codigo: codigoCol, nombre: nombreCol };
      for (const [campo, patterns] of Object.entries(HEADER_PATTERNS)) {
        if (campo === 'codigo' || campo === 'nombre') continue;
        const idx = norm.findIndex((h) => patterns.some((p) => h.includes(p)));
        if (idx !== -1) map[campo] = idx;
      }
      return { headerRowIndex: r, map, rows };
    }
    return null;
  }

  /** Best-effort: "500 mg/5 ml" → {mg:500, ml:5}; "1 g" → {mg:1000, ml:1}; "20%" → {mg:200, ml:1}. */
  function parseConcentracionTexto(rawTexto) {
    const s = String(rawTexto || '').toLowerCase().replace(',', '.');

    let m = s.match(/([\d.]+)\s*(mcg|ug|mg|g)\s*\/\s*([\d.]+)\s*ml/);
    if (m) {
      let mg = parseFloat(m[1]);
      if (m[2] === 'g') mg *= 1000;
      if (m[2] === 'mcg' || m[2] === 'ug') mg /= 1000;
      return { concentracion_mg: mg, volumen_presentacion_ml: parseFloat(m[3]) };
    }

    m = s.match(/([\d.]+)\s*%/);
    if (m) {
      return { concentracion_mg: parseFloat(m[1]) * 10, volumen_presentacion_ml: 1 };
    }

    m = s.match(/([\d.]+)\s*(mcg|ug|mg|g)\b/);
    if (m) {
      let mg = parseFloat(m[1]);
      if (m[2] === 'g') mg *= 1000;
      if (m[2] === 'mcg' || m[2] === 'ug') mg /= 1000;
      return { concentracion_mg: mg, volumen_presentacion_ml: 1 };
    }

    return null;
  }

  /** Convierte celda a número si tiene contenido válido; devuelve null si está vacía/no numérica. */
  function toNumberOrNull(cell) {
    if (cell === undefined || cell === null || String(cell).trim() === '') return null;
    const n = parseFloat(String(cell).replace(',', '.'));
    return isFinite(n) ? n : null;
  }

  async function handleImportFile(file) {
    if (!window.XLSX) {
      showToast('La librería de Excel no está disponible offline.', 'danger');
      return;
    }
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const candidatas = candidateSheetNames(workbook);

      let located = null;
      let sheetNameUsada = null;
      for (const name of candidatas) {
        const found = locateHeaderMap(workbook.Sheets[name]);
        if (found) { located = found; sheetNameUsada = name; break; }
      }
      if (!located) {
        showToast('No se encontraron columnas de Código/Medicamento reconocibles en el archivo.', 'danger');
        return;
      }

      const { headerRowIndex, map, rows } = located;
      const dataRows = rows.slice(headerRowIndex + 1);

      const current = window.PediaDrugs.getAll().slice();
      const byCode = new Map(current.map((d) => [d.codigo, d]));
      let nuevos = 0, actualizados = 0, incompletos = 0, dosisCompletadas = 0;

      dataRows.forEach((row) => {
        const codigo = String(row[map.codigo] || '').trim();
        const nombre = String(row[map.nombre] || '').trim();
        if (!codigo || !nombre) return; // fila vacía o de separación

        const presentacion = map.presentacion !== undefined ? String(row[map.presentacion] || '').trim() : '';
        const concentracionTexto = map.concentracion !== undefined ? String(row[map.concentracion] || '').trim() : '';
        // El Saldo/Stock es opcional: cambia a diario y nunca bloquea la importación.
        const saldo = map.saldo !== undefined ? String(row[map.saldo] || '').trim() : '';

        const dosisMin = map.dosis_min !== undefined ? toNumberOrNull(row[map.dosis_min]) : null;
        const dosisMax = map.dosis_max !== undefined ? toNumberOrNull(row[map.dosis_max]) : null;
        const dosisDefault = map.dosis_default !== undefined ? toNumberOrNull(row[map.dosis_default]) : null;
        const frecuencia = map.frecuencia !== undefined ? toNumberOrNull(row[map.frecuencia]) : null;
        const nota = map.nota !== undefined ? String(row[map.nota] || '').trim() : '';
        const fuente = map.fuente !== undefined ? String(row[map.fuente] || '').trim() : '';
        const traeDosis = dosisMin !== null || dosisMax !== null || dosisDefault !== null;

        const existing = byCode.get(codigo);
        if (existing) {
          existing.nombre = nombre;
          if (presentacion) existing.presentacion = presentacion;
          if (concentracionTexto) existing.concentracion_raw = concentracionTexto;
          if (map.saldo !== undefined) existing.saldo = saldo;
          if (nota) existing.nota_clinica = nota;
          if (fuente) existing.fuente_dosis = fuente;
          // Solo se actualiza la dosis si el archivo trae un valor real — así un
          // import de solo-inventario nunca borra una dosis ya cargada/validada.
          if (dosisMin !== null) existing.dosis_min_mg_kg_dia = dosisMin;
          if (dosisMax !== null) existing.dosis_max_mg_kg_dia = dosisMax;
          if (dosisDefault !== null) existing.dosis_default_mg_kg_dia = dosisDefault;
          if (frecuencia !== null) existing.frecuencia_default_horas = frecuencia;
          if (traeDosis) { existing.incompleto = false; dosisCompletadas++; }
          actualizados++;
        } else {
          const parsed = parseConcentracionTexto(concentracionTexto);
          byCode.set(codigo, {
            codigo, nombre, presentacion,
            concentracion_raw: concentracionTexto,
            saldo,
            concentracion_mg: parsed ? parsed.concentracion_mg : 1,
            volumen_presentacion_ml: parsed ? parsed.volumen_presentacion_ml : 1,
            dosis_min_mg_kg_dia: dosisMin || 0,
            dosis_max_mg_kg_dia: dosisMax || 0,
            dosis_default_mg_kg_dia: dosisDefault || 0,
            modo: 'dia',
            frecuencia_default_horas: frecuencia || 8,
            volumen_dilucion_recomendado_ml: 0, tiempo_pase_min: 0,
            nota_clinica: nota || '',
            fuente_dosis: fuente || '',
            incompleto: !traeDosis,
          });
          nuevos++;
          if (traeDosis) dosisCompletadas++; else incompletos++;
        }
      });

      await window.PediaDrugs.setAllAndPersist(Array.from(byCode.values()));
      crudPage = 1;

      const partes = [`${nuevos} nuevo(s)`, `${actualizados} actualizado(s)`];
      if (dosisCompletadas > 0) partes.push(`${dosisCompletadas} con dosis cargada`);
      if (incompletos > 0) partes.push(`${incompletos} requieren completar dosificación`);
      showToast(`Importación completa (hoja "${sheetNameUsada}"): ${partes.join(' · ')}.`, 'success');
    } catch (err) {
      console.error('PediaSist: error al importar Excel.', err);
      showToast('No se pudo leer el archivo. Verifica que sea un Excel válido (.xlsx).', 'danger');
    }
  }

  const importInput = el('importExcel');
  if (importInput) {
    importInput.addEventListener('change', () => {
      const file = importInput.files && importInput.files[0];
      if (file) handleImportFile(file);
      importInput.value = ''; // permite reimportar el mismo archivo si se corrige
    });
  }

  /* ------------------------------------------------------------------ */
  /* 5. EXPORTACIÓN DE EXCEL — misma estructura oficial (5 columnas)     */
  /* ------------------------------------------------------------------ */
  function buildExportWorkbook() {
    const drugs = window.PediaDrugs.getAll();
    const titulo = ['LISTADO DE MEDICAMENTOS — Exportado desde PediaSist'];
    const encabezados = ['Código', 'MEDICAMENTO', 'Forma Farm./Present.', 'Concentración/Unidad de M.', 'Saldo'];
    const filas = drugs.map((d) => [d.codigo, d.nombre, d.presentacion, concentracionRaw(d), d.saldo]);

    const aoa = [titulo, encabezados, ...filas];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }];
    ws['!cols'] = [{ wch: 10 }, { wch: 28 }, { wch: 18 }, { wch: 24 }, { wch: 14 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'CON  SIN STOCK SUS');
    return wb;
  }

  const btnExportExcel = el('btnExportExcel');
  if (btnExportExcel) {
    btnExportExcel.addEventListener('click', () => {
      if (!window.XLSX) { showToast('La librería de Excel no está disponible offline.', 'danger'); return; }
      const drugs = window.PediaDrugs.getAll();
      if (drugs.length === 0) { showToast('No hay medicamentos para exportar.', 'danger'); return; }
      const wb = buildExportWorkbook();
      XLSX.writeFile(wb, `pediasist_medicamentos_${new Date().toISOString().slice(0, 10)}.xlsx`);
    });
  }

  /* ------------------------------------------------------------------ */
  /* 6. CONSTANTES TERAPÉUTICAS — persistencia en PediaDB                */
  /* ------------------------------------------------------------------ */
  const CONSTANT_IDS = ['constNa', 'constK', 'constNaBasal', 'constKBasal'];

  async function initConstants() {
    if (!window.PediaDB) return;
    for (const id of CONSTANT_IDS) {
      const input = el(id);
      if (!input) continue;
      const stored = await window.PediaDB.getSetting(id, null);
      if (stored !== null && isFinite(stored)) input.value = stored;
      input.addEventListener('change', () => {
        const value = parseFloat(input.value);
        if (!isFinite(value)) return;
        window.PediaDB.setSetting(id, value);
        document.dispatchEvent(new CustomEvent('pedia:constants-changed', { detail: { id, value } }));
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* 7. ESTADO INICIAL                                                    */
  /* ------------------------------------------------------------------ */
  renderCrudTable();
  initConstants();

})();