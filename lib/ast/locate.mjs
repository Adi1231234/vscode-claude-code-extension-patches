/* Runs every site query of a run against the original bundles, once.

   node locate.mjs <extension.js> <webview/index.js> <name>=<sites.mjs> ...

   Each sites.mjs exports { host: { <site>(t) }, web: { <site>(t) } }: `host`
   queries read extension.js, `web` ones webview/index.js. A bundle is parsed
   only if some query reads it, and only once. Prints one JSON object:
   { sites: { "<name>/<site>": <answer> | { miss } }, ms: { host, web } }.
   An answer is whatever the query returned, every place in it turned into an
   edit PowerShell can find again (points.mjs). */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { queryContext, Miss } from './query.mjs';
import { resolvePlaces } from './points.mjs';

const [hostFile, webFile, ...mods] = process.argv.slice(2);
const files = { host: hostFile, web: webFile };
const contexts = {};
const ms = {};

function contextFor(kind) {
    if (!contexts[kind]) {
        const t0 = performance.now();
        contexts[kind] = queryContext(readFileSync(files[kind], 'utf8'));
        ms[kind] = Math.round(performance.now() - t0);
    }
    return contexts[kind];
}

const sites = {};
for (const pair of mods) {
    const eq = pair.indexOf('=');
    const name = pair.slice(0, eq);
    const mod = (await import(pathToFileURL(pair.slice(eq + 1)).href)).default;
    for (const kind of ['host', 'web']) {
        for (const [site, query] of Object.entries(mod[kind] ?? {})) {
            const key = `${name}/${site}`;
            try {
                const t = contextFor(kind);
                sites[key] = resolvePlaces(t.src, query(t));
            } catch (e) {
                sites[key] = { miss: e instanceof Miss ? e.message : `the query threw: ${e.message}` };
            }
        }
    }
}
process.stdout.write(JSON.stringify({ sites, ms }));
