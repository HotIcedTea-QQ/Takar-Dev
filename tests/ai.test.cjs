const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
function setup() {
  const state = {
    grades: [{ nilai: 80, nim: "private-id", nama: "private-name" }],
    teacher: "Catatan",
    reflections: [
      { learned: "Paham", challenge: "Kasus", support: "Contoh", rating: 3 },
    ],
    analysis: null,
    recommendation: "Rencana lama",
  };
  const button = { isConnected: true },
    status = { isConnected: true };
  let sent,
    saved = false;
  const context = vm.createContext({
    document: {
      body: { append() {} },
      createElement: () => ({
        setAttribute() {},
        addEventListener() {},
        showModal() {},
        close() {},
        remove() {},
      }),
      querySelector: (s) => (s === "#analysis-status" ? status : button),
    },
    role: "dosen",
    ci: 0,
    page: "meeting",
    courses: [
      {
        id: "test-class",
        activeWeek: 1,
        versions: { 1: 1 },
        name: "Kelas",
        topic: "Topik",
        next: "Berikutnya",
      },
    ],
    state: () => state,
    save: () => {
      saved = true;
    },
    render: () => {},
    toast: () => {},
    Date,
    JSON,
    fetch: async (url, options) => {
      sent = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          text: "Temuan AI",
          provider: "gemini",
          model: "model-uji",
          date: new Date().toISOString(),
        }),
      };
    },
  });
  vm.runInContext(fs.readFileSync("public/js/ai.js", "utf8"), context);
  return {
    context,
    state,
    status,
    button,
    getSent: () => sent,
    isSaved: () => saved,
  };
}
test("successful AI analysis saves provenance and excludes structured identity", async () => {
  const t = setup();
  await vm.runInContext("analyzeWithAI()", t.context);
  assert.equal(t.state.analysis.aiText, "Temuan AI");
  assert.equal(t.state.analysis.average, "80.0");
  assert.equal(t.state.recommendation, "Rencana lama");
  assert.equal(t.isSaved(), true);
  assert.ok(!JSON.stringify(t.getSent()).includes("private-"));
  assert.equal(t.button.disabled, false);
});
test("failed AI analysis preserves previous analysis and reports error", async () => {
  const t = setup();
  t.state.analysis = { aiText: "Hasil sebelumnya" };
  t.context.fetch = async () => ({
    ok: false,
    json: async () => ({ error: "Kuota habis" }),
  });
  await vm.runInContext("analyzeWithAI()", t.context);
  assert.equal(t.state.analysis.aiText, "Hasil sebelumnya");
  assert.equal(t.isSaved(), false);
  assert.equal(t.status.textContent, "Kuota habis");
  assert.equal(t.button.disabled, false);
});
