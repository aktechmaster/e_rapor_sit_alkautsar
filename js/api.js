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
  if (showLoading) showGlobalLoading("Memproses data...");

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

  const maxAttempts = 2; // Percobaan ke-1: 15 detik, Percobaan ke-2 (jika cold start): 25 detik

  try {
    let response = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const timeoutMs = attempt === 1 ? 15000 : 25000;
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
    return result;
  } catch (err) {
    console.error("API Error:", err);
    const msg = err.name === "AbortError"
      ? "Server Google Apps Script tidak merespons (Timeout). Klik Refresh untuk memuat ulang."
      : err.message;
    alert("Gagal terhubung ke Server Backend: " + msg);
    return null;
  } finally {
    if (showLoading) hideGlobalLoading();
  }
}
