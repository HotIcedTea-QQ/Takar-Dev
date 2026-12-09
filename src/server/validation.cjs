const fail = (m, status = 400) => Object.assign(new Error(m), { status });
const empty = () => ({
  grades: [],
  teacher: "",
  reflections: [],
  analysis: null,
  recommendation: "",
});
function text(v, label, max = 5000, required = false) {
  if (typeof v !== "string" || v.length > max || (required && !v.trim()))
    throw fail(label + " tidak valid.");
  return v.trim();
}
function metadata(v) {
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw fail("Data kelas tidak valid.");
  const students = v.students,
    sks = v.sks;
  if (
    !Number.isInteger(students) ||
    students < 1 ||
    students > 200 ||
    !Number.isInteger(sks) ||
    sks < 1 ||
    sks > 20
  )
    throw fail("Jumlah mahasiswa 1–200 dan SKS 1–20.");
  if (
    !Array.isArray(v.schedule) ||
    v.schedule.length < 1 ||
    v.schedule.length > 32
  )
    throw fail("Rencana harus berisi 1–32 pertemuan.");
  const seen = new Set();
  const schedule = v.schedule
    .map((m) => {
      if (
        !m ||
        !Number.isInteger(m.week) ||
        m.week < 1 ||
        m.week > 32 ||
        seen.has(m.week)
      )
        throw fail("Nomor pertemuan tidak valid atau duplikat.");
      seen.add(m.week);
      return {
        week: m.week,
        topic: text(m.topic, "Topik", 1000, true),
        target: text(m.target, "Target", 3000, true),
      };
    })
    .sort((a, b) => a.week - b.week);
  return {
    name: text(v.name, "Nama mata kuliah", 150, true),
    code: text(v.code, "Kode/kelas", 100, true),
    program: text(v.program, "Program studi", 150, true),
    semester: text(v.semester, "Semester", 100, true),
    students,
    sks,
    description: text(v.description || "", "Deskripsi", 10000),
    outcomes: text(v.outcomes || "", "CPL/CPMK", 20000),
    schedule,
    demo: !!v.demo,
  };
}
function learning(v, students) {
  if (
    !v ||
    !Array.isArray(v.grades) ||
    v.grades.length > students ||
    !Array.isArray(v.reflections) ||
    v.reflections.length > students
  )
    throw fail("Data pertemuan tidak valid.");
  const seen = new Set();
  const grades = v.grades.map((r) => {
    if (!r || typeof r !== "object") throw fail("Baris nilai tidak valid.");
    const nim = text(r.nim, "NIM", 40, true);
    if (!/^[A-Za-z0-9.-]+$/.test(nim)) throw fail("Format NIM tidak valid.");
    if (
      seen.has(nim) ||
      typeof r.nilai !== "number" ||
      !Number.isFinite(r.nilai) ||
      r.nilai < 0 ||
      r.nilai > 100
    )
      throw fail("Nilai tidak valid atau NIM duplikat.");
    seen.add(nim);
    return { nim, nama: text(r.nama, "Nama", 200, true), nilai: r.nilai };
  });
  const reflections = v.reflections.map((r) => {
    if (!r || !Number.isInteger(r.rating) || r.rating < 1 || r.rating > 5)
      throw fail("Skala refleksi tidak valid.");
    return {
      learned: text(r.learned, "Refleksi", 3000, true),
      challenge: text(r.challenge, "Tantangan", 3000, true),
      support: text(r.support || "", "Dukungan", 1000),
      rating: r.rating,
      date: text(r.date || "", "Tanggal", 100),
    };
  });
  let analysis = null;
  if (v.analysis !== null && v.analysis !== undefined) {
    if (
      typeof v.analysis !== "object" ||
      Array.isArray(v.analysis) ||
      JSON.stringify(v.analysis).length > 40000
    )
      throw fail("Analisis tidak valid.");
    analysis = {};
    for (const k of [
      "average",
      "passed",
      "count",
      "below",
      "understanding",
      "reflections",
      "challenge",
      "teacher",
      "date",
      "aiText",
      "provider",
      "model",
    ])
      if (v.analysis[k] !== undefined) {
        if (
          !["string", "number"].includes(typeof v.analysis[k]) ||
          (typeof v.analysis[k] === "number" && !Number.isFinite(v.analysis[k]))
        )
          throw fail("Analisis tidak valid.");
        analysis[k] = v.analysis[k];
      }
  }
  return {
    grades,
    reflections,
    teacher: text(v.teacher || "", "Refleksi dosen", 5000),
    recommendation: text(v.recommendation || "", "Tindak lanjut", 3000),
    selectedRecommendation: text(
      v.selectedRecommendation || "",
      "Pilihan rekomendasi",
      3000,
    ),
    evaluation: text(v.evaluation || "", "Evaluasi tindak lanjut", 3000),
    analysis,
  };
}
function checkPdf(base64) {
  if (
    typeof base64 !== "string" ||
    base64.length > 12 * 1024 * 1024 ||
    !base64 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)
  )
    throw fail("PDF tidak valid atau melebihi 8 MB.");
  const bytes = Buffer.from(base64, "base64");
  if (
    bytes.length > 8 * 1024 * 1024 ||
    !bytes.subarray(0, 5).equals(Buffer.from("%PDF-"))
  )
    throw fail("Unggah berkas PDF maksimal 8 MB.");
  return bytes;
}

module.exports = { fail, empty, text, metadata, learning, checkPdf };
