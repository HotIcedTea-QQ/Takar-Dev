// Demo uses a dedicated database. It can never claim real, unowned classes.
const { randomBytes } = require("node:crypto");
const { seedScenario } = require("./demo-scenario.cjs");
function createDemo(store) {
  let ready;
  return () =>
    (ready ||= initialize().catch((error) => {
      ready = null;
      throw error;
    }));
  async function initialize() {
    const users = {};
    for (const role of ["dosen", "mahasiswa"]) {
      const email = role + "@demo.sitakar.invalid";
      users[role] =
        store.auth.findEmail(email) ||
        (await store.auth.register({
          name: role === "dosen" ? "Dosen Demo" : "Mahasiswa Demo",
          email,
          role,
          nim: role === "mahasiswa" ? "999000001" : undefined,
          password: randomBytes(32).toString("hex"),
        }));
    }
    if (!store.list(users.dosen).length)
      store.restore(
        {
          format: "sitakar-backup",
          version: 1,
          classes: [
            {
              id: "demo-learning",
              name: "Teori Belajar · Demo",
              code: "DEMO-A",
              program: "S1 Pendidikan",
              semester: "Semester demo",
              students: 36,
              sks: 2,
              demo: true,
              schedule: [
                {
                  week: 1,
                  topic: "Konsep belajar",
                  target: "Memahami konsep belajar",
                },
                {
                  week: 2,
                  topic: "Teori behaviorisme",
                  target: "Menerapkan teori behaviorisme",
                },
              ],
              learning: {
                1: {
                  grades: [
                    { nim: "999000001", nama: "Mahasiswa Demo", nilai: 82 },
                  ],
                  reflections: [],
                  teacher:
                    "Diskusi kelas berjalan baik. Perlu contoh penerapan lebih banyak.",
                  analysis: null,
                  recommendation: "",
                },
              },
            },
          ],
        },
        users.dosen,
      );
    const course =
      store.list(users.dosen).find((c) => c.id === "demo-learning") ||
      store.list(users.dosen)[0];
    store.join(course.joinCode, users.mahasiswa);
    const pending = store
      .one(course.id, users.dosen)
      .enrollments.find(
        (e) => e.userId === users.mahasiswa.id && e.status === "pending",
      );
    if (pending) store.approve(course.id, pending.id, "approved", users.dosen);
    const current = store.one(course.id, users.mahasiswa);
    if (!current.learning[1]?.reflections.length)
      store.reflect(
        course.id,
        1,
        {
          learned:
            "Saya memahami bahwa belajar menghasilkan perubahan pengetahuan.",
          challenge: "Membedakan contoh dari setiap teori.",
          support: "Contoh kasus tambahan",
          rating: 4,
        },
        current.versions[1],
        users.mahasiswa,
      );
    await seedScenario(store, users);
    return users;
  }
}
module.exports = { createDemo };
