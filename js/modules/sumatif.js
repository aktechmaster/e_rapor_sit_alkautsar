// ====================================================
// MODUL 2: NILAI SUMATIF (FULL SPREADSHEET + MULTI-SELECT + UNDO/REDO)
// ====================================================
const SUMATIF_TP_KEYS = ['TP1', 'TP2', 'TP3', 'TP4', 'TP5', 'TP6'];
const DIRTY_SUMATIF_BLOCKS = new Set();

// Riwayat Undo & Redo (maksimal 50 langkah)
const SUMATIF_HISTORY = {
  undoStack: [],
  redoStack: [],
  maxSteps: 50
};

// State Seleksi Blok Sel Ala Spreadsheet
const SUMATIF_SEL = {
  isDragging: false,
  anchor: null, // { r, c }
  focus: null,  // { r, c }
  initialized: false
};

async function loadNilaiSumatif(forceRefresh = false) {
  const data = await fetchKelasDataCached(forceRefresh);
  if (data) renderSumatifTable();
}

function formatSumatifNum(num) {
  if (num === '' || num === null || num === undefined || isNaN(Number(num))) return '-';
  return Number(num).toFixed(2).replace('.', ',');
}

function updateSaveSumatifButtonUI() {
  const btn = document.getElementById('btn-simpan-sumatif');
  const lbl = document.getElementById('lbl-btn-simpan-sumatif');
  if (!btn || !lbl) return;

  if (DIRTY_SUMATIF_BLOCKS.size > 0) {
    lbl.innerText = `Simpan Perubahan (${DIRTY_SUMATIF_BLOCKS.size} blok)`;
    btn.classList.remove('bg-indigo-600', 'hover:bg-indigo-700');
    btn.classList.add('bg-amber-600', 'hover:bg-amber-700');
  } else {
    lbl.innerText = 'Simpan Sumatif';
    btn.classList.remove('bg-amber-600', 'hover:bg-amber-700');
    btn.classList.add('bg-indigo-600', 'hover:bg-indigo-700');
  }
}

function recomputeDirtyBlocks() {
  DIRTY_SUMATIF_BLOCKS.clear();
  document.querySelectorAll('#table-sumatif-body .sumatif-input').forEach(inp => {
    const initialVal = inp.dataset.initialVal ?? '';
    const isModified = String(inp.value) !== String(initialVal);
    inp.classList.toggle('is-dirty', isModified);
    if (isModified && inp.dataset.block) {
      DIRTY_SUMATIF_BLOCKS.add(inp.dataset.block);
    }
  });
  updateSaveSumatifButtonUI();
}

function scrollSumatifTo(elementId) {
  const container = document.getElementById('sumatif-table-scroll');
  const target = document.getElementById(elementId);
  if (!container || !target) return;

  const targetLeft = Math.max(0, target.offsetLeft - 350);
  container.scrollTo({ left: targetLeft, behavior: 'smooth' });
}

function calculateRowSumatifTP(tr, tpKey) {
  const inputs = tr.querySelectorAll(`.sumatif-input[data-block="${tpKey}"]`);
  if (inputs.length < 4) return null;

  const thValues = [];
  for (let i = 0; i < 3; i++) {
    const raw = inputs[i].value.trim();
    if (raw !== '' && !isNaN(raw)) thValues.push(Number(raw));
  }

  const phRaw = inputs[3].value.trim();
  const phVal = (phRaw !== '' && !isNaN(phRaw)) ? Number(phRaw) : null;

  const nsCell = tr.querySelector(`.ns-cell[data-ns="${tpKey}"]`);
  let nsResult = null;

  if (thValues.length > 0 && phVal !== null) {
    const avgTH = thValues.reduce((a, b) => a + b, 0) / thValues.length;
    nsResult = (avgTH * 0.4) + (phVal * 0.6);
    if (nsCell) nsCell.innerText = formatSumatifNum(nsResult);
  } else {
    if (nsCell) nsCell.innerText = '-';
  }

  return nsResult;
}

function recalculateRowSummary(tr, updatePreviewFromInputs = false) {
  const nsList = [];
  SUMATIF_TP_KEYS.forEach(tpKey => {
    const ns = calculateRowSumatifTP(tr, tpKey);
    if (ns !== null) nsList.push(ns);
  });

  if (updatePreviewFromInputs) {
    const akhirLmCell = tr.querySelector('.rekap-akhir-lm');
    if (akhirLmCell) {
      if (nsList.length > 0) {
        const avgNS = nsList.reduce((a, b) => a + b, 0) / nsList.length;
        const scaleMode = akhirLmCell.dataset.scale || 'raw';
        const val = scaleMode === 'weighted40' ? (avgNS * 0.4) : avgNS;
        akhirLmCell.innerText = formatSumatifNum(val);
      } else {
        akhirLmCell.innerText = '-';
      }
    }
  }
}

