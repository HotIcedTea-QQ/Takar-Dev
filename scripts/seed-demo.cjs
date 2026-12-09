const path = require("node:path");
const { createStore } = require("../src/server/storage.cjs");
const { createDemo } = require("../src/server/demo.cjs");
const { SCENARIO_ID } = require("../src/server/demo-scenario.cjs");
const store = createStore(path.resolve(__dirname, "../.local/demo.sqlite"));
(async () => {
  try {
    const users = await createDemo(store)();
    const course = store.one(SCENARIO_ID, users.dosen);
    const state = course.learning[1];
    console.log(
      JSON.stringify({
        class: course.name,
        grades: state.grades.length,
        reflections: state.reflections.length,
        teacher: !!state.teacher,
        analysis: !!state.analysis,
      }),
    );
  } finally {
    store.close();
  }
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
