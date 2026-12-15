/* The mod's three tools over an in-memory folder, the io register.js builds.
 *
 *     node patches/question-threads/tests/mod.test.mjs
 *
 * Pinned: numbers count up and two asks at once get two numbers; a reply
 * moves the question to the person, done: true closes it; an answer of the
 * person's (the host's file) makes it Claude's turn and shows in the thread;
 * a question the person opened takes the next number and Claude answers in
 * it; one file's events at the same moment keep their order; a file that does not parse is never written over; the file is replaced
 * through a ".cc-new" beside it. */
import { run } from '../mod/hooks/tools.js'

let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL: ' + m)) }
const later = (ms) => new Date(Date.now() + ms).toISOString()
const tick = () => new Promise((r) => setTimeout(r, 10))

const disk = new Map(), renames = []
const io = {
  local: async () => 'C:\\Users\\x\\AppData\\Local',
  home: async () => undefined,
  sid: async () => '11111111-2222-3333-4444-555555555555',
  read: async (p) => { if (!disk.has(p)) throw new Error('ENOENT ' + p); return disk.get(p) },
  write: async (p, t) => { disk.set(p, t) },
  rename: async (a, b) => { renames.push([a, b]); disk.set(b, disk.get(a)); disk.delete(a) },
}
const DIR = 'C:/Users/x/AppData/Local/claude-code-patches/question-threads/11111111-2222-3333-4444-555555555555'
const mine = () => JSON.parse(disk.get(DIR + '.claude.json')).events
const list = async (q) => (await run(io, 'QuestionList', q === undefined ? {} : { question: q })).result
const adi = (events) => disk.set(DIR + '.adi.json', JSON.stringify({ events }))

const [a, b] = await Promise.all([
  run(io, 'QuestionAsk', { title: 'Port', text: 'Which port?' }),
  run(io, 'QuestionAsk', { title: 'Name', text: 'Which name?' }),
])
ok(/Opened question 1\./.test(a.result) && /Opened question 2\./.test(b.result), 'two asks at once: questions 1 and 2, got ' + a.result + ' / ' + b.result)
ok(renames.every(([from, to]) => from === to + '.cc-new'), 'written beside the file, then moved over it')
ok((await run(io, 'QuestionAsk', { title: ' ', text: 'x' })).deny, 'a question with no title is refused')
ok(mine().every((e) => !('n' in e)), 'an open carries no number: it is its place by time')

let l = await list()
ok(/1\. Port - waits for the user/.test(l) && /2\. Name/.test(l), 'the list names both, waiting for the user')

const port = mine().find((e) => e.title === 'Port').id
const reply = [{ id: 'a1', at: later(5), kind: 'msg', thread: port, text: '9555', told: true }]
adi(reply)
l = await list()
ok(/1\. Port - your turn, last word: the user/.test(l), "the person's answer makes it Claude's turn: " + l)
ok(/User: 9555/.test(await list(1)), 'the thread shows the answer')

await new Promise((r) => setTimeout(r, 10))
ok(/Written in question 1/.test((await run(io, 'QuestionReply', { question: 1, text: 'Using 9555.' })).result), 'a reply is written')
ok(mine().slice(-1)[0].thread === port, 'the reply names its question by id')
ok(/1\. Port - waits for the user/.test(await list()), 'after a reply it waits for the user again')
ok(/is done/.test((await run(io, 'QuestionReply', { question: 1, text: 'Done.', done: true })).result), 'done: true closes it')
ok(/1\. Port - done/.test(await list()), 'listed as done')
ok((await run(io, 'QuestionReply', { question: 9, text: 'x' })).deny === 'there is no question 9', 'a reply to no question is refused')

await tick()
adi(reply.concat([{ id: 'o9', at: later(0), kind: 'open', title: 'Logs', text: 'Where do the logs go?', told: true }]))
l = await list()
ok(/3\. Logs \(the user asked it\) - your turn/.test(l), "a question the person opened is 3 and Claude's turn: " + l)
ok(/User: Where do the logs go\?/.test(await list(3)), 'its text is the first message')
await tick()
ok(/Written in question 3/.test((await run(io, 'QuestionReply', { question: 3, text: 'To C:/logs.' })).result), 'Claude answers in it')
ok(mine().slice(-1)[0].thread === 'o9' && /3\. Logs .* - waits for the user/.test(await list()), "the answer is in the person's thread, which waits for them")
ok(mine().length === 5, 'five events of Claude in its file, got ' + mine().length)

const same = '2026-01-01T00:00:00.000Z'
const [z] = globalThis.__ccQTDerive.threads([
  { id: 'z', at: same, kind: 'open', title: 'T', text: 'q' },
  { id: 'b', at: same, kind: 'msg', thread: 'z', text: 'first' },
  { id: 'a', at: same, kind: 'msg', thread: 'z', text: 'second', status: 'done' },
], [])
ok(z.messages.map((m) => m.text).join() === 'q,first,second' && z.state === 'done', "one file's events at the same time keep their written order")

disk.set(DIR + '.claude.json', '{ half')
let threw = false
try { await run(io, 'QuestionAsk', { title: 'T', text: 'x' }) } catch { threw = true }
ok(threw && disk.get(DIR + '.claude.json') === '{ half', 'a file that does not parse is left as it is')

console.log(pass + ' passed' + (fail ? ', ' + fail + ' failed' : ''))
process.exitCode = fail ? 1 : 0
