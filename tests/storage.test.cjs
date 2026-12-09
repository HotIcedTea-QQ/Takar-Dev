const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const { createStore, empty } = require("../src/server/storage.cjs");
const { extractFields } = require("../src/server/rps.cjs");
const { account } = require("./fixtures.cjs");
const course = {
  name: "Teori Belajar",
  code: "8320702111 - UJI",
  program: "S1 Pendidikan Teknologi Informasi",
  semester: "Ganjil 2026/2027",
  students: 36,
  sks: 2,
  schedule: [
    { week: 1, topic: "Konsep belajar", target: "Memahami konsep belajar" },
    { week: 2, topic: "Behaviorisme", target: "Memahami behaviorisme" },
  ],
};
test("SQLite persists class, PDF and independent meetings across restart", async () => {
  fs.mkdirSync(path.join(__dirname, "../tmp"), { recursive: true });
  const dir = fs.mkdtempSync(path.join(__dirname, "../tmp", "storage-test-"));
  const file = path.join(dir, "test.sqlite");
  let store = createStore(file);
  const user = await store.auth.register(account("persist"));
  const pdf = Buffer.from("%PDF-1.4\nfixture");
  const c = store.create(course, pdf, "RPS.pdf", user);
  store.save(
    c.id,
    1,
    {
      ...empty(),
      teacher: "Refleksi pertemuan pertama",
      selectedRecommendation: "Diskusi berpasangan",
      recommendation: "Diskusi kasus selama 15 menit",
    },
    0,
    user,
  );
  store.save(
    c.id,
    2,
    {
      ...empty(),
      teacher: "Refleksi pertemuan kedua",
      evaluation: "Diskusi terlaksana, cek pemahaman meningkat",
    },
    0,
    user,
  );
  store.close();
  store = createStore(file);
  try {
    const saved = store.one(c.id, user);
    assert.equal(saved.learning[1].teacher, "Refleksi pertemuan pertama");
    assert.equal(saved.learning[2].teacher, "Refleksi pertemuan kedua");
    assert.equal(
      saved.learning[1].selectedRecommendation,
      "Diskusi berpasangan",
    );
    assert.equal(
      saved.learning[1].recommendation,
      "Diskusi kasus selama 15 menit",
    );
    assert.equal(
      saved.learning[2].evaluation,
      "Diskusi terlaksana, cek pemahaman meningkat",
    );
    assert.deepEqual(Buffer.from(store.pdf(c.id, user).pdf), pdf);
    assert.throws(() => store.save(c.id, 1, empty(), 0, user), /tab lain/);
    assert.throws(() => store.save(c.id, 99, empty(), 0, user), /Pertemuan/);
    assert.throws(
      () => store.create(course, pdf, "RPS.pdf", user),
      /sudah digunakan/,
    );
  } finally {
    store.close();
  }
});
test("backup restoration is atomic and never overwrites existing classes", async () => {
  const a = createStore(":memory:"),
    b = createStore(":memory:");
  const user = await a.auth.register(account("backup")),
    other = await b.auth.register(account("restore"));
  try {
    const c = a.create(
      course,
      Buffer.from("%PDF-1.4\nfixture"),
      "RPS.pdf",
      user,
    );
    a.save(c.id, 1, { ...empty(), teacher: "Tersimpan" }, 0, user);
    const backup = a.export(user);
    assert.deepEqual(b.restore(backup, other), { added: 1, skipped: 0 });
    assert.equal(b.one(c.id, other).learning[1].teacher, "Tersimpan");
    assert.deepEqual(b.restore(backup, other), { added: 0, skipped: 1 });
    const bad = structuredClone(backup);
    bad.classes = [
      {
        ...backup.classes.find((x) => x.id === c.id),
        id: "new-good",
        code: "NEW-GOOD",
      },
      {
        ...backup.classes.find((x) => x.id === c.id),
        id: "new-bad",
        code: "NEW-BAD",
        sks: 0,
      },
    ];
    assert.throws(() => b.restore(bad, other));
    assert.throws(() => b.one("new-good", other));
  } finally {
    a.close();
    b.close();
  }
});
test("RPS extraction reads metadata and sequential targets without inventing missing fields", () => {
  const result = extractFields(
    "Universitas Negeri Surabaya\nS1 Pendidikan Teknologi Informasi\nMATA KULIAH (MK)\tKODE\tBOBOT (sks)\nTeori Belajar\t8320702111\t2\t5 November 2026\n(1)\t(2)\n1\tMemahami konsep\nbelajar\n1. Indikator\n2\tMemahami behaviorisme\n1. Indikator\n",
  );
  assert.equal(result.name, "Teori Belajar");
  assert.equal(result.sks, "2");
  assert.equal(result.schedule.length, 2);
  assert.equal(result.schedule[0].target, "Memahami konsep belajar");
  assert.equal(extractFields("PDF hasil scan").name, "");
});
