const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createServer } = require("../src/server/server.cjs");

test("normal server rejects password login and role selection, while demo remains available", async () => {
  const server = createServer(fetch, { database: ":memory:" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const post = (route, body) =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: "127.0.0.1",
          port: server.address().port,
          path: route,
          method: "POST",
          headers: {
            Host: "127.0.0.1:4173",
            "Content-Type": "application/json",
            "X-SiTAKAR-Client": "1",
          },
        },
        (res) => {
          let raw = "";
          res.on("data", (c) => (raw += c));
          res.on("end", () =>
            resolve({ status: res.statusCode, body: JSON.parse(raw) }),
          );
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify(body));
    });
  try {
    for (const route of ["login", "register"])
      assert.equal(
        (
          await post("/api/auth/" + route, {
            email: "dosen@unesa.ac.id",
            password: "test-password",
            role: "dosen",
          })
        ).status,
        403,
      );
    const demo = await post("/api/auth/demo", { role: "mahasiswa" });
    assert.equal(demo.status, 200);
    assert.equal(demo.body.user.isDemo, true);
    assert.equal(demo.body.user.role, "mahasiswa");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
