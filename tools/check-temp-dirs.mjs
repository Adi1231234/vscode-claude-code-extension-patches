/* Every temporary folder a test or tool makes comes from tools/temp-dir.cjs,
 * which removes it when the process ends, however it ends.
 *
 * Measured 2026-12-16 by running every test and tool with TEMP pointed at an
 * empty folder: perf and upstream-check left a 25 MB copy of the extension on
 * each run (15 of them, 340 MB, after one day's work), the live-update tests
 * 41 folders, and four more tests one each - each made its folder with
 * mkdtempSync and removed it by hand at its end, or never. So: no mkdtemp
 * outside tools/temp-dir.cjs.
 *
 * Usage: node tools/check-temp-dirs.mjs   (non-zero exit on a violation)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOME = "tools/temp-dir.cjs";
const SKIP = new Set(["node_modules", ".git", ".claude"]);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|mjs|cjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

const bad = [];
for (const file of walk(REPO)) {
  const rel = path.relative(REPO, file).split(path.sep).join("/");
  if (rel === HOME || rel === "tools/check-temp-dirs.mjs") continue;
  fs.readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    if (/\bmkdtemp(Sync)?\s*\(/.test(line)) bad.push(`${rel}:${i + 1}: ${line.trim()}`);
  });
}

if (bad.length) {
  console.error(`temp folders: ${bad.length} made outside ${HOME} - use its tempDir(prefix), which removes it when the process ends:`);
  bad.forEach((b) => console.error("  " + b));
  process.exit(1);
}
console.log(`  temp folders: ok (every one from ${HOME})`);
