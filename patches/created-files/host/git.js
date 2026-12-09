/* Runs git. Starting a process is one blocking call on Windows: it searches the
   PATH for git (45 entries here) and then waits while the system looks at the new
   process. Idle that took 19-75 ms; while or just after files were being looked at
   it took up to 835 ms (measured 2026-11-20). This runs on the created-files
   thread (host/main/worker.js), so only that thread waits for it, never the editor's. */
globalThis.__ccCFGit = globalThis.__ccCFGit || (function () {
    var execFile = require("child_process").execFile;
    var OPTIONS = { maxBuffer: 1 << 28, windowsHide: true };

    /* git's output for these arguments, or a rejection when it fails. */
    function run(args) {
        return new Promise(function (resolve, reject) {
            execFile("git", args, OPTIONS, function (err, stdout) { if (err) reject(err); else resolve(stdout); });
        });
    }

    return { run: run };
})();
