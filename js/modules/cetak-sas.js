// ====================================================
// MODUL KHUSUS HALAMAN CETAK RAPOR SAS (cetak-sas.html)
// ====================================================
document.addEventListener("DOMContentLoaded", async () => {
  if (typeof checkAuthSession === "function") {
    try { checkAuthSession(); } catch (e) {}
  }
  if (!STATE.currentUser) {
    const savedUser = sessionStorage.getItem("ERAPOR_PRINT_USER");
    if (savedUser) STATE.currentUser = JSON.parse(savedUser);
  }

  const urlParams = new URLSearchParams(window.location.search);
  const semParam = Number(urlParams.get("sem")) || Number(sessionStorage.getItem("ERAPOR_PRINT_SAS_SEM")) || 1;
  STATE.currentSasSemester = semParam;

  const selectSem = document.getElementById("select-semester-sas");
  if (selectSem) selectSem.value = String(semParam);

  await initCetakRaporSAS();
});

async function gantiSemesterSAS(semValue) {
  STATE.currentSasSemester = Number(semValue);
  sessionStorage.setItem("ERAPOR_PRINT_SAS_SEM", String(semValue));
  await initCetakRaporSAS(true);
}

async function initCetakRaporSAS(forceFetch = false) {
  const kelasWalas = STATE.currentUser ? STATE.currentUser.walas_kelas : null;
  if (!kelasWalas) {
    alert("Sesi Wali Kelas tidak ditemukan. Silakan buka halaman ini melalui menu Cetak Rapor SAS di Dashboard.");
    return;
  }

  const semActive = STATE.currentSasSemester || 1;
  const cacheKey = `${semActive}_${kelasWalas}`;
  const selectSiswa = document.getElementById("select-siswa-sas");

  if (!forceFetch && !LEGER_SAS_CACHE[cacheKey]) {
    const rawCache = sessionStorage.getItem(`ERAPOR_LEGER_SAS_${cacheKey}`);
    if (rawCache) {
      try {
        const parsed = JSON.parse(rawCache);
        if (parsed && parsed.status === "success") {
          LEGER_SAS_CACHE[cacheKey] = parsed;
        }
      } catch (e) {}
    }
  }

  if (forceFetch || !LEGER_SAS_CACHE[cacheKey]) {
    const spreadsheetId = CONFIG.RAPOR_SAS_DB?.[semActive]?.[kelasWalas];
    if (!spreadsheetId) {
      alert(`ID Spreadsheet untuk Kelas ${kelasWalas} pada SAS ${semActive} belum diisi di config.js!`);
      if (selectSiswa) selectSiswa.innerHTML = `<option value="">-- Data SAS ${semActive} Kosong --</option>`;
      return;
    }

    if (selectSiswa) selectSiswa.innerHTML = `<option value="">-- Mengambil Data dari Server... --</option>`;

    const res = await callGASAPI("getLegerSAS", {
      spreadsheetId: spreadsheetId,
      kelas: kelasWalas,
      forceRefresh: forceFetch
    });

    if (res && res.status === "success") {
      LEGER_SAS_CACHE[cacheKey] = res;
      sessionStorage.setItem(`ERAPOR_LEGER_SAS_${cacheKey}`, JSON.stringify(res));
    } else {
      alert("Gagal mengambil data rapor SAS: " + (res?.message || "Koneksi bermasalah."));
      return;
    }
  }

  CURRENT_LEGER_SAS_DATA = LEGER_SAS_CACHE[cacheKey];
  if (!CURRENT_LEGER_SAS_DATA || !selectSiswa) return;

  selectSiswa.innerHTML = "";
  const dataSiswa = CURRENT_LEGER_SAS_DATA.data || [];

  dataSiswa.forEach((student, idx) => {
    selectSiswa.innerHTML += `<option value="${idx}">${idx + 1}. ${student.nama}</option>`;
  });

  if (dataSiswa.length > 0) {
    CURRENT_SAS_SISWA_INDEX = 0;
    selectSiswa.value = "0";
    renderLembarRaporSAS(0);
  }
}

function prevSiswaSAS() {
  const selectSiswa = document.getElementById("select-siswa-sas");
  if (selectSiswa && selectSiswa.selectedIndex > 0) {
    selectSiswa.selectedIndex--;
    renderLembarRaporSAS(selectSiswa.value);
  }
}

function nextSiswaSAS() {
  const selectSiswa = document.getElementById("select-siswa-sas");
  if (selectSiswa && selectSiswa.selectedIndex < selectSiswa.options.length - 1) {
    selectSiswa.selectedIndex++;
    renderLembarRaporSAS(selectSiswa.value);
  }
}

function autoFitDescriptionsSAS() {
  const boxes = document.querySelectorAll(".sas-desc-box");
  boxes.forEach(box => {
    let fontSizePt = 9.5;
    box.style.fontSize = fontSizePt + "pt";
    box.style.lineHeight = "1.24";

    while (box.scrollHeight > box.clientHeight + 1 && fontSizePt > 6.5) {
      fontSizePt = Number((fontSizePt - 0.3).toFixed(1));
      box.style.fontSize = fontSizePt + "pt";
      box.style.lineHeight = "1.18";
    }
  });
}

