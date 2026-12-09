// ====================================================
// MODUL 3: NILAI FORMATIF (MULTI-SELECT, COPAS & UNDO/REDO)
// ====================================================
const FORMATIF_HISTORY = {
  undoStack: [],
  redoStack: [],
  maxSteps: 50
};

const FORMATIF_SEL = {
  isDragging: false,
  anchor: null, // { r, c }
  focus: null,  // { r, c }
  initialized: false
};

async function loadDataKelas(forceRefresh = false) {
  const data = await fetchKelasDataCached(forceRefresh);
  if (data && data.siswa && data.formatif) {
    renderFormatifTable(data.siswa, data.formatif);
  }
}

function renderFormatifHeaders() {
  const headerRow = document.getElementById('table-formatif-header');
  if (!headerRow) return;
  headerRow.querySelectorAll('.tp-header').forEach(el => el.remove());
  for (let i = 1; i <= 20; i++) {
    const th = document.createElement('th');
    th.className = 'tp-header p-2 border-r w-20 text-center text-slate-600 font-bold bg-slate-100 text-xs';
    th.innerText = `TP ${i}`;
    headerRow.appendChild(th);
  }
}

function recomputeFormatifDirtyState() {
  let dirtyCount = 0;
  document.querySelectorAll('#table-formatif-body .cell-input').forEach(inp => {
    const initialVal = inp.dataset.initialVal ?? '';
    const isModified = String(inp.value) !== String(initialVal);
    inp.classList.toggle('is-dirty', isModified);
    if (isModified) dirtyCount++;
  });

  const btn = document.querySelector('#view-formatif button[onclick="simpanFormatif()"]');
  if (!btn) return;
  const labelSpan = btn.querySelector('span');

  if (dirtyCount > 0) {
    if (labelSpan) labelSpan.innerText = `Simpan Perubahan (${dirtyCount} sel)`;
    btn.classList.remove('bg-indigo-600', 'hover:bg-indigo-700');
    btn.classList.add('bg-amber-600', 'hover:bg-amber-700');
  } else {
    if (labelSpan) labelSpan.innerText = 'Simpan Formatif';
    btn.classList.remove('bg-amber-600', 'hover:bg-amber-700');
    btn.classList.add('bg-indigo-600', 'hover:bg-indigo-700');
  }
}

// ====================================================
// ENGINE UNDO (CTRL+Z) & REDO (CTRL+Y)
// ====================================================
function clearFormatifHistory() {
  FORMATIF_HISTORY.undoStack = [];
  FORMATIF_HISTORY.redoStack = [];
}

function pushFormatifHistory(changes) {
  if (!changes || changes.length === 0) return;
  FORMATIF_HISTORY.undoStack.push(changes);
  if (FORMATIF_HISTORY.undoStack.length > FORMATIF_HISTORY.maxSteps) {
    FORMATIF_HISTORY.undoStack.shift();
  }
  FORMATIF_HISTORY.redoStack = [];
}

function commitActiveFormatifInputHistory() {
  const activeInp = document.activeElement;
  if (!activeInp || !activeInp.classList.contains('cell-input')) return;
  const td = activeInp.closest('#table-formatif-body td[data-grid-row]');
  if (!td) return;

  const oldVal = activeInp.dataset.snapshotVal ?? '';
  const newVal = activeInp.value;
  if (String(oldVal) !== String(newVal)) {
    pushFormatifHistory([{
      r: Number(td.dataset.gridRow),
      c: Number(td.dataset.gridCol),
      oldVal,
      newVal
    }]);
    activeInp.dataset.snapshotVal = newVal;
  }
}

