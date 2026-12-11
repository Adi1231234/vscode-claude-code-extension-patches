/* The host half, built as patch.ps1 builds it: host/main/ runs here, with the
 * editor stubbed, and starts host/ on a thread of its own. Required by harness.js
 * once its folders are set up: the thread takes the environment as it is then. */
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');

const trashed = [];
const editor = { clipboard: '', hold: null };   // hold: a promise each delete begun now waits for
const vscodeStub = {
  Uri: { file: (p) => ({ fsPath: p }) },
  commands: { executeCommand: async () => {} },
  env: { clipboard: { writeText: async (t) => { editor.clipboard = t; } } },
  workspace: { fs: { delete: async (uri) => {
    if (editor.hold) await editor.hold;
    trashed.push(uri.fsPath);
    fs.rmSync(uri.fsPath, { recursive: true });
  } } }
};

const threads = [];   // every created-files thread started, newest last
const making = { refuse: 0 };   // how many of the next threads cannot be made
const workerThreads = { Worker: class extends Worker {
  constructor(...a) {
    if (making.refuse > 0) { making.refuse--; throw new Error('no thread can be made now'); }
    super(...a);
    threads.push(this);
  }
} };
const stubbed = (m) => (m === 'vscode' ? vscodeStub : m === 'worker_threads' ? workerThreads : require(m));

const part = (folder) => require(`../${folder}/load-order.json`)
  .map((name) => fs.readFileSync(path.join(__dirname, '..', folder, name), 'utf8')).join('\n');
const thread = Buffer.from(part('host').trim()).toString('base64');

/* Runs host/main/ and gives the globals it made, as lib/js/ccHostModules.js keeps them. */
function loadMain() {
  const before = new Set(Object.keys(globalThis));
  new Function('require', part('host/main').replace('__CF_WORKER_SOURCE__', thread))(stubbed);
  return Object.keys(globalThis).filter((k) => !before.has(k));
}
let mainKeys = loadMain();

/* A new copy swapped in while the editor runs (patches/live-update), the way
   ccHostModules.js release() does it: each value with a dispose() is asked to close
   what it holds open, the globals go, and the part runs again. */
function swap() {
  mainKeys.forEach((k) => { const v = globalThis[k]; if (v && typeof v.dispose === 'function') v.dispose(); });
  mainKeys.forEach((k) => { delete globalThis[k]; });
  mainKeys = loadMain();
}

/* Parts of host/ loaded here instead, for a test of one of them alone. */
const unit = (...names) => names.forEach((name) =>
  new Function('require', fs.readFileSync(path.join(__dirname, '..', 'host', name), 'utf8'))(stubbed));

module.exports = { trashed, editor, threads, making, swap, unit };
