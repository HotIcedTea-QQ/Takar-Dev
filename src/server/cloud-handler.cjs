const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Readable } = require("node:stream");
const { createServer } = require("./server.cjs");
const { createRemote } = require("./cloud-store.cjs");
const FILES = ["main.sqlite", "demo.sqlite", "ai.sqlite", "ai.sqlite.key"];

// Capture the complete API response: never report success until cloud persistence succeeds.
function capture() {
  return {
    statusCode: 200,
    headers: {},
    chunks: [],
    headersSent: false,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
    },
    writeHead(status, headers = {}) {
      this.statusCode = status;
      for (const [k, v] of Object.entries(headers)) this.setHeader(k, v);
    },
    end(chunk) {
      if (chunk) this.chunks.push(Buffer.from(chunk));
      this.headersSent = true;
    },
  };
}
function createCloudHandler({
  env = process.env,
  remote,
  fetcher = fetch,
} = {}) {
  return async (req, res) => {
    let owner, backend, directory;
    let closed = false;
    const close = () => {
      if (backend && !closed) {
        backend.emit("close");
        closed = true;
      }
    };
    try {
      const hosts = [
        env.VERCEL_URL,
        env.VERCEL_PROJECT_PRODUCTION_URL,
        ...(env.SITAKAR_ALLOWED_HOSTS || "").split(","),
      ].filter(Boolean);
      if (!hosts.includes(req.headers.host))
        throw Object.assign(Error("Host tidak diizinkan."), { status: 403 });
      if (
        req.headers.origin &&
        !hosts.map((host) => "https://" + host).includes(req.headers.origin)
      )
        throw Object.assign(Error("Origin tidak diizinkan."), { status: 403 });
      remote ||= createRemote(env, fetcher);
      const url = new URL(req.url, "https://" + req.headers.host);
      const route = url.searchParams.get("route");
      const pathname = route ? "/api/" + route : url.pathname;
      if (!pathname.startsWith("/api/") || pathname.includes(".."))
        throw Object.assign(Error("Endpoint tidak ditemukan."), {
          status: 404,
        });
      if (pathname.startsWith("/api/auth/google/"))
        throw Object.assign(
          Error(
            "Deployment ini khusus demo. Google SSO tersedia pada instalasi institusi.",
          ),
          { status: 403 },
        );
      const chunks = [];
      let length = 0;
      if (req.body !== undefined) {
        const body = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(
              typeof req.body === "string"
                ? req.body
                : JSON.stringify(req.body),
            );
        chunks.push(body);
        length = body.length;
      } else {
        for await (const chunk of req) {
          const b = Buffer.from(chunk);
          chunks.push(b);
          length += b.length;
          if (length > 3_000_000) break;
        }
      }
      if (length > 3_000_000)
        throw Object.assign(
          Error("Permintaan demo maksimal 3 MB; gunakan PDF maksimal 1 MB."),
          { status: 413 },
        );
      const body = Buffer.concat(chunks);
      if (pathname === "/api/rps/preview" && body.length > 1_450_000)
        throw Object.assign(Error("PDF demo cloud maksimal 1 MB."), {
          status: 413,
        });
      owner = await remote.acquire();
      const state = await remote.read();
      directory = fs.mkdtempSync(path.join(os.tmpdir(), "sitakar-"));
      for (const name of FILES)
        if (state?.files[name])
          fs.writeFileSync(path.join(directory, name), state.files[name], {
            mode: 0o600,
          });
      const sessions = new Map(state?.sessions || []);
      for (const [id, session] of sessions) {
        if (session.expires < Date.now()) sessions.delete(id);
        else if (session.rpsDraft?.expires < Date.now())
          delete session.rpsDraft;
      }
      backend = createServer(fetcher, {
        database: path.join(directory, "main.sqlite"),
        demoDatabase: path.join(directory, "demo.sqlite"),
        aiSettingsDatabase: path.join(directory, "ai.sqlite"),
        sessions,
        hosts,
        secure: true,
        cloudDemo: true,
        demoEnabled: true,
        googleAuth: { enabled: false },
      });
      const input = Readable.from(body.length ? [body] : []);
      Object.assign(input, {
        method: req.method,
        url: pathname,
        headers: req.headers,
        socket: req.socket || {},
      });
      const output = capture();
      await backend.listeners("request")[0](input, output);
      close(); // Closing SQLite checkpoints WAL before reading snapshot bytes.
      const result = Buffer.concat(output.chunks);
      if (result.length > 4_000_000)
        throw Object.assign(
          Error(
            "Hasil terlalu besar untuk demo Vercel. Kurangi data sebelum ekspor.",
          ),
          { status: 413 },
        );
      const files = Object.fromEntries(
        FILES.map((name) => [
          name,
          fs.readFileSync(path.join(directory, name)),
        ]),
      );
      const cleanSessions = [...sessions].map(([id, s]) => {
        const { persistAI, config, ...value } = s;
        return [id, value];
      });
      await remote.commit(owner, { files, sessions: cleanSessions });
      owner = null;
      res.writeHead(output.statusCode, output.headers);
      res.end(result);
    } catch (error) {
      res.writeHead(error.status || 503, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          error: error.status
            ? error.message
            : "Penyimpanan demo belum siap atau gagal. Periksa konfigurasi Upstash dan SITAKAR_CLOUD_SECRET, lalu coba lagi.",
        }),
      );
    } finally {
      close();
      if (owner) await remote.release(owner).catch(() => {});
      // Directory was freshly created by mkdtemp, never derived from request input.
      if (directory) fs.rmSync(directory, { recursive: true, force: true });
    }
  };
}
module.exports = { createCloudHandler };
