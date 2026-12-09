let aiConfig = null,
  aiBusy = false;
async function aiRequest(path, body) {
  const response = await fetch("/api/ai/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers:
      body === undefined
        ? {}
        : { "Content-Type": "application/json", "X-SiTAKAR-Client": "1" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw Error("Server AI belum tersedia. Jalankan ulang server SiTAKAR.");
  }
  if (!response.ok) throw Error(result.error || "Permintaan AI gagal.");
  return result;
}
function aiSettings() {
  if (role !== "dosen") return "";
  return `
    <section class="panel ai-settings">
      <h2>Pengaturan AI</h2>
      <p>Pengaturan tersimpan per akun dosen. API key dienkripsi dan tetap tersembunyi setelah disimpan.</p>
      ${currentUser.isDemo ? '<div class="notice">Akun demo dosen digunakan bersama, termasuk pengaturan AI-nya.</div>' : ""}
      <form id="ai-form" class="ai-setup-form">
        <section class="ai-setup-step" aria-labelledby="ai-account-heading">
          <h3 id="ai-account-heading">1. Hubungkan akun AI</h3>
          <div class="field">
            <label for="ai-provider">Penyedia AI</label>
            <select id="ai-provider" required disabled><option value="">Memuat penyedia…</option></select>
          </div>
          <div class="field">
            <label for="ai-key">API key</label>
            <input id="ai-key" type="password" autocomplete="off" spellcheck="false" maxlength="500" disabled placeholder="Pilih penyedia terlebih dahulu" aria-describedby="ai-key-help" />
            <small id="ai-key-help">Pilih penyedia, lalu masukkan API key akun Anda.</small>
          </div>
          <button type="button" class="secondary" id="ai-models" disabled>Ambil daftar model akun</button>
        </section>
        <section class="ai-setup-step" aria-labelledby="ai-model-heading">
          <h3 id="ai-model-heading">2. Pilih model</h3>
          <div class="field">
            <label for="ai-model">Model dari akun Anda</label>
            <select id="ai-model" required disabled aria-describedby="ai-model-help"><option value="">Ambil daftar model terlebih dahulu</option></select>
            <small id="ai-model-help">Model akan tersedia setelah daftar berhasil diambil. Tes koneksi memastikan model dapat digunakan.</small>
          </div>
        </section>
        <section class="ai-setup-step" aria-labelledby="ai-save-heading">
          <h3 id="ai-save-heading">3. Tes dan simpan</h3>
          <p>Tes mengirim pesan singkat tanpa data mahasiswa dan dapat memakai kuota API. Pengaturan lama tetap aktif sampai tes baru berhasil.</p>
          <button class="primary" id="ai-test" disabled>Tes koneksi & simpan</button>
        </section>
        <p id="ai-status" class="ai-setup-status" role="status" aria-live="polite">Memuat pengaturan…</p>
        <div class="ai-settings-footer"><button type="button" class="text-btn" id="ai-clear" disabled>Hapus pengaturan tersimpan</button></div>
      </form>
    </section>`;
}
async function bindAISettings() {
  const form = document.querySelector("#ai-form");
  if (!form) return;
  const provider = form.querySelector("#ai-provider"),
    model = form.querySelector("#ai-model"),
    key = form.querySelector("#ai-key"),
    status = form.querySelector("#ai-status"),
    test = form.querySelector("#ai-test"),
    fetchModels = form.querySelector("#ai-models"),
    clear = form.querySelector("#ai-clear");
  let availableModels = [],
    catalogReady = false;
  const savedKey = () =>
    aiConfig?.hasKey && aiConfig.provider === provider.value;
  function ready() {
    provider.disabled = aiBusy;
    key.disabled = !provider.value || aiBusy;
    key.required = !savedKey();
    key.placeholder = !provider.value
      ? "Pilih penyedia terlebih dahulu"
      : savedKey()
        ? "Key tersimpan · kosongkan untuk menggunakannya"
        : "Masukkan API key penyedia";
    form.querySelector("#ai-key-help").textContent = savedKey()
      ? "Key tersimpan tetap tersembunyi. Isi hanya jika ingin mengganti key."
      : "Key digunakan untuk mengambil daftar model dari penyedia yang dipilih.";
    const hasCredential =
      !!provider.value && (!!key.value.trim() || savedKey());
    fetchModels.disabled = aiBusy || !hasCredential;
    model.disabled = aiBusy || !catalogReady;
    test.disabled =
      aiBusy ||
      !hasCredential ||
      !catalogReady ||
      !availableModels.includes(model.value);
    clear.disabled = aiBusy || !aiConfig?.hasKey;
  }
  function resetModels() {
    availableModels = [];
    catalogReady = false;
    model.innerHTML =
      '<option value="">Ambil daftar model terlebih dahulu</option>';
    model.value = "";
  }
  try {
    aiConfig = await aiRequest("settings");
    if (!form.isConnected) return;
    provider.innerHTML =
      '<option value="">Pilih penyedia AI</option>' +
      Object.entries(aiConfig.providers)
        .map(([id, p]) => `<option value="${esc(id)}">${esc(p.name)}</option>`)
        .join("");
    provider.value = aiConfig.provider;
    status.textContent = aiConfig.hasKey
      ? `Aktif dan tersimpan: ${aiConfig.providers[aiConfig.provider].name} · ${aiConfig.model}. Tidak perlu mengatur ulang. Ambil daftar model jika ingin mengganti pilihan.`
      : "Mulai dengan memilih penyedia dan mengisi API key.";
    ready();
  } catch (e) {
    status.textContent = e.message;
    return;
  }
  provider.onchange = () => {
    key.value = "";
    resetModels();
    status.textContent = savedKey()
      ? "Key tersimpan siap digunakan. Ambil daftar model akun."
      : "Masukkan API key, lalu ambil daftar model akun.";
    ready();
  };
  key.oninput = () => {
    resetModels();
    status.textContent =
      "Ambil ulang daftar model untuk API key ini sebelum memilih model.";
    ready();
  };
  model.onchange = () => {
    ready();
    status.textContent = model.value
      ? "Model dipilih. Tes koneksi untuk menyimpan pengaturan."
      : "Pilih model dari daftar akun Anda.";
  };
  fetchModels.onclick = async () => {
    if (fetchModels.disabled || aiBusy) return;
    const previousModel =
      model.value || (savedKey() && !key.value.trim() ? aiConfig.model : "");
    resetModels();
    aiBusy = true;
    ready();
    fetchModels.textContent = "Mengambil model…";
    status.textContent = "Mengambil daftar model dari akun Anda…";
    try {
      const result = await aiRequest("models", {
        provider: provider.value,
        apiKey: key.value.trim(),
      });
      if (!form.isConnected) return;
      if (!result.models.length)
        throw Error(
          "Tidak ada model teks tersedia untuk akun ini. Periksa izin API key atau pilih penyedia lain.",
        );
      availableModels = result.models;
      catalogReady = true;
      model.innerHTML =
        '<option value="">Pilih model</option>' +
        availableModels
          .map((m) => `<option value="${esc(m)}">${esc(m)}</option>`)
          .join("");
      model.value = availableModels.includes(previousModel)
        ? previousModel
        : "";
      status.textContent = `${availableModels.length} model ditemukan. Pilih model, lalu tes koneksi dan simpan.`;
    } catch (e) {
      if (form.isConnected) status.textContent = e.message;
    } finally {
      aiBusy = false;
      if (form.isConnected) {
        fetchModels.textContent = "Ambil daftar model akun";
        ready();
      }
    }
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (test.disabled || aiBusy) return;
    aiBusy = true;
    ready();
    status.textContent = "Menguji koneksi… maksimal 60 detik.";
    try {
      const result = await aiRequest("test", {
        provider: provider.value,
        model: model.value,
        apiKey: key.value.trim(),
      });
      if (!form.isConnected) return;
      aiConfig = { ...aiConfig, ...result };
      key.value = "";
      status.textContent = `${result.message} Model: ${result.model}.`;
    } catch (e) {
      if (form.isConnected)
        status.textContent = `Tes gagal: ${e.message} Pengaturan aktif sebelumnya tidak berubah.`;
    } finally {
      aiBusy = false;
      if (form.isConnected) ready();
    }
  };
  clear.onclick = async () => {
    if (aiBusy) return;
    aiBusy = true;
    ready();
    try {
      await aiRequest("clear", {});
      aiConfig = { ...aiConfig, provider: "", model: "", hasKey: false };
      if (!form.isConnected) return;
      provider.value = key.value = "";
      resetModels();
      status.textContent =
        "Pengaturan tersimpan sudah dihapus. Pilih penyedia untuk memulai lagi.";
    } catch (e) {
      if (form.isConnected) status.textContent = e.message;
    } finally {
      aiBusy = false;
      if (form.isConnected) ready();
    }
  };
}
function showAIWaiting() {
  const previousFocus = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.className = "ai-waiting";
  dialog.setAttribute("aria-labelledby", "ai-wait-title");
  dialog.innerHTML = `<div class="ai-orbit" aria-hidden="true"><span>✦</span><i></i><i></i><i></i></div><span class="pill">SiTAKAR AI</span><h2 id="ai-wait-title">Merangkai insight pembelajaran</h2><p>AI sedang membaca nilai, refleksi mahasiswa, dan catatan dosen untuk menyusun masukan pertemuan berikutnya.</p><div class="ai-wait-track" aria-hidden="true"><span></span></div><p role="status">Menunggu respons AI. Proses dapat memerlukan hingga 60 detik.</p><small>Biarkan halaman ini terbuka. Hasil akan disimpan setelah selesai.</small>`;
  dialog.addEventListener("cancel", (e) => e.preventDefault());
  document.body.append(dialog);
  dialog.showModal();
  return () => {
    dialog.close();
    dialog.remove();
    if (previousFocus?.isConnected) previousFocus.focus();
  };
}
async function analyzeWithAI() {
  if (role !== "dosen" || aiBusy) return;
  const index = ci,
    s = state(),
    c = courses[index],
    week = c.activeWeek;
  if (!s.grades.length || !s.reflections.length || !s.teacher)
    return toast(
      "Lengkapi nilai, refleksi mahasiswa, dan refleksi dosen dahulu.",
    );
  const snapshot = JSON.stringify({
    grades: s.grades,
    reflections: s.reflections,
    teacher: s.teacher,
  });
  const button = document.querySelector('[data-action="analyze"]');
  const output = document.querySelector("#analysis-status");
  aiBusy = true;
  const closeWaiting = showAIWaiting();
  if (button) {
    button.disabled = true;
    button.textContent = "Menganalisis…";
  }
  if (output)
    output.textContent = "Menghubungi AI. Anda dapat menunggu hingga 60 detik.";
  try {
    const response = await aiRequest("analyze", {
      classId: c.id,
      week,
      version: c.versions[week] || 0,
    });
    if (
      snapshot !==
      JSON.stringify({
        grades: s.grades,
        reflections: s.reflections,
        teacher: s.teacher,
      })
    )
      throw Error(
        "Data berubah selama analisis. Jalankan ulang agar hasil sesuai data terbaru.",
      );
    s.analysis = {
      average: (
        s.grades.reduce((a, r) => a + r.nilai, 0) / s.grades.length
      ).toFixed(1),
      passed: Math.round(
        (s.grades.filter((r) => r.nilai >= 75).length / s.grades.length) * 100,
      ),
      count: s.grades.length,
      below: s.grades.filter((r) => r.nilai < 75).length,
      understanding: (
        s.reflections.reduce((a, r) => a + r.rating, 0) / s.reflections.length
      ).toFixed(1),
      reflections: s.reflections.length,
      challenge: s.reflections[0].challenge,
      teacher: s.teacher,
      date: new Date(response.date).toLocaleString("id-ID"),
      aiText: response.text,
      provider: response.provider,
      model: response.model,
    };
    if ((await save(index, week)) === false)
      throw Error("Hasil analisis belum tersimpan ke server.");
    if (ci === index && page === "meeting") render();
    toast("Analisis AI selesai dan tersimpan.");
  } catch (e) {
    if (output?.isConnected) output.textContent = e.message;
    toast(e.message);
  } finally {
    closeWaiting();
    aiBusy = false;
    if (button?.isConnected) {
      button.disabled = false;
      button.textContent = "Jalankan analisis AI";
    }
  }
}
