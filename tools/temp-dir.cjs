/* A temporary folder that is removed when the process ends, however it ends:
 * a run that passes, a check that fails, process.exit(), an uncaught throw,
 * or Ctrl+C. Every test and tool that needs a scratch folder in %TEMP% takes
 * it from here, so none is left behind. Measured 2026-12-16 with TEMP pointed
 * at an empty folder: perf and upstream-check left a 25 MB copy of the
 * extension on every run, the live-update tests 41 folders, and four more
 * tests one each; the tests that removed theirs at the end left it whenever
 * they failed first.
 *
 *     const { tempDir, removeTemp } = require('../../../tools/temp-dir.cjs');
 *     const dir = tempDir('cc-mine-');   // gone when the process ends
 *     tempDir('p-', parent)              // the same, made under parent
 *     removeTemp(dir);                   // or now, when it is done with sooner
 *     leaveTemp(dir);                    // not at the end: another removes it
 *
 * A removal is retried for a moment: on Windows a file another process (an
 * anti-virus scan, a browser still closing) holds for a moment cannot go. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const made = new Set();
const RETRY = { recursive: true, force: true, maxRetries: 10, retryDelay: 100 };

function removeTemp(dir) {
    made.delete(dir);
    try { fs.rmSync(dir, RETRY); } catch (e) {
        console.warn('[temp-dir] could not remove ' + dir + ': ' + e.message);
    }
}

function removeAll() { [...made].forEach(removeTemp); }

process.on('exit', removeAll);
/* Ctrl+C or a kill ends the process without 'exit' unless it is asked for. */
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => process.exit(128 + os.constants.signals[signal]));
}

function tempDir(prefix, parent = os.tmpdir()) {
    fs.mkdirSync(parent, { recursive: true });
    const dir = fs.mkdtempSync(path.join(parent, prefix));
    made.add(dir);
    return dir;
}

/* For a folder something else still holds at the end (a browser's profile):
   its removal is handed to whoever sweeps that parent next. */
function leaveTemp(dir) { made.delete(dir); }

module.exports = { tempDir, removeTemp, leaveTemp };
