const { randomBytes } = require("node:crypto");
const SCENARIO_ID = "demo-refleksi-berikutnya";

// Entirely fictional learners; the first account is the public student demo.
const samples = [
  [
    "Mahasiswa Demo",
    "999000001",
    62,
    2,
    "Penguatan dapat meningkatkan frekuensi perilaku.",
    "Saya masih menyamakan penguatan negatif dengan hukuman.",
    "Tabel perbandingan dan contoh situasi kelas.",
  ],
  [
    "Alya Demo",
    "999000002",
    68,
    3,
    "Penguatan positif menambahkan stimulus menyenangkan.",
    "Sulit menentukan kapan stimulus dihilangkan atau diberikan.",
    "Latihan klasifikasi dengan pembahasan langsung.",
  ],
  [
    "Bima Demo",
    "999000003",
    85,
    4,
    "Penguatan negatif menghilangkan stimulus yang tidak menyenangkan.",
    "Belum yakin bagaimana menerapkan teori untuk siswa dengan kebutuhan berbeda.",
    "Studi kasus dalam kelompok kecil.",
  ],
  [
    "Citra Demo",
    "999000004",
    58,
    2,
    "Perilaku dapat dipelajari melalui hubungan stimulus dan respons.",
    "Penjelasan terlalu cepat dan saya belum memahami beda penguatan dan hukuman.",
    "Ringkasan visual dan contoh yang dikerjakan bertahap.",
  ],
  [
    "Damar Demo",
    "999000005",
    78,
    4,
    "Umpan balik segera membantu pembentukan kebiasaan belajar.",
    "Sulit menjelaskan alasan pemilihan strategi pada kasus baru.",
    "Diskusi berpasangan sebelum menjawab.",
  ],
  [
    "Eka Demo",
    "999000006",
    90,
    5,
    "Saya dapat membedakan empat konsekuensi perilaku berdasarkan efek dan stimulusnya.",
    "Ingin memahami hubungan behaviorisme dengan proses berpikir siswa.",
    "Kasus lebih menantang dan jembatan ke teori kognitif.",
  ],
];

async function seedScenario(store, users) {
  if (!store.list(users.dosen).some((c) => c.id === SCENARIO_ID)) {
    store.restore(
      {
        format: "sitakar-backup",
        version: 1,
        classes: [
          {
            id: SCENARIO_ID,
            name: "Teori Belajar · Uji Coba Refleksi",
            code: "DEMO-REFLEKSI",
            program: "S1 Teknologi Pendidikan",
            semester: "Ganjil 2026/2027 · Data fiktif",
            students: samples.length,
            sks: 2,
            demo: true,
            description:
              "Kelas uji coba dengan data fiktif untuk menghasilkan masukan bagi pertemuan berikutnya.",
            outcomes:
              "Menganalisis teori belajar dan merancang strategi pembelajaran berdasarkan bukti refleksi.",
            schedule: [
              {
                week: 1,
                topic: "Behaviorisme: penguatan dan hukuman",
                target:
                  "Membedakan penguatan positif, penguatan negatif, dan hukuman pada kasus pembelajaran.",
              },
              {
                week: 2,
                topic: "Teori kognitif dan pemrosesan informasi",
                target:
                  "Merancang aktivitas belajar dengan memperhatikan perhatian, memori kerja, dan pengetahuan awal; menghubungkannya dengan kasus behaviorisme.",
              },
              {
                week: 3,
                topic: "Konstruktivisme dalam pembelajaran",
                target:
                  "Merancang kegiatan konstruksi pengetahuan melalui diskusi dan pemecahan masalah.",
              },
            ],
            learning: {
              1: {
                grades: samples.map(([nama, nim, nilai]) => ({
                  nama,
                  nim,
                  nilai,
                })),
                reflections: [],
                teacher:
                  "Data uji coba fiktif. Pertemuan 1 berlangsung 100 menit: ceramah 50 menit, diskusi kasus 30 menit, dan kuis 20 menit. Tiga dari enam mahasiswa memperoleh nilai di bawah 75. Jawaban kuis menunjukkan kebingungan antara penguatan negatif dan hukuman. Saat diskusi, dua mahasiswa dominan; mahasiswa lain lebih aktif setelah diberi waktu berpikir berpasangan. Contoh sehari-hari membantu, tetapi pembahasan terakhir terlalu cepat. Pertemuan 2 membahas teori kognitif dan pemrosesan informasi. Saya ingin mengawali dengan penguatan konsep 15 menit, lalu menjembatani ke perhatian dan memori kerja. Mohon usulkan aktivitas bertahap, pembagian waktu 100 menit, diferensiasi untuk mahasiswa yang sudah paham, serta asesmen formatif singkat.",
                analysis: null,
                recommendation: "",
              },
            },
          },
        ],
      },
      users.dosen,
    );
  }
  for (const [name, nim, , rating, learned, challenge, support] of samples) {
    const email = `${nim}@demo.sitakar.invalid`;
    const student =
      nim === users.mahasiswa.nim
        ? users.mahasiswa
        : store.auth.findEmail(email) ||
          (await store.auth.register({
            name,
            nim,
            email,
            role: "mahasiswa",
            password: randomBytes(32).toString("hex"),
          }));
    const course = store.one(SCENARIO_ID, users.dosen);
    store.join(course.joinCode, student);
    const pending = store
      .one(SCENARIO_ID, users.dosen)
      .enrollments.find(
        (e) => e.userId === student.id && e.status === "pending",
      );
    if (pending)
      store.approve(SCENARIO_ID, pending.id, "approved", users.dosen);
    const current = store.one(SCENARIO_ID, student);
    if (!current.learning[1]?.reflections.length) {
      store.reflect(
        SCENARIO_ID,
        1,
        { rating, learned, challenge, support },
        current.versions[1],
        student,
      );
    }
  }
}
module.exports = { seedScenario, SCENARIO_ID };
