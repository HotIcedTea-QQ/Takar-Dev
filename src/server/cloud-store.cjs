const {
  randomBytes,
  createCipheriv,
  createDecipheriv,
} = require("node:crypto");
const { gzipSync, gunzipSync } = require("node:zlib");
const { serialize, deserialize } = require("node:v8");

function codec(secret) {
  if (!/^[a-fA-F0-9]{64}$/.test(secret || ""))
    throw Error("SITAKAR_CLOUD_SECRET harus berupa 64 karakter hex.");
  const key = Buffer.from(secret, "hex");
  return {
    encode(value) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from("sitakar-cloud-v1"));
      const bytes = Buffer.concat([
        cipher.update(gzipSync(serialize(value))),
        cipher.final(),
      ]);
      const result = Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString(
        "base64",
      );
      if (result.length > 4_000_000)
        throw Object.assign(
          Error(
            "Ruang demo penuh. Kurangi PDF/data atau pulihkan cadangan yang lebih kecil.",
          ),
          { status: 413 },
        );
      return result;
    },
    decode(value) {
      const bytes = Buffer.from(value, "base64");
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(0, 12),
      );
      decipher.setAAD(Buffer.from("sitakar-cloud-v1"));
      decipher.setAuthTag(bytes.subarray(12, 28));
      return deserialize(
        gunzipSync(
          Buffer.concat([
            decipher.update(bytes.subarray(28)),
            decipher.final(),
          ]),
          { maxOutputLength: 64 * 1024 * 1024 },
        ),
      );
    },
  };
}

function createRemote(env = process.env, fetcher = fetch) {
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  if (!url?.startsWith("https://") || !token)
    throw Error(
      "Atur UPSTASH_REDIS_REST_URL dan UPSTASH_REDIS_REST_TOKEN di Vercel.",
    );
  const crypt = codec(env.SITAKAR_CLOUD_SECRET);
  const prefix = env.SITAKAR_CLOUD_NAMESPACE || "sitakar-demo-v1";
  if (!/^[\w-]{1,80}$/.test(prefix))
    throw Error("Namespace cloud tidak valid.");
  const stateKey = prefix + ":state";
  const lockKey = prefix + ":lock";
  async function command(...args) {
    const response = await fetcher(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error("Penyimpanan cloud tidak dapat dihubungi.");
    const value = await response.json();
    if (value.error) throw Error("Operasi penyimpanan cloud gagal.");
    return value.result;
  }
  return {
    async acquire() {
      const owner = randomBytes(24).toString("hex");
      // The lease exceeds the function deadline. Commit checks ownership atomically.
      for (let attempt = 0; attempt < 12; attempt++) {
        if (await command("SET", lockKey, owner, "NX", "PX", 180000))
          return owner;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw Object.assign(
        Error("Demo sedang memproses permintaan lain. Coba lagi sesaat lagi."),
        { status: 503 },
      );
    },
    async read() {
      const value = await command("GET", stateKey);
      return value ? crypt.decode(value) : null;
    },
    async commit(owner, state) {
      const payload = crypt.encode(state);
      const result = await command(
        "EVAL",
        "if redis.call('GET',KEYS[1]) == ARGV[1] then redis.call('SET',KEYS[2],ARGV[2]); redis.call('DEL',KEYS[1]); return 1 else return 0 end",
        2,
        lockKey,
        stateKey,
        owner,
        payload,
      );
      if (result !== 1)
        throw Error(
          "Sesi penyimpanan berakhir. Perubahan belum tersimpan; coba kembali.",
        );
    },
    async release(owner) {
      await command(
        "EVAL",
        "if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end",
        1,
        lockKey,
        owner,
      );
    },
  };
}
module.exports = { createRemote, codec };
