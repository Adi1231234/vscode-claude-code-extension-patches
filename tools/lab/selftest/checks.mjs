/* The checks that need nothing but the repo and a patched lab: does everything
   parse, did every patch land, and does every panel script parse in the form
   the browser gets it (webview/cc-panel.html). */

import { readFileSync, readdirSync, existsSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { REPO } from '../paths.mjs';
import { webviewRuntimeViolations } from '../../check-webview-runtime.mjs';

const parses = (file) => {
    try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }); return null; }
    catch (e) { return String(e.stderr || e.message).split('\n')[0].slice(0, 160); }
};

/* Newlines, not split().length - a file ending in one would otherwise count a line
   longer than it is, and 150 is a limit a file is allowed to sit exactly on. This
   counts what `wc -l` and PowerShell's Measure-Object -Line count. */
const lines = (file) => (readFileSync(file, 'utf8').match(/\n/g) || []).length;

/* `vendor/` holds a third-party library as published (lib/ast/vendor: acorn),
   not code of ours: it is never edited, so no rule of ours is checked in it. */
const walk = function* (dir, ext) {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, name.name);
        if (name.isDirectory()) { if (name.name !== 'vendor') yield* walk(p, ext); }
        else if (name.name.endsWith(ext)) yield p;
    }
};

export function staticChecks(check) {
    const bad = [];
    for (const dir of ['tools/lab', 'tools/cdp']) {
        for (const f of walk(join(REPO, dir), '.mjs')) if (parses(f)) bad.push(`${f}: ${parses(f)}`);
    }
    check('every lab and cdp module parses', !bad.length, bad.join(' | '));

    /* The 150-line rule is for source, not for prose. */
    const big = [];
    for (const dir of ['tools/lab', 'tools/cdp', 'lib', 'patches']) {
        for (const ext of ['.mjs', '.js', '.ps1']) {
            for (const f of walk(join(REPO, dir), ext)) if (lines(f) > 150) big.push(`${f.slice(REPO.length + 1)}=${lines(f)}`);
        }
    }
    check('no source file over 150 lines', !big.length, big.join(', '));

    /* No timer and no observer of its own in any panel script: every panel runs
       every script, on one thread they all share (tools/check-webview-runtime.mjs). */
    const rt = webviewRuntimeViolations();
    check('webview runtime: no setInterval, one MutationObserver', !rt.bad.length, rt.bad.join(' | '));

}

/* Every guard the patches declare, checked against whichever bundle its patch
   writes to - read out of the sources so a new patch is covered without anyone
   remembering to add it here. */
export function bundleChecks(check, lay) {
    const extRoot = lay.extensions;
    const dir = existsSync(extRoot) && readdirSync(extRoot).find((d) => d.includes('claude-code'));
    if (!dir) return check('the lab has a patched extension', false, `nothing under ${extRoot}`);
    const ext = join(extRoot, dir);
    const js = join(ext, 'extension.js');
    const web = join(ext, 'webview', 'index.js');

    check('patched extension.js parses', !parses(js), parses(js) || '');
    check('patched webview/index.js parses', !parses(web), parses(web) || '');

    const panelFile = join(ext, 'webview', 'cc-panel.html');
    const panel = existsSync(panelFile) ? readFileSync(panelFile, 'utf8') : '';
    const bundles = [readFileSync(js, 'utf8'), readFileSync(web, 'utf8'),
        readFileSync(join(ext, 'webview', 'index.css'), 'utf8'), panel];
    const guards = [...new Set(readdirSync(join(REPO, 'patches')).flatMap((name) => {
        const f = join(REPO, 'patches', name, 'patch.ps1');
        return existsSync(f) ? [...readFileSync(f, 'utf8').matchAll(/'(\/\* [A-Z0-9 _-]+ \*\/)'/g)].map((m) => m[1]) : [];
    }))];
    const missing = guards.filter((g) => !bundles.some((b) => b.includes(g)));
    check(`all ${guards.length} patch guards landed`, !missing.length, missing.join(', '));

    panelScripts(check, panel);
}

/* The panel scripts as the browser runs them: webview/cc-panel.html is handed to
   every panel as written (lib/js/ccPanelFile.js), so each guarded <script> in it
   is pulled out and parsed in that form. Patch-time assembly is covered too:
   this reads what apply.ps1 wrote, not the sources. */
function panelScripts(check, d) {
    const blocks = [...d.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
        .filter((m) => /\/\* [A-Z0-9]+ \*\//.test(m[1]));
    check('webview/cc-panel.html carries the panel scripts', blocks.length > 0);

    for (const m of blocks) {
        const guard = (m[1].match(/\/\* [A-Z0-9]+ \*\//) || ['?'])[0];
        const out = join(process.env.TEMP, `_cclab-eval-${process.pid}.js`);
        writeFileSync(out, m[1]);
        const err = parses(out);
        rmSync(out, { force: true });
        check(`${guard} parses as the browser runs it (${m[1].split('\n').length} lines)`, !err, err || '');
    }
}
