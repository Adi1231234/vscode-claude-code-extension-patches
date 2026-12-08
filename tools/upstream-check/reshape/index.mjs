/* Forms a release can take next, applied to both bundles of an unpatched copy
   before apply.ps1 runs: each site query must still find its site. The form a
   release already broke us with goes here, so the next one is caught before
   it ships (lib/ast/README.md, "Checking a query"). */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lazyInit } from './lazy-init.mjs';

export const RESHAPES = { 'lazy-init': lazyInit };

export function reshapeExtension(ext, name, log = () => {}) {
    const reshape = RESHAPES[name];
    if (!reshape) throw new Error(`no reshape named ${name}; known: ${Object.keys(RESHAPES).join(', ')}`);
    for (const f of ['extension.js', 'webview/index.js']) {
        const path = join(ext, f);
        const { text, moved } = reshape(readFileSync(path, 'utf8'));
        writeFileSync(path, text);
        log(`${name}: ${f}, ${moved} declarations moved`);
    }
}
