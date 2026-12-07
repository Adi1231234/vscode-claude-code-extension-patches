/* Runs every site query of a run against the original bundles, once.

   node locate.mjs <extension.js> <webview/index.js> <name>=<sites.mjs> ...

   Each sites.mjs exports { host: { <site>(t) }, web: { <site>(t) } }: `host`
   queries read extension.js, `web` ones webview/index.js. A bundle is parsed
   only if some query reads it, and only once; the two are parsed at the same
   time, each in a thread of its own (ask.mjs), because parsing is most of the
   cost (about 1.3 s a bundle). Prints one JSON object:
   { sites: { "<name>/<site>": <answer> | { miss } }, ms: { host, web } }.
   An answer is whatever the query returned, every place in it turned into an
   edit PowerShell can find again (points.mjs). */
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

const [hostFile, webFile, ...pairs] = process.argv.slice(2);
const files = { host: hostFile, web: webFile };
const mods = pairs.map((p) => ({ name: p.slice(0, p.indexOf('=')), path: p.slice(p.indexOf('=') + 1) }));

/* Which bundles any query reads. */
const kinds = new Set();
for (const { path } of mods) {
    const mod = await import(pathToFileURL(path).href).then((m) => m.default, () => null);
    if (!mod) { kinds.add('host').add('web'); continue; }   // ask.mjs reports it
    for (const kind of ['host', 'web']) if (Object.keys(mod[kind] ?? {}).length) kinds.add(kind);
}

function ask(kind) {
    return new Promise((resolve, reject) => {
        const w = new Worker(new URL('./ask.mjs', import.meta.url), { workerData: { file: files[kind], kind, mods } });
        w.once('message', resolve);
        w.once('error', reject);
        w.once('exit', (code) => reject(new Error(`the ${kind} thread stopped (${code})`)));
    });
}

const kindList = [...kinds];
const answers = await Promise.all(kindList.map(ask));
const out = { sites: {}, ms: {} };
kindList.forEach((kind, i) => {
    Object.assign(out.sites, answers[i].sites);
    out.ms[kind] = answers[i].ms;
});
process.stdout.write(JSON.stringify(out));