function computeClientRankMap(siswaList, rekapList) {
  const scores = [];
  siswaList.forEach((siswa, idx) => {
    const nisn = siswa[0] || '';
    const nama = siswa[1] || '';
    if (!nisn && !nama) return;

    const rekap = (rekapList && rekapList[idx]) ? rekapList[idx] : [];
    const valAkhir = (rekap[6] !== '' && rekap[6] !== null && rekap[6] !== undefined && !isNaN(Number(rekap[6])))
      ? Number(rekap[6])
      : ((rekap[5] !== '' && rekap[5] !== null && rekap[5] !== undefined && !isNaN(Number(rekap[5]))) ? Number(rekap[5]) : null);

    if (valAkhir !== null) {
      scores.push({ idx, score: valAkhir });
    }
  });

  scores.sort((a, b) => b.score - a.score);
  const rankMap = {};
  scores.forEach((item, pos) => {
    if (pos > 0 && item.score === scores[pos - 1].score) {
      rankMap[item.idx] = rankMap[scores[pos - 1].idx];
    } else {
      rankMap[item.idx] = pos + 1;
    }
  });
  return rankMap;
}

// ====================================================
// ENGINE UNDO (CTRL+Z) & REDO (CTRL+Y)
// ====================================================
function clearSumatifHistory() {
  SUMATIF_HISTORY.undoStack = [];
  SUMATIF_HISTORY.redoStack = [];
}

function pushSumatifHistory(changes) {
  if (!changes || changes.length === 0) return;
  SUMATIF_HISTORY.undoStack.push(changes);
  if (SUMATIF_HISTORY.undoStack.length > SUMATIF_HISTORY.maxSteps) {
    SUMATIF_HISTORY.undoStack.shift();
  }
  SUMATIF_HISTORY.redoStack = [];
}

function commitActiveInputHistory() {
  const activeInp = document.activeElement;
  if (!activeInp || !activeInp.classList.contains('sumatif-input')) return;
  const td = activeInp.closest('td[data-grid-row]');
  if (!td) return;

  const oldVal = activeInp.dataset.snapshotVal ?? '';
  const newVal = activeInp.value;
  if (String(oldVal) !== String(newVal)) {
    pushSumatifHistory([{
      r: Number(td.dataset.gridRow),
      c: Number(td.dataset.gridCol),
      oldVal,
      newVal
    }]);
    activeInp.dataset.snapshotVal = newVal;
  }
}

