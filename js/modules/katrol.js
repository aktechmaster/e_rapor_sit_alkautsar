// ====================================================
// MODUL 4: KATROL (KOORDINATOR KELAS A + MODE TRANSPARANSI)
// ====================================================
function cekAksesEditKatrol(selectMapel, tingkat) {
  if (!selectMapel || !tingkat || typeof MAPEL_KELAS_MAPPING === 'undefined') return false;
  const rawList = MAPEL_KELAS_MAPPING[selectMapel] || [];
  const normalizedKelas = rawList.map(k => String(k).replace(/^kls-/i, '').trim().toUpperCase());
  return normalizedKelas.includes(`${tingkat}A`);
}

function onToggleKatrolUI() {
  const toggle = document.getElementById('toggle-katrol-aktif');
  const pill = document.getElementById('katrol-status-pill');
  const card = document.getElementById('katrol-switch-card');
  if (!toggle || !pill || !card) return;

  if (toggle.checked) {
    pill.innerText = 'AKTIF (Yes)';
    pill.className = 'px-2.5 py-0.5 rounded-md text-[11px] font-extrabold bg-emerald-100 text-emerald-800';
    card.className = 'p-4 rounded-xl border border-emerald-300 bg-emerald-50/60 flex items-center justify-between gap-4 transition-colors';
  } else {
    pill.innerText = 'NONAKTIF (No)';
    pill.className = 'px-2.5 py-0.5 rounded-md text-[11px] font-extrabold bg-rose-100 text-rose-800';
    card.className = 'p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-4 transition-colors';
  }
}

function applyKatrolPermissionUI(canEdit, tingkat) {
  const badge = document.getElementById('katrol-role-badge');
  const banner = document.getElementById('katrol-readonly-banner');
  const readonlyDesc = document.getElementById('katrol-readonly-desc');
  const btnSimpan = document.getElementById('btn-simpan-katrol');
  const toggle = document.getElementById('toggle-katrol-aktif');
  const inputMax = document.getElementById('input-katrol-max');
  const inputMin = document.getElementById('input-katrol-min');

  if (canEdit) {
    if (badge) {
      badge.innerText = `Koordinator Kelas ${tingkat}A (Akses Edit)`;
      badge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800';
    }
    if (banner) banner.classList.add('hidden');
    if (btnSimpan) btnSimpan.classList.remove('hidden');
    if (toggle) toggle.disabled = false;
    if (inputMax) inputMax.disabled = false;
    if (inputMin) inputMin.disabled = false;
  } else {
    if (badge) {
      badge.innerText = 'Mode Transparansi (Baca-Saja)';
      badge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800';
    }
    if (readonlyDesc) {
      readonlyDesc.innerHTML = `Pengaturan katrol jenjang <strong>Kelas ${tingkat}</strong> dikelola oleh guru pengampu <strong>Kelas ${tingkat}A</strong>. Anda tetap dapat memantau status aktif dan batas nilai yang berlaku untuk seluruh kelas ${tingkat}.`;
    }
    if (banner) banner.classList.remove('hidden');
    if (btnSimpan) btnSimpan.classList.add('hidden');
    if (toggle) toggle.disabled = true;
    if (inputMax) inputMax.disabled = true;
    if (inputMin) inputMin.disabled = true;
  }
}

async function loadKatrol(forceRefresh = false) {
  const selectMapel = document.getElementById('select-mapel').value;
  const tingkat = getTingkatKelas();

  if (!selectMapel || !tingkat) {
    document.getElementById('katrol-tingkat-info').innerText = 'Pilih Mapel & Kelas terlebih dahulu!';
    return;
  }

  const canEdit = cekAksesEditKatrol(selectMapel, tingkat);
  applyKatrolPermissionUI(canEdit, tingkat);

  document.getElementById('katrol-tingkat-info').innerText = `Pengaturan Katrol Nilai — Seluruh Kelas Tingkat ${tingkat} (Sakelar Tab ${tingkat}A)`;

  const cacheKey = `${selectMapel}_${tingkat}`;
  let res = null;

  if (!forceRefresh && KATROL_DATA_CACHE[cacheKey]) {
    res = KATROL_DATA_CACHE[cacheKey];
  } else {
    const mapelInfo = CONFIG.MAPEL_DB[selectMapel];
    res = await callGASAPI('getKatrol', {
      spreadsheetId: mapelInfo.id,
      tingkat: tingkat
    });
    if (res && res.status === 'success') {
      KATROL_DATA_CACHE[cacheKey] = res;
    }
  }

  if (res && res.status === 'success') {
    const toggle = document.getElementById('toggle-katrol-aktif');
    if (toggle) {
      toggle.checked = Boolean(res.enabled);
      onToggleKatrolUI();
    }

    document.getElementById('input-katrol-max').value = res.max !== '' && res.max !== undefined ? res.max : '';
    document.getElementById('input-katrol-min').value = res.min !== '' && res.min !== undefined ? res.min : '';

    const stats = res.stats || {};
    document.getElementById('stat-katrol-max-asli').innerText = stats.maxAsli || '-';
    document.getElementById('stat-katrol-min-asli').innerText = stats.minAsli || '-';
    document.getElementById('stat-katrol-rata').innerText = stats.rataRata || '-';
    document.getElementById('stat-katrol-kkm').innerText = stats.diatasKkm || '-';
  }
}

async function simpanKatrol() {
  const selectMapel = document.getElementById('select-mapel').value;
  const tingkat = getTingkatKelas();
  if (!selectMapel || !tingkat) return alert('Pilih Mapel & Kelas terlebih dahulu!');

  if (!cekAksesEditKatrol(selectMapel, tingkat)) {
    return alert(`Akses ditolak: Hanya guru pengampu Kelas ${tingkat}A yang berhak mengubah pengaturan katrol jenjang Kelas ${tingkat}.`);
  }

  const maxVal = document.getElementById('input-katrol-max').value;
  const minVal = document.getElementById('input-katrol-min').value;
  const isEnabled = document.getElementById('toggle-katrol-aktif').checked;

  if (maxVal === '' || minVal === '') {
    return alert('Isi batas nilai maksimal dan minimal katrol terlebih dahulu!');
  }
  if (Number(minVal) > Number(maxVal)) {
    return alert('Nilai minimal katrol tidak boleh lebih besar dari nilai maksimal!');
  }

  const mapelInfo = CONFIG.MAPEL_DB[selectMapel];
  const res = await callGASAPI('saveKatrol', {
    spreadsheetId: mapelInfo.id,
    tingkat: tingkat,
    data: {
      enabled: isEnabled,
      max: Number(maxVal),
      min: Number(minVal)
    }
  });

  if (res && res.status === 'success') {
    // Hapus cache nilai kelas pada mapel & tingkat ini agar tab Sumatif langsung memuat Rapor Akhir & Ranking terbaru
    if (typeof KELAS_DATA_CACHE !== 'undefined') {
      Object.keys(KELAS_DATA_CACHE).forEach(key => {
        if (key.startsWith(`${selectMapel}_${tingkat}`)) {
          delete KELAS_DATA_CACHE[key];
        }
      });
    }
    alert(res.message);
    await loadKatrol(true);
  }
}
