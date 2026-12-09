const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { course, pdf, account, reflection } = require("./fixtures.cjs");
const { createServer } = require("../src/server/server.cjs");
test("AI session, validation, provider errors and privacy boundaries", async () => {
  let upstreamStatus = 200,
    lastRequest;
  const server = createServer(
    async (url, options) => {
      lastRequest = { url, options };
      return {
        ok: upstreamStatus === 200,
        status: upstreamStatus,
        json: async () => ({
          models: [
            {
              name: "models/gemini-text",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/gemini-image",
              supportedGenerationMethods: ["generateContent"],
            },
            {
              name: "models/embedding",
              supportedGenerationMethods: ["embedContent"],
            },
          ],
          candidates: [{ content: { parts: [{ text: "Analisis uji" }] } }],
          choices: [{ message: { content: "Analisis uji" } }],
        }),
      };
    },
    { database: ":memory:", allowLocalAuth: true },
  );
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  let cookie = "";
  async function request(route, body, headers = {}) {
    return new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port: server.address().port,
          path: route,
          method: body === undefined ? "GET" : "POST",
          headers: {
            Host: "127.0.0.1:4173",
            Cookie: cookie,
            "Content-Type": "application/json",
            "X-SiTAKAR-Client": "1",
            ...headers,
          },
        },
        (res) => {
          if (res.headers["set-cookie"])
            cookie = res.headers["set-cookie"][0].split(";")[0];
          let text = "";
          res.on("data", (c) => (text += c));
          res.on("end", () =>
            resolve({ status: res.statusCode, text, json: JSON.parse(text) }),
          );
        },
      );
      req.on("error", reject);
      req.end(body === undefined ? undefined : JSON.stringify(body));
    });
  }
  try {
    assert.equal((await request("/api/classes")).status, 401);
    assert.equal(
      (await request("/api/auth/register", account("http-user"))).status,
      201,
    );
    const backup = {
      format: "sitakar-backup",
      version: 1,
      classes: [
        {
          ...course,
          id: "test-class",
          pdfName: "RPS.pdf",
          pdfBase64: pdf.toString("base64"),
          learning: {
            1: {
              grades: [{ nim: "123", nama: "PRIVATE-NAME", nilai: 80 }],
              teacher: "Catatan",
              reflections: [reflection],
              analysis: null,
              recommendation: "",
            },
          },
        },
      ],
    };
    assert.equal((await request("/api/storage/restore", backup)).status, 200);
    assert.equal((await request("/api/ai/settings")).json.hasKey, false);
    assert.equal((await request("/api/ai/analyze", {})).status, 400);
    assert.equal(
      (
        await request("/api/ai/test", {
          provider: "bad",
          model: "x",
          apiKey: "test-secret",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await request(
          "/api/ai/test",
          {
            provider: "gemini",
            model: "gemini-2.5-flash",
            apiKey: "test-secret",
          },
          { Origin: "https://untrusted.example" },
        )
      ).status,
      403,
    );
    let result = await request("/api/ai/test", {
      provider: "gemini",
      model: "gemini-2.5-flash",
      apiKey: "test-secret",
    });
    assert.equal(result.status, 200);
    assert.equal(result.json.hasKey, true);
    assert.ok(!result.text.includes("test-secret"));
    assert.equal(lastRequest.options.headers["x-goog-api-key"], "test-secret");
    await request("/api/auth/logout", {});
    await request("/api/auth/register", account("other-teacher"));
    assert.equal((await request("/api/ai/settings")).json.hasKey, false);
    await request("/api/auth/logout", {});
    await request("/api/auth/login", account("http-user"));
    assert.equal((await request("/api/ai/settings")).json.hasKey, true);
    const catalog = await request("/api/ai/models", { provider: "gemini" });
    assert.deepEqual(catalog.json.models, ["gemini-text"]);
    assert.ok(!catalog.text.includes("test-secret"));
    upstreamStatus = 429;
    assert.equal(
      (
        await request("/api/ai/test", {
          provider: "gemini",
          model: "other",
          apiKey: "new-secret",
        })
      ).status,
      429,
    );
    assert.equal(
      (await request("/api/ai/settings")).json.model,
      "gemini-2.5-flash",
    );
    upstreamStatus = 200;
    const sample = {
      course: "Kelas",
      topic: "Materi",
      next: "Lanjutan",
      grades: [80],
      teacher: "Catatan",
      reflections: [
        {
          learned: "Paham",
          challenge: "Latihan",
          support: "Contoh",
          rating: 3,
          nim: "SECRET-NIM",
        },
      ],
    };
    result = await request("/api/ai/analyze", {
      classId: "test-class",
      week: 1,
      version: 1,
    });
    assert.equal(result.status, 200);
    assert.equal(result.json.text, "Analisis uji");
    assert.ok(!lastRequest.options.body.includes("SECRET-NIM"));
    assert.equal(
      (await request("/api/ai/analyze", { ...sample, grades: [101] })).status,
      400,
    );
    assert.equal(
      (
        await request("/api/ai/test", {
          provider: "openai",
          model: "gpt-4.1-mini",
          apiKey: "openai-secret",
        })
      ).status,
      200,
    );
    assert.equal(
      lastRequest.options.headers.Authorization,
      "Bearer openai-secret",
    );
    assert.equal((await request("/server.log")).status, 404);
    assert.equal((await request("/server.cjs")).status, 404);
    const originalCookie = cookie;
    cookie = "";
    assert.equal((await request("/api/ai/settings")).status, 401);
    cookie = originalCookie;
    await request("/api/ai/clear", {});
    assert.equal((await request("/api/ai/settings")).json.hasKey, false);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
