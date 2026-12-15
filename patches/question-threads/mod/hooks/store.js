// Where a session's questions live, and the mod's one way to add to them.
//
// The folder is outside the extension, which an update replaces whole, and
// outside any worktree: %LOCALAPPDATA%\claude-code-patches\question-threads\
// <sid> (the host reads the same folder, host/files.js). Every event is a
// file of its own, written once (derive.js): the mod writes only claude.*.
// A new file is written beside its name, then moved onto it in one step, so
// a reader never finds half an event.
//
// A folder that cannot be listed or an event that cannot be read fails the
// call: no answer is better than one built on part of the questions. Only an
// event file that does not parse is left out (it is not ours to mend, and it
// must not stop every later call). Calls in this process take turns, so two
// asks at once get the numbers they say.
//
// `io` is what register.js lets this file do: only that file may hold $.
import './derive.js'

const FOLDER = 'claude-code-patches/question-threads'
const NAME = /^(claude|adi)\.[0-9A-Za-z-]+\.json$/
const known = new Map()   // path -> event: a file never changes once written

async function folder(io) {
  const local = await io.local()
  const home = await io.home()
  const base = local || (home ? home + '/.local/share' : '')
  if (!base) throw new Error('no folder for the questions: LOCALAPPDATA and HOME are both unset')
  return base.replace(/\\/g, '/') + '/' + FOLDER + '/' + (await io.sid())
}

async function event(io, path) {
  if (!known.has(path)) {
    const text = await io.read(path)
    try { known.set(path, JSON.parse(text)) } catch { return null }
  }
  return known.get(path)
}

// Both sides' events in the session's folder; none when it is not there yet.
async function events(io, dir) {
  const out = { claude: [], adi: [] }
  if (!(await io.exists(dir))) return out
  const names = (await io.list(dir)).filter((x) => x.kind === 'file' && NAME.test(x.name)).map((x) => x.name)
  const read = await Promise.all(names.map((name) => event(io, dir + '/' + name)))
  names.forEach((name, i) => { if (read[i]) out[name.split('.')[0]].push(read[i]) })
  return out
}

// A scan of the new file (an anti-virus) can refuse the rename for a moment
// on Windows: tried again for about a second, as host/files.js does.
const HELD = /\b(EPERM|EBUSY|EACCES)\b/

async function place(io, path, text) {
  await io.write(path + '.cc-new', text)
  for (let i = 0; ; i++) {
    try { return await io.rename(path + '.cc-new', path) } catch (err) {
      if (i >= 10 || !HELD.test(String((err && err.code) || '') + ' ' + String(err && err.message))) {
        await io.remove(path + '.cc-new').catch(() => {})
        throw err
      }
    }
    await io.sleep(100)
  }
}

async function add(io, dir, e) {
  const path = `${dir}/claude.${e.id}.json`
  await place(io, path, JSON.stringify(e))
  known.set(path, e)
}

let turn = Promise.resolve()

// Runs fn(threads, at), the questions as they stand and the time for a new
// event of Claude's, and writes each event it returns as `add`. Resolves with
// what fn answered as `answer`.
export function change(io, fn) {
  const run = turn.then(async () => {
    const dir = await folder(io)
    const ev = await events(io, dir)
    const D = globalThis.__ccQTDerive
    const out = fn(D.threads(ev.claude, ev.adi), D.stamp(ev.claude.concat(ev.adi)))
    for (const e of out.add || []) await add(io, dir, e)
    return out.answer
  })
  turn = run.catch(() => {})
  return run
}

// The session's questions as they stand, for reading only.
export async function current(io) {
  const ev = await events(io, await folder(io))
  return globalThis.__ccQTDerive.threads(ev.claude, ev.adi)
}
