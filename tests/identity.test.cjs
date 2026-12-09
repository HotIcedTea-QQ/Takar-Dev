const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");
const {
  createStore,
  empty,
  metadata,
  learning,
} = require("../src/server/storage.cjs");
const { course, pdf, account, reflection } = require("./fixtures.cjs");

test("identities, membership approval, private records and optimistic versions", async () => {
  const store = createStore(":memory:");
  try {
    const owner = await store.auth.register(account("owner"));
    const other = await store.auth.register(account("other"));
    const alice = await store.auth.register(
      account("alice", "mahasiswa", "1001"),
    );
    const bob = await store.auth.register(account("bob", "mahasiswa", "1002"));
    const c = store.create(course, pdf, "RPS.pdf", owner);
    assert.match(owner.id, /^[0-9a-f-]{36}$/);
    assert.match(c.schedule[0].id, /^[0-9a-f-]{36}$/);
    assert.notEqual(c.schedule[0].id, c.schedule[1].id);
    assert.deepEqual(store.list(other), []);
    for (const stranger of [other, alice]) {
      assert.throws(() => store.one(c.id, stranger), /diakses/);
      assert.throws(() => store.pdf(c.id, stranger), /diakses/);
      assert.throws(() => store.save(c.id, 1, empty(), 0, stranger), /diakses/);
    }
    assert.equal(store.join(c.joinCode, alice).status, "pending");
    assert.deepEqual(store.list(alice), []);
    const req = store.one(c.id, owner).enrollments[0];
    assert.throws(
      () => store.approve(c.id, req.id, "approved", other),
      /diakses/,
    );
    store.save(
      c.id,
      1,
      {
        ...empty(),
        grades: [
          { nim: "1001", nama: "Alice", nilai: 88 },
          { nim: "1002", nama: "Bob", nilai: 65 },
        ],
        teacher: "Catatan privat dosen",
      },
      0,
      owner,
    );
    store.approve(c.id, req.id, "approved", owner);
    assert.equal(store.list(alice).length, 1);
    assert.equal(store.one(c.id, alice).learning[1].teacher, "");
    assert.deepEqual(
      store.one(c.id, alice).learning[1].grades.map((g) => g.nilai),
      [88],
    );
    const gradeId = store.one(c.id, owner).learning[1].grades[0].id;
    const sent = store.reflect(
      c.id,
      1,
      { ...reflection, userId: bob.id },
      1,
      alice,
    );
    let state = store.one(c.id, owner).learning[1];
    assert.equal(state.reflections[0].userId, alice.id);
    assert.equal(state.reflections[0].name, "alice");
    assert.equal(state.grades[0].id, gradeId);
    assert.throws(
      () => store.reflect(c.id, 1, reflection, 1, alice),
      /berubah/,
    );
    const updated = store.reflect(
      c.id,
      1,
      { ...reflection, learned: "Lebih paham" },
      2,
      alice,
    );
    assert.equal(updated.id, sent.id);
    assert.equal(store.one(c.id, owner).learning[1].reflections.length, 1);
    store.join(c.joinCode, bob);
    const bobRequest = store
      .one(c.id, owner)
      .enrollments.find((e) => e.userId === bob.id);
    store.approve(c.id, bobRequest.id, "approved", owner);
    assert.deepEqual(store.one(c.id, bob).learning[1].reflections, []);
    assert.deepEqual(
      store.one(c.id, bob).learning[1].grades.map((g) => g.nilai),
      [65],
    );
    state = store.one(c.id, owner).learning[1];
    store.save(c.id, 1, { ...state, reflections: [] }, 3, owner);
    assert.equal(store.one(c.id, owner).learning[1].reflections[0].id, sent.id);
    assert.equal(store.one(c.id, owner).learning[1].grades[0].id, gradeId);
    assert.throws(() => store.export(alice), /dosen/);
    assert.equal(store.export(other).classes.length, 0);
    const otherClass = store.create(course, pdf, "RPS.pdf", other);
    assert.notEqual(otherClass.id, c.id);
    assert.equal(store.export(owner).classes.length, 1);
  } finally {
    store.close();
  }
});

