/* One bundle's share of locate.mjs, run in a thread of its own: parse it once
   and ask it every query of its kind (`host` or `web`). Posts back
   { sites: { "<name>/<site>": <answer> | { miss } }, ms }. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { queryContext, Miss } from './query.mjs';
import { resolvePlaces } from './points.mjs';

const { file, kind, mods } = workerData;
const t0 = performance.now();
/* A bundle that cannot be read or parsed is a miss for each of its queries,
   with the reason; the other bundle's queries still answer. */
let t, unread;
try {
    t = queryContext(readFileSync(file, 'utf8'));
} catch (e) {
    unread = `${kind === 'host' ? 'extension.js' : 'webview/index.js'} could not be read: ${e.message}`;
}
const ms = Math.round(performance.now() - t0);

const sites = {};
for (const { name, path } of mods) {
    /* A query file that does not load is that patch's miss, not everyone's. */
    let mod;
    try {
        mod = (await import(pathToFileURL(path).href)).default;
    } catch (e) {
        sites[`${name}/*`] = { miss: `its sites.mjs does not load: ${e.message}` };
        continue;
    }
    for (const [site, query] of Object.entries(mod?.[kind] ?? {})) {
        try {
            if (unread) throw new Miss(unread);
            sites[`${name}/${site}`] = resolvePlaces(t.src, query(t));
        } catch (e) {
            sites[`${name}/${site}`] = { miss: e instanceof Miss ? e.message : `the query threw: ${e.message}` };
        }
    }
}
parentPort.postMessage({ sites, ms });
