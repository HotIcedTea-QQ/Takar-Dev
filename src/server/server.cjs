const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { createStore } = require("./storage.cjs");
const { inspectRps } = require("./rps.cjs");
const { createAI, providers } = require("./ai.cjs");
const { createGoogleAuth } = require("./google-auth.cjs");
const { createDemo } = require("./demo.cjs");
const { createAISettings } = require("./ai-settings.cjs");
const fail = (message, status = 400) =>
  Object.assign(new Error(message), { status });
function createServer(fetcher = fetch, options = {}) {
  const hosts = options.hosts || [
    `127.0.0.1:${options.port || 4173}`,
    `localhost:${options.port || 4173}`,
  ];
  const mainStore = createStore(options.database);
  const demoStore = createStore(
    options.demoDatabase ||
      (options.database
        ? ":memory:"
        : path.resolve(__dirname, "../../.local/demo.sqlite")),
  );
  const demoUsers = createDemo(demoStore);
  const google = options.googleAuth || createGoogleAuth();
  const demoEnabled =
    options.demoEnabled ?? process.env.SITAKAR_DEMO_ENABLED !== "false";
  const sessions = options.sessions || new Map();
  const secureCookie = options.secure ? "; Secure" : "";
  const aiSettings = createAISettings(
    options.aiSettingsDatabase || (options.database ? ":memory:" : undefined),
  );
  const aiLocks = new Set();
  const attempts = new Map();
  const publicConfig = (s) => ({
    provider: s.config?.provider || "",
    model: s.config?.model || "",
    hasKey: !!s.config?.key,
    testedAt: s.testedAt || null,
  });
  const handleAI = createAI(fetcher);
  const server = http.createServer(async (req, res) => {
    const json = (value, status = 200) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(value));
    };
    try {
      if (!hosts.includes(req.headers.host))
        throw fail("Host tidak diizinkan.", 403);
      const pathname = new URL(req.url, "http://localhost").pathname;
      if (pathname.startsWith("/api/")) {
        if (
          req.headers.origin &&
          !hosts
            .map((host) => (options.secure ? "https://" : "http://") + host)
            .includes(req.headers.origin)
        )
          throw fail("Origin tidak diizinkan.", 403);
        let id = /(?:^|;\s*)sitakar-session=([a-f0-9]{48})(?:;|$)/.exec(
          req.headers.cookie || "",
        )?.[1];
        for (const [key, session] of sessions)
          if (session.expires < Date.now()) sessions.delete(key);
        if (!id || !sessions.has(id)) {
          id = crypto.randomBytes(24).toString("hex");
          sessions.set(id, { expires: Date.now() + 8 * 60 * 60 * 1000 });
          res.setHeader(
            "Set-Cookie",
            `sitakar-session=${id}; HttpOnly; SameSite=Lax; Path=/${secureCookie}`,
          );
        }
        let s = sessions.get(id);
        const store = s.demo ? demoStore : mainStore;
        const accountUser = s.userId ? store.auth.user(s.userId) : null;
        const user = accountUser ? { ...accountUser, isDemo: !!s.demo } : null;
        const signIn = (account, demo = false) => {
          sessions.delete(id);
          id = crypto.randomBytes(24).toString("hex");
          s = {
            userId: account.id,
            demo,
            expires: Date.now() + 8 * 60 * 60 * 1000,
          };
          sessions.set(id, s);
          res.setHeader(
            "Set-Cookie",
            `sitakar-session=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${secureCookie}`,
          );
          return { ...account, isDemo: demo };
        };
        if (req.method === "GET" && pathname === "/api/auth/google/start") {
          const location = google.start(s);
          res.writeHead(302, {
            Location: location,
            "Cache-Control": "no-store",
          });
          return res.end();
        }
        if (req.method === "GET" && pathname === "/api/auth/google/callback") {
          try {
            const identity = await google.finish(
              s,
              new URL(req.url, "http://localhost").searchParams,
            );
            signIn(mainStore.auth.googleLogin(identity));
          } catch (error) {
            s.loginError = error.status
              ? error.message
              : "Login Google gagal. Silakan coba kembali.";
          }
          res.writeHead(302, { Location: "/", "Cache-Control": "no-store" });
          return res.end();
        }
        const isAuth = pathname.startsWith("/api/auth/");
        if (req.method === "GET" && pathname === "/api/auth/me") {
          const loginError = s.loginError || "";
          delete s.loginError;
          return json({
            user,
            setupRequired: mainStore.auth.setupRequired(),
            googleEnabled: google.enabled,
            demoEnabled,
            cloudDemo: !!options.cloudDemo,
            loginError,
          });
        }
        if (!isAuth && !user) throw fail("Masuk terlebih dahulu.", 401);
        const aiAccount = user ? `${s.demo ? "demo" : "main"}:${user.id}` : "";
        if (
          user?.role === "dosen" &&
          (pathname.startsWith("/api/ai/") || pathname === "/api/rps/autofill")
        ) {
          const saved = aiSettings.get(aiAccount);
          s.config = saved?.config;
          s.testedAt = saved?.testedAt;
          s.persistAI = (value) =>
            value
              ? aiSettings.set(aiAccount, value)
              : aiSettings.clear(aiAccount);
        }
        const runAI = async (body) => {
          if (aiLocks.has(aiAccount))
            throw fail("Permintaan AI akun ini masih berjalan.", 409);
          aiLocks.add(aiAccount);
          try {
            return await handleAI(pathname, body, s, json);
          } finally {
            aiLocks.delete(aiAccount);
          }
        };
        if (
          !isAuth &&
          user.role !== "dosen" &&
          (pathname.startsWith("/api/ai/") ||
            pathname.startsWith("/api/storage") ||
            pathname.startsWith("/api/rps/") ||
            pathname === "/api/classes/create")
        )
          throw fail("Fitur ini hanya tersedia untuk dosen.", 403);
        if (req.method === "GET" && pathname === "/api/classes")
          return json({
            classes: store.list(user),
            requests: store.requests(user),
          });
        if (req.method === "GET" && pathname === "/api/storage")
          return json(store.info(user));
        if (req.method === "GET" && pathname === "/api/storage/backup") {
          res.setHeader(
            "Content-Disposition",
            'attachment; filename="sitakar-backup.json"',
          );
          return json(store.export(user));
        }
        const pdfMatch = /^\/api\/classes\/([a-zA-Z0-9-]+)\/rps$/.exec(
          pathname,
        );
        if (req.method === "GET" && pdfMatch) {
          const r = store.pdf(pdfMatch[1], user);
          res.writeHead(200, {
            "Content-Type": "application/pdf",
            "Content-Disposition":
              "inline; filename*=UTF-8''" + encodeURIComponent(r.pdf_name),
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          });
          return res.end(Buffer.from(r.pdf));
        }
        if (req.method === "GET" && pathname === "/api/ai/settings")
          return json({ ...publicConfig(s), providers });
        if (
          req.method !== "POST" ||
          req.headers["content-type"]?.split(";")[0] !== "application/json" ||
          req.headers["x-sitakar-client"] !== "1"
        )
          throw fail("Permintaan tidak diizinkan.", 403);
        req.setEncoding("utf8");
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (
            Buffer.byteLength(raw) >
            (pathname === "/api/storage/restore"
              ? 64 * 1024 * 1024
              : pathname === "/api/rps/preview"
                ? 12 * 1024 * 1024
                : 500000)
          )
            throw fail("Data terlalu besar.", 413);
        }
        let input;
        try {
          input = JSON.parse(raw || "{}");
        } catch {
          throw fail("JSON tidak valid.");
        }
        if (!input || typeof input !== "object" || Array.isArray(input))
          throw fail("Masukan harus berupa objek JSON.");
        if (isAuth) {
          if (pathname === "/api/auth/demo") {
            if (!demoEnabled) throw fail("Mode demo tidak diaktifkan.", 403);
            if (!["dosen", "mahasiswa"].includes(input.role))
              throw fail("Pilih peran demo yang valid.");
            const users = await demoUsers();
            return json({ user: signIn(users[input.role], true) });
          }
          if (pathname === "/api/auth/logout") {
            sessions.delete(id);
            res.setHeader(
              "Set-Cookie",
              `sitakar-session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secureCookie}`,
            );
            return json({ ok: true });
          }
          if (!["/api/auth/login", "/api/auth/register"].includes(pathname))
            throw fail("Endpoint tidak ditemukan.", 404);
          if (google.enabled || options.allowLocalAuth !== true)
            throw fail("Gunakan Google SSO UNESA untuk masuk.", 403);
          const address = req.socket.remoteAddress;
          for (const [key, value] of attempts)
            if (value.until < Date.now()) attempts.delete(key);
          const attempt = attempts.get(address) || {
            count: 0,
            until: Date.now() + 15 * 60 * 1000,
          };
          if (attempt.count >= 20)
            throw fail(
              "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
              429,
            );
          attempt.count++;
          attempts.set(address, attempt);
          const account =
            await mainStore.auth[
              pathname.endsWith("/register") ? "register" : "login"
            ](input);
          attempts.delete(address);
          return json(
            { user: signIn(account) },
            pathname.endsWith("/register") ? 201 : 200,
          );
        }
        if (pathname === "/api/classes/join")
          return json(store.join(input.code, user));
        const memberMatch = /^\/api\/classes\/([a-zA-Z0-9-]+)\/members$/.exec(
          pathname,
        );
        if (memberMatch)
          return json(
            store.approve(
              memberMatch[1],
              input.enrollmentId,
              input.decision,
              user,
            ),
          );
        const reflectionMatch =
          /^\/api\/classes\/([a-zA-Z0-9-]+)\/reflection$/.exec(pathname);
        if (reflectionMatch)
          return json(
            store.reflect(
              reflectionMatch[1],
              input.week,
              input.reflection,
              input.version,
              user,
            ),
          );
        if (pathname === "/api/rps/preview") {
          if (s.parsing) throw fail("PDF sebelumnya masih diproses.", 409);
          s.parsing = true;
          try {
            const r = await inspectRps(input.base64);
            const token = crypto.randomUUID();
            s.rpsDraft = {
              token,
              bytes: r.bytes,
              text: r.text,
              name:
                typeof input.name === "string"
                  ? input.name.slice(0, 200)
                  : "RPS.pdf",
              expires: Date.now() + 3600000,
            };
            return json({
              token,
              pages: r.pages,
              fields: r.fields,
              warning: r.warning,
              text: r.text,
            });
          } finally {
            s.parsing = false;
          }
        }
        if (pathname === "/api/rps/autofill") return await runAI(input);
        if (pathname === "/api/classes/create") {
          if (
            !s.rpsDraft ||
            s.rpsDraft.token !== input.draftToken ||
            s.rpsDraft.expires < Date.now()
          )
            throw fail(
              "Unggah dan tinjau PDF RPS terlebih dahulu. Draf berlaku satu jam.",
            );
          const c = store.create(
            input.class,
            s.rpsDraft.bytes,
            s.rpsDraft.name,
            user,
          );
          delete s.rpsDraft;
          return json({ class: c }, 201);
        }
        const stateMatch = /^\/api\/classes\/([a-zA-Z0-9-]+)\/state$/.exec(
          pathname,
        );
        if (stateMatch)
          return json(
            store.save(
              stateMatch[1],
              input.week,
              input.state,
              input.version,
              user,
            ),
          );
        if (pathname === "/api/storage/restore")
          return json(store.restore(input, user));
        if (pathname === "/api/ai/analyze") {
          if (
            typeof input.classId !== "string" ||
            !/^[a-zA-Z0-9-]{1,100}$/.test(input.classId)
          )
            throw fail("ID kelas tidak valid.");
          const course = store.one(input.classId, user);
          const current = course.schedule.find((m) => m.week === input.week);
          if (!current) throw fail("Pertemuan tidak ditemukan.");
          if (course.versions[input.week] !== input.version)
            throw fail("Data berubah. Muat ulang sebelum analisis.", 409);
          const state = course.learning[input.week];
          if (!state) throw fail("Data pertemuan belum tersedia.");
          input = {
            course: course.name,
            topic: current.topic,
            next:
              course.schedule.find((m) => m.week > current.week)?.target ||
              "Evaluasi akhir",
            grades: state.grades.map((g) => g.nilai),
            teacher: state.teacher,
            reflections: state.reflections,
          };
        }
        if (pathname.startsWith("/api/ai/")) return await runAI(input);
        throw fail("Endpoint tidak ditemukan.", 404);
      }
      if (!["GET", "HEAD"].includes(req.method))
        throw fail("Metode tidak diizinkan.", 405);
      const files = {
        "/": "index.html",
        "/index.html": "index.html",
        "/css/style.css": "css/style.css",
        "/assets/unesa.png": "assets/unesa.png",
        "/template-nilai.csv": "template-nilai.csv",
      };
      for (const name of [
        "app",
        "classes",
        "ai",
        "auth",
        "members",
        "views",
        "events",
        "csv",
        "bootstrap",
        "rps-ai",
      ])
        files["/js/" + name + ".js"] = "js/" + name + ".js";
      for (const name of [
        "spark",
        "dashboard",
        "classes",
        "history",
        "settings",
        "growth",
        "check",
      ])
        files[`/assets/icons/${name}.svg`] = `assets/icons/${name}.svg`;
      const file = files[pathname];
      if (!file) throw fail("Tidak ditemukan.", 404);
      const types = {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".png": "image/png",
        ".svg": "image/svg+xml",
        ".csv": "text/csv",
      };
      res.writeHead(200, {
        "Content-Type": types[path.extname(file)] + "; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff",
      });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(path.resolve(__dirname, "../../public", file)).pipe(
        res,
      );
    } catch (e) {
      if (!res.headersSent)
        json(
          { error: e.status ? e.message : "Terjadi kesalahan server." },
          e.status || 500,
        );
      else res.end();
    }
  });
  server.on("close", () => {
    aiSettings.close();
    mainStore.close();
    demoStore.close();
  });
  return server;
}

module.exports = { createServer };
