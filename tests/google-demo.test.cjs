const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createStore } = require("../src/server/storage.cjs");
const { createDemo } = require("../src/server/demo.cjs");
const {
  unesaIdentity,
  createGoogleAuth,
} = require("../src/server/google-auth.cjs");

const claims = {
  sub: "google-subject-1",
  email: "001234@mhs.unesa.ac.id",
  email_verified: true,
  hd: "unesa.ac.id",
  name: "Mahasiswa Uji",
};
test("Google identity accepts only verified UNESA Workspace and derives role/NIM", () => {
  const student = unesaIdentity(claims);
  assert.equal(student.role, "mahasiswa");
  assert.equal(student.nim, "001234");
  assert.equal(
    unesaIdentity({ ...claims, email: "dosen@unesa.ac.id" }).role,
    "dosen",
  );
  for (const fields of [
    { email: "user@gmail.com" },
    { email: "name@mhs.unesa.ac.id" },
    { email: "user@evilunesa.ac.id" },
    { email_verified: false },
    { hd: undefined },
    { hd: "evil.example" },
    { sub: "" },
  ])
    assert.throws(() => unesaIdentity({ ...claims, ...fields }));
});
test("Google subject keeps internal ID and prevents unverified account linking", async () => {
  const store = createStore(":memory:");
  try {
    const student = store.auth.googleLogin(unesaIdentity(claims));
    const again = store.auth.googleLogin(
      unesaIdentity({ ...claims, name: "Nama baru" }),
    );
    assert.equal(again.id, student.id);
    assert.equal(again.name, "Nama baru");
    assert.throws(
      () =>
        store.auth.googleLogin(unesaIdentity({ ...claims, sub: "different" })),
      /sudah dipakai/,
    );
    assert.throws(
      () =>
        store.auth.googleLogin(
          unesaIdentity({ ...claims, email: "dosen@unesa.ac.id" }),
        ),
      /berubah/,
    );
  } finally {
    store.close();
  }
});
test("OAuth state expires, is single use, and PKCE/nonce are present", async () => {
  const google = createGoogleAuth({
    clientId: "test.apps.googleusercontent.com",
    clientSecret: "test-secret",
  });
  const session = {};
  const location = new URL(google.start(session));
  assert.equal(location.origin, "https://accounts.google.com");
  assert.equal(location.searchParams.get("code_challenge_method"), "S256");
  assert.equal(location.searchParams.get("nonce"), session.google.nonce);
  assert.ok(!location.href.includes("test-secret"));
  await assert.rejects(
    google.finish(
      session,
      new URLSearchParams({ state: "wrong", code: "wrong" }),
    ),
    /tidak cocok/,
  );
  assert.equal(session.google, undefined);
  google.start(session);
  session.google.expires = 0;
  await assert.rejects(
    google.finish(
      session,
      new URLSearchParams({ state: session.google.state }),
    ),
    /kedaluwarsa/,
  );
});
test("demo roles share example class, stay isolated, and retain their IDs", async () => {
  const main = createStore(":memory:"),
    demo = createStore(":memory:");
  try {
    const initialize = createDemo(demo);
    const users = await initialize(),
      again = await initialize();
    assert.equal(users.dosen.id, again.dosen.id);
    assert.equal(main.auth.setupRequired(), true);
    const teacher = demo.list(users.dosen)[0],
      student = demo.list(users.mahasiswa)[0];
    assert.equal(teacher.id, student.id);
    assert.equal(student.learning[1].reflections[0].userId, users.mahasiswa.id);
    assert.equal(student.learning[1].grades[0].nilai, 82);
    assert.equal(student.learning[1].teacher, "");
    assert.throws(() => main.one(teacher.id, users.dosen), /diakses/);
  } finally {
    main.close();
    demo.close();
  }
});