function applyHistoryBatch(batch, isUndo) {
  if (!batch || batch.length === 0) return;

  const affectedRows = new Set();
  let minR = Infinity, maxR = -Infinity, minC = Infinity, maxC = -Infinity;

  batch.forEach(item => {
    const td = getSumatifCell(item.r, item.c);
    if (!td) return;
    const inp = td.querySelector('.sumatif-input');
    if (!inp) return;

    const targetVal = isUndo ? item.oldVal : item.newVal;
    inp.value = targetVal;
    inp.dataset.snapshotVal = targetVal;

    minR = Math.min(minR, item.r);
    maxR = Math.max(maxR, item.r);
    minC = Math.min(minC, item.c);
    maxC = Math.max(maxC, item.c);

    const tr = td.closest('tr');
    if (tr) affectedRows.add(tr);
  });

  if (minR !== Infinity) {
    SUMATIF_SEL.anchor = { r: minR, c: minC };
    SUMATIF_SEL.focus = { r: maxR, c: maxC };
    updateSumatifSelectionVisuals();
    const firstTd = getSumatifCell(minR, minC);
    if (firstTd) firstTd.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  affectedRows.forEach(tr => recalculateRowSummary(tr, true));
  recomputeDirtyBlocks();
}

function undoSumatifAction() {
  commitActiveInputHistory();
  if (SUMATIF_HISTORY.undoStack.length === 0) return;

  const batch = SUMATIF_HISTORY.undoStack.pop();
  SUMATIF_HISTORY.redoStack.push(batch);
  applyHistoryBatch(batch, true);
}

function redoSumatifAction() {
  commitActiveInputHistory();
  if (SUMATIF_HISTORY.redoStack.length === 0) return;

  const batch = SUMATIF_HISTORY.redoStack.pop();
  SUMATIF_HISTORY.undoStack.push(batch);
  applyHistoryBatch(batch, false);
}

// ====================================================
// ENGINE SELEKSI BLOK, HAPUS MASSAL, COPY & PASTE
// ====================================================
function isSumatifViewVisible() {
  const view = document.getElementById('view-sumatif');
  return view && !view.classList.contains('hidden');
}

function getSumatifCell(r, c) {
  return document.querySelector(`#table-sumatif-body td[data-grid-row="${r}"][data-grid-col="${c}"]`);
}

function getSelectionBounds() {
  if (!SUMATIF_SEL.anchor) return null;
  const end = SUMATIF_SEL.focus || SUMATIF_SEL.anchor;
  return {
    minR: Math.min(SUMATIF_SEL.anchor.r, end.r),
    maxR: Math.max(SUMATIF_SEL.anchor.r, end.r),
    minC: Math.min(SUMATIF_SEL.anchor.c, end.c),
    maxC: Math.max(SUMATIF_SEL.anchor.c, end.c)
  };
}

function clearSumatifSelection() {
  SUMATIF_SEL.anchor = null;
  SUMATIF_SEL.focus = null;
  document.querySelectorAll('#table-sumatif-body td.cell-selected').forEach(td => {
    td.classList.remove('cell-selected', 'cell-sel-top', 'cell-sel-bottom', 'cell-sel-left', 'cell-sel-right');
  });
}

function updateSumatifSelectionVisuals() {
  document.querySelectorAll('#table-sumatif-body td.cell-selected').forEach(td => {
    td.classList.remove('cell-selected', 'cell-sel-top', 'cell-sel-bottom', 'cell-sel-left', 'cell-sel-right');
  });

  const bounds = getSelectionBounds();
  if (!bounds) return;

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const td = getSumatifCell(r, c);
      if (!td) continue;
      td.classList.add('cell-selected');
      if (r === bounds.minR) td.classList.add('cell-sel-top');
      if (r === bounds.maxR) td.classList.add('cell-sel-bottom');
      if (c === bounds.minC) td.classList.add('cell-sel-left');
      if (c === bounds.maxC) td.classList.add('cell-sel-right');
    }
  }
}

function selectSingleSumatifCell(r, c, focusInput = true) {
  const td = getSumatifCell(r, c);
  if (!td) return;

  SUMATIF_SEL.anchor = { r, c };
  SUMATIF_SEL.focus = { r, c };
  updateSumatifSelectionVisuals();

  if (focusInput) {
    const inp = td.querySelector('.sumatif-input');
    if (inp) {
      inp.focus();
    } else if (document.activeElement && document.activeElement.classList.contains('sumatif-input')) {
      document.activeElement.blur();
    }
  }
}

function bulkDeleteSelectedCells() {
  const bounds = getSelectionBounds();
  if (!bounds) return;

  commitActiveInputHistory();
  const affectedRows = new Set();
  const historyBatch = [];

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const td = getSumatifCell(r, c);
      if (!td) continue;
      const inp = td.querySelector('.sumatif-input');
      if (inp && inp.value !== '') {
        historyBatch.push({ r, c, oldVal: inp.value, newVal: '' });
        inp.value = '';
        inp.dataset.snapshotVal = '';
        const tr = td.closest('tr');
        if (tr) affectedRows.add(tr);
      }
    }
  }

  if (historyBatch.length > 0) {
    pushSumatifHistory(historyBatch);
    affectedRows.forEach(tr => recalculateRowSummary(tr, true));
    recomputeDirtyBlocks();
  }
}

function copySelectedSumatifCells(clipboardEvent = null) {
  const bounds = getSelectionBounds();
  if (!bounds) return;

  const lines = [];
  const copiedTds = [];

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    const rowCols = [];
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const td = getSumatifCell(r, c);
      if (!td) {
        rowCols.push('');
        continue;
      }
      copiedTds.push(td);
      const inp = td.querySelector('.sumatif-input');
      if (inp) {
        rowCols.push(inp.value !== '' ? inp.value : '');
      } else {
        const txt = td.innerText.trim();
        rowCols.push(txt === '-' ? '' : txt);
      }
    }
    lines.push(rowCols.join('\t'));
  }

  const tsvText = lines.join('\n');

  if (clipboardEvent && clipboardEvent.clipboardData) {
    clipboardEvent.preventDefault();
    clipboardEvent.clipboardData.setData('text/plain', tsvText);
  } else if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(tsvText).catch(() => {});
  }

  copiedTds.forEach(td => td.classList.add('cell-copied-flash'));
  setTimeout(() => {
    copiedTds.forEach(td => td.classList.remove('cell-copied-flash'));
  }, 350);
}

