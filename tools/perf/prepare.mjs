/* An extension to measure: the published VSIX from OpenVSX, unpacked into a
   folder of its own and patched there by apply.ps1 -ExtensionsDir. apply.ps1
   keeps the untouched bundles beside the patched ones (*.pristine,
   lib/Pristine.ps1), so that one folder serves both variants. Nothing outside
   the folder is touched.

   Only what a panel needs is fetched: the VSIX also carries the CLI itself
   (resources/native-binary, 256 MB unpacked of its 120 MB), which no panel
   loads - vsix.mjs reads ~4 MB of it instead of downloading it all. The slim
   copy is cached per version (CC_PERF_CACHE, default <tmp>/cc-perf/cache). */
import { cpSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchExtension } from './vsix.mjs';
import { runApply } from '../apply-run.mjs';
import { tempDir, removeTemp } from '../temp-dir.cjs';

const API = 'https://open-vsx.org/api/Anthropic/claude-code/win32-x64';
const vsixUrl = (v) => `${API}/${v}/file/Anthropic.claude-code-${v}@win32-x64.vsix`;
const NOT_FOR_A_PANEL = ['resources/native-binary', 'resources/audio-capture'];

async function listing() {
  const r = await fetch(API);
  if (!r.ok) throw new Error(`OpenVSX said ${r.status} for ${API}`);
  return r.json();
}

export async function latestVersion() {
  return (await listing()).version;
}

/* The newest `n` published versions, newest first. */
export async function recentVersions(n) {
  const all = Object.keys((await listing()).allVersions).filter((v) => /^\d+(\.\d+)+$/.test(v));
  const num = (v) => v.split('.').map(Number);
  all.sort((a, b) => {
    const [x, y] = [num(a), num(b)];
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
    return 0;
  });
  return all.slice(0, n);
}

/* The slim, unpatched extension of a version, from the cache or OpenVSX.
   Fetched into a sibling folder and renamed into place, so a run cut short
   never leaves a half copy that looks complete. */
async function slimExtension(version, log) {
  const cache = process.env.CC_PERF_CACHE || join(tmpdir(), 'cc-perf', 'cache');
  const slim = join(cache, `claude-code-${version}`);
  if (existsSync(join(slim, 'extension.js'))) return slim;
  const part = `${slim}.part`;
  rmSync(part, { recursive: true, force: true });
  mkdirSync(part, { recursive: true });
  const t = Date.now();
  const bytes = await fetchExtension(vsixUrl(version), part, NOT_FOR_A_PANEL);
  log(`fetched ${version} from OpenVSX: ${(bytes / 1e6).toFixed(1)} MB in ${Date.now() - t} ms`);
  /* A folder without extension.js is a half copy an older run left (one was
     found from 2026-10-16), and a rename onto a folder fails on Windows. */
  rmSync(slim, { recursive: true, force: true });
  renameSync(part, slim);
  return slim;
}

/* skip: patch names to leave out (apply.ps1 -Skip), to see what one costs.
   reshape: called with the unpatched copy's folder before apply.ps1 runs
   (tools/upstream-check/reshape).
   The patched copy is a folder of its own in %TEMP% (25 MB): call remove()
   once done with it. It goes when the process ends anyway (tools/temp-dir),
   and at once when it could not be patched. */
export async function prepareExtension({ repo, version, skip = [], reshape, log = () => {} }) {
  const v = version || (await latestVersion());
  const extensions = tempDir('cc-perf-ext-');
  try {
    return { ...(await patchInto(extensions, v, { repo, skip, reshape, log })), remove: () => removeTemp(extensions) };
  } catch (e) {
    removeTemp(extensions);
    throw e;
  }
}

async function patchInto(extensions, v, { repo, skip, reshape, log }) {
  const ext = join(extensions, `anthropic.claude-code-${v}-win32-x64`);
  cpSync(await slimExtension(v, log), ext, { recursive: true });
  if (reshape) reshape(ext);
  log(`patching ${v} with apply.ps1`);
  /* The way install.ps1 runs it (tools/apply-run.mjs), and nothing less than a
     clean run passes: this is the check every pull request into master has to
     pass, so a patch that throws, no longer finds its site, or names a class
     the current extension does not have stops the merge instead of reaching
     users. */
  const run = await runApply({ repo, extensionsDir: extensions, skip });
  const missed = [...run.failures.map((l) => `[fail] ${l}`), ...run.misses.map((l) => `[miss] ${l}`),
    ...run.parts.map((l) => `[part] ${l}`)];
  if (run.code || missed.length || !run.finished) {
    throw new Error(`apply.ps1 did not patch ${v} cleanly (exit ${run.code}):\n${missed.join('\n')}\n${run.out.slice(-2000)}`);
  }
  const out = run.out;
  for (const f of ['extension.js', 'webview/index.js', 'webview/index.css']) {
    if (!existsSync(join(ext, `${f}.pristine`))) throw new Error(`apply.ps1 left no ${f}.pristine:\n${out.slice(-2000)}`);
  }
  return { ext, version: v, missed };
}
