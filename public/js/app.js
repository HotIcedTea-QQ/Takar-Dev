const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let courses = [];
let data = {};
let role = "",
  page = "dashboard",
  ci = 0,
  tab = "overview",
  rating = 3,
  pending = [];
const state = () => learningState();
let textSize = "medium";
try {
  textSize = localStorage.getItem("sitakar-text-size") || "medium";
} catch {}
function applyTextSize(value) {
  textSize = ["small", "medium", "large"].includes(value) ? value : "medium";
  document.documentElement.dataset.textSize = textSize;
}
applyTextSize(textSize);
function settingsPage() {
  return `${heading("SESUAIKAN RUANG BELAJAR", "Pengaturan", "Atur kenyamanan membaca dan koneksi AI Anda.")}
    <section class="panel accessibility-settings"><h2>Aksesibilitas</h2><p>Pilih ukuran huruf yang nyaman. Pilihan berlaku pada perangkat ini dan tetap digunakan setelah refresh.</p>
    <fieldset class="text-size-options"><legend>Ukuran huruf</legend>${[
      ["small", "Kecil"],
      ["medium", "Sedang"],
      ["large", "Besar"],
    ]
      .map(
        ([value, label]) =>
          `<label><input type="radio" name="text-size" value="${value}" ${textSize === value ? "checked" : ""} /><span>${label}</span></label>`,
      )
      .join("")}</fieldset>
    <p class="text-size-preview">Pembelajaran yang baik dimulai dari refleksi.</p><p id="text-size-status" role="status"></p></section>
    ${role === "dosen" ? aiSettings() : ""}`;
}
function navigationKey() {
  return currentUser
    ? `sitakar-navigation:${currentUser.isDemo ? "demo" : "main"}:${currentUser.id}`
    : null;
}
function rememberNavigation() {
  const key = navigationKey();
  if (!key) return;
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({
        page,
        classId: courses[ci]?.id,
        week: courses[ci]?.activeWeek,
        tab,
      }),
    );
  } catch {
    /* Navigation still works if browser storage is unavailable. */
  }
}
function restoreNavigation() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(navigationKey()) || "null");
    if (!saved) return;
    const allowed = ["dashboard", "classes", "history", "meeting"];
    allowed.push("settings");
    if (saved.page === "ai") saved.page = "settings";
    if (role === "dosen") allowed.push("storage", "new-class");
    if (!allowed.includes(saved.page)) return;
    page = saved.page;
    const index = courses.findIndex((c) => c.id === saved.classId);
    if (index >= 0) {
      ci = index;
      if (courses[ci].schedule.some((m) => m.week === saved.week))
        setCourseWeek(courses[ci], saved.week);
      const tabs =
        role === "dosen"
          ? [
              "overview",
              "grades",
              "student",
              "teacher",
              "analysis",
              "recommendation",
            ]
          : ["overview", "student"];
      tab = tabs.includes(saved.tab) ? saved.tab : "overview";
      data[ci] = state();
      rating = state().reflections[0]?.rating || 3;
    } else if (page === "meeting") page = "classes";
  } catch {
    /* Ignore stale or malformed navigation data. */
  }
}
function displayDate(value) {
  const date = new Date(value);
  return /^\d{4}-\d{2}-\d{2}T/.test(value || "") &&
    !Number.isNaN(date.getTime())
    ? date.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB"
    : value || "—";
}
async function save(index = ci, week = courses[index]?.activeWeek) {
  return persistLearning(index, week);
}
function toast(t) {
  $("#toast").textContent = t;
  $("#toast").classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("#toast").classList.remove("show"), 3500);
}
const icon = (name) =>
  `<img class="sitakar-icon" src="/assets/icons/${name}.svg" alt="" aria-hidden="true" />`;
const brand = () =>
  `<div class="brand"><span class="brand-icon">${icon("growth")}</span><span>Si<em>TAKAR</em></span></div>`;
const uni = () =>
  '<div class="university"><img src="assets/unesa.png" alt="Logo UNESA"><span>UNIVERSITAS NEGERI SURABAYA<br><b>#satulangkahdidepan</b></span></div>';