function pasteTextIntoSumatifGrid(rawText) {
  const bounds = getSelectionBounds();
  if (!bounds || !rawText) return;

  commitActiveInputHistory();
  const cleanText = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '');
  const matrix = cleanText.split('\n').map(row => row.split('\t'));
  if (matrix.length === 0) return;

  const startR = bounds.minR;
  const startC = bounds.minC;
  const affectedRows = new Set();
  const historyBatch = [];
  let maxTargetR = startR;
  let maxTargetC = startC;

  matrix.forEach((rowVals, dr) => {
    rowVals.forEach((cellRaw, dc) => {
      const targetR = startR + dr;
      const targetC = startC + dc;
      const td = getSumatifCell(targetR, targetC);
      if (!td) return;

      maxTargetR = Math.max(maxTargetR, targetR);
      maxTargetC = Math.max(maxTargetC, targetC);

      const inp = td.querySelector('.sumatif-input');
      if (!inp) return; // Lewati kolom otomatis (NS, Akhir LM, STS, dll)

      const oldVal = inp.value;
      let newVal = oldVal;
      const trimmed = String(cellRaw).trim();

      if (trimmed === '' || trimmed === '-') {
        newVal = '';
      } else {
        const normalized = trimmed.replace(',', '.');
        const num = Number(normalized);
        if (!isNaN(num)) {
          newVal = String(num);
        } else {
          return; // Abaikan teks non-angka
        }
      }

      if (String(oldVal) !== String(newVal)) {
        historyBatch.push({ r: targetR, c: targetC, oldVal, newVal });
        inp.value = newVal;
        inp.dataset.snapshotVal = newVal;
        const tr = td.closest('tr');
        if (tr) affectedRows.add(tr);
      }
    });
  });

  if (historyBatch.length > 0) {
    pushSumatifHistory(historyBatch);
  }

  SUMATIF_SEL.anchor = { r: startR, c: startC };
  SUMATIF_SEL.focus = { r: maxTargetR, c: maxTargetC };
  updateSumatifSelectionVisuals();

  affectedRows.forEach(tr => recalculateRowSummary(tr, true));
  recomputeDirtyBlocks();
}

