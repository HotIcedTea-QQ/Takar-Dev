const test = require("node:test");
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { codec, createRemote } = require("../src/server/cloud-store.cjs");
const { createCloudHandler } = require("../src/server/cloud-handler.cjs");
const secret = "a".repeat(64);
function memoryRemote() {
  const crypt = codec(secret);
  let snapshot, owner;
  return {
    async acquire() {
      if (owner) throw Error("locked");
      owner = "owner";
      return owner;
    },
    async read() {
      return snapshot ? crypt.decode(snapshot) : null;
    },
    async commit(token, state) {
      assert.equal(token, owner);
      snapshot = crypt.encode(state);
      owner = null;
    },
    async release() {
      owner = null;
    },
    readRaw() {
      return snapshot;
    },
  };
}
async function request(
  remote,
  url,
  { cookie = "", body, host = "demo.vercel.app", origin, fetcher } = {},
) {
  // Every request constructs a new handler: no warm-instance state is retained.
  const handler = createCloudHandler({
    remote,
    env: { VERCEL_URL: "demo.vercel.app" },
    fetcher,
  });
  const req = Readable.from(body ? [JSON.stringify(body)] : []);
  Object.assign(req, {
    url,
    method: body ? "POST" : "GET",
    socket: {},
    headers: {
      host,
      cookie,
      ...(origin ? { origin } : {}),
      "content-type": "application/json",
      "x-sitakar-client": "1",
    },
  });
  let status, headers, result;
  await handler(req, {
    writeHead(s, h) {
      status = s;
      headers = h;
    },
    end(b) {
      result = JSON.parse(b.toString());
    },
  });
  return {
    status,
    headers,
    result,
    cookie: headers["set-cookie"]?.split(";")[0],
  };
}
test("cloud snapshot is authenticated, encrypted, and preserves binary drafts", () => {
  const c = codec(secret);
  const encoded = c.encode({
    bytes: Buffer.from("pdf"),
    key: "private-test-value",
  });
  assert.ok(!encoded.includes("private-test-value"));
  assert.deepEqual(c.decode(encoded).bytes, Buffer.from("pdf"));
  assert.throws(() => codec("b".repeat(64)).decode(encoded));
  assert.throws(() => codec("short"));
});
test("cloud demo survives cold starts, shares class data and AI configuration, keeps sessions private", async () => {
  const remote = memoryRemote();
  const first = await request(remote, "/api/auth/demo", {
    body: { role: "dosen" },
  });
  assert.equal(first.status, 200);
  assert.match(first.headers["set-cookie"], /Secure/);
  const cookie = first.cookie;
  const me = await request(remote, "/api/auth/me", { cookie });
  assert.equal(me.result.user.role, "dosen");
  assert.equal(me.result.cloudDemo, true);
  assert.equal(me.result.googleEnabled, false);
  const classes = await request(remote, "/api/classes", { cookie });
  assert.ok(
    classes.result.classes.some((c) => c.id === "demo-refleksi-berikutnya"),
  );
  const anonymous = await request(remote, "/api/classes");
  assert.equal(anonymous.status, 401);
  const second = await request(remote, "/api/auth/demo", {
    body: { role: "dosen" },
  });
  assert.notEqual(cookie, second.cookie);
  assert.equal(first.result.user.id, second.result.user.id);
  const tested = await request(remote, "/api/ai/test", {
    cookie,
    body: {
      provider: "gemini",
      model: "demo-model",
      apiKey: "test-secret-shared",
    },
    fetcher: async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "OK" }] } }],
      }),
    }),
  });
  assert.equal(tested.status, 200);
  const shared = await request(remote, "/api/ai/settings", {
    cookie: second.cookie,
  });
  assert.equal(shared.result.hasKey, true);
  assert.equal(shared.result.model, "demo-model");
  assert.ok(!JSON.stringify(shared.result).includes("test-secret-shared"));
  // Settings are stored by shared demo user, not by session or instance.
  const state = await remote.read();
  assert.ok(state.files["ai.sqlite"]);
  assert.ok(remote.readRaw());
  const student = await request(remote, "/api/auth/demo", {
    body: { role: "mahasiswa" },
  });
  assert.equal(
    (await request(remote, "/api/ai/settings", { cookie: student.cookie }))
      .status,
    403,
  );
  await request(remote, "/api/auth/logout", { cookie, body: {} });
  assert.equal(
    (await request(remote, "/api/auth/me", { cookie })).result.user,
    null,
  );
  assert.equal(
    (await request(remote, "/api/auth/me", { cookie: second.cookie })).result
      .user.role,
    "dosen",
  );
});
test("cloud rejects wrong hosts, origins, oversize requests and does not report success on failed persistence", async () => {
  const remote = memoryRemote();
  assert.equal(
    (await request(remote, "/api/auth/me", { host: "evil.test" })).status,
    403,
  );
  assert.equal(
    (await request(remote, "/api/auth/me", { origin: "https://evil.test" }))
      .status,
    403,
  );
  assert.equal((await request(remote, "/api/auth/google/start")).status, 403);
  assert.equal(
    (
      await request(remote, "/api/rps/preview", {
        body: { base64: "x".repeat(1_450_000) },
      })
    ).status,
    413,
  );
  const broken = {
    ...remote,
    async commit() {
      throw Error("offline");
    },
  };
  const response = await request(broken, "/api/auth/demo", {
    body: { role: "dosen" },
  });
  assert.equal(response.status, 503);
  assert.ok(!response.headers["set-cookie"]);
});
test("cloud commit is fenced by lock ownership and state has no expiry", async () => {
  const calls = [];
  const remote = createRemote(
    {
      UPSTASH_REDIS_REST_URL: "https://example.test",
      UPSTASH_REDIS_REST_TOKEN: "test",
      SITAKAR_CLOUD_SECRET: secret,
    },
    async (url, options) => {
      const args = JSON.parse(options.body);
      calls.push(args);
      return {
        ok: true,
        async json() {
          return { result: args[0] === "SET" ? "OK" : 0 };
        },
      };
    },
  );
  const owner = await remote.acquire();
  assert.equal(calls[0][3], "NX");
  await assert.rejects(remote.commit(owner, {}));
  assert.match(calls[1][1], /GET.*KEYS\[1\].*ARGV\[1\]/);
  assert.ok(!calls[1][1].includes("EXPIRE"));
});
