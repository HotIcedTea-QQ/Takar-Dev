const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createAISettings } = require("../src/server/ai-settings.cjs");
const { createAI } = require("../src/server/ai.cjs");

test("AI credentials persist encrypted, stay account scoped, and clear permanently", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sitakar-ai-"));
  const filename = path.join(dir, "settings.sqlite");
  let vault = createAISettings(filename);
  try {
    const value = {
      config: {
        provider: "gemini",
        model: "test-model",
        key: "secret-test-key",
      },
      testedAt: new Date().toISOString(),
    };
    vault.set("main:teacher-a", value);
    assert.equal(vault.get("main:teacher-b"), null);
    assert.equal(vault.get("demo:teacher-a"), null);
    vault.close();
    assert.equal(
      fs.readFileSync(filename).includes(Buffer.from(value.config.key)),
      false,
    );
    vault = createAISettings(filename);
    assert.deepEqual(vault.get("main:teacher-a"), value);
    const session = {
      ...value,
      persistAI: (v) =>
        v ? vault.set("main:teacher-a", v) : vault.clear("main:teacher-a"),
    };
    const failed = createAI(async () => ({ ok: false, status: 401 }));
    await assert.rejects(
      failed(
        "/api/ai/test",
        { provider: "gemini", model: "new-model", apiKey: "bad-key" },
        session,
        () => {},
      ),
    );
    assert.deepEqual(vault.get("main:teacher-a"), value);
    const success = createAI(async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: "OK" }] } }],
      }),
    }));
    let response;
    await success(
      "/api/ai/test",
      { provider: "gemini", model: "new-model", apiKey: "new-secret" },
      session,
      (v) => (response = v),
    );
    assert.equal(vault.get("main:teacher-a").config.model, "new-model");
    assert.equal(JSON.stringify(response).includes("new-secret"), false);
    await success("/api/ai/clear", {}, session, () => {});
    vault.close();
    vault = createAISettings(filename);
    assert.equal(vault.get("main:teacher-a"), null);
  } finally {
    vault.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
