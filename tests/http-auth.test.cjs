const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createServer } = require("../src/server/server.cjs");
const { course, pdf, account, reflection } = require("./fixtures.cjs");

test("HTTP sessions enforce ownership, student permissions and logout revocation", async () => {
  const server = createServer(
    async () => {
      throw Error("No upstream expected");
    },
    { database: ":memory:", allowLocalAuth: true },
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  function client() {
    let cookie = "";
    return {
      get cookie() {
        return cookie;
      },
      set cookie(value) {
        cookie = value;
      },
      request(route, body, headers = {}) {
        return new Promise((resolve, reject) => {
          const req = http.request(
            {
              hostname: "127.0.0.1",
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
              res.setEncoding("utf8");
              res.on("data", (chunk) => (text += chunk));
              res.on("end", () => {
                let json;
                try {
                  json = JSON.parse(text);
                } catch {}
                resolve({
                  status: res.statusCode,
                  text,
                  json,
                  headers: res.headers,
                });
              });
            },
          );
          req.on("error", reject);
          req.end(body === undefined ? undefined : JSON.stringify(body));
        });
      },
    };
  }
  const a = client(),
    b = client(),
    student = client();
  try {
    assert.equal((await a.request("/api/auth/me")).json.setupRequired, true);
    const anonymous = a.cookie;
    const registered = await a.request(
      "/api/auth/register",
      account("lecturer"),
    );
    assert.equal(registered.status, 201);
    assert.notEqual(a.cookie, anonymous);
    assert.match(registered.headers["set-cookie"][0], /HttpOnly; SameSite=Lax/);
    assert.ok(!registered.text.includes("password"));
    assert.equal(
      (await b.request("/api/auth/register", account("lecturer2"))).status,
      201,
    );
    assert.equal(
      (
        await student.request(
          "/api/auth/register",
          account("student", "mahasiswa", "123"),
        )
      ).status,
      201,
    );
    const backup = {
      format: "sitakar-backup",
      version: 1,
      classes: [
        {
          ...course,
          id: "http-class",
          pdfName: "RPS.pdf",
          pdfBase64: pdf.toString("base64"),
          learning: {
            1: {
              grades: [{ nim: "123", nama: "Student", nilai: 85 }],
              reflections: [],
              teacher: "Dosen privat",
              analysis: null,
              recommendation: "",
            },
          },
        },
      ],
    };
    assert.equal((await a.request("/api/storage/restore", backup)).status, 200);
    assert.equal(
      (await b.request("/api/storage/backup")).json.classes.length,
      0,
    );
    for (const c of [b, student]) {
      assert.equal(
        (await c.request("/api/classes/http-class/rps")).status,
        404,
      );
      assert.equal(
        (
          await c.request("/api/classes/http-class/state", {
            week: 1,
            state: backup.classes[0].learning[1],
            version: 1,
          })
        ).status,
        404,
      );
    }
    for (const endpoint of ["/api/ai/settings", "/api/storage/backup"])
      assert.equal((await student.request(endpoint)).status, 403);
    assert.equal((await student.request("/api/rps/preview", {})).status, 403);
    const klass = (await a.request("/api/classes")).json.classes[0];
    await student.request("/api/classes/join", { code: klass.joinCode });
    const pending = (await a.request("/api/classes")).json.classes[0]
      .enrollments[0];
    assert.equal(
      (
        await a.request("/api/classes/http-class/members", {
          enrollmentId: pending.id,
          decision: "approved",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await student.request("/api/classes/http-class/reflection", {
          week: 1,
          version: 1,
          reflection: { ...reflection, userId: registered.json.user.id },
        })
      ).status,
      200,
    );
    const mine = (await student.request("/api/classes")).json.classes[0];
    assert.equal(mine.joinCode, undefined);
    assert.equal(mine.learning[1].teacher, "");
    assert.notEqual(
      mine.learning[1].reflections[0].userId,
      registered.json.user.id,
    );
    for (const route of [
      "/src/server/auth.cjs",
      "/.local/sitakar.sqlite",
      "/tests/fixtures.cjs",
      "/package.json",
    ])
      assert.equal((await a.request(route)).status, 404);
    const html = await a.request("/");
    assert.equal(html.status, 200);
    for (const match of html.text.matchAll(
      /(?:src|href)="((?:js|css)\/[^\"]+)"/g,
    ))
      assert.equal((await a.request("/" + match[1])).status, 200, match[1]);
    const oldCookie = a.cookie;
    await a.request("/api/auth/logout", {});
    a.cookie = oldCookie;
    assert.equal((await a.request("/api/classes")).status, 401);
    assert.equal(
      (
        await a.request("/api/auth/login", {
          ...account("lecturer"),
          role: "mahasiswa",
        })
      ).json.user.role,
      "dosen",
    );
    assert.equal((await a.request("/api/ai/settings")).json.hasKey, false);
    assert.equal((await a.request("/api/classes/join", null)).status, 400);
    assert.equal(
      (
        await a.request(
          "/api/auth/logout",
          {},
          { Origin: "https://evil.example" },
        )
      ).status,
      403,
    );
    const realId = (await a.request("/api/auth/me")).json.user.id;
    const demoLecturer = await a.request("/api/auth/demo", { role: "dosen" });
    assert.equal(demoLecturer.status, 200);
    assert.equal(demoLecturer.json.user.isDemo, true);
    const demoClass = (await a.request("/api/classes")).json.classes[0];
    assert.notEqual(demoClass.id, "http-class");
    assert.equal((await a.request("/api/classes/http-class/rps")).status, 404);
    const demoStudent = await a.request("/api/auth/demo", {
      role: "mahasiswa",
    });
    assert.equal(demoStudent.json.user.role, "mahasiswa");
    assert.equal(
      (await a.request("/api/classes")).json.classes[0].id,
      demoClass.id,
    );
    assert.equal((await a.request("/api/ai/settings")).status, 403);
    const realLogin = await a.request("/api/auth/login", account("lecturer"));
    assert.equal(realLogin.json.user.id, realId);
    assert.equal(realLogin.json.user.isDemo, false);
    assert.equal(
      (await a.request("/api/classes")).json.classes[0].id,
      "http-class",
    );
    assert.equal((await a.request("/api/auth/google/start")).status, 503);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
