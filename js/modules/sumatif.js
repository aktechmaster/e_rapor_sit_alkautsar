// ====================================================
// MODUL 2: NILAI SUMATIF (FULL SPREADSHEET VIEW)
// ====================================================
const SUMATIF_TP_KEYS = ['TP1', 'TP2', 'TP3', 'TP4', 'TP5', 'TP6'];
const DIRTY_SUMATIF_BLOCKS = new Set();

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

function scrollSumatifTo(elementId) {
  const container = document.getElementById('sumatif-table-scroll');
  const target = document.getElementById(elementId);
  if (!container || !target) return;

  // 350px = total lebar 3 kolom sticky kiri (40 + 100 + 210)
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

  // Update preview live untuk kolom Akhir LM saat guru mengubah nilai TH/PH
  if (updatePreviewFromInputs) {
    const akhirLmCell = tr.querySelector('.rekap-akhir-lm');
    if (akhirLmCell) {
      if (nsList.length > 0) {
        const avgNS = nsList.reduce((a, b) => a + b, 0) / nsList.length;
        const scaleMode = akhirLmCell.dataset.scale || 'raw';
        const val = scaleMode === 'weighted40' ? (avgNS * 0.4) : avgNS;
        akhirLmCell.innerText = formatSumatifNum(val);
        akhirLmCell.title = 'Preview live — klik Simpan untuk sinkronisasi penuh dengan rumus Spreadsheet';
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

  // Grup Rekap Akhir, STS, SAS, Nilai Rapor & Ranking (persis seperti Spreadsheet)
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

    rowCount++;
    const tr = document.createElement('tr');
    tr.dataset.rowIndex = String(rowIndex);
    tr.className = 'hover:bg-slate-50 border-b border-gray-200 h-9';

    let rowHTML = `
      <td class="sumatif-sticky-no p-1.5 border-r border-slate-200 text-center font-semibold text-gray-600">${rowCount}</td>
      <td class="sumatif-sticky-nisn p-1.5 border-r border-slate-200 text-center font-mono text-gray-700 text-[11px]">${nisn}</td>
      <td class="sumatif-sticky-nama p-1.5 border-r border-slate-300 font-medium text-gray-800 truncate text-xs" title="${nama}">${nama}</td>
    `;

    // Render seluruh TP1 s.d. TP6 menyamping
    const initialNsValues = [];
    SUMATIF_TP_KEYS.forEach(tpKey => {
      const tpValues = (CURRENT_KELAS_DATA.sumatif && CURRENT_KELAS_DATA.sumatif[tpKey] && CURRENT_KELAS_DATA.sumatif[tpKey][rowIndex])
        ? CURRENT_KELAS_DATA.sumatif[tpKey][rowIndex]
        : ['', '', '', ''];

      for (let c = 0; c < 4; c++) {
        const val = (tpValues[c] !== undefined && tpValues[c] !== null) ? tpValues[c] : '';
        const bgCol = (c === 3) ? 'bg-emerald-50/40' : '';
        rowHTML += `
          <td class="p-0 border-r border-slate-200 h-9 ${bgCol}">
            <input type="number" min="0" max="100" step="any"
              data-block="${tpKey}" data-col="${c}"
              class="sumatif-input text-center w-full h-full border-none outline-none bg-transparent font-semibold text-gray-800"
              value="${val}" placeholder="-">
          </td>
        `;
      }

      // Hitung NS awal untuk deteksi skala Akhir LM
      const ths = [0, 1, 2].map(i => tpValues[i]).filter(v => v !== '' && v !== null && v !== undefined && !isNaN(Number(v))).map(Number);
      const ph = (tpValues[3] !== '' && tpValues[3] !== null && tpValues[3] !== undefined && !isNaN(Number(tpValues[3]))) ? Number(tpValues[3]) : null;
      if (ths.length > 0 && ph !== null) {
        const avg = ths.reduce((a, b) => a + b, 0) / ths.length;
        initialNsValues.push((avg * 0.4) + (ph * 0.6));
      }

      rowHTML += `<td class="p-1.5 border-r-2 border-slate-300 h-9 ns-cell" data-ns="${tpKey}">-</td>`;
    });

    // Data Rekap Akhir & SAS dari Spreadsheet
    const rekap = (rekapList && rekapList[rowIndex]) ? rekapList[rowIndex] : ['', '', '', '', '', '', ''];
    const valNonTes = (CURRENT_KELAS_DATA.sasNonTes && CURRENT_KELAS_DATA.sasNonTes[rowIndex] && CURRENT_KELAS_DATA.sasNonTes[rowIndex][0] !== undefined)
      ? CURRENT_KELAS_DATA.sasNonTes[rowIndex][0]
      : (rekap[3] ?? '');

    // Deteksi apakah rekap[0] di sheet menyimpan rata-rata murni atau sudah dikali 0.4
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
      <td class="rekap-akhir-lm p-1.5 border-r border-slate-200 text-center bg-slate-100 font-semibold text-slate-700" data-scale="${akhirLmScale}">${formatSumatifNum(rekap[0])}</td>
      <td class="p-1.5 border-r-2 border-slate-300 text-center bg-cyan-50/60 font-semibold text-cyan-900">${formatSumatifNum(rekap[1])}</td>
      <td class="p-1.5 border-r border-slate-200 text-center bg-sky-50/70 text-sky-900">${formatSumatifNum(rekap[2])}</td>
      <td class="p-0 border-r border-slate-200 h-9 bg-amber-50">
        <input type="number" min="0" max="100" step="any"
          data-block="SAS" data-col="0"
          class="sumatif-input text-center w-full h-full border-none outline-none bg-amber-50 focus:bg-amber-100 font-semibold text-amber-950"
          value="${valNonTes}" placeholder="-">
      </td>
      <td class="p-1.5 border-r-2 border-slate-300 text-center bg-sky-100/70 font-semibold text-sky-950">${formatSumatifNum(rekap[4])}</td>
      <td class="p-1.5 border-r border-slate-200 text-center bg-emerald-50 font-bold text-emerald-800">${formatSumatifNum(rekap[5])}</td>
      <td class="p-1.5 border-r-2 border-slate-300 text-center bg-emerald-200/80 font-extrabold text-indigo-800">${formatSumatifNum(rekap[6])}</td>
      <td class="p-1.5 text-center bg-amber-50 font-extrabold text-amber-800">${backendRank}</td>
    `;

    tr.innerHTML = rowHTML;

    // Pasang listener real-time & dirty tracking per blok TP/SAS
    tr.querySelectorAll('.sumatif-input').forEach(inp => {
      inp.addEventListener('input', () => {
        const block = inp.dataset.block;
        inp.classList.add('is-dirty');
        if (block) {
          DIRTY_SUMATIF_BLOCKS.add(block);
          updateSaveSumatifButtonUI();
        }
        if (block !== 'SAS') {
          recalculateRowSummary(tr, true);
        }
      });
    });

    // Hitung tampilan NS awal
    recalculateRowSummary(tr, false);
    tbody.appendChild(tr);
  });
}

async function simpanSumatif() {
  const selectKelas = document.getElementById('select-kelas').value;
  const selectMapel = document.getElementById('select-mapel').value;
  if (!selectKelas || !selectMapel) return alert('Pilih Mapel & Kelas terlebih dahulu!');

  const mapelInfo = CONFIG.MAPEL_DB[selectMapel];
  const rows = document.querySelectorAll('#table-sumatif-body tr');
  if (rows.length === 0) return alert('Data siswa masih kosong.');

  // Jika belum ada sel yang diedit, konfirmasi apakah tetap mau simpan semua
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
    updateSaveSumatifButtonUI();
    await fetchKelasDataCached(true);
    renderSumatifTable();
    alert(`Berhasil menyimpan: ${savedBlocks.join(', ')}.\nNilai Akhir LM, Rapor Asli, Rapor Akhir, dan Ranking sudah diperbarui dari Spreadsheet.`);
  } else {
    alert('Gagal menyimpan data ke server. Silakan cek koneksi Anda.');
  }
}
