const {
  randomUUID,
  randomBytes,
  scrypt,
  timingSafeEqual,
} = require("node:crypto");
const { promisify } = require("node:util");
const { fail, text } = require("./validation.cjs");
const derive = promisify(scrypt);

function accountInput(input) {
  const email = text(input.email, "Email", 254, true).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw fail("Format email tidak valid.");
  if (
    typeof input.password !== "string" ||
    input.password.length < 10 ||
    input.password.length > 128
  )
    throw fail("Kata sandi harus berisi 10–128 karakter.");
  return { email, password: input.password };
}

function createAuth(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS google_identities(subject TEXT PRIMARY KEY,user_id TEXT NOT NULL UNIQUE REFERENCES users(id))",
  );
  const publicUser = (row) =>
    row
      ? {
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role,
          nim: row.nim,
        }
      : null;
  return {
    findEmail: (email) =>
      publicUser(db.prepare("SELECT * FROM users WHERE email=?").get(email)),
    googleLogin(identity) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const linked = db
          .prepare("SELECT user_id FROM google_identities WHERE subject=?")
          .get(identity.subject);
        if (linked) {
          const previous = this.user(linked.user_id);
          if (previous.role !== identity.role || previous.nim !== identity.nim)
            throw fail(
              "Identitas institusi berubah. Hubungi pengelola untuk verifikasi.",
              409,
            );
          db.prepare("UPDATE users SET email=?,name=? WHERE id=?").run(
            identity.email,
            identity.name,
            previous.id,
          );
          db.exec("COMMIT");
          return this.user(previous.id);
        }
        if (
          db
            .prepare(
              "SELECT 1 FROM users WHERE email=? OR (nim IS NOT NULL AND nim=?)",
            )
            .get(identity.email, identity.nim)
        )
          throw fail(
            "Email/NIM sudah dipakai akun lokal. Pengelola perlu memverifikasi migrasi akun terlebih dahulu.",
            409,
          );
        const firstLecturer =
          identity.role === "dosen" &&
          !db.prepare("SELECT 1 FROM users WHERE role='dosen'").get();
        const id = randomUUID();
        db.prepare("INSERT INTO users VALUES(?,?,?,?,?,?,?,?)").run(
          id,
          identity.name,
          identity.email,
          identity.role,
          identity.nim,
          randomBytes(16).toString("hex"),
          randomBytes(64).toString("hex"),
          new Date().toISOString(),
        );
        db.prepare("INSERT INTO google_identities VALUES(?,?)").run(
          identity.subject,
          id,
        );
        if (firstLecturer)
          db.prepare(
            "UPDATE classes SET owner_id=? WHERE owner_id IS NULL",
          ).run(id);
        db.exec("COMMIT");
        return this.user(id);
      } catch (error) {
        db.exec("ROLLBACK");
        if (error.code?.startsWith("ERR_SQLITE"))
          throw fail("Identitas email sudah digunakan akun lain.", 409);
        throw error;
      }
    },
    setupRequired: () => !db.prepare("SELECT 1 FROM users LIMIT 1").get(),
    user: (id) =>
      publicUser(db.prepare("SELECT * FROM users WHERE id=?").get(id)),
    async register(input) {
      const { email, password } = accountInput(input);
      const name = text(input.name, "Nama", 150, true);
      if (!["dosen", "mahasiswa"].includes(input.role))
        throw fail("Peran tidak valid.");
      const nim =
        input.role === "mahasiswa" ? text(input.nim, "NIM", 40, true) : null;
      if (nim && !/^[A-Za-z0-9.-]+$/.test(nim))
        throw fail("NIM hanya boleh huruf, angka, titik, dan tanda hubung.");
      const salt = randomBytes(16).toString("hex");
      const hash = (await derive(password, salt, 64)).toString("hex");
      db.exec("BEGIN IMMEDIATE");
      try {
        const first = !db.prepare("SELECT 1 FROM users LIMIT 1").get();
        if (first && input.role !== "dosen")
          throw fail(
            "Pendaftaran pertama harus akun dosen pengelola data lama.",
          );
        if (
          db
            .prepare(
              "SELECT 1 FROM users WHERE email=? OR (nim IS NOT NULL AND nim=?)",
            )
            .get(email, nim)
        )
          throw fail("Email atau NIM sudah terdaftar.", 409);
        const id = randomUUID();
        db.prepare("INSERT INTO users VALUES(?,?,?,?,?,?,?,?)").run(
          id,
          name,
          email,
          input.role,
          nim,
          salt,
          hash,
          new Date().toISOString(),
        );
        if (first)
          db.prepare(
            "UPDATE classes SET owner_id=? WHERE owner_id IS NULL",
          ).run(id);
        db.exec("COMMIT");
        return this.user(id);
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    async login(input) {
      const { email, password } = accountInput(input);
      const row = db.prepare("SELECT * FROM users WHERE email=?").get(email);
      const actual = await derive(
        password,
        row?.salt || "00000000000000000000000000000000",
        64,
      );
      const expected = Buffer.from(
        row?.password_hash || "00".repeat(64),
        "hex",
      );
      if (!row || !timingSafeEqual(actual, expected))
        throw fail("Email atau kata sandi salah.", 401);
      return publicUser(row);
    },
  };
}
module.exports = { createAuth };
