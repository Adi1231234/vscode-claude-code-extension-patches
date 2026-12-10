/* What the tests share: the host half as the editor runs it (load.js), against
 * real files and a real git repository in a throwaway folder. Each test file gets
 * a folder of its own. */
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-host-'));
process.env.USERPROFILE = path.join(root, 'home');
process.env.LOCALAPPDATA = path.join(root, 'local');
process.env.TEMP = process.env.TMP = path.join(root, 'temp');
process.env.ProgramData = path.join(root, 'programdata');
/* The recorder's status (status.json) and each chat's state file (host/stateFiles.js). */
const statusDir = path.join(process.env.LOCALAPPDATA, 'claude-code-patches', 'created-files');
const stateDir = path.join(process.env.ProgramData, 'AdiTools', 'created-files');
fs.mkdirSync(statusDir, { recursive: true });
fs.mkdirSync(stateDir, { recursive: true });

const { trashed, editor, threads, making, swap, unit } = require('./load');

const touch = (...parts) => {
  const p = path.join(root, ...parts);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, 'x');
  return p;
};

/* A state file's lines, as the recorder writes them: an entry's id stays with its path here. */
const T0 = '2026-11-19T00:00:00Z';
const idOf = (p) => 'F' + p.toLowerCase();
const added = (p, extra) => Object.assign({ op: 'add', id: idOf(p), path: p, t: T0, pid: 1, image: 'node.exe' }, extra);
const line = (o) => JSON.stringify(Object.assign({ t: T0 }, o)) + '\r\n';
const fileOf = (id) => path.join(stateDir, id + '.jsonl');

/* A chat's state file of exact lines: a `state` line, then these ({ op, ... }). */
const events = (id, list, since) => fs.writeFileSync(fileOf(id),
  line({ op: 'state', v: 1, since: since || T0 }) + list.map(line).join(''));
/* A chat's state file naming these files (or folders, `dir`) as what it made. */
const state = (id, paths, dir) => events(id, paths.map((p) => added(p, dir ? { dir: true, files: 1 } : {})));
/* Lines the recorder adds to a state file; `gone` is a file it saw deleted. */
const append = (id, list) => fs.appendFileSync(fileOf(id), list.map(line).join(''));
const gone = (id, p) => append(id, [{ op: 'remove', id: idOf(p) }]);

/* A chat's transcript in its project folder (or a subagent's), from lines given as
   objects; and a file in the chat's scratchpad. */
function transcript(id, lines, opts) {
  const o = opts || {}, dir = path.join(root, 'home', '.claude', 'projects', o.slug || 'C--proj');
  const file = o.agent ? path.join(dir, id, 'subagents', `agent-${o.agent}.jsonl`) : path.join(dir, `${id}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  return file;
}
const said = (t) => ({ type: 'user', message: { role: 'user', content: 'hi' }, timestamp: new Date(t).toISOString() });
const wrote = (p, t, type) => ({ type: 'user', timestamp: new Date(t).toISOString(),
  toolUseResult: Object.assign(type ? { type } : {}, { filePath: p, structuredPatch: [], content: 'x' }) });
/* A subagent's Write as its transcript has it: the call, then its result, with no toolUseResult (CLI 2.1.330). */
const called = (p, t, id, result) => [
  { type: 'assistant', timestamp: new Date(t).toISOString(), message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Write', input: { file_path: p, content: 'x' } }] } },
  { type: 'user', timestamp: new Date(t).toISOString(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: result || 'File created successfully at: ' + p }] } },
];
const scratch = (id, ...parts) => touch('temp', 'claude', 'C--proj', id, 'scratchpad', ...parts);

function repo(name) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir);
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: 'pipe' });
  git('init', '-q'); git('config', 'user.email', 't@t'); git('config', 'user.name', 't');
  return { git, commitAll: () => { git('add', '-A'); git('commit', '-qm', 'x'); } };
}

const { panel, send, until, opened, open, names } = require('./panel');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(tests) {
  let failed = 0;
  // The editor's host thread never runs out of work, so the host lets its thread and timers go
  // (unref). A test has nothing else: with no panel open, a git call left the loop empty and the run
  // ended mid-test with exit code 0 and no summary, a pass nobody earned. One timer that never fires
  // holds the run the way the editor holds the host.
  const alive = setTimeout(() => {}, 2 ** 31 - 1);
  const only = process.env.CF_ONLY;   // a part of a test's name: run just those
  for (const [name, test] of Object.entries(tests)) {
    if (only && !name.includes(only)) continue;
    try { await test(); console.log('ok   ' + name); }
    catch (e) {
      failed++;
      const at = (e.stack || '').split('\n').find((l) => l.includes('.test.js')) || '';
      console.log('FAIL ' + name + '\n     ' + e.message + '\n     ' + at.trim());
    }
  }
  clearTimeout(alive);
  try { fs.rmSync(root, { recursive: true, force: true }); } catch (e) {}
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
}

module.exports = { root, statusDir, stateDir, trashed, editor, threads, making, swap, unit, touch, idOf, added, state, events, append, gone, transcript, said, wrote, called, scratch, repo, panel, send, until, opened, open, names, wait, run };
