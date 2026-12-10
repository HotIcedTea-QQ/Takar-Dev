const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
function check(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) check(file);
    else if (/\.(js|cjs)$/.test(file)) {
      const r = spawnSync(process.execPath, ["--check", file], {
        stdio: "inherit",
      });
      if (r.status !== 0) process.exit(r.status || 1);
    }
  }
}
for (const dir of ["api", "src", "public/js", "tests", "scripts"]) check(dir);
console.log("Semua berkas JavaScript valid.");