function renderLembarRaporSAS(siswaIndex) {
  siswaIndex = Number(siswaIndex);
  CURRENT_SAS_SISWA_INDEX = siswaIndex;
  if (!CURRENT_LEGER_SAS_DATA) return;

  const meta = CURRENT_LEGER_SAS_DATA.meta || {};
  const student = CURRENT_LEGER_SAS_DATA.data[siswaIndex];
  if (!student) return;

  const kelasWalas = STATE.currentUser?.walas_kelas || meta.kelas || "";
  const namaKelasTampil = meta.kelas || kelasWalas || "-";
  const semActive = STATE.currentSasSemester || 1;
  const tingkat = getTingkatNumberSAS(kelasWalas);

  // 1. IDENTITAS PESERTA DIDIK
  const nisNisnStr = (student.nis && student.nis !== "-" && student.nisn && student.nisn !== "-")
    ? `${student.nis} / ${student.nisn}`
    : (student.nisn || "-");

  document.getElementById("lbl-sas-nama").innerText = student.nama || "-";
  document.getElementById("lbl-sas-nisn").innerText = nisNisnStr;
  document.getElementById("lbl-sas-sekolah").innerText = meta.namaSekolah || "SMP IT AL-KAUTSAR";
  document.getElementById("lbl-sas-alamat").innerText = (student.alamat && student.alamat !== "-") ? student.alamat : "-";
  document.getElementById("lbl-sas-kelas").innerText = namaKelasTampil;
  document.getElementById("lbl-sas-fase").innerText = meta.fase || "D";
  document.getElementById("lbl-sas-semester").innerText = semActive === 2 ? "II" : "I";
  document.getElementById("lbl-sas-tapel").innerText = meta.tahunPelajaran || "2026/2027";

  // 2. TABEL NILAI & CAPAIAN KOMPETENSI
  const raporMapels = getSASMapelByKelas(kelasWalas, "rapor");
  const tbodyP1 = document.getElementById("sas-tbody-nilai-p1");
  const tbodyP2 = document.getElementById("sas-tbody-nilai-p2");
  const tableP2 = document.getElementById("sas-table-nilai-p2");

  tbodyP1.innerHTML = "";
  tbodyP2.innerHTML = "";

  const splitAt = 9;

  raporMapels.forEach((mp, idx) => {
    const noUrut = idx + 1;
    const rawScore = student.scores ? student.scores[mp.key] : null;
    const val = (rawScore !== null && rawScore !== undefined && !isNaN(Number(rawScore)))
      ? Math.round(Number(rawScore))
      : null;

    const rawDesk = (student.deskripsi && student.deskripsi[mp.key])
      ? String(student.deskripsi[mp.key]).trim()
      : "-";

    const deskHtml = rawDesk !== "-"
      ? rawDesk
          .split(/\r?\n+/)
          .map(line => `<div class="mb-2 last:mb-0">${line.trim()}</div>`)
          .join("")
      : "-";

    const rowHtml = `
      <tr class="sas-mapel-row">
        <td class="border border-black px-1 text-center align-middle w-9">${noUrut}</td>
        <td class="border border-black px-2 text-left align-middle w-44 leading-snug">${mp.nama}</td>
        <td class="border border-black px-1 text-center align-middle w-14">${val !== null ? val : "-"}</td>
        <td class="border border-black py-1 px-2 align-top text-left">
          <div class="sas-desc-box">${deskHtml}</div>
        </td>
      </tr>
    `;

    if (idx < splitAt) {
      tbodyP1.innerHTML += rowHtml;
    } else {
      tbodyP2.innerHTML += rowHtml;
    }
  });

  if (tableP2) {
    if (tbodyP2.children.length > 0) {
      tableP2.classList.remove("hidden");
    } else {
      tableP2.classList.add("hidden");
    }
  }

  autoFitDescriptionsSAS();

  // 3. EKSTRAKURIKULER (3 BARIS)
  const tbodyEkstra = document.getElementById("sas-tbody-ekstra");
  tbodyEkstra.innerHTML = "";
  const ekstraList = student.ekstra || [];
  for (let i = 0; i < 3; i++) {
    const item = ekstraList[i] || { nama: "", predikat: "", keterangan: "" };
    tbodyEkstra.innerHTML += `
      <tr class="h-7">
        <td class="border border-black py-1 px-1 text-center">${i + 1}</td>
        <td class="border border-black py-1 px-2">${item.nama || ""}</td>
        <td class="border border-black py-1 px-1 text-center">${item.predikat || ""}</td>
        <td class="border border-black py-1 px-2 text-[9.5pt]">${item.keterangan || ""}</td>
      </tr>
    `;
  }

  // 3B. PENGEMBANGAN DIRI, SIKAP, AKHLAK & KEPRIBADIAN
  const mapKetSikapSAS = (kode) => {
    const val = String(kode || "").trim().toUpperCase();
    if (!val || val === "-") return { nilai: "-", ket: "-" };
    const kamus = {
      "A": "Sangat Baik",
      "B": "Baik",
      "C": "Cukup",
      "D": "Kurang"
    };
    return {
      nilai: val,
      ket: kamus[val] || val
    };
  };

  const ibdObj = mapKetSikapSAS(student.ibadah);
  const sosObj = mapKetSikapSAS(student.sosial);
  const mdrObj = mapKetSikapSAS(student.kemandirian);
  const akhObj = mapKetSikapSAS(student.akhlak);
  const kpbObj = mapKetSikapSAS(student.kepribadian);

  document.getElementById("sas-sikap-ibadah").innerText      = ibdObj.nilai;
  document.getElementById("sas-sikap-ibadah-ket").innerText  = ibdObj.ket;
  document.getElementById("sas-sikap-sosial").innerText      = sosObj.nilai;
  document.getElementById("sas-sikap-sosial-ket").innerText  = sosObj.ket;
  document.getElementById("sas-sikap-mandiri").innerText     = mdrObj.nilai;
  document.getElementById("sas-sikap-mandiri-ket").innerText = mdrObj.ket;
  document.getElementById("sas-akh-val").innerText           = akhObj.ket !== "-" ? `${akhObj.nilai} (${akhObj.ket})` : "-";
  document.getElementById("sas-kpb-val").innerText           = kpbObj.ket !== "-" ? `${kpbObj.nilai} (${kpbObj.ket})` : "-";

  // 4. KETIDAKHADIRAN & CATATAN WALI KELAS
  document.getElementById("sas-abs-s").innerText = `${student.sakit ?? 0} hari`;
  document.getElementById("sas-abs-i").innerText = `${student.izin ?? 0} hari`;
  document.getElementById("sas-abs-a").innerText = `${student.alpa ?? 0} hari`;
  document.getElementById("sas-catatan-walas").innerText = student.catatan || "-";

  // 5. KOTAK KEPUTUSAN NAIK KELAS / KELULUSAN (KHUSUS SEMESTER 2 / GENAP)
  const boxKeputusan = document.getElementById("sas-keputusan-box");
  const txtKeputusan = document.getElementById("sas-keputusan-text");
  if (semActive === 2) {
    boxKeputusan.classList.remove("hidden");
    if (tingkat === 9) {
      txtKeputusan.innerHTML = `Berdasarkan pencapaian seluruh kompetensi pada Semester I dan Semester II, peserta didik dinyatakan: <strong>LULUS</strong> dari Satuan Pendidikan.`;
    } else if (tingkat === 8) {
      txtKeputusan.innerHTML = `Berdasarkan pencapaian seluruh kompetensi pada Semester I dan Semester II, peserta didik ditetapkan: <strong>Naik ke Kelas IX (Sembilan)</strong>.`;
    } else {
      txtKeputusan.innerHTML = `Berdasarkan pencapaian seluruh kompetensi pada Semester I dan Semester II, peserta didik ditetapkan: <strong>Naik ke Kelas VIII (Delapan)</strong>.`;
    }
  } else {
    boxKeputusan.classList.add("hidden");
  }

  // 6. TANDA TANGAN (ORANG TUA, WALI KELAS, KEPALA SEKOLAH)
  const elOrtu = document.getElementById("sas-ttd-ortu");
  if (elOrtu) {
    elOrtu.innerText = student.ortu ? student.ortu : "( .................................... )";
  }

  const elTtdKelas = document.getElementById("sas-ttd-kelas");
  if (elTtdKelas) {
    elTtdKelas.innerText = namaKelasTampil;
  }

  const namaWalasResmi = (STATE.currentUser && STATE.currentUser.nama_lengkap)
    ? STATE.currentUser.nama_lengkap
    : (meta.walas || "( Wali Kelas )");
  document.getElementById("sas-ttd-walas").innerText = namaWalasResmi;

  const nipVal = (STATE.currentUser && STATE.currentUser.nip_nik)
    ? STATE.currentUser.nip_nik
    : meta.nipyWalas;
  document.getElementById("sas-ttd-walas-nipy").innerText = nipVal
    ? `NIPY. ${String(nipVal).replace(/^NIPY\.?\s*/i, "")}`
    : "";

  document.getElementById("sas-ttd-tgl").innerText = meta.tglRapor || "Mukomuko, 18 Desember 2026";
  document.getElementById("sas-ttd-kepsek").innerText = meta.kepsek || "Warto, S.Pd.I., M.Pd., Gr";
  document.getElementById("sas-ttd-kepsek-nipy").innerText = meta.nipyKepsek
    ? `NIPY. ${String(meta.nipyKepsek).replace(/^NIPY\.?\s*/i, "")}`
    : "NIPY. 141981071801014";
}
