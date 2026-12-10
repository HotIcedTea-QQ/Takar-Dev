const fs = require("node:fs");
const dir = "docs/diagrams";
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function diagram(name, title, height, draw) {
  let shapes = [],
    lines = [];
  const label = (x, y, text, size = 19) =>
    `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}">${text
      .split("|")
      .map((s, i) => `<tspan x="${x}" y="${y + i * 25}">${esc(s)}</tspan>`)
      .join("")}</text>`;
  const actor = (x, y, name) => {
    shapes.push(
      `<g fill="none" stroke="#334155" stroke-width="3"><circle cx="${x}" cy="${y - 54}" r="18"/><path d="M${x} ${y - 36}V${y + 17}M${x - 33} ${y - 16}H${x + 33}M${x} ${y + 17}L${x - 27} ${y + 55}M${x} ${y + 17}L${x + 27} ${y + 55}"/></g>` +
        label(x, y + 87, name),
    );
  };
  const uc = (x, y, text) =>
    shapes.push(
      `<ellipse cx="${x}" cy="${y}" rx="180" ry="45" fill="#fff" stroke="#64748b" stroke-width="1.8"/>` +
        label(x, y - (text.includes("|") ? 6 : -6), text),
    );
  const line = (pts, rel) => {
    lines.push(
      `<polyline points="${pts}" fill="none" stroke="${rel ? "#7c3aed" : "#64748b"}" stroke-width="1.6" ${rel ? 'stroke-dasharray="7 5"' : ""}/>`,
    );
  };
  const relation = (pts, x, y, type) => {
    line(pts, true);
    const points = pts.split(" ").map((p) => p.split(",").map(Number));
    const [ex, ey] = points.at(-1);
    const [px, py] = points.at(-2);
    const angle = Math.atan2(ey - py, ex - px);
    const bx = ex - 13 * Math.cos(angle),
      by = ey - 13 * Math.sin(angle);
    const dx = 6 * Math.sin(angle),
      dy = 6 * Math.cos(angle);
    shapes.push(
      `<path d="M${bx + dx} ${by - dy}L${ex} ${ey}L${bx - dx} ${by + dy}" fill="none" stroke="#7c3aed" stroke-width="2"/>`,
    );
    shapes.push(
      `<rect x="${x - 65}" y="${y - 19}" width="130" height="27" fill="#f8fafc"/>` +
        label(x, y, `«${type}»`, 17),
    );
  };
  draw({ actor, uc, line, relation, label, shapes });
  fs.writeFileSync(
    `${dir}/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="${height}" viewBox="0 0 1400 ${height}" role="img" aria-labelledby="title"><title id="title">${esc(title)}</title><defs><marker id="arrow" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto"><path d="M2 2L10 6L2 10" fill="none" stroke="#7c3aed" stroke-width="1.5"/></marker></defs><rect width="1400" height="${height}" fill="white"/><g font-family="Arial, sans-serif" fill="#1e293b"><rect x="230" y="30" width="940" height="${height - 60}" rx="4" fill="#f8fafc" stroke="#334155" stroke-width="2"/>${label(700, 68, "Sistem SiTAKAR — " + title, 23)}${lines.join("")}${shapes.join("")}</g></svg>\n`,
  );
}
diagram(
  "use-case-akses",
  "Akses dan preferensi",
  650,
  ({ actor, uc, line, relation }) => {
    actor(100, 350, "Dosen");
    actor(1300, 350, "Mahasiswa");
    uc(700, 145, "Masuk dengan Google");
    uc(700, 285, "Verifikasi identitas|dan tentukan peran");
    uc(700, 420, "Masuk sebagai akun demo");
    uc(700, 550, "Atur ukuran huruf");
    for (const y of [145, 420, 550]) {
      line(`133,334 520,${y}`);
      line(`1267,334 880,${y}`);
    }
    relation("700,190 700,240", 775, 220, "include");
  },
);
diagram(
  "use-case-kelas",
  "Kelas dan data pembelajaran",
  820,
  ({ actor, uc, line, relation }) => {
    actor(100, 420, "Dosen");
    actor(1300, 420, "Mahasiswa");
    uc(450, 155, "Buat kelas dari RPS");
    uc(950, 155, "Tinjau dan verifikasi|isian RPS");
    uc(450, 340, "Setujui peserta kelas");
    uc(950, 340, "Ajukan bergabung kelas");
    uc(450, 525, "Impor nilai mahasiswa");
    uc(950, 525, "Lihat nilai dan|refleksi sendiri");
    uc(450, 710, "Ekspor atau|pulihkan kelas");
    uc(950, 710, "Isi atau perbarui|refleksi mahasiswa");
    for (const y of [155, 340, 525, 710]) line(`133,404 270,${y}`);
    for (const y of [340, 525, 710]) line(`1267,404 1130,${y}`);
    relation("630,155 770,155", 700, 137, "include");
  },
);
diagram(
  "use-case-ai",
  "Konfigurasi dan bantuan AI",
  880,
  ({ actor, uc, line, relation, shapes }) => {
    actor(100, 420, "Dosen");
    // A non-human actor is represented by a UML actor rectangle and stereotype.
    const external =
      '<rect x="1220" y="355" width="165" height="120" rx="3" fill="white" stroke="#334155" stroke-width="2"/><text x="1302" y="388" text-anchor="middle" font-size="17">«system»</text><text x="1302" y="419" text-anchor="middle" font-size="19">Penyedia AI</text><text x="1302" y="450" text-anchor="middle" font-size="16">Gemini / OpenAI</text>';
    uc(450, 155, "Konfigurasi AI");
    uc(950, 155, "Ambil model, tes koneksi,|dan simpan konfigurasi");
    uc(450, 380, "Analisis pembelajaran");
    uc(950, 380, "Validasi akses dan|masukan analisis");
    uc(950, 565, "Minta analisis|ke penyedia AI");
    uc(450, 755, "Bantu isi RPS dengan AI");
    uc(950, 755, "Buat kelas dari RPS");
    for (const y of [155, 380, 755]) line(`133,404 270,${y}`);
    relation("630,155 770,155", 700, 137, "include");
    relation("630,380 770,380", 700, 362, "include");
    relation("450,425 450,565 770,565", 650, 547, "include");
    relation("630,755 770,755", 700, 737, "extend");
    line("1220,385 1200,385 1200,155 1130,155");
    line("1220,445 1200,445 1200,565 1130,565");
    // Provider also supports optional RPS assistance through a dedicated bottom lane.
    line("1302,475 1302,835 450,835 450,800");
    // Append actor after edges so its label stays legible.
    shapes.push(external);
  },
);
diagram(
  "use-case-tindak-lanjut",
  "Refleksi dosen dan tindak lanjut",
  780,
  ({ actor, uc, line, relation }) => {
    actor(100, 400, "Dosen");
    uc(450, 150, "Isi catatan dosen");
    uc(450, 340, "Susun rencana|tindak lanjut");
    uc(950, 340, "Simpan rencana|tindak lanjut");
    uc(950, 150, "Pilih alternatif|rekomendasi");
    uc(450, 530, "Evaluasi rencana pada|pertemuan berikutnya");
    uc(450, 690, "Tinjau riwayat|pembelajaran");
    for (const y of [150, 340, 530, 690]) line(`133,384 270,${y}`);
    relation("630,340 770,340", 700, 322, "include");
    relation("770,150 700,150 700,260 450,260 450,295", 600, 242, "extend");
  },
);
