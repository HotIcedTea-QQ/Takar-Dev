const path = require("node:path");
const fs = require("node:fs");
const envFile = path.resolve(__dirname, "../../.env");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const { createServer } = require("./server.cjs");
createServer().listen(4173, "127.0.0.1", () =>
  console.log("SiTAKAR: http://127.0.0.1:4173"),
);