function applyFormatifHistoryBatch(batch, isUndo) {
  if (!batch || batch.length === 0) return;

  let minR = Infinity, maxR = -Infinity, minC = Infinity, maxC = -Infinity;

  batch.forEach(item => {
    const td = getFormatifCell(item.r, item.c);
    if (!td) return;
    const inp = td.querySelector('.cell-input');
    if (!inp) return;

    const targetVal = isUndo ? item.oldVal : item.newVal;
    inp.value = targetVal;
    inp.dataset.snapshotVal = targetVal;

    minR = Math.min(minR, item.r);
    maxR = Math.max(maxR, item.r);
    minC = Math.min(minC, item.c);
    maxC = Math.max(maxC, item.c);
  });

  if (minR !== Infinity) {
    FORMATIF_SEL.anchor = { r: minR, c: minC };
    FORMATIF_SEL.focus = { r: maxR, c: maxC };
    updateFormatifSelectionVisuals();
    const firstTd = getFormatifCell(minR, minC);
    if (firstTd) firstTd.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  recomputeFormatifDirtyState();
}

function undoFormatifAction() {
  commitActiveFormatifInputHistory();
  if (FORMATIF_HISTORY.undoStack.length === 0) return;

  const batch = FORMATIF_HISTORY.undoStack.pop();
  FORMATIF_HISTORY.redoStack.push(batch);
  applyFormatifHistoryBatch(batch, true);
}

function redoFormatifAction() {
  commitActiveFormatifInputHistory();
  if (FORMATIF_HISTORY.redoStack.length === 0) return;

  const batch = FORMATIF_HISTORY.redoStack.pop();
  FORMATIF_HISTORY.undoStack.push(batch);
  applyFormatifHistoryBatch(batch, false);
}

// ====================================================
// ENGINE SELEKSI BLOK, HAPUS MASSAL, COPY & PASTE
// ====================================================
function isFormatifViewVisible() {
  const view = document.getElementById('view-formatif');
  return view && !view.classList.contains('hidden');
}

function getFormatifCell(r, c) {
  return document.querySelector(`#table-formatif-body td[data-grid-row="${r}"][data-grid-col="${c}"]`);
}

function getFormatifSelectionBounds() {
  if (!FORMATIF_SEL.anchor) return null;
  const end = FORMATIF_SEL.focus || FORMATIF_SEL.anchor;
  return {
    minR: Math.min(FORMATIF_SEL.anchor.r, end.r),
    maxR: Math.max(FORMATIF_SEL.anchor.r, end.r),
    minC: Math.min(FORMATIF_SEL.anchor.c, end.c),
    maxC: Math.max(FORMATIF_SEL.anchor.c, end.c)
  };
}

function clearFormatifSelection() {
  FORMATIF_SEL.anchor = null;
  FORMATIF_SEL.focus = null;
  document.querySelectorAll('#table-formatif-body td.cell-selected').forEach(td => {
    td.classList.remove('cell-selected', 'cell-sel-top', 'cell-sel-bottom', 'cell-sel-left', 'cell-sel-right');
  });
}

function updateFormatifSelectionVisuals() {
  document.querySelectorAll('#table-formatif-body td.cell-selected').forEach(td => {
    td.classList.remove('cell-selected', 'cell-sel-top', 'cell-sel-bottom', 'cell-sel-left', 'cell-sel-right');
  });

  const bounds = getFormatifSelectionBounds();
  if (!bounds) return;

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const td = getFormatifCell(r, c);
      if (!td) continue;
      td.classList.add('cell-selected');
      if (r === bounds.minR) td.classList.add('cell-sel-top');
      if (r === bounds.maxR) td.classList.add('cell-sel-bottom');
      if (c === bounds.minC) td.classList.add('cell-sel-left');
      if (c === bounds.maxC) td.classList.add('cell-sel-right');
    }
  }
}

function selectSingleFormatifCell(r, c, focusInput = true) {
  const td = getFormatifCell(r, c);
  if (!td) return;

  FORMATIF_SEL.anchor = { r, c };
  FORMATIF_SEL.focus = { r, c };
  updateFormatifSelectionVisuals();

  if (focusInput) {
    const inp = td.querySelector('.cell-input');
    if (inp) {
      inp.focus();
    } else if (document.activeElement && document.activeElement.classList.contains('cell-input')) {
      document.activeElement.blur();
    }
  }
}

function bulkDeleteSelectedFormatifCells() {
  const bounds = getFormatifSelectionBounds();
  if (!bounds) return;

  commitActiveFormatifInputHistory();
  const historyBatch = [];

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const td = getFormatifCell(r, c);
      if (!td) continue;
      const inp = td.querySelector('.cell-input');
      if (inp && inp.value !== '') {
        historyBatch.push({ r, c, oldVal: inp.value, newVal: '' });
        inp.value = '';
        inp.dataset.snapshotVal = '';
      }
    }
  }

  if (historyBatch.length > 0) {
    pushFormatifHistory(historyBatch);
    recomputeFormatifDirtyState();
  }
}

