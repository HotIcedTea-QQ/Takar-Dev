const { DatabaseSync } = require("node:sqlite");
const {
  randomBytes,
  createCipheriv,
  createDecipheriv,
} = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

// The encryption key stays outside SQLite and outside downloadable backups.
function createAISettings(
  filename = path.resolve(__dirname, "../../.local/ai-settings.sqlite"),
) {
  const memory = filename === ":memory:";
  if (!memory) fs.mkdirSync(path.dirname(filename), { recursive: true });
  const keyPath = filename + ".key";
  if (!memory && fs.existsSync(filename) && !fs.existsSync(keyPath))
    throw Error(
      "Kunci enkripsi AI hilang. Pulihkan berkas .key milik database ini.",
    );
  if (!memory && !fs.existsSync(keyPath)) {
    fs.writeFileSync(keyPath, randomBytes(32), { flag: "wx", mode: 0o600 });
  }
  const key = memory ? randomBytes(32) : fs.readFileSync(keyPath);
  if (key.length !== 32)
    throw Error("Kunci enkripsi pengaturan AI tidak valid.");
  const db = new DatabaseSync(filename);
  db.exec(
    "CREATE TABLE IF NOT EXISTS ai_settings (account TEXT PRIMARY KEY, payload TEXT NOT NULL)",
  );
  return {
    get(account) {
      const row = db
        .prepare("SELECT payload FROM ai_settings WHERE account=?")
        .get(account);
      if (!row) return null;
      const { iv, tag, data } = JSON.parse(row.payload);
      const cipher = createDecipheriv(
        "aes-256-gcm",
        key,
        Buffer.from(iv, "base64"),
      );
      cipher.setAAD(Buffer.from(account));
      cipher.setAuthTag(Buffer.from(tag, "base64"));
      return JSON.parse(
        Buffer.concat([
          cipher.update(Buffer.from(data, "base64")),
          cipher.final(),
        ]).toString("utf8"),
      );
    },
    set(account, value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(account));
      const data = Buffer.concat([
        cipher.update(JSON.stringify(value), "utf8"),
        cipher.final(),
      ]);
      const payload = JSON.stringify({
        iv: iv.toString("base64"),
        tag: cipher.getAuthTag().toString("base64"),
        data: data.toString("base64"),
      });
      db.prepare(
        "INSERT INTO ai_settings VALUES (?,?) ON CONFLICT(account) DO UPDATE SET payload=excluded.payload",
      ).run(account, payload);
    },
    clear(account) {
      db.prepare("DELETE FROM ai_settings WHERE account=?").run(account);
    },
    close() {
      db.close();
    },
  };
}
module.exports = { createAISettings };
