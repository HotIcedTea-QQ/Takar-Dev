const { OAuth2Client } = require("google-auth-library");
const { randomBytes, createHash } = require("node:crypto");
const { fail } = require("./validation.cjs");

function unesaIdentity(payload) {
  if (
    !payload ||
    payload.email_verified !== true ||
    typeof payload.sub !== "string" ||
    !payload.sub ||
    payload.sub.length > 255
  )
    throw fail("Identitas Google belum terverifikasi.", 403);
  const email = String(payload.email || "").toLowerCase();
  const match = /^([^@\s]+)@(mhs\.unesa\.ac\.id|unesa\.ac\.id)$/.exec(email);
  if (!match || !["unesa.ac.id", "mhs.unesa.ac.id"].includes(payload.hd))
    throw fail("Gunakan akun Google Workspace UNESA.", 403);
  const student = match[2] === "mhs.unesa.ac.id";
  if (student && !/^\d{1,40}$/.test(match[1]))
    throw fail("Email mahasiswa harus berformat NIM@mhs.unesa.ac.id.", 403);
  return {
    subject: payload.sub,
    email,
    name: String(payload.name || match[1]).slice(0, 150),
    role: student ? "mahasiswa" : "dosen",
    nim: student ? match[1] : null,
  };
}

function createGoogleAuth(config = {}) {
  const clientId = config.clientId || process.env.GOOGLE_CLIENT_ID;
  const clientSecret = config.clientSecret || process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri =
    config.redirectUri ||
    process.env.GOOGLE_REDIRECT_URI ||
    "http://127.0.0.1:4173/api/auth/google/callback";
  const enabled = !!(clientId && clientSecret);
  const client = enabled
    ? new OAuth2Client(clientId, clientSecret, redirectUri)
    : null;
  return {
    enabled,
    start(session) {
      if (!enabled)
        throw fail(
          "Google SSO belum dikonfigurasi. Gunakan login demo sementara.",
          503,
        );
      const state = randomBytes(32).toString("hex"),
        nonce = randomBytes(32).toString("hex"),
        verifier = randomBytes(48).toString("base64url");
      session.google = { state, nonce, verifier, expires: Date.now() + 600000 };
      return client.generateAuthUrl({
        scope: ["openid", "email", "profile"],
        state,
        nonce,
        prompt: "select_account",
        hd: "*",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
      });
    },
    async finish(session, params) {
      const pending = session.google;
      delete session.google;
      if (
        !enabled ||
        !pending ||
        pending.expires < Date.now() ||
        params.get("state") !== pending.state
      )
        throw fail(
          "Sesi Google kedaluwarsa atau tidak cocok. Mulai login kembali.",
          403,
        );
      if (params.has("error")) throw fail("Login Google dibatalkan.", 400);
      const code = params.get("code");
      if (!code || code.length > 4096) throw fail("Kode Google tidak valid.");
      let payload;
      try {
        const { tokens } = await client.getToken({
          code,
          codeVerifier: pending.verifier,
          redirect_uri: redirectUri,
        });
        const ticket = await client.verifyIdToken({
          idToken: tokens.id_token,
          audience: clientId,
        });
        payload = ticket.getPayload();
      } catch {
        throw fail(
          "Login Google tidak dapat diverifikasi. Silakan coba lagi.",
          401,
        );
      }
      if (payload?.nonce !== pending.nonce)
        throw fail("Nonce Google tidak cocok.", 403);
      return unesaIdentity(payload);
    },
  };
}
module.exports = { createGoogleAuth, unesaIdentity };
