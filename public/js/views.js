function dashboard() {
  const s = state(),
    student = role === "mahasiswa";
  return /* HTML */ `${heading("RUANG UNTUK BERTUMBUH", student ? "Halo, " + currentUser.name + "! 👋" : "Selamat datang kembali! 👋", student ? "Kenali proses belajarmu, satu refleksi setiap waktu." : "Mari ciptakan pembelajaran yang lebih bermakna hari ini.")}
    <section class="hero">
      <div>
        <span class="pill"
          >✦ &nbsp; Refleksi hari ini, inspirasi esok hari</span
        >
        <h2 style="margin-top:16px">
          Pembelajaran yang baik<br />dimulai dari
          <span style="color:var(--purple)">refleksi.</span>
        </h2>
        <p>
          ${student ? "Bagikan pengalaman belajarmu. Cerita kecilmu membantu kelas tumbuh bersama." : "Kenali proses belajar mahasiswa, temukan insight, dan rancang langkah berikutnya bersama SiTAKAR."}
        </p>
        ${btn(student ? "✧ &nbsp; Isi refleksi hari ini" : "✧ &nbsp; Tinjau pertemuan aktif", "active")}
      </div>
      <div class="art" aria-hidden="true">
        <div class="float one">✦ &nbsp; Ide baru bertumbuh</div>
        <div class="orb">✳</div>
        <div class="spark">✧</div>
        <div class="float two">✓ &nbsp; Setiap refleksi berarti</div>
      </div>
    </section>
    <section class="stats">
      ${[
        ["▦", courses.length, student ? "Kelas diikuti" : "Kelas aktif"],
        [
          "♧",
          student
            ? courses.reduce((n, c) => n + c.schedule.length, 0)
            : courses.reduce((n, c) => n + c.students, 0),
          student ? "Pertemuan dalam RPS" : "Total kapasitas kelas",
        ],
        [
          "✎",
          allLearning().reduce((a, x) => a + x.reflections.length, 0),
          "Refleksi tersimpan",
        ],
        [
          "✦",
          student
            ? allLearning().filter((x) => x.grades.length).length
            : allLearning().filter((x) => x.analysis).length,
          student ? "Pertemuan dengan nilai saya" : "Analisis tersimpan",
        ],
      ]
        .map(
          ([i, v, l]) =>
            /* HTML */ `<div class="stat">
              <div class="stat-icon">${i}</div>
              <div><strong>${v}</strong><span>${l}</span></div>
            </div>`,
        )
        .join("")}
    </section>
    <div class="columns">
      <section>
        <div class="section-head">
          <h2>
            ${student ? "Saatnya bercerita" : "Perlu ditindaklanjuti"}
            <span style="color:#aaa1bd;font-size:14px"
              >(${courses.length})</span
            >
          </h2>
          <button class="text-btn" data-page="classes">
            Lihat semua kelas
          </button>
        </div>
        <div class="panel">
          ${courses
            .slice(0, 2)
            .map((c, i) => meetingCard(c, i))
            .join("")}
        </div>
      </section>
      <section>
        <div class="section-head">
          <h2>Sudut refleksi</h2>
          <span>✧</span>
        </div>
        <div class="panel insight">
          <div class="insight-icon">✦</div>
          <h3>Lebih dari sekadar angka.</h3>
          <p>
            Nilai bercerita tentang hasil. Refleksi membantu kita memahami
            perjalanan di baliknya.
          </p>
          <div class="quote">
            “Apa satu hal yang dapat kita lakukan berbeda pada pertemuan
            berikutnya?”
          </div>
          ${btn("Jelajahi refleksi", "reflection", "secondary")}
        </div>
      </section>
    </div>`;
}
function meetingCard(c, i) {
  const d = data[i] || { grades: [], reflections: [], teacher: "" };
  const student = role === "mahasiswa";
  const pct = student
    ? d.reflections.length
      ? 100
      : 0
    : Math.round(
        ((d.grades.length / c.students +
          d.reflections.length / c.students +
          (d.teacher ? 1 : 0)) /
          3) *
          100,
      );
  return /* HTML */ `<article
    class="meeting ${isTrialClass(c) ? "trial-course" : ""}"
  >
    <div class="meeting-top">
      <div>
        <div class="course-label">
          ${isTrialClass(c) ? "✦ UJI COBA · " : ""}${esc(c.code)}
        </div>
        <h3>${esc(c.name)}</h3>
      </div>
      <span class="badge"
        >${student ? (d.reflections.length ? "Refleksi terkirim" : "Tulis refleksimu") : d.analysis ? "Analisis tersedia" : "Lengkapi data"}</span
      >
    </div>
    <p>Pertemuan ${c.activeWeek} · ${esc(c.topic)}</p>
    <div class="progress" aria-label="Kelengkapan data ${pct}%">
      <i style="width:${pct}%"></i>
    </div>
    <div class="meeting-bottom">
      <span
        >${student ? `Nilai saya: ${esc(d.grades[0]?.nilai ?? "Belum tersedia")} · Refleksi: ${d.reflections.length ? "Tersimpan" : "Belum diisi"}` : `▤ Nilai ${d.grades.length}/${c.students} · ♧ Refleksi ${d.reflections.length}/${c.students}`}</span
      ><button class="mini-btn" data-meeting="${i}">Buka pertemuan</button>
    </div>
  </article>`;
}
function meeting() {
  const c = courses[ci],
    s = state(),
    student = role === "mahasiswa";
  const tabs = student
    ? [
        ["overview", "Ringkasan & RPS"],
        ["student", "Refleksi saya"],
      ]
    : [
        ["overview", "Ringkasan & RPS"],
        ["grades", "Nilai mahasiswa"],
        ["student", "Refleksi mahasiswa"],
        ["teacher", "Refleksi dosen"],
        ["analysis", "Analisis"],
        ["recommendation", "Rekomendasi"],
      ];
  return /* HTML */ `${heading(c.code, c.name, "Pertemuan " + c.activeWeek + " · " + c.topic)}${meetingSelector()}
    ${isTrialClass(c) ? '<div class="notice trial-course"><strong>✦ Kelas uji coba · data fiktif</strong><p>Pertemuan 1 berisi 6 nilai, 6 refleksi mahasiswa, dan refleksi dosen. Tinjau setiap tab, lalu buka Analisis → Jalankan analisis AI untuk menyiapkan pertemuan 2. Aktifkan koneksi di Pengaturan AI terlebih dahulu jika belum terhubung.</p></div>' : ""}
    <div class="tabs" role="tablist">
      ${tabs.map(([id, name]) => `<button role="tab" aria-selected="${tab === id}" class="tab ${tab === id ? "active" : ""}" data-tab="${id}">${name}</button>`).join("")}
    </div>
    ${!student && ["overview", "teacher", "recommendation"].includes(tab) ? previousPlan() : ""}
    ${tab === "overview" ? rpsOverview() : tab === "grades" ? grades() : tab === "student" ? studentReflection() : tab === "teacher" ? teacherReflection() : tab === "analysis" ? analysis() : recommendations()}`;
}
function grades() {
  const s = state();
  return /* HTML */ `<section class="panel">
    <div class="section-head">
      <div>
        <h2>Nilai mahasiswa</h2>
        <p>Unggah CSV dari spreadsheet untuk menambahkan nilai.</p>
      </div>
      ${btn("Unduh template CSV", "template", "secondary")}
    </div>
    <div class="notice">
      Kolom wajib: <b>nim,nama,nilai</b>. Nilai 0–100, NIM unik, maksimal
      ${courses[ci].students} mahasiswa. Impor menggantikan daftar nilai kelas
      ini setelah Anda menyimpan.
    </div>
    <label for="csv">Pilih berkas nilai (.csv)</label
    ><input id="csv" type="file" accept=".csv,text/csv" />
    <div id="import-preview" aria-live="polite"></div>
    <div class="table-wrap" style="margin-top:24px">
      ${gradeTable(s.grades)}
    </div>
  </section>`;
}
function gradeTable(rows) {
  return rows.length
    ? /* HTML */ `<table>
        <thead>
          <tr>
            <th>NIM</th>
            <th>Nama mahasiswa</th>
            <th>Nilai</th>
            <th>Status demo ≥ 75</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) =>
                /* HTML */ `<tr>
                  <td>${esc(r.nim)}</td>
                  <td>${esc(r.nama)}</td>
                  <td><b>${r.nilai}</b></td>
                  <td>
                    <span class="badge ${r.nilai >= 75 ? "green" : ""}"
                      >${r.nilai >= 75 ? "Tercapai" : "Perlu penguatan"}</span
                    >
                  </td>
                </tr>`,
            )
            .join("")}
        </tbody>
      </table>`
    : '<div class="empty"><h3>Belum ada nilai</h3><p>Mulai dengan template CSV, lalu unggah hasilnya di sini.</p></div>';
}
function studentReflection() {
  const s = state();
  if (role === "dosen")
    return /* HTML */ `<section class="panel">
      <h2>Suara mahasiswa</h2>
      <p>
        ${s.reflections.length} refleksi terkirim dari ${courses[ci].students}
        mahasiswa.
      </p>
      ${
        s.reflections.length
          ? s.reflections
              .map(
                (r) =>
                  /* HTML */ `<article class="meeting">
                    <div class="section-head">
                      <h3>${esc(r.name)}</h3>
                      <span class="badge green">Pemahaman ${r.rating}/5</span>
                    </div>
                    <p><b>Yang dipahami:</b> ${esc(r.learned)}</p>
                    <p><b>Tantangan:</b> ${esc(r.challenge)}</p>
                    <p><b>Dukungan:</b> ${esc(r.support || "—")}</p>
                    <small>${esc(displayDate(r.date))}</small>
                  </article>`,
              )
              .join("")
          : '<div class="empty"><h3>Ruang cerita masih terbuka</h3><p>Mahasiswa yang disetujui dapat mengirim refleksi melalui akun masing-masing.</p></div>'
      }
    </section>`;
  const r = s.reflections[0];
  return /* HTML */ `<section class="panel">
    <h2>
      ${r ? "Refleksimu sudah tersimpan ✨" : "Bagaimana pengalaman belajarmu?"}
    </h2>
    <p>Tidak ada jawaban benar atau salah. Ceritakan dengan jujur.</p>
    ${r ? /* HTML */ `<div class="notice">Terkirim ${esc(displayDate(r.date))}. Anda dapat memperbarui refleksi di bawah ini.</div>` : ""}
    <form id="student-form">
      <label style="margin-top:22px"
        >Seberapa paham kamu dengan materi hari ini?</label
      >
      <div class="rating">
        ${["😕", "🙁", "🙂", "😊", "🤩"].map((e, i) => `<button type="button" class="${rating === i + 1 ? "selected" : ""}" data-rating="${i + 1}" aria-label="Pemahaman ${i + 1} dari 5" aria-pressed="${rating === i + 1}">${e}</button>`).join("")}
      </div>
      <div class="field">
        <label for="learned">Hal baru yang saya pahami</label
        ><textarea
          id="learned"
          required
          maxlength="3000"
          placeholder="Hari ini saya belajar tentang…"
        >
${esc(r?.learned || "")}</textarea>
      </div>
      <div class="field">
        <label for="challenge">Bagian yang masih terasa menantang</label
        ><textarea
          id="challenge"
          required
          maxlength="3000"
          placeholder="Saya masih ingin memahami…"
        >
${esc(r?.challenge || "")}</textarea>
      </div>
      <div class="field">
        <label for="support">Dukungan yang saya butuhkan (opsional)</label
        ><input
          id="support"
          maxlength="1000"
          value="${esc(r?.support || "")}"
          placeholder="Contoh tambahan, diskusi, atau latihan…"
        />
      </div>
      <button class="primary" type="submit">
        ${r ? "Perbarui" : "Kirim"} refleksi
      </button>
    </form>
  </section>`;
}
function teacherReflection() {
  return /* HTML */ `<section class="panel">
    <h2>Ruang refleksi dosen</h2>
    <p>
      Catat apa yang berjalan baik, kendala, dan perubahan untuk pertemuan
      berikutnya.
    </p>
    <form id="teacher-form" style="margin-top:24px">
      <div class="field">
        <label for="teacher">Catatan pelaksanaan pembelajaran</label
        ><textarea
          id="teacher"
          required
          maxlength="5000"
          style="min-height:200px"
          placeholder="Bagaimana keterlibatan mahasiswa? Strategi apa yang efektif? Apa yang perlu diperbaiki?"
        >
${esc(state().teacher)}</textarea>
      </div>
      <button class="primary">Simpan refleksi</button>
    </form>
  </section>`;
}
function analysis() {
  const s = state(),
    a = s.analysis;
  return /* HTML */ `<section class="panel">
    <div class="section-head">
      <div>
        <h2>Analisis pembelajaran</h2>
        <p>Membaca hasil dan pengalaman belajar secara berdampingan.</p>
      </div>
      ${btn(a ? "Perbarui analisis AI" : "Jalankan analisis AI", "analyze")}
    </div>
    <div class="notice">
      Analisis mengirim nilai tanpa nama/NIM, teks refleksi, dan konteks RPS ke
      penyedia AI yang Anda aktifkan. Periksa agar teks refleksi tidak memuat
      identitas pribadi. Hasil AI perlu ditinjau dosen.
      <button class="text-btn" data-page="ai">Pengaturan AI</button>
    </div>
    <p id="analysis-status" role="status"></p>
    ${
      a
        ? /* HTML */ `${
              a.aiText
                ? /* HTML */ `<div class="notice">
                      Hasil ${esc(a.provider)} · ${esc(a.model)}
                    </div>
                    <div class="ai-result">${esc(a.aiText)}</div>`
                : '<div class="notice">Hasil lama: simulasi lokal, bukan keluaran AI.</div>'
            }
            <div class="grid3">
              <div class="meeting">
                <div class="result-value">${esc(a.average)}</div>
                <p>Rata-rata dari ${esc(a.count)} nilai</p>
              </div>
              <div class="meeting">
                <div class="result-value">${esc(a.passed)}%</div>
                <p>Nilai mencapai ambang demo 75</p>
              </div>
              <div class="meeting">
                <div class="result-value">${esc(a.understanding)}/5</div>
                <p>Rata-rata pemahaman refleksi</p>
              </div>
            </div>
            <h3 style="margin-top:25px">Temuan dari tiga masukan</h3>
            <ul class="check-list">
              <li>
                ${esc(a.below)} mahasiswa dengan nilai di bawah 75 memerlukan
                penguatan.
              </li>
              <li>Tantangan mahasiswa: “${esc(a.challenge)}”</li>
              <li>Catatan dosen: “${esc(a.teacher)}”</li>
            </ul>
            <small
              >Dihitung ${esc(a.date)} · ${esc(a.count)}/${courses[ci].students}
              nilai, ${esc(a.reflections)}/${courses[ci].students}
              refleksi.</small
            >
            <div class="actions">
              ${btn("Lihat rekomendasi", "recommendation")}${btn("Unduh ringkasan", "export", "secondary")}
            </div>`
        : '<div class="empty"><div class="insight-icon" style="margin:0 auto 15px">✧</div><h3>Hubungkan data dengan cerita.</h3><p>Lengkapi ketiga masukan dan atur koneksi AI, lalu jalankan analisis.</p></div>'
    }
  </section>`;
}
function previousPlan() {
  const c = courses[ci];
  const previous = c.schedule.filter((m) => m.week < c.activeWeek).at(-1);
  const plan = previous && c.learning[previous.week];
  if (!plan?.recommendation) return "";
  return `<section class="panel previous-plan"><span class="badge green">Tindak lanjut pertemuan ${previous.week}</span><h2>Evaluasi penerapan pada pertemuan ${c.activeWeek}</h2><p class="ai-result">${esc(plan.recommendation)}</p><form id="evaluation-form"><label for="evaluation">Apa yang terlaksana, dampaknya, dan apa yang perlu diperbaiki?</label><textarea id="evaluation" maxlength="3000" required placeholder="Catat pelaksanaan dan bukti hasilnya…">${esc(state().evaluation || "")}</textarea><div class="actions"><button class="primary">Simpan evaluasi tindak lanjut</button></div></form></section>`;
}
function aiRecommendationOptions(text) {
  const section = text.match(
    /(?:^|\n)[^\n]*rekomendasi[^\n]*\n([\s\S]*)/i,
  )?.[1];
  if (!section) return [];
  return section
    .split(/(?:^|\n)\s*(?:\*\*)?\d+\s*[.)]\s*(?:\*\*)?/)
    .slice(1)
    .map((s) => s.trim())
    .filter((s) => s && s.length <= 3000)
    .slice(0, 3);
}
function recommendations() {
  const s = state();
  if (!s.analysis && !s.recommendation)
    return /* HTML */ `<section class="panel empty">
      <h2>Mulai dari memahami pembelajaran</h2>
      <p>Jalankan analisis terlebih dahulu untuk menyiapkan rekomendasi.</p>
      ${btn("Buka analisis", "analysis")}
    </section>`;
  let list =
    s.analysis?.below > 0
      ? [
          "Penguatan konsep dengan contoh kasus",
          "Diskusi berpasangan dan umpan balik",
          "Latihan bertahap sebelum tugas mandiri",
        ]
      : [
          "Tantangan penerapan konsep",
          "Diskusi berpasangan dan umpan balik",
          "Proyek mini kolaboratif",
        ];
  return /* HTML */ `<section class="panel">
    <h2>Langkah kecil berikutnya</h2>
    <p>
      Rencana tindak lanjut untuk RPS: ${esc(courses[ci].next)}. Keputusan tetap
      pada dosen.
    </p>
    ${
      s.analysis?.aiText
        ? /* HTML */ `<div class="notice">
              Tinjau hasil AI, pilih kegiatan di bawah, lalu sesuaikan rencana
              tindak lanjut.
            </div>
            <div class="ai-result">${esc(s.analysis.aiText)}</div>`
        : ""
    }
    <div class="grid3" style="margin-top:25px">
      ${(s.analysis?.aiText ? aiRecommendationOptions(s.analysis.aiText) : list)
        .map(
          (t, i) =>
            /* HTML */ `<article
              class="meeting recommendation-card ${s.selectedRecommendation === t ? "chosen" : ""}"
            >
              <div class="insight-icon">
                ${icon(["growth", "classes", "spark"][i])}
              </div>
              <h3>
                ${s.analysis?.aiText ? "Rekomendasi AI " + (i + 1) : esc(t)}
              </h3>
              <p>
                ${s.analysis?.aiText ? esc(t) : ["Awali pertemuan dengan aktivitas 15 menit dan satu pertanyaan pemantik.", "Bentuk pasangan untuk membahas kendala refleksi dan saling menjelaskan.", "Gunakan tugas kontekstual singkat sebagai jembatan ke materi berikutnya."][i]}
              </p>
              <button
                class="mini-btn"
                data-recommend="${esc(t)}"
                aria-pressed="${s.selectedRecommendation === t}"
              >
                ${icon("check")}
                ${s.selectedRecommendation === t ? "✓ Dipilih & tersimpan" : "Pilih kegiatan"}
              </button>
            </article>`,
        )
        .join("")}
    </div>
    ${s.analysis?.aiText && !aiRecommendationOptions(s.analysis.aiText).length ? '<p class="notice">Format rekomendasi AI belum dapat dipisahkan menjadi pilihan. Salin kegiatan yang Anda pilih dari hasil AI ke rencana di bawah.</p>' : ""}
    <p id="selected-recommendation" class="notice" role="status">
      ${s.selectedRecommendation ? "Pilihan tersimpan: " + esc(s.selectedRecommendation) : "Pilih kegiatan untuk mengisi rencana tindak lanjut."}
    </p>
    <form id="plan-form">
      <label for="plan">Sesuaikan rencana tindak lanjut</label
      ><textarea
        id="plan"
        required
        maxlength="3000"
        placeholder="Tuliskan kegiatan, waktu pelaksanaan, dan cara mengevaluasi hasilnya…"
      >
${esc(s.recommendation)}</textarea>
      <div class="actions">
        <button class="primary">Simpan tindak lanjut</button>
      </div>
    </form>
  </section>`;
}
