/* Check an injected panel script the way the browser will actually receive it.
 *
 * The patches' panel scripts go to webview/cc-panel.html as written
 * (lib/PanelScripts.ps1), and the host hands that file to every panel it
 * builds (lib/js/ccPanelFile.js). So what the browser runs is the fragment
 * list itself, joined in the order patch.ps1 joins it, with its __TOKEN__
 * placeholders filled. This joins it the same way and asks two things: does it
 * open with <script> (when it did not, its source was rendered on the page),
 * and does the script parse.
 *
 * Until 2026-11-29 the scripts sat inside a template literal in extension.js,
 * and this evaluated that literal first: no backtick, and no backslash beyond
 * a \u escape. That rule went with the template literal.
 *
 * Usage:
 *   node tools/check-injected.mjs <patch-name>
 *   node tools/check-injected.mjs --all
 *
 * Exit code is non-zero when any list fails. The fragment lists it checks are
 * in tools/injected-scripts.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import { root, SCRIPTS } from "./injected-scripts.mjs";

/* Placeholders stand in for the values patch.ps1 substitutes; the value does
   not matter, only that the script parses. */
const fill = (text) => text.replace(/__[A-Z]+__/g, (m) => "x".repeat(m.length));

function parseError(code) {
  try { new Function(code); return null; } catch (e) { return e.message; }
}

/* Every file on its own: the shared runtimes are each spliced into somebody
   else's script, so their concatenation is not a program. */
function checkEach(name, files, slots) {
  let ok = true;
  for (const f of files) {
    if (slots.includes(path.basename(f, ".js"))) continue;
    const err = parseError(fill(fs.readFileSync(path.join(root, f), "utf8")));
    if (err) { ok = false; console.log(`  ${name}: ${path.basename(f)} does not parse - ${err}`); }
  }
  console.log(`  ${name}: ${ok ? "ok" : "FAILED"} (${files.length} files, each on its own)`);
  return ok;
}

function check(name) {
  const spec = SCRIPTS[name];
  if (!spec) { console.log(`  ${name}: no fragment list registered, skipped`); return true; }

  /* `files` is repo-root paths, `dir` + `order` the older shorthand. */
  const files = spec.files || spec.order.map((f) => spec.dir + f + ".js");
  if (spec.each) return checkEach(name, files, spec.slots || []);

  const src = fill(files.map((f) => fs.readFileSync(path.join(root, f), "utf8")).join(""));
  if (src.trimStart().indexOf("<script") !== 0) {
    console.log(`  ${name}: the list does not open with <script> - something is concatenated before the fragment that opens it, and it will render as page text`);
    return false;
  }
  const body = src.slice(src.indexOf(">") + 1).split("</" + "script>").join("");
  const err = parseError(body);
  if (err) console.log(`  ${name}: the script does not parse - ${err}`);
  console.log(`  ${name}: ${err ? "FAILED" : "ok"} (${files.length} fragments, ${src.length} bytes)`);
  return !err;
}

const args = process.argv.slice(2);
const names = args.length && args[0] !== "--all" ? args : Object.keys(SCRIPTS);
let allOk = true;
for (const n of names) allOk = check(n) && allOk;
process.exit(allOk ? 0 : 1);