const btn = (text, action, cls = "primary") =>
  `<button class="${cls}" data-action="${action}">${["analyze", "analysis", "recommendation"].includes(action) ? icon("spark") : ""}${text}</button>`;
function go(p) {
  page = p === "ai" ? "settings" : p;
  render();
  document.querySelector(".page-content")?.scrollTo(0, 0);
}
function openMeeting(id = ci) {
  if (!courses.length) return go("classes");
  ci = Number(id);
  tab = "overview";
  go("meeting");
}
function render() {
  if (!classesReady) return;
  if (!role) {
    renderLogin();
    return;
  }
  const student = role === "mahasiswa";
  rememberNavigation();
  let nav = [
    ["dashboard", "◫", "Dashboard"],
    ["classes", "▦", student ? "Kelas Saya" : "Kelas"],
    ["history", "◷", student ? "Riwayat Refleksi" : "Riwayat Pembelajaran"],
  ];
  nav.push(["settings", "⚙", "Pengaturan"]);
  $("#app").innerHTML = /* HTML */ `<div class="shell">
    <aside class="sidebar">
      ${brand()}
      <div class="tagline">Tumbuh dari refleksi.</div>
      <div class="nav-label">RUANG BELAJAR</div>
      <nav aria-label="Navigasi utama">
        ${nav.map(([p, i, n]) => /* HTML */ `<button class="nav-item ${page === p || (p === "classes" && ["meeting", "new-class", "storage"].includes(page)) ? "active" : ""}" data-page="${p}"><span class="nav-icon" aria-hidden="true">${icon(p)}</span><span class="nav-full">${n}</span><span class="nav-short">${p === "history" ? "Riwayat" : p === "classes" ? "Kelas" : p === "ai" ? "AI" : n}</span></button>`).join("")}
      </nav>
      <div class="side-note">
        <span>✦</span>
        <h3 style="margin-top:10px">Langkah kecil,<br />dampak besar.</h3>
        <p>Setiap refleksi adalah awal pembelajaran yang lebih baik.</p>
      </div>
      ${uni()}
    </aside>
    <main class="main">
      <header class="topbar">
        <span class="breadcrumb"
          >Ruang ${student ? "Mahasiswa" : "Dosen"} &nbsp; / &nbsp;
          ${page === "meeting" ? "Detail Pertemuan" : { "new-class": "Tambah kelas", storage: "Penyimpanan" }[page] || nav.find((x) => x[0] === page)?.[2] || "Dashboard"}</span
        ><span class="mobile-brand">SiTAKAR</span>
        <div class="profile" title="User ID: ${esc(currentUser.id)}">
          <span class="pill"
            >${currentUser.isDemo ? "Mode demo" : student ? "Mahasiswa" : "Dosen"}</span
          >
          <div class="avatar">
            ${esc(currentUser.name.slice(0, 2).toUpperCase())}
          </div>
          <div>
            <strong>${esc(currentUser.name)}</strong
            ><small>${student ? "Mahasiswa" : "Dosen"} · UNESA</small>
          </div>
          <button
            class="icon-btn"
            data-action="logout"
            aria-label="Keluar akun"
            title="Keluar"
          >
            ⏻
          </button>
        </div>
      </header>
      <div class="page-content">
        ${page === "dashboard" ? dashboard() : page === "classes" ? classesPage() : page === "new-class" ? newClassPage() : page === "storage" ? storagePage() : page === "meeting" ? meeting() : page === "settings" ? settingsPage() : historyPage()}
      </div>
      <footer>
        <span>© 2026 SiTAKAR · Universitas Negeri Surabaya</span
        ><span><span id="storage-indicator">${esc(storageMessage)}</span></span>
      </footer>
    </main>
  </div>`;
  bind();
}
function heading(eyebrow, title, subtitle) {
  return /* HTML */ `<div class="page-heading">
    <div>
      <div class="eyebrow">${esc(eyebrow)}</div>
      <h1>${esc(title)}</h1>
      <p>${esc(subtitle)}</p>
    </div>
    <span class="pill"
      >✧ &nbsp;
      ${page === "meeting" ? esc(courses[ci]?.semester || "") : "Ruang pembelajaran"}</span
    >
  </div>`;
}
