const CLIENT_API_CACHE = new Map();
const CLIENT_CACHE_TTL_MS = 60000; // Cache baca di browser selama 60 detik

function showGlobalLoading(text = "Memproses data...") {
  const el = document.getElementById("global-loading");
  const txt = document.getElementById("loading-text");
  if (txt) txt.textContent = text;
  if (el) el.classList.remove("hidden");
}

function hideGlobalLoading() {
  const el = document.getElementById("global-loading");
  if (el) el.classList.add("hidden");
}

function isWriteAction_(action) {
  return /^(save|update|upload|delete)/i.test(String(action || "").trim());
}

async function fetchWithTimeout_(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGASAPI(action, payload = {}, showLoading = true) {
  const isWrite = isWriteAction_(action);
  const cacheKey = `${action}:${JSON.stringify(payload)}`;

  // 1. Jika aksi BACA dan masih ada di cache < 60 detik, kembalikan instan tanpa ke server
  if (!isWrite && !payload.forceRefresh && CLIENT_API_CACHE.has(cacheKey)) {
    const cached = CLIENT_API_CACHE.get(cacheKey);
    if (Date.now() - cached.ts < CLIENT_CACHE_TTL_MS) {
      return cached.data;
    }
    CLIENT_API_CACHE.delete(cacheKey);
  }

  // 2. Jika aksi TULIS, bersihkan cache baca agar data berikutnya mengambil versi terbaru
  if (isWrite) {
    CLIENT_API_CACHE.clear();
  }

  if (showLoading) {
    showGlobalLoading(isWrite ? "Menyimpan data ke Spreadsheet..." : "Memuat data...");
  }

  const fullPayload = {
    action: action,
    masterSpreadsheetId: CONFIG.MASTER_SPREADSHEET_ID,
    ...payload
  };

  const fetchOptions = {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(fullPayload)
  };

  // Aksi tulis JANGAN di-retry agar tidak menimpa/tabrakan; beri batas waktu 55 detik
  const maxAttempts = isWrite ? 1 : 2;

  try {
    let response = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const timeoutMs = isWrite ? 55000 : (attempt === 1 ? 18000 : 30000);
      if (attempt > 1 && showLoading) {
        showGlobalLoading("Server Google sedang bangun, mencoba ulang...");
      }
      try {
        response = await fetchWithTimeout_(CONFIG.GAS_API_URL, fetchOptions, timeoutMs);
        break;
      } catch (err) {
        if (err.name === "AbortError" && attempt < maxAttempts) {
          continue;
        }
        throw err;
      }
    }

    const rawText = await response.text();
    let result;
    try {
      result = JSON.parse(rawText);
    } catch (parseErr) {
      throw new Error("Respons server bukan JSON valid. Pastikan akses Web App GAS disetel ke 'Anyone'.");
    }

    if (result.status === "error") {
      throw new Error(result.message);
    }

    if (!isWrite && result && result.status === "success") {
      CLIENT_API_CACHE.set(cacheKey, { ts: Date.now(), data: result });
    }

    return result;
  } catch (err) {
    console.error("API Error:", err);
    const msg = err.name === "AbortError"
      ? (isWrite
          ? "Waktu simpan habis (55 detik) karena antrean server Google penuh. Silakan klik Simpan sekali lagi."
          : "Server Google tidak merespons (Timeout). Klik Refresh untuk memuat ulang.")
      : err.message;
    alert("Gagal terhubung ke Server Backend: " + msg);
    return null;
  } finally {
    if (showLoading) hideGlobalLoading();
  }
}