test("account validation, unique email/NIM and password authentication", async () => {
  const store = createStore(":memory:");
  try {
    await assert.rejects(
      store.auth.register(account("student", "mahasiswa", "1")),
      /pertama/,
    );
    const user = await store.auth.register(account("owner"));
    await assert.rejects(
      store.auth.register({ ...account("owner"), email: "OWNER@EXAMPLE.TEST" }),
      /terdaftar/,
    );
    await store.auth.register(account("student", "mahasiswa", "1001"));
    await assert.rejects(
      store.auth.register(account("student2", "mahasiswa", "1001")),
      /terdaftar/,
    );
    await assert.rejects(
      store.auth.register({ ...account("invalid"), password: "123" }),
      /10–128/,
    );
    await assert.rejects(
      store.auth.register({ ...account("invalid"), role: "admin" }),
      /Peran/,
    );
    await assert.rejects(
      store.auth.login({ ...account("owner"), password: "incorrect-password" }),
      /salah/,
    );
    const logged = await store.auth.login({
      ...account("owner"),
      email: "OWNER@EXAMPLE.TEST",
    });
    assert.equal(logged.id, user.id);
    assert.equal(logged.password_hash, undefined);
  } finally {
    store.close();
  }
});

test("invalid nested inputs are rejected before writes", async () => {
  for (const change of [
    { students: true },
    { sks: "2" },
    { schedule: [null] },
    { schedule: [course.schedule[0], course.schedule[0]] },
    { name: " " },
  ])
    assert.throws(() => metadata({ ...course, ...change }));
  for (const grades of [
    [null],
    [{ nim: "1", nama: "A", nilai: 101 }],
    [
      { nim: "1", nama: "A", nilai: 80 },
      { nim: "1", nama: "A", nilai: 90 },
    ],
  ])
    assert.throws(() => learning({ ...empty(), grades }, 36));
  assert.throws(() => learning({ ...empty(), reflections: [null] }, 36));
  assert.throws(() =>
    learning({ ...empty(), reflections: [{ ...reflection, rating: 6 }] }, 36),
  );
});

test("legacy migration preserves IDs, PDF, anonymous reflections and ownership on first signup", async () => {
  const dir = fs.mkdtempSync(path.resolve("tmp/migration-"));
  const file = path.join(dir, "test.sqlite");
  let db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE classes(id TEXT PRIMARY KEY,metadata TEXT NOT NULL,pdf BLOB,pdf_name TEXT,created TEXT NOT NULL);CREATE TABLE learning(class_id TEXT,week INTEGER,state TEXT,version INTEGER,PRIMARY KEY(class_id,week));",
  );
  db.prepare("INSERT INTO classes VALUES(?,?,?,?,?)").run(
    "legacy-id",
    JSON.stringify(course),
    pdf,
    "RPS.pdf",
    "2026-01-01",
  );
  db.prepare("INSERT INTO learning VALUES(?,?,?,?)").run(
    "legacy-id",
    1,
    JSON.stringify({
      ...empty(),
      grades: [{ nim: "1001", nama: "Lama", nilai: 77 }],
      reflections: [reflection],
      teacher: "Catatan lama",
    }),
    7,
  );
  db.close();
  let store = createStore(file);
  const owner = await store.auth.register(account("owner"));
  let c = store.one("legacy-id", owner);
  const meetingId = c.schedule[0].id,
    refId = c.learning[1].reflections[0].id;
  assert.equal(c.ownerId, owner.id);
  assert.equal(c.learning[1].teacher, "Catatan lama");
  assert.equal(c.versions[1], 7);
  assert.equal(c.learning[1].reflections[0].userId, null);
  assert.deepEqual(Buffer.from(store.pdf(c.id, owner).pdf), pdf);
  store.close();
  store = createStore(file);
  try {
    c = store.one("legacy-id", owner);
    assert.equal(c.schedule[0].id, meetingId);
    assert.equal(c.learning[1].reflections[0].id, refId);
    const second = await store.auth.register(account("second"));
    assert.deepEqual(store.list(second), []);
  } finally {
    store.close();
  }
  db = new DatabaseSync(file);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(
    db.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  assert.notEqual(
    db.prepare("SELECT password_hash FROM users LIMIT 1").get().password_hash,
    "password-test-123",
  );
  db.close();
});