function initSumatifSpreadsheetControls() {
  if (SUMATIF_SEL.initialized) return;
  SUMATIF_SEL.initialized = true;

  const tbody = document.getElementById('table-sumatif-body');
  if (!tbody) return;

  // 1. Klik & Drag untuk blok banyak sel
  tbody.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const td = e.target.closest('td[data-grid-row]');
    if (!td) return;

    const r = Number(td.dataset.gridRow);
    const c = Number(td.dataset.gridCol);

    if (e.shiftKey && SUMATIF_SEL.anchor) {
      e.preventDefault();
      SUMATIF_SEL.focus = { r, c };
      updateSumatifSelectionVisuals();
      return;
    }

    SUMATIF_SEL.isDragging = true;
    SUMATIF_SEL.anchor = { r, c };
    SUMATIF_SEL.focus = { r, c };
    updateSumatifSelectionVisuals();
  });

  tbody.addEventListener('mouseover', (e) => {
    if (!SUMATIF_SEL.isDragging || !SUMATIF_SEL.anchor) return;
    const td = e.target.closest('td[data-grid-row]');
    if (!td) return;

    const r = Number(td.dataset.gridRow);
    const c = Number(td.dataset.gridCol);

    if (r !== SUMATIF_SEL.anchor.r || c !== SUMATIF_SEL.anchor.c) {
      if (document.activeElement && document.activeElement.classList.contains('sumatif-input')) {
        document.activeElement.blur();
      }
      window.getSelection()?.removeAllRanges();
    }

    SUMATIF_SEL.focus = { r, c };
    updateSumatifSelectionVisuals();
  });

  window.addEventListener('mouseup', () => {
    SUMATIF_SEL.isDragging = false;
  });

  document.addEventListener('mousedown', (e) => {
    if (!isSumatifViewVisible()) return;
    if (!e.target.closest('#table-sumatif-grid')) {
      clearSumatifSelection();
    }
  });

  // 2. Rekam snapshot nilai saat masuk & keluar sel untuk Undo/Redo ketikan manual
  tbody.addEventListener('focusin', (e) => {
    const inp = e.target.closest('.sumatif-input');
    if (inp) {
      inp.dataset.snapshotVal = inp.value;
    }

    if (SUMATIF_SEL.isDragging) return;
    const td = e.target.closest('td[data-grid-row]');
    if (!td) return;
    const r = Number(td.dataset.gridRow);
    const c = Number(td.dataset.gridCol);
    SUMATIF_SEL.anchor = { r, c };
    SUMATIF_SEL.focus = { r, c };
    updateSumatifSelectionVisuals();
  });

  tbody.addEventListener('focusout', (e) => {
    const inp = e.target.closest('.sumatif-input');
    if (!inp) return;
    const td = inp.closest('td[data-grid-row]');
    if (!td) return;

    const oldVal = inp.dataset.snapshotVal ?? '';
    const newVal = inp.value;
    if (String(oldVal) !== String(newVal)) {
      pushSumatifHistory([{
        r: Number(td.dataset.gridRow),
        c: Number(td.dataset.gridCol),
        oldVal,
        newVal
      }]);
      inp.dataset.snapshotVal = newVal;
    }
  });

  // 3. Keyboard: Ctrl+Z / Ctrl+Y, Delete/Backspace massal, Shift+Panah, Panah & Enter
  document.addEventListener('keydown', (e) => {
    if (!isSumatifViewVisible()) return;

    // Shortcut Undo (Ctrl+Z) & Redo (Ctrl+Y / Ctrl+Shift+Z)
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const keyLower = e.key.toLowerCase();
      if (keyLower === 'z') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.shiftKey) redoSumatifAction();
        else undoSumatifAction();
        return;
      }
      if (keyLower === 'y') {
        e.preventDefault();
        e.stopImmediatePropagation();
        redoSumatifAction();
        return;
      }
    }

    if (!SUMATIF_SEL.anchor) return;

    const bounds = getSelectionBounds();
    const isMultiCell = bounds && (bounds.minR !== bounds.maxR || bounds.minC !== bounds.maxC);
    const activeInp = (document.activeElement && document.activeElement.classList.contains('sumatif-input'))
      ? document.activeElement
      : null;

    // Hapus massal dengan Delete atau Backspace
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (isMultiCell || !activeInp || e.key === 'Delete') {
        e.preventDefault();
        bulkDeleteSelectedCells();
        return;
      }
    }

    // Escape untuk batalkan blok
    if (e.key === 'Escape') {
      clearSumatifSelection();
      if (activeInp) activeInp.blur();
      return;
    }

    // Navigasi Panah & Enter
    const navKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'];
    if (!navKeys.includes(e.key)) return;

    if (activeInp && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      return;
    }

    e.preventDefault();
    e.stopImmediatePropagation();

    const cur = SUMATIF_SEL.focus || SUMATIF_SEL.anchor;
    let nextR = cur.r;
    let nextC = cur.c;

    if (e.key === 'ArrowUp') nextR--;
    else if (e.key === 'ArrowDown' || e.key === 'Enter') nextR++;
    else if (e.key === 'ArrowLeft') nextC--;
    else if (e.key === 'ArrowRight') nextC++;

    const targetTd = getSumatifCell(nextR, nextC);
    if (!targetTd) return;

    if (e.shiftKey && e.key !== 'Enter') {
      if (activeInp) activeInp.blur();
      SUMATIF_SEL.focus = { r: nextR, c: nextC };
      updateSumatifSelectionVisuals();
    } else {
      selectSingleSumatifCell(nextR, nextC, true);
    }

    targetTd.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, true);

  // 4. Event Copy (Ctrl+C)
  document.addEventListener('copy', (e) => {
    if (!isSumatifViewVisible() || !SUMATIF_SEL.anchor) return;
    const activeInp = document.activeElement;
    if (activeInp && activeInp.classList.contains('sumatif-input')) {
      if (activeInp.selectionStart !== null && activeInp.selectionStart !== activeInp.selectionEnd) {
        return;
      }
    }
    copySelectedSumatifCells(e);
  });

  // 5. Event Paste (Ctrl+V dari Excel / Sheets / sesama tabel)
  document.addEventListener('paste', (e) => {
    if (!isSumatifViewVisible() || !SUMATIF_SEL.anchor) return;
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    if (!text) return;

    e.preventDefault();
    pasteTextIntoSumatifGrid(text);
  });
}

