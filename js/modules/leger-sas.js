// ====================================================
// MODUL 6: LEGER SAS & CETAK LEGER LANDSCAPE F4/A4
// (VERSI SEAMLESS INLINE EDIT & GRID SELECTION/PASTE)
// ====================================================
let LEGER_SAS_ORIGINAL_SNAPSHOT = {};
let LEGER_SAS_DIRTY_ROWS = new Set();

const MASTER_MAPEL_SAS = [
  { key: "PAI",    short: "PAI",    nama: "Pendidikan Agama Islam",          tingkat: [7, 8, 9], inRapor: true },
  { key: "PKN",    short: "PKN",    nama: "Pendidikan Pancasila",            tingkat: [7, 8, 9], inRapor: true },
  { key: "IND",    short: "IND",    nama: "Bahasa Indonesia",                tingkat: [7, 8, 9], inRapor: true },
  { key: "MTK",    short: "MTK",    nama: "Matematika",                      tingkat: [7, 8, 9], inRapor: true },
  { key: "IPA",    short: "IPA",    nama: "Ilmu Pengetahuan Alam",           tingkat: [7, 8, 9], inRapor: true },
  { key: "IPS",    short: "IPS",    nama: "Ilmu Pengetahuan Sosial",         tingkat: [7, 8, 9], inRapor: true },
  { key: "ING",    short: "ING",    nama: "Bahasa Inggris",                  tingkat: [7, 8, 9], inRapor: true },
  { key: "PJOK",   short: "PJOK",   nama: "Pendidikan Jasmani dan Kesehatan",tingkat: [7, 8, 9], inRapor: true },
  { key: "TIK",    short: "TIK",    nama: "Informatika",                     tingkat: [7, 8, 9], inRapor: true },
  { key: "SBK",    short: "SBK",    nama: "Seni Budaya dan Prakarya",        tingkat: [7, 8, 9], inRapor: true },
  { key: "ARAB",   short: "ARAB",   nama: "Bahasa Arab",                     tingkat: [7, 8, 9], inRapor: true },
  { key: "T2Q",    short: "T2Q",    nama: "Tahsin dan Tahfidz Al-Qur'an",    tingkat: [7, 8, 9], inRapor: true },
  { key: "BPI",    short: "BPI",    nama: "Bina Pribadi Islam",              tingkat: [7, 8, 9], inRapor: false },
  { key: "TARJIM", short: "TARJIM", nama: "Tarjim",                          tingkat: [7],       inRapor: true },
  { key: "CODING", short: "CODING", nama: "Coding",                          tingkat: [7, 8],    inRapor: true }
];

const SAS_EDITABLE_COLS = [
  { key: "s",   prop: "sakit",       type: "num" },
  { key: "i",   prop: "izin",        type: "num" },
  { key: "a",   prop: "alpa",        type: "num" },
  { key: "ibd", prop: "ibadah",      type: "pred" },
  { key: "sos", prop: "sosial",      type: "pred" },
  { key: "mdr", prop: "kemandirian", type: "pred" },
  { key: "akh", prop: "akhlak",      type: "pred" },
  { key: "kpb", prop: "kepribadian", type: "pred" }
];

function getTingkatNumberSAS(kelasStr) {
  const match = String(kelasStr || "").match(/\d+/);
  return match ? Number(match[0]) : 9;
}

function getSASMapelByKelas(kelasStr, mode = "leger") {
  const tingkat = getTingkatNumberSAS(kelasStr);
  return MASTER_MAPEL_SAS.filter(m => {
    const matchTingkat = m.tingkat.includes(tingkat);
    if (!matchTingkat) return false;
    return mode === "rapor" ? m.inRapor : true;
  });
}

function updateSaveBadgeSAS() {
  const lbl = document.getElementById("lbl-btn-save-sas");
  const btn = document.getElementById("btn-save-leger-sas");
  if (!lbl || !btn) return;

  const count = LEGER_SAS_DIRTY_ROWS.size;
  if (count > 0) {
    lbl.innerText = `Simpan Perubahan (${count} Siswa)`;
    btn.classList.remove("bg-indigo-600", "hover:bg-indigo-700");
    btn.classList.add("bg-amber-600", "hover:bg-amber-700", "ring-2", "ring-amber-300");
  } else {
    lbl.innerText = "Simpan Perubahan Leger";
    btn.classList.remove("bg-amber-600", "hover:bg-amber-700", "ring-2", "ring-amber-300");
    btn.classList.add("bg-indigo-600", "hover:bg-indigo-700");
  }
}

