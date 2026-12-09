const test = require("node:test");
const assert = require("node:assert/strict");
const { createStore } = require("../src/server/storage.cjs");
const { createDemo } = require("../src/server/demo.cjs");
const { SCENARIO_ID } = require("../src/server/demo-scenario.cjs");
test("scenario persists linked inputs, isolates student data, and survives reseeding", async () => {
  const store = createStore(":memory:");
  try {
    const users = await createDemo(store)();
    const course = store.one(SCENARIO_ID, users.dosen);
    const state = course.learning[1];
    assert.equal(state.grades.length, 6);
    assert.equal(state.reflections.length, 6);
    assert.equal(new Set(state.reflections.map((r) => r.userId)).size, 6);
    assert.ok(state.teacher);
    assert.equal(state.analysis, null);
    assert.equal(state.recommendation, "");
    assert.equal(state.grades.filter((g) => g.nilai < 75).length, 3);
    const student = store.one(SCENARIO_ID, users.mahasiswa);
    assert.equal(student.learning[1].grades.length, 1);
    assert.equal(student.learning[1].reflections.length, 1);
    assert.equal(student.learning[1].teacher, "");
    await createDemo(store)();
    assert.deepEqual(store.one(SCENARIO_ID, users.dosen), course);
  } finally {
    store.close();
  }
});
