const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createAI } = require("../src/server/ai.cjs");
const { parseRpsAI } = require("../src/server/rps-ai.cjs");
const fields = {
  name: "Teori Belajar",
  courseCode: "8320702111",
  program: "S1 Pendidikan",
  sks: 2,
  description: "Konsep teori belajar",
  outcomes: "Memahami konsep",
  schedule: [{ week: 1, topic: "Konsep", target: "Memahami konsep" }],
};

test("RPS AI parses bounded partial fields and rejects malformed or invented structure", () => {
  assert.equal(
    parseRpsAI("```json\n" + JSON.stringify(fields) + "\n```").sks,
    "2",
  );
  assert.deepEqual(
    parseRpsAI(
      JSON.stringify({ ...fields, name: null, sks: null, schedule: [] }),
    ).schedule,
    [],
  );
  for (const value of [
    "not JSON",
    JSON.stringify({ ...fields, sks: 100 }),
    JSON.stringify({
      ...fields,
      schedule: [fields.schedule[0], fields.schedule[0]],
    }),
    JSON.stringify({ ...fields, schedule: [null] }),
    JSON.stringify({ ...fields, name: "x".repeat(151) }),
  ])
    assert.throws(() => parseRpsAI(value));
});

test("RPS AI reads the session PDF text, validates draft, and recovers from provider errors", async () => {
  let status = 200,
    body,
    calls = 0;
  const handler = createAI(async (url, options) => {
    calls++;
    body = JSON.parse(options.body);
    return {
      ok: status === 200,
      status,
      json: async () => ({
        candidates: [
          { content: { parts: [{ text: JSON.stringify(fields) }] } },
        ],
      }),
    };
  });
  const session = {
    config: { provider: "gemini", model: "model-test", key: "private-key" },
    rpsDraft: {
      token: "draft-1",
      text: "Teks RPS asli yang akan dibaca. ".repeat(10),
      expires: Date.now() + 60000,
    },
  };
  const result = await handler(
    "/api/rps/autofill",
    { draftToken: "draft-1", text: "INJECTED CLIENT TEXT" },
    session,
    (value) => value,
  );
  assert.equal(result.fields.name, "Teori Belajar");
  assert.ok(body.contents[0].parts[0].text.includes("Teks RPS asli"));
  assert.ok(!JSON.stringify(body).includes("INJECTED CLIENT TEXT"));
  assert.ok(!JSON.stringify(result).includes("private-key"));
  assert.equal(session.busy, false);
  const before = calls;
  await assert.rejects(
    handler(
      "/api/rps/autofill",
      { draftToken: "different" },
      session,
      (x) => x,
    ),
    /Draf/,
  );
  await assert.rejects(
    handler(
      "/api/rps/autofill",
      { draftToken: "draft-1" },
      { ...session, config: null },
      (x) => x,
    ),
    /koneksi/,
  );
  await assert.rejects(
    handler(
      "/api/rps/autofill",
      { draftToken: "draft-1" },
      { ...session, rpsDraft: { ...session.rpsDraft, text: "" } },
      (x) => x,
    ),
    /OCR/,
  );
  assert.equal(calls, before);
  status = 429;
  await assert.rejects(
    handler("/api/rps/autofill", { draftToken: "draft-1" }, session, (x) => x),
    /Kuota/,
  );
  assert.equal(session.busy, false);
  session.rpsDraft.expires = 0;
  await assert.rejects(
    handler("/api/rps/autofill", { draftToken: "draft-1" }, session, (x) => x),
    /kedaluwarsa/,
  );
});

test("RPS AI frontend preserves manually edited fields and resets verification", async () => {
  const fs = require("node:fs"),
    vm = require("node:vm");
  const controls = {};
  for (const key of [
    "name",
    "code",
    "program",
    "sks",
    "description",
    "outcomes",
  ])
    controls[key] = { value: "", dataset: {}, closest: () => null };
  controls.name = {
    value: "Nama koreksi dosen",
    dataset: { userEdited: "true" },
  };
  const form = {
    isConnected: true,
    querySelector: (selector) => controls[/name="([^"]+)"/.exec(selector)[1]],
  };
  const schedule = {
    dataset: { userEdited: "true" },
    querySelectorAll: () => [{}],
  };
  const nodes = { "#class-form": form, "#schedule-editor": schedule };
  for (const id of [
    "#rps-ai-fill",
    "#rps-ai-status",
    "#rps-upload",
    "#save-class",
    "#rps-verified",
    "#rps-summary-count",
  ])
    nodes[id] = { isConnected: true, checked: true };
  const context = vm.createContext({
    $: (key) => nodes[key],
    rpsDraft: "draft",
    aiBusy: false,
    toast: () => {},
    classRequest: async () => ({
      fields: { ...fields, sks: String(fields.sks) },
      provider: "gemini",
      model: "test",
    }),
    bindReview: () => {
      throw Error("Edited schedule must not be replaced");
    },
  });
  vm.runInContext(fs.readFileSync("public/js/rps-ai.js", "utf8"), context);
  vm.runInContext("bindRpsAI()", context);
  await nodes["#rps-ai-fill"].onclick();
  assert.equal(controls.name.value, "Nama koreksi dosen");
  assert.equal(controls.code.value, fields.courseCode);
  assert.equal(nodes["#rps-verified"].checked, false);
  assert.equal(nodes["#save-class"].disabled, false);
  assert.match(nodes["#rps-ai-status"].textContent, /dipertahankan/);
});