async function loadLegerSAS(forceRefresh = false) {
  const kelasWalas = STATE.currentUser ? STATE.currentUser.walas_kelas : null;
  if (!kelasWalas) {
    alert("Akun Anda tidak terdaftar sebagai Wali Kelas!");
    return;
  }

  const semActive = STATE.currentSasSemester || 1;
  const spreadsheetId = CONFIG.RAPOR_SAS_DB?.[semActive]?.[kelasWalas];

  if (!spreadsheetId) {
    alert(`ID Spreadsheet SAS untuk Kelas ${kelasWalas} pada SAS ${semActive} belum diisi di config.js!`);
    return;
  }

  const cacheKey = `${semActive}_${kelasWalas}`;
  const tbody = document.getElementById("table-leger-sas-body");
  if (tbody) {
    tbody.innerHTML = `
      <tr>
        <td colspan="35" class="p-8 text-center text-gray-500 font-medium italic">
          <i class="fa-solid fa-spinner fa-spin text-emerald-600 text-xl mb-2 block"></i>
          Sedang mengambil data Leger SAS ${semActive} Kelas ${kelasWalas}...
        </td>
      </tr>
    `;
  }

  if (!forceRefresh && LEGER_SAS_CACHE[cacheKey] && LEGER_SAS_CACHE[cacheKey].status === "success") {
    CURRENT_LEGER_SAS_DATA = LEGER_SAS_CACHE[cacheKey];
    renderLegerSASTable();
    return;
  }

  const res = await callGASAPI("getLegerSAS", {
    spreadsheetId: spreadsheetId,
    kelas: kelasWalas
  });

  if (res && res.status === "success") {
    LEGER_SAS_CACHE[cacheKey] = res;
    CURRENT_LEGER_SAS_DATA = res;
    renderLegerSASTable();
  } else {
    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="35" class="p-6 text-center text-rose-600 font-semibold bg-rose-50 border border-rose-200 rounded-lg">
            <i class="fa-solid fa-triangle-exclamation text-lg mb-1 block"></i>
            Gagal memuat data: ${res?.message || "Terjadi kesalahan koneksi ke server."}
          </td>
        </tr>
      `;
    }
  }
}

function renderLegerSASTable() {
  if (!CURRENT_LEGER_SAS_DATA || CURRENT_LEGER_SAS_DATA.status !== "success") return;
  const { meta, data } = CURRENT_LEGER_SAS_DATA;

  LEGER_SAS_ORIGINAL_SNAPSHOT = {};
  LEGER_SAS_DIRTY_ROWS.clear();
  updateSaveBadgeSAS();

  const semActive = STATE.currentSasSemester || 1;
  const kelasWalas = STATE.currentUser?.walas_kelas || meta?.kelas || "";
  const namaWalasResmi = (STATE.currentUser && STATE.currentUser.nama_lengkap)
    ? STATE.currentUser.nama_lengkap
    : (meta?.walas || "-");

  const elTitle = document.getElementById("leger-sas-title");
  if (elTitle) {
    elTitle.innerText = `Leger Rekap Nilai SAS ${semActive} (${semActive === 2 ? "Genap" : "Ganjil"})`;
  }

  const elMeta = document.getElementById("leger-sas-meta-info");
  if (elMeta) {
    elMeta.innerText = `Kelas: ${meta?.kelas || kelasWalas} | Wali Kelas: ${namaWalasResmi} | Tahun Pelajaran: ${meta?.tahunPelajaran || "-"}`;
  }

  const activeMapels = getSASMapelByKelas(kelasWalas, "leger");
  const theadRow = document.getElementById("table-leger-sas-header");
  const tbody = document.getElementById("table-leger-sas-body");
  if (!theadRow || !tbody) return;

  // Header
  let headerHtml = `
    <th class="p-2 border-r w-10 text-center bg-slate-100 sticky left-0 z-20">NO</th>
    <th class="p-2 border-r w-24 text-center bg-slate-100 sticky left-10 z-20">NISN</th>
    <th class="p-2 border-r w-48 bg-slate-100 sticky left-[136px] z-20">NAMA SISWA</th>
  `;
  activeMapels.forEach(mp => {
    const badgeBg = mp.inRapor ? "bg-blue-50 text-blue-900" : "bg-purple-50 text-purple-900";
    headerHtml += `<th class="p-2 border-r w-12 text-center ${badgeBg}" title="${mp.nama}">${mp.short}</th>`;
  });

  headerHtml += `
    <th class="p-2 border-r w-12 text-center bg-emerald-100 font-bold">JML</th>
    <th class="p-2 border-r w-12 text-center bg-emerald-100 font-bold">RATA</th>
    <th class="p-2 border-r w-12 text-center bg-amber-200 font-bold">RNK</th>
    <th class="p-2 border-r w-11 text-center bg-rose-100 text-rose-900" title="Sakit">S</th>
    <th class="p-2 border-r w-11 text-center bg-rose-100 text-rose-900" title="Izin">I</th>
    <th class="p-2 border-r w-11 text-center bg-rose-100 text-rose-900" title="Tanpa Keterangan">A</th>
    <th class="p-2 border-r w-12 text-center bg-amber-100 text-amber-900" title="Ibadah">IBD</th>
    <th class="p-2 border-r w-12 text-center bg-amber-100 text-amber-900" title="Sosial">SOS</th>
    <th class="p-2 border-r w-12 text-center bg-amber-100 text-amber-900" title="Kemandirian">MDR</th>
    <th class="p-2 border-r w-12 text-center bg-amber-100 text-amber-900" title="Akhlak">AKH</th>
    <th class="p-2 border-r w-12 text-center bg-amber-100 text-amber-900" title="Kepribadian">KPB</th>
  `;
  theadRow.innerHTML = headerHtml;

  // Body Tabel
  tbody.innerHTML = "";
  if (!data || !Array.isArray(data) || data.length === 0) {
    tbody.innerHTML = `<tr><td colspan="35" class="p-4 text-center text-gray-400">Tidak ada data siswa ditemukan.</td></tr>`;
    return;
  }

  const numInputClass  = "w-full h-8 px-1 bg-transparent text-center font-medium text-rose-900 focus:outline-none focus:bg-white focus:ring-inset focus:ring-2 focus:ring-indigo-500 text-xs transition-colors";
  const predInputClass = "w-full h-8 px-1 bg-transparent text-center font-bold uppercase text-amber-900 focus:outline-none focus:bg-white focus:ring-inset focus:ring-2 focus:ring-indigo-500 text-xs transition-colors";

  data.forEach((student, idx) => {
    const sVal   = student.sakit !== undefined && student.sakit !== null && student.sakit !== "" ? String(student.sakit) : "0";
    const iVal   = student.izin  !== undefined && student.izin  !== null && student.izin  !== "" ? String(student.izin)  : "0";
    const aVal   = student.alpa  !== undefined && student.alpa  !== null && student.alpa  !== "" ? String(student.alpa)  : "0";
    const ibdVal = String(student.ibadah || "").trim().toUpperCase();
    const sosVal = String(student.sosial || "").trim().toUpperCase();
    const mdrVal = String(student.kemandirian || "").trim().toUpperCase();
    const akhVal = String(student.akhlak || "").trim().toUpperCase();
    const kpbVal = String(student.kepribadian || "").trim().toUpperCase();

    LEGER_SAS_ORIGINAL_SNAPSHOT[idx] = {
      s: sVal, i: iVal, a: aVal,
      ibd: ibdVal, sos: sosVal, mdr: mdrVal, akh: akhVal, kpb: kpbVal
    };

    const tr = document.createElement("tr");
    tr.className = "hover:bg-slate-50 border-b border-gray-200 h-8 text-xs";

    let rowHtml = `
      <td class="p-1.5 border-r text-center sticky left-0 font-semibold text-gray-600 bg-white">${idx + 1}</td>
      <td class="p-1.5 border-r text-center sticky left-10 text-gray-700 bg-white">${student.nisn || "-"}</td>
      <td class="p-1.5 border-r sticky left-[136px] font-medium text-gray-800 truncate bg-white" title="${student.nama}">${student.nama}</td>
    `;

    let sumNilai = 0;
    let countNilai = 0;

    activeMapels.forEach(mp => {
      const rawScore = student.scores ? student.scores[mp.key] : null;
      const val = (rawScore !== null && rawScore !== undefined && !isNaN(Number(rawScore))) ? Math.round(Number(rawScore)) : null;

      if (val !== null) {
        sumNilai += val;
        countNilai++;
      }
      const cellBg = mp.inRapor ? "" : "bg-purple-50/40 text-purple-900 font-medium";
      rowHtml += `<td class="p-1.5 border-r text-center ${cellBg}">${val !== null ? val : "-"}</td>`;
    });

    const totalDisplay = countNilai > 0 ? sumNilai.toLocaleString("id-ID") : (student.jumlahSheet ?? "-");
    const avgDisplay = countNilai > 0 ? (sumNilai / countNilai).toFixed(2).replace(".", ",") : (student.rataSheet !== null ? Number(student.rataSheet).toFixed(2).replace(".", ",") : "-");

    rowHtml += `
      <td class="p-1.5 border-r text-center font-bold bg-emerald-50 text-emerald-900">${totalDisplay}</td>
      <td class="p-1.5 border-r text-center font-bold bg-emerald-50 text-emerald-900">${avgDisplay}</td>
      <td class="p-1.5 border-r text-center font-extrabold bg-amber-100 text-amber-900">${student.rank ?? "-"}</td>
      <td class="p-0 border-r bg-rose-50/40 text-center align-middle">
        <input type="text" inputmode="numeric" maxlength="3" id="sas-s-${idx}" value="${sVal}"
          data-grid-cell="1" data-vrow="${idx}" data-gcol="0" data-didx="${idx}" data-key="s" data-prop="sakit" data-ctype="num"
          class="${numInputClass}">
      </td>
      <td class="p-0 border-r bg-rose-50/40 text-center align-middle">
        <input type="text" inputmode="numeric" maxlength="3" id="sas-i-${idx}" value="${iVal}"
          data-grid-cell="1" data-vrow="${idx}" data-gcol="1" data-didx="${idx}" data-key="i" data-prop="izin" data-ctype="num"
          class="${numInputClass}">
      </td>
      <td class="p-0 border-r bg-rose-50/40 text-center align-middle">
        <input type="text" inputmode="numeric" maxlength="3" id="sas-a-${idx}" value="${aVal}"
          data-grid-cell="1" data-vrow="${idx}" data-gcol="2" data-didx="${idx}" data-key="a" data-prop="alpa" data-ctype="num"
          class="${numInputClass}">
      </td>
      <td class="p-0 border-r bg-amber-50/40 text-center align-middle">
        <input type="text" maxlength="2" id="sas-ibd-${idx}" value="${ibdVal}"
          data-grid-cell="1" data-vrow="${idx}" data-gcol="3" data-didx="${idx}" data-key="ibd" data-prop="ibadah" data-ctype="pred"
          class="${predInputClass}">
      </td>
      <td class="p-0 border-r bg-amber-50/40 text-center align-middle">
        <input type="text" maxlength="2" id="sas-sos-${idx}" value="${sosVal}"
          data-grid-cell="1" data-vrow="${idx}" data-gcol="4" data-didx="${idx}" data-key="sos" data-prop="sosial" data-ctype="pred"
          class="${predInputClass}">
      </td>
      <td class="p-0 border-r bg-amber-50/40 text-center align-middle">
        <input type="text" maxlength="2" id="sas-mdr-${idx}" value="${mdrVal}"
          data-grid-cell="1" data-vrow="${idx}" data-gcol="5" data-didx="${idx}" data-key="mdr" data-prop="kemandirian" data-ctype="pred"
          class="${predInputClass}">
      </td>
      <td class="p-0 border-r bg-amber-50/40 text-center align-middle">
        <input type="text" maxlength="2" id="sas-akh-${idx}" value="${akhVal}"
          data-grid-cell="1" data-vrow="${idx}" data-gcol="6" data-didx="${idx}" data-key="akh" data-prop="akhlak" data-ctype="pred"
          class="${predInputClass}">
      </td>
      <td class="p-0 border-r bg-amber-50/40 text-center align-middle">
        <input type="text" maxlength="2" id="sas-kpb-${idx}" value="${kpbVal}"
          data-grid-cell="1" data-vrow="${idx}" data-gcol="7" data-didx="${idx}" data-key="kpb" data-prop="kepribadian" data-ctype="pred"
          class="${predInputClass}">
      </td>
    `;

    tr.innerHTML = rowHtml;
    tbody.appendChild(tr);
  });

  // Aktifkan Mesin Grid Spreadsheet (Blok multi-sel, Delete massal, Paste Excel, Navigasi Panah)
  attachSpreadsheetGrid({
    tbody: tbody,
    totalRows: data.length,
    totalCols: SAS_EDITABLE_COLS.length,
    onCellChange: (input, newVal) => {
      const idx = Number(input.dataset.didx);
      const key = input.dataset.key;
      const prop = input.dataset.prop;
      const ctype = input.dataset.ctype;

      if (ctype === "num") {
        CURRENT_LEGER_SAS_DATA.data[idx][prop] = newVal !== "" ? Number(newVal) : 0;
      } else {
        const cleanUpper = String(newVal || "").trim().toUpperCase();
        input.value = cleanUpper;
        CURRENT_LEGER_SAS_DATA.data[idx][prop] = cleanUpper;
      }

      const origVal = LEGER_SAS_ORIGINAL_SNAPSHOT[idx]?.[key] ?? "";
      if (input.value !== origVal) {
        input.classList.add("bg-yellow-100");
      } else {
        input.classList.remove("bg-yellow-100");
      }

      const rowInputs = tbody.querySelectorAll(`input[data-didx="${idx}"]`);
      let rowModified = false;
      rowInputs.forEach(inp => {
        const k = inp.dataset.key;
        const defFallback = inp.dataset.ctype === "num" ? "0" : "";
        if (inp.value !== (LEGER_SAS_ORIGINAL_SNAPSHOT[idx]?.[k] ?? defFallback)) {
          rowModified = true;
        }
      });

      if (rowModified) {
        LEGER_SAS_DIRTY_ROWS.add(idx);
      } else {
        LEGER_SAS_DIRTY_ROWS.delete(idx);
      }
      updateSaveBadgeSAS();
    }
  });
}

// ==========================================
// FUNGSI SIMPAN MASSAL (BATCH SAVE)
// ==========================================
async function saveAllLegerSAS() {
  if (!CURRENT_LEGER_SAS_DATA || !CURRENT_LEGER_SAS_DATA.data) return;

  const btn = document.getElementById("btn-save-leger-sas");
  const lbl = document.getElementById("lbl-btn-save-sas");
  const oldText = lbl ? lbl.innerText : "Simpan Perubahan Leger";
  if (btn) btn.disabled = true;
  if (lbl) lbl.innerText = "Menyimpan...";

  const kelasWalas = STATE.currentUser.walas_kelas;
  const semActive = STATE.currentSasSemester || 1;
  const spreadsheetId = CONFIG.RAPOR_SAS_DB[semActive][kelasWalas];

  const payload = CURRENT_LEGER_SAS_DATA.data.map((student, idx) => {
    const sEl   = document.getElementById(`sas-s-${idx}`);
    const iEl   = document.getElementById(`sas-i-${idx}`);
    const aEl   = document.getElementById(`sas-a-${idx}`);
    const ibdEl = document.getElementById(`sas-ibd-${idx}`);
    const sosEl = document.getElementById(`sas-sos-${idx}`);
    const mdrEl = document.getElementById(`sas-mdr-${idx}`);
    const akhEl = document.getElementById(`sas-akh-${idx}`);
    const kpbEl = document.getElementById(`sas-kpb-${idx}`);

    const sVal   = sEl && sEl.value !== "" ? Number(sEl.value) : 0;
    const iVal   = iEl && iEl.value !== "" ? Number(iEl.value) : 0;
    const aVal   = aEl && aEl.value !== "" ? Number(aEl.value) : 0;
    const ibdVal = ibdEl ? ibdEl.value.trim().toUpperCase() : "";
    const sosVal = sosEl ? sosEl.value.trim().toUpperCase() : "";
    const mdrVal = mdrEl ? mdrEl.value.trim().toUpperCase() : "";
    const akhVal = akhEl ? akhEl.value.trim().toUpperCase() : "";
    const kpbVal = kpbEl ? kpbEl.value.trim().toUpperCase() : "";

    student.sakit       = sVal;
    student.izin        = iVal;
    student.alpa        = aVal;
    student.ibadah      = ibdVal;
    student.sosial      = sosVal;
    student.kemandirian = mdrVal;
    student.akhlak      = akhVal;
    student.kepribadian = kpbVal;

    return {
      id: student.nisn || "",
      nama: student.nama,
      s: sVal,
      i: iVal,
      a: aVal,
      ibadah: ibdVal,
      sosial: sosVal,
      kemandirian: mdrVal,
      akhlak: akhVal,
      kepribadian: kpbVal
    };
  });

  const res = await callGASAPI("updateLegerSAS", {
    spreadsheetId: spreadsheetId,
    sheetName: "LEGER",
    data: payload
  });

  if (btn) btn.disabled = false;

  if (res && res.status === "success") {
    const cacheKey = `${semActive}_${kelasWalas}`;
    LEGER_SAS_CACHE[cacheKey] = CURRENT_LEGER_SAS_DATA;
    sessionStorage.setItem(`ERAPOR_LEGER_SAS_${cacheKey}`, JSON.stringify(CURRENT_LEGER_SAS_DATA));
    renderLegerSASTable();
    alert("Berhasil menyimpan data kehadiran, sikap & akhlak SAS.");
  } else {
    if (lbl) lbl.innerText = oldText;
    alert("Gagal menyimpan: " + (res?.message || "Kesalahan jaringan."));
  }
}

// ====================================================
// CETAK LEGER SAS LANDSCAPE F4 / A4
// (KOP LOGO YAYASAN, LOGO SMPIT, WATERMARK & LEBAR PROPORSIONAL)
// ====================================================
function cetakLegerSAS() {
  if (!CURRENT_LEGER_SAS_DATA || CURRENT_LEGER_SAS_DATA.status !== "success") {
    alert("Data Leger SAS belum dimuat. Silakan tunggu hingga tabel tampil terlebih dahulu.");
    return;
  }

  const { meta, data } = CURRENT_LEGER_SAS_DATA;
  const semActive = STATE.currentSasSemester || 1;
  const kelasWalas = STATE.currentUser?.walas_kelas || meta?.kelas || "";
  const activeMapels = getSASMapelByKelas(kelasWalas, "leger");

  const namaWalas = (STATE.currentUser && STATE.currentUser.nama_lengkap)
    ? STATE.currentUser.nama_lengkap
    : (meta?.walas || "-");
  const rawNipyWalas = (STATE.currentUser && STATE.currentUser.nip_nik)
    ? STATE.currentUser.nip_nik
    : (meta?.nipyWalas || "");
  const cleanNipyWalas = rawNipyWalas ? `NIPY. ${String(rawNipyWalas).replace(/^NIPY\.?\s*/i, "")}` : "";

  const kepsekNama = meta?.kepsek || "Warto, S.Pd.I., M.Pd., Gr.";
  const cleanNipyKepsek = meta?.nipyKepsek
    ? `NIPY. ${String(meta.nipyKepsek).replace(/^NIPY\.?\s*/i, "")}`
    : "NIPY. 141981071801014";

  const logoYayasanUrl   = new URL("pictures/logoyayasan.png", window.location.href).href;
  const logoSmpitUrl     = new URL("pictures/logosmpit.png", window.location.href).href;
  const logoWatermarkUrl = new URL("pictures/LOGO SMPIT AL-KAUTSAR.png", window.location.href).href;

  let thMapel = "";
  activeMapels.forEach(mp => {
    thMapel += `<th style="width: 31px;">${mp.short}</th>`;
  });

  let rowsHtml = "";
  data.forEach((student, idx) => {
    let tdScores = "";
    let sum = 0;
    let cnt = 0;
    activeMapels.forEach(mp => {
      const rawScore = student.scores ? student.scores[mp.key] : null;
      const val = (rawScore !== null && rawScore !== undefined && !isNaN(Number(rawScore)))
        ? Math.round(Number(rawScore))
        : null;
      if (val !== null) {
        sum += val;
        cnt++;
      }
      tdScores += `<td class="tc">${val !== null ? val : "-"}</td>`;
    });

    const totalStr = cnt > 0 ? sum.toLocaleString("id-ID") : "-";
    const avgStr = cnt > 0 ? (sum / cnt).toFixed(2).replace(".", ",") : "-";

    rowsHtml += `
      <tr>
        <td class="tc">${idx + 1}</td>
        <td class="tc">${student.nisn || "-"}</td>
        <td class="tl col-nama">${student.nama}</td>
        ${tdScores}
        <td class="tc bold">${totalStr}</td>
        <td class="tc bold">${avgStr}</td>
        <td class="tc bold">${student.rank ?? "-"}</td>
        <td class="tc">${student.sakit ?? 0}</td>
        <td class="tc">${student.izin ?? 0}</td>
        <td class="tc">${student.alpa ?? 0}</td>
        <td class="tc bold">${student.ibadah || "-"}</td>
        <td class="tc bold">${student.sosial || "-"}</td>
        <td class="tc bold">${student.kemandirian || "-"}</td>
        <td class="tc bold">${student.akhlak || "-"}</td>
        <td class="tc bold">${student.kepribadian || "-"}</td>
      </tr>
    `;
  });

  const printWin = window.open("", "_blank");
  printWin.document.write(`
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <title>Cetak Leger SAS ${semActive} - ${meta?.kelas || kelasWalas}</title>
      <style>
        @page { size: 330.2mm 215.9mm; margin: 10mm 10mm; }
        body {
          font-family: 'Times New Roman', Times, serif;
          font-size: 8pt;
          color: #000;
          margin: 0;
          padding: 0;
          position: relative;
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
        }
        .content-layer {
          position: relative;
          z-index: 10;
          max-width: 306mm;
          margin: 0 auto;
        }
        .kop-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 2px solid #000;
          padding-bottom: 6px;
          margin-bottom: 8px;
        }
        .kop-logo-left { width: 70px; height: 70px; object-fit: contain; flex-shrink: 0; }
        .kop-logo-right { width: 62px; height: 62px; object-fit: contain; flex-shrink: 0; }
        .kop-center { text-align: center; flex: 1; padding: 0 12px; }
        .kop-center h4 { margin: 0; font-size: 9.5pt; text-transform: uppercase; letter-spacing: 0.5px; }
        .kop-center h2 { margin: 1px 0; font-size: 11pt; text-transform: uppercase; letter-spacing: 0.5px; }
        .kop-center h1 { margin: 1px 0; font-size: 13pt; font-weight: 900; text-transform: uppercase; }
        .kop-center p  { margin: 1px 0; font-size: 8pt; }
        .judul-leger {
          text-align: center;
          font-size: 10.5pt;
          font-weight: bold;
          text-transform: uppercase;
          text-decoration: underline;
          margin: 4px 0 8px 0;
        }
        .meta { display: flex; justify-content: space-between; font-weight: bold; margin-bottom: 6px; font-size: 9pt; }
        table {
          width: 100%;
          table-layout: fixed;
          border-collapse: collapse;
          font-size: 7.8pt;
          background: transparent;
        }
        th, td {
          border: 1px solid #000;
          padding: 2.5px 2px;
          overflow: hidden;
        }
        th {
          background-color: rgba(240, 240, 240, 0.85);
          font-weight: bold;
          text-align: center;
        }
        .col-nama {
          white-space: nowrap;
          text-overflow: ellipsis;
          padding-left: 5px;
        }
        .tc { text-align: center; }
        .tl { text-align: left; }
        .bold { font-weight: bold; }
        .ttd-wrap { display: flex; justify-content: space-between; margin-top: 14px; padding: 0 20px; font-size: 9pt; page-break-inside: avoid; }
        .ttd-box { text-align: center; width: 240px; }
        .ttd-space-walas { height: 54px; }
        .ttd-space-kepsek { height: 40px; }
        .watermark-layer {
          position: fixed;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          pointer-events: none;
          opacity: 0.10;
          z-index: 20;
        }
        .watermark-layer img { width: 480px; height: auto; object-fit: contain; }
      </style>
    </head>
    <body>
      <div class="watermark-layer">
        <img src="${logoWatermarkUrl}" alt="Watermark SMPIT Al-Kautsar">
      </div>
      <div class="content-layer">
        <div class="kop-header">
          <img src="${logoYayasanUrl}" alt="Logo Yayasan" class="kop-logo-left">
          <div class="kop-center">
            <h4>YAYASAN AL-AMANAH MUKOMUKO</h4>
            <h2>SEKOLAH MENENGAH PERTAMA ISLAM TERPADU</h2>
            <h1>( SMPIT ) AL-KAUTSAR</h1>
            <p>FULLDAY DAN BOARDING SCHOOL</p>
            <p style="font-size: 7.5pt; color: #333;">Alamat: ${meta?.alamatSekolah || "Jl. Kuku Besi Suka Rame Desa Pasar Sebelah Kec. Kota Mukomuko Kab. Mukomuko Bengkulu"}</p>
          </div>
          <img src="${logoSmpitUrl}" alt="Logo SMPIT" class="kop-logo-right">
        </div>

        <div class="judul-leger">
          LEGER NILAI SUMATIF AKHIR SEMESTER (SAS) ${semActive === 2 ? "GENAP" : "GANJIL"}
        </div>

        <div class="meta">
          <span>Kelas: ${meta?.kelas || kelasWalas} | Fase: ${meta?.fase || "D"}</span>
          <span>Semester: ${semActive === 2 ? "II (Genap)" : "I (Ganjil)"} | Tahun Pelajaran: ${meta?.tahunPelajaran || "2026/2027"}</span>
        </div>

        <table>
          <thead>
            <tr>
              <th rowspan="2" style="width: 24px;">No</th>
              <th rowspan="2" style="width: 72px;">NISN</th>
              <th rowspan="2" style="width: 185px;">Nama Peserta Didik</th>
              <th colspan="${activeMapels.length}">Nilai Mata Pelajaran</th>
              <th rowspan="2" style="width: 42px;">Jml</th>
              <th rowspan="2" style="width: 40px;">Rata</th>
              <th rowspan="2" style="width: 32px;">Rank</th>
              <th colspan="3" style="width: 63px;">Absensi</th>
              <th colspan="5" style="width: 125px;">Sikap & Akhlak</th>
            </tr>
            <tr>
              ${thMapel}
              <th style="width: 21px;">S</th>
              <th style="width: 21px;">I</th>
              <th style="width: 21px;">A</th>
              <th style="width: 25px;">IBD</th>
              <th style="width: 25px;">SOS</th>
              <th style="width: 25px;">MDR</th>
              <th style="width: 25px;">AKH</th>
              <th style="width: 25px;">KPB</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="ttd-wrap">
          <div class="ttd-box">
            <p style="margin:0;">Mengetahui,</p>
            <p style="margin:0;">Kepala SMPIT Al-Kautsar</p>
            <div class="ttd-space-walas"></div>
            <p style="margin:0; font-weight:bold; text-decoration:underline;">${kepsekNama}</p>
            <p style="margin:0; font-size:8pt;">${cleanNipyKepsek}</p>
          </div>
          <div class="ttd-box">
            <p style="margin:0;">${meta?.tglRapor || "Mukomuko, 18 Desember 2026"}</p>
            <p style="margin:0;">Wali Kelas ${meta?.kelas || kelasWalas}</p>
            <div class="ttd-space-kepsek"></div>
            <p style="margin:0; font-weight:bold; text-decoration:underline;">${namaWalas}</p>
            <p style="margin:0; font-size:8pt;">${cleanNipyWalas}</p>
          </div>
        </div>
      </div>

      <script>
        window.onload = function() {
          const imgs = Array.from(document.images);
          Promise.all(imgs.map(img => img.complete ? Promise.resolve() : new Promise(res => { img.onload = img.onerror = res; })))
            .then(() => { setTimeout(() => window.print(), 150); });
        };
      </script>
    </body>
    </html>
  `);
  printWin.document.close();
}
