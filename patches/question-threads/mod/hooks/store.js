// Where a session's questions live, and the mod's one way to change them.
//
// The folder is outside the extension, which an update replaces whole, and
// outside any worktree: %LOCALAPPDATA%\claude-code-patches\question-threads
// (the host reads the same folder, host/files.js). The mod writes only
// <sid>.claude.json; the person's answers are <sid>.adi.json, the host's.
//
// A file is replaced whole: written beside itself, then moved over the old
// one in one step, so a reader never finds half a file, and a crash mid-write
// leaves the last good one. Calls in this process take turns (one queue), so
// two tool calls at once never lose each other's event.
//
// `io` is what register.js lets this file do: only that file may hold $.
import './derive.js'

const FOLDER = 'claude-code-patches/question-threads'

async function folder(io) {
  const local = await io.local()
  const home = await io.home()
  const base = local || (home ? home + '/.local/share' : '')
  if (!base) throw new Error('no folder for the questions: LOCALAPPDATA and HOME are both unset')
  return base.replace(/\\/g, '/') + '/' + FOLDER
}

async function files(io) {
  const dir = await folder(io)
  const sid = await io.sid()
  return { claude: `${dir}/${sid}.claude.json`, adi: `${dir}/${sid}.adi.json` }
}

// A missing file is no events. One that does not parse throws: writing an
// empty list over it would lose every question in it.
async function events(io, file) {
  let text
  try {
    text = await io.read(file)
  } catch {
    return []
  }
  const data = JSON.parse(text)
  return Array.isArray(data.events) ? data.events : []
}

async function save(io, file, list) {
  const temp = file + '.cc-new'
  await io.write(temp, JSON.stringify({ events: list }, null, 1))
  await io.rename(temp, file)
}

let turn = Promise.resolve()

// Runs fn(threads), the questions as they stand, and adds the events it
// returns as `add` to Claude's file. Resolves with what fn answered as `answer`.
export function change(io, fn) {
  const run = turn.then(async () => {
    const f = await files(io)
    const mine = await events(io, f.claude)
    const theirs = await events(io, f.adi)
    const out = fn(globalThis.__ccQTDerive.threads(mine, theirs))
    if (out.add) await save(io, f.claude, mine.concat(out.add))
    return out.answer
  })
  turn = run.catch(() => {})
  return run
}

// The session's questions as they stand, for reading only.
export async function current(io) {
  const f = await files(io)
  return globalThis.__ccQTDerive.threads(await events(io, f.claude), await events(io, f.adi))
}