function copySelectedFormatifCells(clipboardEvent = null) {
  const bounds = getFormatifSelectionBounds();
  if (!bounds) return;

  const lines = [];
  const copiedTds = [];

  for (let r = bounds.minR; r <= bounds.maxR; r++) {
    const rowCols = [];
    for (let c = bounds.minC; c <= bounds.maxC; c++) {
      const td = getFormatifCell(r, c);
      if (!td) {
        rowCols.push('');
        continue;
      }
      copiedTds.push(td);
      const inp = td.querySelector('.cell-input');
      rowCols.push(inp && inp.value !== '' ? inp.value : '');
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

function parseFormatifPasteValue(cellRaw) {
  const trimmed = String(cellRaw).trim();
  if (trimmed === '' || trimmed === '-') return { valid: true, value: '' };
  const normalized = trimmed.replace(',', '.');
  const num = Number(normalized);
  if (!isNaN(num)) return { valid: true, value: String(num) };
  return { valid: false, value: null };
}

function pasteTextIntoFormatifGrid(rawText) {
  const bounds = getFormatifSelectionBounds();
  if (!bounds || !rawText) return;

  commitActiveFormatifInputHistory();
  const cleanText = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '');
  const matrix = cleanText.split('\n').map(row => row.split('\t'));
  if (matrix.length === 0) return;

  const historyBatch = [];
  const isSingleSource = matrix.length === 1 && matrix[0].length === 1;
  const isMultiTarget = bounds.minR !== bounds.maxR || bounds.minC !== bounds.maxC;

  // Jika menyalin 1 nilai lalu paste ke blok banyak sel -> isi seluruh area blok
  if (isSingleSource && isMultiTarget) {
    const parsed = parseFormatifPasteValue(matrix[0][0]);
    if (!parsed.valid) return;

    for (let r = bounds.minR; r <= bounds.maxR; r++) {
      for (let c = bounds.minC; c <= bounds.maxC; c++) {
        const td = getFormatifCell(r, c);
        if (!td) continue;
        const inp = td.querySelector('.cell-input');
        if (!inp) continue;

        const oldVal = inp.value;
        if (String(oldVal) !== String(parsed.value)) {
          historyBatch.push({ r, c, oldVal, newVal: parsed.value });
          inp.value = parsed.value;
          inp.dataset.snapshotVal = parsed.value;
        }
      }
    }

    if (historyBatch.length > 0) pushFormatifHistory(historyBatch);
    recomputeFormatifDirtyState();
    return;
  }

  // Paste standar matriks dari sel pojok kiri atas seleksi
  const startR = bounds.minR;
  const startC = bounds.minC;
  let maxTargetR = startR;
  let maxTargetC = startC;

  matrix.forEach((rowVals, dr) => {
    rowVals.forEach((cellRaw, dc) => {
      const targetR = startR + dr;
      const targetC = startC + dc;
      const td = getFormatifCell(targetR, targetC);
      if (!td) return;

      maxTargetR = Math.max(maxTargetR, targetR);
      maxTargetC = Math.max(maxTargetC, targetC);

      const inp = td.querySelector('.cell-input');
      if (!inp) return;

      const parsed = parseFormatifPasteValue(cellRaw);
      if (!parsed.valid) return;

      const oldVal = inp.value;
      if (String(oldVal) !== String(parsed.value)) {
        historyBatch.push({ r: targetR, c: targetC, oldVal, newVal: parsed.value });
        inp.value = parsed.value;
        inp.dataset.snapshotVal = parsed.value;
      }
    });
  });

  if (historyBatch.length > 0) pushFormatifHistory(historyBatch);

  FORMATIF_SEL.anchor = { r: startR, c: startC };
  FORMATIF_SEL.focus = { r: maxTargetR, c: maxTargetC };
  updateFormatifSelectionVisuals();
  recomputeFormatifDirtyState();
}

function initFormatifSpreadsheetControls() {
  if (FORMATIF_SEL.initialized) return;
  FORMATIF_SEL.initialized = true;

  const tbody = document.getElementById('table-formatif-body');
  if (!tbody) return;

  // 1. Klik & Drag untuk blok banyak sel
  tbody.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const td = e.target.closest('td[data-grid-row]');
    if (!td) return;

    const r = Number(td.dataset.gridRow);
    const c = Number(td.dataset.gridCol);

    if (e.shiftKey && FORMATIF_SEL.anchor) {
      e.preventDefault();
      FORMATIF_SEL.focus = { r, c };
      updateFormatifSelectionVisuals();
      return;
    }

    FORMATIF_SEL.isDragging = true;
    FORMATIF_SEL.anchor = { r, c };
    FORMATIF_SEL.focus = { r, c };
    updateFormatifSelectionVisuals();
  });

  tbody.addEventListener('mouseover', (e) => {
    if (!FORMATIF_SEL.isDragging || !FORMATIF_SEL.anchor) return;
    const td = e.target.closest('td[data-grid-row]');
    if (!td) return;

    const r = Number(td.dataset.gridRow);
    const c = Number(td.dataset.gridCol);

    if (r !== FORMATIF_SEL.anchor.r || c !== FORMATIF_SEL.anchor.c) {
      if (document.activeElement && document.activeElement.classList.contains('cell-input')) {
        document.activeElement.blur();
      }
      window.getSelection()?.removeAllRanges();
    }

    FORMATIF_SEL.focus = { r, c };
    updateFormatifSelectionVisuals();
  });

  window.addEventListener('mouseup', () => {
    FORMATIF_SEL.isDragging = false;
  });

  document.addEventListener('mousedown', (e) => {
    if (!isFormatifViewVisible()) return;
    if (!e.target.closest('#view-formatif table')) {
      clearFormatifSelection();
    }
  });

  // 2. Rekam snapshot nilai saat masuk & keluar sel untuk Undo/Redo ketikan manual
  tbody.addEventListener('focusin', (e) => {
    const inp = e.target.closest('.cell-input');
    if (inp) {
      inp.dataset.snapshotVal = inp.value;
    }

    if (FORMATIF_SEL.isDragging) return;
    const td = e.target.closest('td[data-grid-row]');
    if (!td) return;
    const r = Number(td.dataset.gridRow);
    const c = Number(td.dataset.gridCol);
    FORMATIF_SEL.anchor = { r, c };
    FORMATIF_SEL.focus = { r, c };
    updateFormatifSelectionVisuals();
  });

  tbody.addEventListener('focusout', (e) => {
    const inp = e.target.closest('.cell-input');
    if (!inp) return;
    const td = inp.closest('td[data-grid-row]');
    if (!td) return;

    const oldVal = inp.dataset.snapshotVal ?? '';
    const newVal = inp.value;
    if (String(oldVal) !== String(newVal)) {
      pushFormatifHistory([{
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
    if (!isFormatifViewVisible()) return;

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const keyLower = e.key.toLowerCase();
      if (keyLower === 'z') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.shiftKey) redoFormatifAction();
        else undoFormatifAction();
        return;
      }
      if (keyLower === 'y') {
        e.preventDefault();
        e.stopImmediatePropagation();
        redoFormatifAction();
        return;
      }
    }

    if (!FORMATIF_SEL.anchor) return;

    const bounds = getFormatifSelectionBounds();
    const isMultiCell = bounds && (bounds.minR !== bounds.maxR || bounds.minC !== bounds.maxC);
    const activeInp = (document.activeElement && document.activeElement.classList.contains('cell-input'))
      ? document.activeElement
      : null;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (isMultiCell || !activeInp || e.key === 'Delete') {
        e.preventDefault();
        bulkDeleteSelectedFormatifCells();
        return;
      }
    }

    if (e.key === 'Escape') {
      clearFormatifSelection();
      if (activeInp) activeInp.blur();
      return;
    }

    const navKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'];
    if (!navKeys.includes(e.key)) return;

    if (activeInp && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      return;
    }

    e.preventDefault();
    e.stopImmediatePropagation();

    const cur = FORMATIF_SEL.focus || FORMATIF_SEL.anchor;
    let nextR = cur.r;
    let nextC = cur.c;

    if (e.key === 'ArrowUp') nextR--;
    else if (e.key === 'ArrowDown' || e.key === 'Enter') nextR++;
    else if (e.key === 'ArrowLeft') nextC--;
    else if (e.key === 'ArrowRight') nextC++;

    const targetTd = getFormatifCell(nextR, nextC);
    if (!targetTd) return;

    if (e.shiftKey && e.key !== 'Enter') {
      if (activeInp) activeInp.blur();
      FORMATIF_SEL.focus = { r: nextR, c: nextC };
      updateFormatifSelectionVisuals();
    } else {
      selectSingleFormatifCell(nextR, nextC, true);
    }

    targetTd.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, true);

  // 4. Event Copy (Ctrl+C)
  document.addEventListener('copy', (e) => {
    if (!isFormatifViewVisible() || !FORMATIF_SEL.anchor) return;
    const activeInp = document.activeElement;
    if (activeInp && activeInp.classList.contains('cell-input')) {
      if (activeInp.selectionStart !== null && activeInp.selectionStart !== activeInp.selectionEnd) {
        return;
      }
    }
    copySelectedFormatifCells(e);
  });

  // 5. Event Paste (Ctrl+V dari Excel / Sheets / sesama tabel)
  document.addEventListener('paste', (e) => {
    if (!isFormatifViewVisible() || !FORMATIF_SEL.anchor) return;
    const text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    if (!text) return;

    e.preventDefault();
    pasteTextIntoFormatifGrid(text);
  });
}

// ====================================================
// RENDER TABEL & SIMPAN FORMATIF
// ====================================================
function renderFormatifTable(siswaData, formatifData) {
  const tbody = document.getElementById('table-formatif-body');
  if (!tbody) return;

  initFormatifSpreadsheetControls();
  clearFormatifSelection();
  clearFormatifHistory();
  tbody.innerHTML = '';

  let rowCount = 0;
  siswaData.forEach((siswa, rowIndex) => {
    const nisn = siswa[0] || '';
    const nama = siswa[1] || '';
    if (!nisn && !nama) return;

    const visualRow = rowCount;
    rowCount++;

    const tr = document.createElement('tr');
    tr.dataset.rowIndex = String(rowIndex);
    tr.className = 'hover:bg-slate-50 border-b border-gray-200 h-9';

    let rowHTML = `
      <td class="p-2 border-r text-center sticky-col left-0 font-semibold text-gray-600 w-10">${rowCount}</td>
      <td class="p-2 border-r text-center sticky-col left-10 font-mono text-gray-700 w-28 text-xs">${nisn}</td>
      <td class="p-2 border-r sticky-col left-[152px] font-medium text-gray-800 truncate w-56 text-xs" title="${nama}">${nama}</td>
    `;

    for (let colIndex = 0; colIndex < 20; colIndex++) {
      const rawVal = (formatifData[rowIndex] && formatifData[rowIndex][colIndex] !== undefined && formatifData[rowIndex][colIndex] !== null)
        ? formatifData[rowIndex][colIndex]
        : '';

      rowHTML += `
        <td data-grid-row="${visualRow}" data-grid-col="${colIndex}" class="p-0 border-r w-20 h-9">
          <input type="number" min="0" max="100" step="any"
            data-initial-val="${rawVal}" data-snapshot-val="${rawVal}"
            class="cell-input text-center w-full h-full border-none outline-none bg-transparent font-semibold text-gray-800"
            value="${rawVal}" placeholder="-">
        </td>
      `;
    }

    tr.innerHTML = rowHTML;

    tr.querySelectorAll('.cell-input').forEach(inp => {
      inp.addEventListener('input', () => {
        recomputeFormatifDirtyState();
      });
    });

    tbody.appendChild(tr);
  });

  recomputeFormatifDirtyState();
}

async function simpanFormatif() {
  commitActiveFormatifInputHistory();
  const selectKelas = document.getElementById('select-kelas').value;
  const selectMapel = document.getElementById('select-mapel').value;
  if (!selectKelas || !selectMapel) return alert('Pilih Mapel & Kelas terlebih dahulu!');

  const matrix20Cols = Array.from({ length: 40 }, () => new Array(20).fill(''));
  const rows = document.querySelectorAll('#table-formatif-body tr');

  rows.forEach((row, domIdx) => {
    const targetIdx = row.dataset.rowIndex !== undefined ? Number(row.dataset.rowIndex) : domIdx;
    if (targetIdx >= 40) return;

    const rowValues = [];
    const inputs = row.querySelectorAll('.cell-input');
    inputs.forEach(input => {
      const trimmed = input.value.trim();
      rowValues.push(trimmed !== '' && !isNaN(trimmed) ? Number(trimmed) : '');
    });
    while (rowValues.length < 20) rowValues.push('');
    matrix20Cols[targetIdx] = rowValues.slice(0, 20);
  });

  const mapelInfo = CONFIG.MAPEL_DB[selectMapel];
  const res = await callGASAPI('saveNilaiFormatif', {
    spreadsheetId: mapelInfo.id,
    sheetName: selectKelas,
    data: matrix20Cols
  });

  if (res) {
    alert(res.message);
    const freshData = await fetchKelasDataCached(true);
    if (freshData && freshData.siswa && freshData.formatif) {
      renderFormatifTable(freshData.siswa, freshData.formatif);
    }
  }
}
