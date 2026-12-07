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
const t = queryContext(readFileSync(file, 'utf8'));
const ms = Math.round(performance.now() - t0);

const sites = {};
for (const { name, path } of mods) {
    const mod = (await import(pathToFileURL(path).href)).default;
    for (const [site, query] of Object.entries(mod[kind] ?? {})) {
        try {
            sites[`${name}/${site}`] = resolvePlaces(t.src, query(t));
        } catch (e) {
            sites[`${name}/${site}`] = { miss: e instanceof Miss ? e.message : `the query threw: ${e.message}` };
        }
    }
}
parentPort.postMessage({ sites, ms });
