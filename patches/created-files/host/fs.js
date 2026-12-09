/* The file system without Electron's archive support. The extension host is an
   Electron process, whose fs takes any path ending in .asar for an archive: it
   opens the file, keeps it open, and reports it as a folder. In Adi Tools that hid
   a chat's freshly built app.asar from the list and held it so that it could
   neither be deleted nor rebuilt (measured 2026-11-19). Electron's "original-fs"
   is the plain one, in the created-files thread too (checked in the editor,
   2026-12-09: a chat's app.asar listed as a file); outside Electron (the tests)
   it does not exist. */
globalThis.__ccCFFs = globalThis.__ccCFFs || (function () {
    try { return require("original-fs"); }
    catch (e) { return require("fs"); }
})();

/* What is at a path, or null when nothing is. */
globalThis.__ccCFStatOf = globalThis.__ccCFStatOf || function (p) {
    return globalThis.__ccCFFs.promises.stat(p).catch(function () { return null; });
};
