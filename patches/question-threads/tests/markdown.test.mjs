/* Claude's messages in the Questions view are drawn as CommonMark, by the
 * app's own markdown (runtime/app-markdown.js): the cases in
 * tests/markdown/cases.json - numbered questions with bullets under them, the
 * real message that showed "1." three times, a list starting at 5, the `1)`
 * style, blank lines between items, indented sub-bullets, "text\n2. b",
 * numbered lists inside bullets, a code block inside an item, raw HTML
 * (text, never markup), Hebrew and English mixed - each drawn in the real
 * patched panel, in a headless Chrome (tools/perf), and compared with what
 * CommonMark makes of it (the fixture's `commonmark`, from micromark 4.0.2).
 *
 *     node patches/question-threads/tests/markdown.test.mjs
 *     node patches/question-threads/tests/markdown.test.mjs --version 2.1.352   (default: tools/perf's pin)
 *     node patches/question-threads/tests/markdown.test.mjs --ext <an extension apply.ps1 patched>
 *
 * Pinned too: the app's markdown was there to draw with (no message fell
 * back to the text as written), and a Hebrew message read right to left. */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from '../../../tools/perf/chrome.mjs';
import { prepareExtension } from '../../../tools/perf/prepare.mjs';
import { closeTab, evaluate, openTab, script } from '../../../tools/perf/run.mjs';
import { startServer } from '../../../tools/perf/serve.mjs';
import { budgets, panelData } from '../../../tools/perf/data.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..', '..');
const argv = process.argv.slice(2);
const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const ext = opt('--ext') && resolve(opt('--ext'));
const { cases } = JSON.parse(readFileSync(join(HERE, 'markdown', 'cases.json'), 'utf8'));

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL: ' + m)); };

const chromeStarting = launchChrome();
chromeStarting.catch(() => {});
const prepared = ext ? { ext } : await prepareExtension({ repo: REPO, version: opt('--version') || budgets().version });
const server = await startServer({ ext: prepared.ext, data: panelData(2) });
const chrome = await chromeStarting;
let drawn;
try {
    const tab = await openTab(chrome.port, `${server.origin}/__host/blank.html`);
    try {
        const loaded = new Promise((r) => tab.page.on('Page.loadEventFired', r));
        await tab.page.send('Page.navigate', { url: `${server.origin}/v/patched/panel.html` });
        await loaded;
        const ready = await evaluate(tab.page, script('settled.js', { __QUIET__: '300',
            __UNTIL__: "window.__ccAppMarkdown && document.getElementById('cc-qt')" }));
        ok(ready.ok, `the panel booted with the app's markdown and the Questions button (${JSON.stringify(ready)})`);
        if (ready.ok) {
            drawn = await evaluate(tab.page, readFileSync(join(HERE, 'markdown', 'render.js'), 'utf8')
                .split('__CASES__').join(JSON.stringify(cases)));
        }
    } finally {
        await closeTab(chrome.port, tab);
    }
} finally {
    await chrome.close();
    await server.close();
    if (prepared.remove) prepared.remove();
}

if (drawn !== undefined && !Array.isArray(drawn)) ok(false, `the cases could not be drawn: ${JSON.stringify(drawn)}`);
drawn = Array.isArray(drawn) ? drawn : [];
for (const d of drawn) {
    ok(!d.plain, `${d.name}: drawn by the app's markdown, not as written`);
    ok(d.app === d.commonmark, `${d.name}: as CommonMark\n    app:        ${d.app}\n    commonmark: ${d.commonmark}`);
}
ok(drawn.length === cases.length, `every case drawn (${drawn.length} of ${cases.length})`);
const hebrew = drawn.filter((d) => /Hebrew|real stored/.test(d.name));
ok(hebrew.length === 2 && hebrew.every((d) => d.dir === 'rtl'), `the Hebrew messages read right to left (${hebrew.map((d) => d.dir)})`);

console.log(`markdown: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
