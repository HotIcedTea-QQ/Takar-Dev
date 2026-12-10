let classesReady = false,
  storageMessage = "Menghubungkan penyimpanan…",
  rpsDraft = null,
  saveQueue = Promise.resolve();
const emptyLearning = () => ({
  grades: [],
  teacher: "",
  reflections: [],
  analysis: null,
  recommendation: "",
});
async function classRequest(route, body) {
  const r = await fetch("/api/" + route, {
    method: body === undefined ? "GET" : "POST",
    headers:
      body === undefined
        ? {}
        : { "Content-Type": "application/json", "X-SiTAKAR-Client": "1" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  let v;
  try {
    v = await r.json();
  } catch {
    throw Error(
      "Server penyimpanan belum tersedia. Jalankan ulang server SiTAKAR.",
    );
  }
  if (!r.ok) throw Error(v.error || "Penyimpanan gagal.");
  return v;
}
function setCourseWeek(c, week) {
  c.activeWeek = week;
  const m = c.schedule.find((x) => x.week === week) || c.schedule[0];
  c.topic = m.topic;
  c.target = m.target;
  c.next =
    c.schedule.find((x) => x.week > week)?.target ||
    "Refleksi akhir dan evaluasi capaian mata kuliah";
}
function learningState(index = ci, week = courses[index]?.activeWeek) {
  const c = courses[index];
  if (!c) return emptyLearning();
  return c.learning[week] || (c.learning[week] = emptyLearning());
}
function allLearning() {
  return courses.flatMap((c) => Object.values(c.learning));
}
async function loadClasses() {
  const result = await classRequest("classes");
  const old = new Map(courses.map((c) => [c.id, c.activeWeek]));
  courses = result.classes.sort(
    (a, b) => Number(isTrialClass(b)) - Number(isTrialClass(a)),
  );
  membershipRequests = result.requests || [];
  data = {};
  courses.forEach((c, i) => {
    setCourseWeek(c, old.get(c.id) || c.schedule[0].week);
    data[i] = learningState(i);
  });
  classesReady = true;
  storageMessage = loginOptions.cloudDemo
    ? "Tersimpan di cloud demo"
    : "Tersimpan di SQLite lokal";
}
async function bootstrapClasses() {
  try {
    const session = await classRequest("auth/me");
    currentUser = session.user;
    loginOptions = {
      cloudDemo: session.cloudDemo,
      googleEnabled: session.googleEnabled,
      demoEnabled: session.demoEnabled,
      loginError: session.loginError,
    };
    role = currentUser?.role || "";
    classesReady = true;
    if (currentUser) {
      await loadClasses();
      restoreNavigation();
    }
    render();
  } catch (error) {
    $("#app").innerHTML = /* HTML */ `<main class="login">
      <section class="panel">
        <h1>Server belum terhubung</h1>
        <p>Periksa koneksi dan konfigurasi server, lalu muat ulang halaman.</p>
        <p>${esc(error.message)}</p>
        <button class="primary" id="retry-storage">Coba lagi</button>
      </section>
    </main>`;
    $("#retry-storage").onclick = bootstrapClasses;
  }
}
async function persistLearning(index = ci, week = courses[index]?.activeWeek) {
  const c = courses[index];
  if (!c) return false;
  const snapshot = JSON.parse(JSON.stringify(learningState(index, week)));
  storageMessage = "Menyimpan…";
  const label = document.querySelector("#storage-indicator");
  if (label) label.textContent = storageMessage;
  const job = saveQueue.then(async () => {
    try {
      const result = await classRequest(
        "classes/" +
          encodeURIComponent(c.id) +
          (role === "mahasiswa" ? "/reflection" : "/state"),
        role === "mahasiswa"
          ? {
              week,
              reflection: snapshot.reflections[0],
              version: c.versions[week] || 0,
            }
          : { week, state: snapshot, version: c.versions[week] || 0 },
      );
      c.versions[week] = result.version;
      storageMessage = loginOptions.cloudDemo
        ? "Tersimpan di cloud demo"
        : "Tersimpan di SQLite lokal";
      return true;
    } catch (e) {
      storageMessage = "Belum tersimpan: " + e.message;
      toast(storageMessage);
      return false;
    } finally {
      const l = document.querySelector("#storage-indicator");
      if (l) l.textContent = storageMessage;
    }
  });
  saveQueue = job.then(() => {});
  return job;
}
function isTrialClass(c) {
  return currentUser?.isDemo && c.id === "demo-refleksi-berikutnya";
}
function classesPage() {
  return /* HTML */ `${heading("BELAJAR BERSAMA", role === "mahasiswa" ? "Kelas saya" : "Kelas", "Kelola kelas dan rencana pembelajaran dari dokumen RPS.")}${joinClassPanel()}
    <div class="section-head">
      <p>${courses.length} kelas tersimpan</p>
      <div class="actions" style="margin:0">
        ${role === "dosen" ? '<button class="secondary" data-page="storage">Penyimpanan & cadangan</button><button class="primary" data-page="new-class">＋ Tambah kelas</button>' : ""}
      </div>
    </div>
    <div class="field">
      <label for="search">Cari kelas</label
      ><input class="search" id="search" placeholder="Nama mata kuliah…" />
    </div>
    <div class="grid3" id="course-list">
      ${courses
        .map(
          (c, i) =>
            /* HTML */ `<article
              class="panel course ${isTrialClass(c) ? "trial-course" : ""}"
              data-course="${esc(c.name.toLowerCase())}"
            >
              <div class="section-head">
                <div class="stat-icon">${["▦", "◈", "✳"][i % 3]}</div>
                <span
                  class="badge ${c.hasPdf || isTrialClass(c) ? "green" : ""}"
                  >${isTrialClass(c) ? "✦ Kelas uji coba" : c.hasPdf ? "RPS terlampir" : c.demo ? "Kelas demo" : "Kelas"}</span
                >
              </div>
              <div class="course-label">${esc(c.code)}</div>
              <h2>${esc(c.name)}</h2>
              <p>
                ${c.students} mahasiswa · ${c.schedule.length} pertemuan<br />${c.sks}
                SKS · ${esc(c.program)}
              </p>
              <p>${esc(c.semester)}</p>
              ${isTrialClass(c) ? "<p><strong>Mulai dari pertemuan 1.</strong> Nilai, refleksi mahasiswa, dan catatan dosen sudah terisi dengan data fiktif. Buka tab Analisis untuk menghasilkan masukan pertemuan 2.</p>" : ""}
              <button class="primary" data-meeting="${i}">Masuk kelas</button>
            </article>`,
        )
        .join("")}
    </div>
    <p id="no-results" hidden>Tidak ada kelas yang cocok.</p>`;
}
function newClassPage() {
  if (role !== "dosen") return "";
  return /* HTML */ `${heading("RUANG BELAJAR BARU", "Tambah kelas", "Unggah RPS; isian mata kuliah disiapkan otomatis untuk diverifikasi dosen.")}
    <section class="panel">
      <label for="rps-upload">Dokumen RPS (.pdf)</label
      ><input type="file" id="rps-upload" accept="application/pdf,.pdf" />
      <p>
        PDF maksimal ${loginOptions.cloudDemo ? "1" : "8"} MB dan 60 halaman.
        Hasil pembacaan tetap perlu diverifikasi. Setelah unggah, gunakan Isi
        dengan AI untuk membantu membaca format RPS yang berbeda.
      </p>
      <p>
        Aktifkan koneksi melalui
        <button class="text-btn" data-page="ai">Pengaturan AI</button> sebelum
        mengunggah jika ingin menggunakan bantuan AI.
      </p>
      <p id="rps-status" role="status">Pilih dokumen RPS untuk memulai.</p>
      <div id="rps-review"></div>
    </section>`;
}
function scheduleInputs(rows) {
  return rows
    .map(
      (m, i) =>
        /* HTML */ `<div class="schedule-editor" data-schedule-row>
          <label
            >Pertemuan<input
              type="number"
              name="week"
              min="1"
              max="32"
              value="${m.week || i + 1}"
              required /></label
          ><label
            >Topik<input
              name="topic"
              maxlength="1000"
              value="${esc(m.topic)}"
              required /></label
          ><label
            >Target / Sub-CPMK<textarea name="target" maxlength="3000" required>
${esc(m.target)}</textarea></label
          ><button
            type="button"
            class="text-btn remove-meeting"
            aria-label="Hapus baris pertemuan ${m.week || i + 1}"
          >
            Hapus
          </button>
        </div>`,
    )
    .join("");
}
function rpsReview(result) {
  const f = result.fields;
  const fields = [
    ["name", "Mata kuliah", 150],
    ["code", "Kode mata kuliah / kelas", 100],
    ["program", "Program studi", 150],
    ["sks", "Bobot SKS", 20],
  ];
  const values = {
    name: f.name,
    code: f.courseCode,
    program: f.program,
    sks: f.sks,
  };
  const badge = (value) =>
    value
      ? '<span class="badge green">Terisi dari RPS</span>'
      : '<span class="badge">Belum ditemukan</span>';
  const filled = [
    f.name,
    f.courseCode,
    f.program,
    f.sks,
    f.description,
    f.outcomes,
  ].filter(Boolean).length;
  return /* HTML */ `<div class="rps-autofill-summary">
      <div class="insight-icon">✦</div>
      <div>
        <h2>Isian otomatis siap diverifikasi</h2>
        <p id="rps-summary-count">
          ${filled} dari 6 bagian identitas dan capaian terisi ·
          ${f.schedule.length} pertemuan terbaca.
        </p>
        <p>
          Dosen cukup memeriksa hasil, memperbaiki bila perlu, lalu menyetujui.
          Data yang tidak ada dalam RPS dibiarkan kosong.
        </p>
      </div>
    </div>
    <div class="notice">
      ${esc(result.warning)} ${result.pages} halaman dibaca. Topik awal memakai
      Sub-CPMK.
    </div>
    <section class="notice" style="margin:18px 0">
      <strong>Bantuan pengisian RPS</strong>
      <p>
        Tombol ini mengirim teks RPS ke penyedia AI yang aktif dan memakai
        kuotanya. AI mengisi informasi mata kuliah serta jadwal; isian yang
        sudah Anda edit dipertahankan. Semester pelaksanaan dan jumlah mahasiswa
        tetap diisi dosen.
      </p>
      <button type="button" class="primary" id="rps-ai-fill">
        ✦ Isi dengan AI
      </button>
      <p id="rps-ai-status" role="status"></p>
    </section>
    <form id="class-form">
      <h3>Verifikasi informasi dari RPS</h3>
      <div class="form-grid">
        ${fields
          .map(
            ([name, label, max]) =>
              /* HTML */ `<div class="autofill-field">
                <div class="section-head">
                  <label for="course-${name}">${label}</label
                  >${badge(values[name])}
                </div>
                <input
                  id="course-${name}"
                  name="${name}"
                  value="${esc(values[name])}"
                  ${name === "sks" ? 'type="number" min="1" max="20"' : 'maxlength="' + max + '"'}
                  required
                />${name === "code" ? "<small>Untuk kelas paralel, tambahkan pembeda, misalnya kode MK - A.</small>" : ""}
              </div>`,
          )
          .join("")}
      </div>
      <div class="field">
        <div class="section-head">
          <label for="course-description">Deskripsi mata kuliah</label
          >${badge(f.description)}
        </div>
        <textarea id="course-description" name="description" maxlength="10000">
${esc(f.description)}</textarea>
      </div>
      <div class="field">
        <div class="section-head">
          <label for="course-outcomes">CPL / CPMK</label>${badge(f.outcomes)}
        </div>
        <textarea id="course-outcomes" name="outcomes" maxlength="20000">
${esc(f.outcomes)}</textarea>
      </div>
      <section class="class-context">
        <h3>Lengkapi pelaksanaan kelas</h3>
        <p>
          Tahun ajaran dan jumlah peserta belum tersedia dari pembacaan RPS. Isi
          sesuai kelas yang akan dijalankan; tanggal penyusunan RPS tidak
          digunakan sebagai tahun ajaran.
        </p>
        <div class="form-grid">
          <label for="course-semester"
            >Semester / tahun ajaran<input
              id="course-semester"
              name="semester"
              placeholder="Contoh: Ganjil 2026/2027"
              maxlength="100"
              required /></label
          ><label for="course-students"
            >Jumlah mahasiswa<input
              id="course-students"
              name="students"
              type="number"
              min="1"
              max="200"
              placeholder="Contoh: 36"
              required
          /></label>
        </div>
      </section>
      <div class="section-head">
        <h2>Verifikasi rencana pertemuan</h2>
        ${badge(f.schedule.length)}
      </div>
      <p>
        Topik dan target sudah terisi sesuai hasil pembacaan. Anda dapat
        mengoreksi atau menambahkan pertemuan.
      </p>
      <div id="schedule-editor">
        ${scheduleInputs(f.schedule.length ? f.schedule : [{ week: 1, topic: "", target: "" }])}
      </div>
      <button class="secondary" type="button" id="add-meeting">
        ＋ Tambah pertemuan
      </button>
      <details style="margin:25px 0">
        <summary>Cocokkan dengan teks asli RPS</summary>
        <pre class="rps-text">${esc(result.text)}</pre>
      </details>
      <label class="review-check"
        ><input id="rps-verified" type="checkbox" required /> Saya sudah
        memverifikasi isian otomatis dan rencana pertemuan.</label
      >
      <div class="actions">
        <button class="primary" id="save-class">
          Verifikasi & simpan kelas</button
        ><button class="secondary" type="button" data-page="classes">
          Batal
        </button>
      </div>
      <p id="class-status" role="status"></p>
    </form>`;
}
function rpsOverview() {
  const c = courses[ci],
    s = state();
  return /* HTML */ `<div class="columns">
      <section class="panel">
        <div class="section-head">
          <h2>Rencana Pembelajaran Semester</h2>
          ${c.hasPdf ? `<a class="secondary" href="/api/classes/${encodeURIComponent(c.id)}/rps" target="_blank" rel="noopener">Buka PDF RPS</a>` : '<span class="badge">Data demo</span>'}
        </div>
        <h3>${esc(c.topic)}</h3>
        <p><b>Target pertemuan ${c.activeWeek}:</b> ${esc(c.target)}</p>
        <div class="notice">Pertemuan berikutnya: ${esc(c.next)}</div>
        ${
          c.description
            ? /* HTML */ `<details>
                <summary>Deskripsi mata kuliah</summary>
                <p>${esc(c.description)}</p>
              </details>`
            : ""
        }${
          c.outcomes
            ? /* HTML */ `<details>
                <summary>CPL / CPMK</summary>
                <p>${esc(c.outcomes)}</p>
              </details>`
            : ""
        }
        <div class="table-wrap" style="margin-top:24px">
          <table>
            <thead>
              <tr>
                <th>Pertemuan</th>
                <th>Topik / Sub-CPMK</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              ${c.schedule
                .map(
                  (m) =>
                    /* HTML */ `<tr>
                      <td>${m.week}</td>
                      <td>${esc(m.topic)}</td>
                      <td>
                        <button class="mini-btn" data-week="${m.week}">
                          ${m.week === c.activeWeek ? "Aktif" : "Buka"}
                        </button>
                      </td>
                    </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>
      <section class="panel">
        <h2>
          ${role === "mahasiswa" ? "Perkembangan saya" : "Kelengkapan pertemuan " + c.activeWeek}
        </h2>
        <p>${esc(c.code)} · ${esc(c.semester)}</p>
        <div class="stack">
          ${
            role === "mahasiswa"
              ? /* HTML */ `<div class="meeting">
                    Nilai saya
                    <b>${esc(s.grades[0]?.nilai ?? "Belum tersedia")}</b>
                  </div>
                  <div class="meeting">
                    Refleksi saya
                    <b>${s.reflections.length ? "Tersimpan" : "Belum diisi"}</b>
                  </div>`
              : /* HTML */ `<div class="meeting">
                    Nilai mahasiswa <b>${s.grades.length}/${c.students}</b>
                  </div>
                  <div class="meeting">
                    Refleksi mahasiswa
                    <b>${s.reflections.length}/${c.students}</b>
                  </div>
                  <div class="meeting">
                    Refleksi dosen
                    <span class="badge ${s.teacher ? "green" : ""}"
                      >${s.teacher ? "Tersimpan" : "Belum diisi"}</span
                    >
                  </div>`
          }
        </div>
        <div class="actions">
          ${btn(role === "mahasiswa" ? "Tulis refleksi saya" : "Lengkapi nilai mahasiswa", role === "mahasiswa" ? "reflection" : "grades")}
        </div>
      </section>
    </div>
    ${membersPanel()}`;
}
function meetingSelector() {
  const c = courses[ci];
  return /* HTML */ `<div class="meeting-select">
    <label for="active-week">Pertemuan</label
    ><select id="active-week">
      ${c.schedule.map((m) => `<option value="${m.week}" ${m.week === c.activeWeek ? "selected" : ""}>${m.week} · ${esc(m.topic)}</option>`).join("")}
    </select>
  </div>`;
}
function historyPage() {
  const entries = courses.flatMap((c, i) =>
    Object.entries(c.learning)
      .filter(([, d]) =>
        role === "mahasiswa"
          ? d.reflections.length
          : d.grades.length ||
            d.reflections.length ||
            d.teacher ||
            d.analysis ||
            d.recommendation,
      )
      .map(([week, d]) => ({ c, i, week, d })),
  );
  return /* HTML */ `${heading("JEJAK PERKEMBANGAN", role === "mahasiswa" ? "Riwayat refleksi" : "Riwayat pembelajaran", "Data tersimpan untuk setiap kelas dan pertemuan.")}
    <section class="panel">
      ${
        entries.length
          ? entries
              .map(
                ({ c, i, week, d }) =>
                  /* HTML */ `<article
                    class="meeting ${isTrialClass(c) ? "trial-course" : ""}"
                  >
                    <div class="course-label">
                      ${isTrialClass(c) ? "✦ UJI COBA · " : ""}PERTEMUAN ${week}
                    </div>
                    <h2>${esc(c.name)}</h2>
                    <p>
                      ${esc(c.schedule.find((m) => m.week === Number(week))?.topic || "")}
                    </p>
                    <p>
                      ${role === "mahasiswa" ? esc(d.reflections[0].learned) : `Nilai: ${d.grades.length}/${c.students} · Refleksi mahasiswa: ${d.reflections.length}/${c.students} · Refleksi dosen: ${d.teacher ? "Tersimpan" : "Belum diisi"}`}
                    </p>
                    ${role === "dosen" ? `<p>Rata-rata nilai: ${d.grades.length ? (d.grades.reduce((total, g) => total + g.nilai, 0) / d.grades.length).toFixed(1) : "Belum tersedia"}</p><p><span class="badge ${d.analysis ? "green" : ""}">${d.analysis ? "Analisis tersedia" : "Analisis belum dijalankan"}</span></p><p>Tindak lanjut: ${esc(d.recommendation || "Belum disimpan")}</p>` : ""}
                    <button
                      class="mini-btn"
                      data-history-class="${i}"
                      data-history-week="${week}"
                    >
                      Lihat pertemuan
                    </button>
                  </article>`,
              )
              .join("")
          : '<div class="empty"><h2>Belum ada riwayat.</h2><p>Refleksi, analisis, dan tindak lanjut tersimpan akan muncul di sini.</p><button class="primary" data-page="classes">Buka kelas</button></div>'
      }
    </section>`;
}
function storagePage() {
  return /* HTML */ `${heading("DATA TETAP TERSIMPAN", "Penyimpanan & cadangan", loginOptions.cloudDemo ? "Kelas dan hasil pembelajaran tersimpan di cloud demo bersama." : "Kelas dan hasil pembelajaran disimpan di server lokal.")}
    <div class="columns">
      <section class="panel">
        <span class="badge green"
          >Aktif ·
          ${loginOptions.cloudDemo ? "Cloud demo" : "SQLite lokal"}</span
        >
        <h2 style="margin-top:20px">Satu basis data untuk kelas Anda</h2>
        <p>
          ${loginOptions.cloudDemo ? "Kelas, RPS, refleksi, tindak lanjut, dan konfigurasi AI tersimpan terenkripsi di cloud. Semua pengunjung demo memakai kelas dan konfigurasi AI dosen yang sama." : "Kelas, RPS, refleksi, dan tindak lanjut tersimpan di database SQLite dalam folder .local. Data tetap ada setelah server dimulai ulang."}
        </p>
        <p id="database-info">Memuat informasi…</p>
        <div class="notice">
          ${loginOptions.cloudDemo ? "Ini ruang demo cloud bersama. Perubahan terlihat oleh pengunjung lain. Hindari data pribadi." : "Ini penyimpanan lokal, belum sinkronisasi cloud."}
          Data dipisahkan berdasarkan pemilik kelas dan keanggotaan. Cadangan
          ini hanya berisi kelas milik akun dosen Anda. API key tidak disertakan
          dalam cadangan.
        </div>
      </section>
      <section class="panel">
        <h2>Cadangan portabel</h2>
        <p>
          Ekspor data beserta PDF RPS ke satu berkas JSON untuk disimpan di
          lokasi lain.
        </p>
        <a
          class="primary"
          href="/api/storage/backup"
          download="sitakar-backup.json"
          >Unduh cadangan</a
        >
        <hr style="border:0;border-top:1px solid #ddd5ee;margin:25px 0" />
        <label for="restore-file">Pulihkan kelas dari cadangan</label
        ><input type="file" id="restore-file" accept=".json,application/json" />
        <p>
          Hanya kelas dengan ID yang belum ada yang ditambahkan. Kelas yang
          sudah tersedia tidak ditimpa. Maksimal
          ${loginOptions.cloudDemo ? "3" : "64"} MB.
        </p>
        <div id="restore-preview" role="status"></div>
      </section>
    </div>`;
}
function fileBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(Error("Berkas tidak dapat dibaca."));
    reader.readAsDataURL(file);
  });
}
function bindClassPages() {
  document
    .querySelectorAll("[data-week]")
    .forEach((b) => (b.onclick = () => switchWeek(+b.dataset.week)));
  if ($("#active-week"))
    $("#active-week").onchange = (e) => switchWeek(+e.target.value);
  document.querySelectorAll("[data-history-class]").forEach(
    (b) =>
      (b.onclick = () => {
        ci = +b.dataset.historyClass;
        setCourseWeek(courses[ci], +b.dataset.historyWeek);
        data[ci] = state();
        tab = "overview";
        go("meeting");
      }),
  );
  if ($("#rps-upload"))
    $("#rps-upload").onchange = async (e) => {
      const file = e.target.files[0];
      rpsDraft = null;
      $("#rps-review").innerHTML = "";
      if (!file) return;
      const status = $("#rps-status"),
        upload = e.target;
      upload.disabled = true;
      try {
        if (
          file.size > (loginOptions.cloudDemo ? 1 : 8) * 1024 * 1024 ||
          !file.name.toLowerCase().endsWith(".pdf")
        )
          throw Error(
            `Pilih PDF maksimal ${loginOptions.cloudDemo ? "1" : "8"} MB.`,
          );
        status.textContent = "Membaca RPS…";
        const result = await classRequest("rps/preview", {
          name: file.name,
          base64: await fileBase64(file),
        });
        if (!status.isConnected) return;
        rpsDraft = result.token;
        status.textContent = `${file.name} · ${result.pages} halaman`;
        $("#rps-review").innerHTML = rpsReview(result);
        bindReview();
      } catch (err) {
        if (status.isConnected) status.textContent = err.message;
      } finally {
        upload.disabled = false;
      }
    };
  if ($("#database-info"))
    classRequest("storage")
      .then((r) => {
        if ($("#database-info"))
          $("#database-info").textContent =
            `${r.classes} kelas · ${r.meetings} pertemuan memiliki data tersimpan.`;
      })
      .catch((e) => {
        if ($("#database-info")) $("#database-info").textContent = e.message;
      });
  if ($("#restore-file"))
    $("#restore-file").onchange = async (e) => {
      const f = e.target.files[0],
        box = $("#restore-preview");
      box.innerHTML = "";
      if (!f) return;
      try {
        if (f.size > (loginOptions.cloudDemo ? 3000000 : 64 * 1024 * 1024))
          throw Error("Cadangan melebihi batas ukuran penyimpanan.");
        const backup = JSON.parse(await f.text());
        if (
          backup.format !== "sitakar-backup" ||
          backup.version !== 1 ||
          !Array.isArray(backup.classes)
        )
          throw Error("Berkas bukan cadangan SiTAKAR.");
        box.innerHTML = /* HTML */ `<p>
            ${backup.classes.length} kelas dalam cadangan. Kelas yang sudah ada
            akan dilewati.
          </p>
          <button class="primary" id="confirm-restore">
            Pulihkan kelas yang belum ada
          </button>`;
        $("#confirm-restore").onclick = async (ev) => {
          ev.target.disabled = true;
          try {
            await saveQueue;
            const result = await classRequest("storage/restore", backup);
            await loadClasses();
            render();
            toast(
              `${result.added} kelas dipulihkan; ${result.skipped} kelas sudah ada.`,
            );
          } catch (err) {
            box.textContent = err.message;
          }
        };
      } catch (err) {
        box.textContent = err.message;
      }
    };
}
function switchWeek(week) {
  if (aiBusy)
    return toast("Tunggu analisis AI selesai sebelum mengganti pertemuan.");
  setCourseWeek(courses[ci], week);
  data[ci] = state();
  tab = "overview";
  render();
}
function bindReview() {
  const form = $("#class-form");
  if (!form.dataset.boundInput)
    form.addEventListener("input", (e) => {
      if (e.target.id !== "rps-verified") $("#rps-verified").checked = false;
      e.target.dataset.userEdited = "true";
      if (e.target.closest("[data-schedule-row]"))
        $("#schedule-editor").dataset.userEdited = "true";
    });
  form.dataset.boundInput = "true";
  bindRpsAI();
  form.querySelector("[data-page]").onclick = () => go("classes");
  function bindRemove() {
    form.querySelectorAll(".remove-meeting").forEach(
      (b) =>
        (b.onclick = () => {
          if (form.querySelectorAll("[data-schedule-row]").length === 1)
            return toast("Minimal satu pertemuan diperlukan.");
          b.closest("[data-schedule-row]").remove();
          $("#schedule-editor").dataset.userEdited = "true";
          $("#rps-verified").checked = false;
        }),
    );
  }
  bindRemove();
  $("#add-meeting").onclick = () => {
    $("#schedule-editor").dataset.userEdited = "true";
    const rows = [...form.querySelectorAll("[data-schedule-row]")];
    if (rows.length >= 32) return toast("Maksimal 32 pertemuan.");
    const used = rows.map((r) => +r.querySelector("[name=week]").value);
    let week = 1;
    while (used.includes(week)) week++;
    $("#schedule-editor").insertAdjacentHTML(
      "beforeend",
      scheduleInputs([{ week, topic: "", target: "" }]),
    );
    $("#rps-verified").checked = false;
    bindRemove();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const status = $("#class-status"),
      button = $("#save-class");
    button.disabled = true;
    status.textContent = "Menyimpan kelas dan RPS…";
    try {
      const fields = Object.fromEntries(new FormData(form));
      const schedule = [...form.querySelectorAll("[data-schedule-row]")].map(
        (r) => ({
          week: +r.querySelector("[name=week]").value,
          topic: r.querySelector("[name=topic]").value,
          target: r.querySelector("[name=target]").value,
        }),
      );
      const result = await classRequest("classes/create", {
        draftToken: rpsDraft,
        class: {
          ...fields,
          students: +fields.students,
          sks: +fields.sks,
          schedule,
        },
      });
      await loadClasses();
      ci = courses.findIndex((c) => c.id === result.class.id);
      rpsDraft = null;
      tab = "overview";
      go("meeting");
      toast("Kelas dan RPS berhasil disimpan.");
    } catch (err) {
      status.textContent = err.message;
      button.disabled = false;
    }
  };
}
