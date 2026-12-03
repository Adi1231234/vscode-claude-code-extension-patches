/* patches/patch-report/host/report.js, run in Node with `vscode` faked.
   Run: node patches/patch-report/tests/report.test.js

   1. an empty list shows nothing
   2. a list is shown, naming the version and every patch
   3. "Don't show again" keeps that list quiet
   4. a different list is shown again
   5. no report file (an install from before this patch) shows nothing */
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), Module = require('module');

const code = fs.readFileSync(path.join(__dirname, '..', 'host', 'report.js'), 'utf8');
const ext = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-report-ext-'));
process.env.LOCALAPPDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-report-seen-'));
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failed++; };

/* Loads report.js as extension.js would, with `pick` as the user's answer. */
async function start(report, pick) {
  const file = path.join(ext, 'cc-patch-report.json');
  if (report) fs.writeFileSync(file, JSON.stringify(report)); else fs.rmSync(file, { force: true });
  const shown = [];
  let done;
  const answered = new Promise((r) => { done = r; });
  const vscode = { window: { showWarningMessage: (msg) => { shown.push(msg); return { then: (f) => { f(pick); done(); } }; } } };
  const req = (id) => (id === 'vscode' ? vscode : Module.createRequire(path.join(ext, 'extension.js'))(id));
  vm.runInNewContext(code, { require: req, __dirname: ext, process });
  if (shown.length) await answered;
  return shown;
}

(async () => {
  check('an empty list shows nothing', (await start({ version: '2.1.334', missed: [] })).length === 0);
  const s = await start({ version: '2.1.334', missed: ['rtl', 'zoom'] }, undefined);
  check('a list names the version and every patch', s.length === 1 && /2[.]1[.]334/.test(s[0]) && /rtl, zoom/.test(s[0]));
  await start({ version: '2.1.334', missed: ['rtl', 'zoom'] }, "Don't show again");
  check('"Don\'t show again" keeps that list quiet', (await start({ version: '2.1.334', missed: ['rtl', 'zoom'] })).length === 0);
  check('a different list is shown again', (await start({ version: '2.1.334', missed: ['rtl'] }, undefined)).length === 1);
  check('no report file shows nothing', (await start(null)).length === 0);
  process.exitCode = failed ? 1 : 0;
})();
