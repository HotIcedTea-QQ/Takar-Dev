const course = {
  name: "Teori Belajar",
  code: "MK-01 A",
  program: "S1 Pendidikan",
  semester: "Ganjil 2026/2027",
  students: 36,
  sks: 2,
  schedule: [
    { week: 1, topic: "Konsep belajar", target: "Memahami konsep belajar" },
    { week: 2, topic: "Behaviorisme", target: "Memahami behaviorisme" },
  ],
};
const pdf = Buffer.from("%PDF-1.4\nfixture");
const account = (name, role = "dosen", nim) => ({
  name,
  email: name + "@example.test",
  role,
  nim,
  password: "password-test-123",
});
const reflection = {
  learned: "Paham konsep",
  challenge: "Kasus lanjutan",
  support: "Contoh",
  rating: 3,
  date: "",
};
module.exports = { course, pdf, account, reflection };