// ====================================================
// RENDER HEADER & TABEL SUMATIF
// ====================================================
function renderSumatifHeader() {
  const thead = document.getElementById('table-sumatif-thead');
  if (!thead) return;

  let row1 = `
    <tr class="text-[11px] font-bold uppercase tracking-wide">
      <th rowspan="2" class="sumatif-sticky-no p-2 border-r border-b border-slate-300 text-center bg-slate-200 text-slate-800">NO</th>
      <th rowspan="2" class="sumatif-sticky-nisn p-2 border-r border-b border-slate-300 text-center bg-slate-200 text-slate-800">NISN</th>
      <th rowspan="2" class="sumatif-sticky-nama p-2 border-r border-b border-slate-300 text-left bg-slate-200 text-slate-800">NAMA SISWA</th>
  `;

  let row2 = `<tr class="text-[11px] font-bold">`;

  SUMATIF_TP_KEYS.forEach((tpKey, idx) => {
    const num = idx + 1;
    const headerBg = (idx % 2 === 0) ? 'bg-blue-900 text-white' : 'bg-indigo-800 text-white';

    row1 += `
      <th id="group-${tpKey}" colspan="5" class="p-1.5 border-r-2 border-b border-slate-400 text-center ${headerBg}">
        SUMATIF LM ${num} (${tpKey})
      </th>
    `;

    row2 += `
      <th class="p-1.5 border-r border-b border-slate-300 text-center bg-slate-100 text-slate-700 w-[56px] min-w-[56px]">TH 1</th>
      <th class="p-1.5 border-r border-b border-slate-300 text-center bg-slate-100 text-slate-700 w-[56px] min-w-[56px]">TH 2</th>
      <th class="p-1.5 border-r border-b border-slate-300 text-center bg-slate-100 text-slate-700 w-[56px] min-w-[56px]">TH 3</th>
      <th class="p-1.5 border-r border-b border-slate-300 text-center bg-emerald-100 text-emerald-900 w-[56px] min-w-[56px]">PH</th>
      <th class="p-1.5 border-r-2 border-b border-slate-400 text-center bg-indigo-100 text-indigo-900 w-[64px] min-w-[64px]">NS</th>
    `;
  });

  row1 += `
      <th id="group-REKAP" rowspan="2" class="p-1.5 border-r border-b border-slate-400 text-center bg-slate-700 text-white w-[80px] min-w-[80px] leading-tight">
        AKHIR LM<br><span class="text-[10px] font-normal text-slate-200">(40%)</span>
      </th>
      <th rowspan="2" class="p-1.5 border-r-2 border-b border-slate-400 text-center bg-cyan-800 text-white w-[70px] min-w-[70px] leading-tight">
        NILAI<br>STS
      </th>
      <th colspan="3" class="p-1.5 border-r-2 border-b border-slate-400 text-center bg-sky-800 text-white">
        SUMATIF AKHIR SEMESTER (SAS)
      </th>
      <th colspan="2" class="p-1.5 border-r-2 border-b border-slate-400 text-center bg-emerald-800 text-white">
        NILAI RAPOR
      </th>
      <th rowspan="2" class="p-1.5 border-b border-slate-400 text-center bg-amber-600 text-white w-[58px] min-w-[58px]">
        RANK
      </th>
    </tr>
  `;

  row2 += `
      <th class="p-1.5 border-r border-b border-slate-300 text-center bg-sky-100 text-sky-900 w-[68px] min-w-[68px]">TES</th>
      <th class="p-1.5 border-r border-b border-slate-300 text-center bg-amber-200 text-amber-950 w-[76px] min-w-[76px]">NON-TES</th>
      <th class="p-1.5 border-r-2 border-b border-slate-400 text-center bg-sky-200 text-sky-950 w-[76px] min-w-[76px]">NILAI SAS</th>
      <th class="p-1.5 border-r border-b border-slate-300 text-center bg-emerald-100 text-emerald-900 w-[78px] min-w-[78px]">ASLI</th>
      <th class="p-1.5 border-r-2 border-b border-slate-400 text-center bg-emerald-200 text-emerald-950 w-[82px] min-w-[82px]">AKHIR</th>
    </tr>
  `;

  thead.innerHTML = row1 + row2;
}

