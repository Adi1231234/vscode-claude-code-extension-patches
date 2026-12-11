/* Is a path inside one of these folders? Both lower-cased: a folder a chat made
   stands for everything under it, so another record's word about a path below it
   does not count, and is not listed apart. The same as adi-tools'
   packages/created-files/underFolder.mjs. */
globalThis.__ccCFUnderFolder = globalThis.__ccCFUnderFolder || function (folders, key) {
    if (folders.size === 0) return false;
    for (var i = key.lastIndexOf("\\"); i > 0; i = key.lastIndexOf("\\", i - 1)) if (folders.has(key.slice(0, i))) return true;
    return false;
};
