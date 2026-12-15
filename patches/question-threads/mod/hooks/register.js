// question-threads: the open questions between Claude and the person, one
// thread each, kept beside the chat so none gets lost in it
// (patches/question-threads).
//
// Claude gets three tools (tools.js) and a section of its system prompt that
// says when to use them (guide.js). The panel draws the threads and writes the
// person's questions and answers; this mod only ever writes Claude's side (store.js).
//
// The tools only write this session's own questions folder, so they are
// allowed without asking. Every matcher is spelled out: the engine reads a
// matcher from the source as written.
import { SPECS, run } from './tools.js'
import { GUIDE } from './guide.js'

// A tool.run hook that throws: the model reads why, as the tool's error.
const failed = ($, e, next) => ({ deny: 'question-threads: ' + String((next.error && next.error.message) || next.error) })

// What the tools may do (store.js, tools.js): built here because only this
// file may hold $.
function makeIo($) {
  return {
    local: () => $.env.get('LOCALAPPDATA'),
    home: () => $.env.get('HOME'),
    sid: () => $.session.id(),
    exists: (path) => $.fs.exists(path),
    list: (path) => $.fs.list(path),
    read: (path) => $.fs.read(path),
    write: (path, text) => $.fs.write(path, text),
    rename: (from, to) => $.fs.rename(from, to),
    remove: (path) => $.fs.remove(path),
    sleep: (ms) => $.clock.sleep(ms),
  }
}

export function register(on) {
  on('session.start', async ($, e, next) => {
    for (const spec of SPECS) await $.tool.register({ ...spec, isDeferred: false })
    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const out = await next(e)
    return { sections: [...out.sections.filter((s) => s.id !== GUIDE.id), GUIDE] }
  })

  on('tool.check', { tool: ['mcp__question-threads__QuestionAsk', 'mcp__question-threads__QuestionReply', 'mcp__question-threads__QuestionList'] },
    async () => ({ decision: 'allow' }))
    .catch(() => ({ decision: 'deny', reason: 'question-threads: the check failed' }))

  on('tool.run', { tool: 'mcp__question-threads__QuestionAsk' }, ($, e) => run(makeIo($), 'QuestionAsk', e))
    .catch(failed)
  on('tool.run', { tool: 'mcp__question-threads__QuestionReply' }, ($, e) => run(makeIo($), 'QuestionReply', e))
    .catch(failed)
  on('tool.run', { tool: 'mcp__question-threads__QuestionList' }, ($, e) => run(makeIo($), 'QuestionList', e))
    .catch(failed)
}