function renderSumatifTable() {
  if (!CURRENT_KELAS_DATA) return;

  initSumatifSpreadsheetControls();
  clearSumatifSelection();
  clearSumatifHistory();
  DIRTY_SUMATIF_BLOCKS.clear();
  updateSaveSumatifButtonUI();
  renderSumatifHeader();

  const tbody = document.getElementById('table-sumatif-body');
  if (!tbody) return;
  tbody.innerHTML = '';

  const siswaList = CURRENT_KELAS_DATA.siswa || [];
  const rekapList = CURRENT_KELAS_DATA.rekapAkhir || [];
  const rankMap = computeClientRankMap(siswaList, rekapList);

  let rowCount = 0;

  siswaList.forEach((siswa, rowIndex) => {
    const nisn = siswa[0] || '';
    const nama = siswa[1] || '';
    if (!nisn && !nama) return;

    const visualRow = rowCount;
    rowCount++;
    let gridCol = 0;

    const tr = document.createElement('tr');
    tr.dataset.rowIndex = String(rowIndex);
    tr.className = 'hover:bg-slate-50 border-b border-gray-200 h-9';

    let rowHTML = `
      <td class="sumatif-sticky-no p-1.5 border-r border-slate-200 text-center font-semibold text-gray-600">${rowCount}</td>
      <td class="sumatif-sticky-nisn p-1.5 border-r border-slate-200 text-center font-mono text-gray-700 text-[11px]">${nisn}</td>
      <td class="sumatif-sticky-nama p-1.5 border-r border-slate-300 font-medium text-gray-800 truncate text-xs" title="${nama}">${nama}</td>
    `;

    const initialNsValues = [];
    SUMATIF_TP_KEYS.forEach(tpKey => {
      const tpValues = (CURRENT_KELAS_DATA.sumatif && CURRENT_KELAS_DATA.sumatif[tpKey] && CURRENT_KELAS_DATA.sumatif[tpKey][rowIndex])
        ? CURRENT_KELAS_DATA.sumatif[tpKey][rowIndex]
        : ['', '', '', ''];

      for (let c = 0; c < 4; c++) {
        const val = (tpValues[c] !== undefined && tpValues[c] !== null) ? tpValues[c] : '';
        const bgCol = (c === 3) ? 'bg-emerald-50/40' : '';
        rowHTML += `
          <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-0 border-r border-slate-200 h-9 ${bgCol}">
            <input type="number" min="0" max="100" step="any"
              data-block="${tpKey}" data-col="${c}" data-initial-val="${val}" data-snapshot-val="${val}"
              class="sumatif-input text-center w-full h-full border-none outline-none bg-transparent font-semibold text-gray-800"
              value="${val}" placeholder="-">
          </td>
        `;
      }

      const ths = [0, 1, 2].map(i => tpValues[i]).filter(v => v !== '' && v !== null && v !== undefined && !isNaN(Number(v))).map(Number);
      const ph = (tpValues[3] !== '' && tpValues[3] !== null && tpValues[3] !== undefined && !isNaN(Number(tpValues[3]))) ? Number(tpValues[3]) : null;
      if (ths.length > 0 && ph !== null) {
        const avg = ths.reduce((a, b) => a + b, 0) / ths.length;
        initialNsValues.push((avg * 0.4) + (ph * 0.6));
      }

      rowHTML += `<td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-1.5 border-r-2 border-slate-300 h-9 ns-cell" data-ns="${tpKey}">-</td>`;
    });

    const rekap = (rekapList && rekapList[rowIndex]) ? rekapList[rowIndex] : ['', '', '', '', '', '', ''];
    const valNonTes = (CURRENT_KELAS_DATA.sasNonTes && CURRENT_KELAS_DATA.sasNonTes[rowIndex] && CURRENT_KELAS_DATA.sasNonTes[rowIndex][0] !== undefined)
      ? CURRENT_KELAS_DATA.sasNonTes[rowIndex][0]
      : (rekap[3] ?? '');

    let akhirLmScale = 'raw';
    if (initialNsValues.length > 0 && rekap[0] !== '' && !isNaN(Number(rekap[0]))) {
      const avgNS = initialNsValues.reduce((a, b) => a + b, 0) / initialNsValues.length;
      if (Math.abs(Number(rekap[0]) - (avgNS * 0.4)) < Math.abs(Number(rekap[0]) - avgNS)) {
        akhirLmScale = 'weighted40';
      }
    }

    const backendRank = (rekap.length > 7 && rekap[7] !== '' && rekap[7] !== null && rekap[7] !== undefined)
      ? rekap[7]
      : (rankMap[rowIndex] ?? '-');

    rowHTML += `
      <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="rekap-akhir-lm p-1.5 border-r border-slate-200 text-center bg-slate-100 font-semibold text-slate-700" data-scale="${akhirLmScale}">${formatSumatifNum(rekap[0])}</td>
      <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-1.5 border-r-2 border-slate-300 text-center bg-cyan-50/60 font-semibold text-cyan-900">${formatSumatifNum(rekap[1])}</td>
      <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-1.5 border-r border-slate-200 text-center bg-sky-50/70 text-sky-900">${formatSumatifNum(rekap[2])}</td>
      <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-0 border-r border-slate-200 h-9 bg-amber-50">
        <input type="number" min="0" max="100" step="any"
          data-block="SAS" data-col="0" data-initial-val="${valNonTes}" data-snapshot-val="${valNonTes}"
          class="sumatif-input text-center w-full h-full border-none outline-none bg-amber-50 focus:bg-amber-100 font-semibold text-amber-950"
          value="${valNonTes}" placeholder="-">
      </td>
      <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-1.5 border-r-2 border-slate-300 text-center bg-sky-100/70 font-semibold text-sky-950">${formatSumatifNum(rekap[4])}</td>
      <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-1.5 border-r border-slate-200 text-center bg-emerald-50 font-bold text-emerald-800">${formatSumatifNum(rekap[5])}</td>
      <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-1.5 border-r-2 border-slate-300 text-center bg-emerald-200/80 font-extrabold text-indigo-800">${formatSumatifNum(rekap[6])}</td>
      <td data-grid-row="${visualRow}" data-grid-col="${gridCol++}" class="p-1.5 text-center bg-amber-50 font-extrabold text-amber-800">${backendRank}</td>
    `;

    tr.innerHTML = rowHTML;

    tr.querySelectorAll('.sumatif-input').forEach(inp => {
      inp.addEventListener('input', () => {
        recomputeDirtyBlocks();
        if (inp.dataset.block !== 'SAS') {
          recalculateRowSummary(tr, true);
        }
      });
    });

    recalculateRowSummary(tr, false);
    tbody.appendChild(tr);
  });
}

async function simpanSumatif() {
  commitActiveInputHistory();
  const selectKelas = document.getElementById('select-kelas').value;
  const selectMapel = document.getElementById('select-mapel').value;
  if (!selectKelas || !selectMapel) return alert('Pilih Mapel & Kelas terlebih dahulu!');

  const mapelInfo = CONFIG.MAPEL_DB[selectMapel];
  const rows = document.querySelectorAll('#table-sumatif-body tr');
  if (rows.length === 0) return alert('Data siswa masih kosong.');

  let blocksToSave = Array.from(DIRTY_SUMATIF_BLOCKS);
  if (blocksToSave.length === 0) {
    const forceAll = confirm('Belum ada perubahan nilai yang terdeteksi. Tetap simpan ulang semua blok (TP 1–6 & SAS Non-Tes)?');
    if (!forceAll) return;
    blocksToSave = [...SUMATIF_TP_KEYS, 'SAS'];
  }

  const loadingText = document.getElementById('loading-text');
  const savedBlocks = [];

  for (const block of blocksToSave) {
    if (loadingText) {
      loadingText.innerText = block === 'SAS'
        ? 'Menyimpan SAS Non-Tes...'
        : `Menyimpan Sumatif ${block}...`;
    }

    if (block === 'SAS') {
      const sasValues = Array.from({ length: 40 }, () => ['']);
      rows.forEach((row, domIdx) => {
        const targetIdx = row.dataset.rowIndex !== undefined ? Number(row.dataset.rowIndex) : domIdx;
        if (targetIdx < 40) {
          const inp = row.querySelector('.sumatif-input[data-block="SAS"]');
          sasValues[targetIdx] = [inp && inp.value.trim() !== '' ? Number(inp.value) : ''];
        }
      });

      const res = await callGASAPI('saveNilaiSumatif', {
        spreadsheetId: mapelInfo.id,
        sheetName: selectKelas,
        data: { sasNonTesValues: sasValues }
      });
      if (res && res.status === 'success') savedBlocks.push('SAS Non-Tes');
    } else {
      const sumatifMatrix = Array.from({ length: 40 }, () => ['', '', '', '']);
      rows.forEach((row, domIdx) => {
        const targetIdx = row.dataset.rowIndex !== undefined ? Number(row.dataset.rowIndex) : domIdx;
        if (targetIdx < 40) {
          const inputs = row.querySelectorAll(`.sumatif-input[data-block="${block}"]`);
          const rowVals = [];
          inputs.forEach(inp => rowVals.push(inp.value.trim() !== '' ? Number(inp.value) : ''));
          while (rowVals.length < 4) rowVals.push('');
          sumatifMatrix[targetIdx] = rowVals;
        }
      });

      const res = await callGASAPI('saveNilaiSumatif', {
        spreadsheetId: mapelInfo.id,
        sheetName: selectKelas,
        data: { tpKey: block, values: sumatifMatrix }
      });
      if (res && res.status === 'success') savedBlocks.push(block);
    }
  }

  if (loadingText) loadingText.innerText = 'Memperbarui Nilai Rapor & Ranking...';

  if (savedBlocks.length > 0) {
    DIRTY_SUMATIF_BLOCKS.clear();
    clearSumatifHistory();
    updateSaveSumatifButtonUI();
    await fetchKelasDataCached(true);
    renderSumatifTable();
    alert(`Berhasil menyimpan: ${savedBlocks.join(', ')}.\nNilai Akhir LM, Rapor Asli, Rapor Akhir, dan Ranking sudah diperbarui dari Spreadsheet.`);
  } else {
    alert('Gagal menyimpan data ke server. Silakan cek koneksi Anda.');
  }
}
