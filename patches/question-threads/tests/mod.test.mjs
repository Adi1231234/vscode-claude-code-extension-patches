/* The mod's three tools over an in-memory folder, the io register.js builds.
 *
 *     node patches/question-threads/tests/mod.test.mjs
 *
 * Pinned: numbers count up and two asks at once get two numbers; each event
 * is a file of its own, put in place through a ".cc-new" beside it; a reply
 * moves the question to the person, done: true closes it; the person's
 * answer, once told, makes it Claude's turn; a question the person opened
 * takes the next number and Claude answers in it; an answer held for "Send
 * all" is not shown to Claude until a send event names it, and answers sent
 * together are one message; one writer's events are
 * stamped after every event read, even within one millisecond or with the
 * clock set back; a rename refused for a moment is tried again; an event file that does not
 * parse is left out, while a read or a listing that fails fails the call and
 * writes nothing. */
import { run } from '../mod/hooks/tools.js'

let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL: ' + m)) }
const later = (ms) => new Date(Date.now() + ms).toISOString()

const disk = new Map(), renames = []
let refuse = null   // a path whose read or listing fails
let busy = 0        // how many renames to refuse, as a scan holding the file does
const io = {
  local: async () => 'C:\\Users\\x\\AppData\\Local',
  home: async () => undefined,
  sid: async () => '11111111-2222-3333-4444-555555555555',
  exists: async (p) => [...disk.keys()].some((k) => k.startsWith(p + '/')),
  list: async (p) => {
    if (refuse === p) throw new Error('EBUSY ' + p)
    return [...disk.keys()].filter((k) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/'))
      .map((k) => ({ name: k.slice(p.length + 1), kind: 'file' }))
  },
  read: async (p) => { if (refuse === p || !disk.has(p)) throw new Error('EBUSY ' + p); return disk.get(p) },
  write: async (p, t) => { disk.set(p, t) },
  rename: async (a, b) => {
    if (busy > 0) { busy--; throw Object.assign(new Error('EBUSY: resource busy'), { code: 'EBUSY' }) }
    renames.push([a, b]); disk.set(b, disk.get(a)); disk.delete(a)
  },
  remove: async (p) => { disk.delete(p) },
  sleep: async () => {},
}
const DIR = 'C:/Users/x/AppData/Local/claude-code-patches/question-threads/11111111-2222-3333-4444-555555555555'
const files = (side) => [...disk.keys()].filter((k) => k.startsWith(DIR + '/' + side + '.'))
const mine = () => files('claude').map((k) => JSON.parse(disk.get(k)))
const list = async (q) => (await run(io, 'QuestionList', q === undefined ? {} : { question: q })).result
const adi = (e) => disk.set(`${DIR}/adi.${e.id}.json`, JSON.stringify(e))

ok(/No questions/.test(await list()), 'a session with no folder yet has no questions')

const [a, b] = await Promise.all([
  run(io, 'QuestionAsk', { title: 'Port', text: 'Which port?' }),
  run(io, 'QuestionAsk', { title: 'Name', text: 'Which name?' }),
])
ok(/Opened question 1\./.test(a.result) && /Opened question 2\./.test(b.result), 'two asks at once: questions 1 and 2, got ' + a.result + ' / ' + b.result)
ok(files('claude').length === 2 && mine().every((e) => files('claude').includes(`${DIR}/claude.${e.id}.json`)), 'each event is its own file, named by its id')
ok(renames.length === 2 && renames.every(([from, to]) => from === to + '.cc-new'), 'written beside its name, then moved onto it')
ok((await run(io, 'QuestionAsk', { title: ' ', text: 'x' })).deny, 'a question with no title is refused')

let l = await list()
ok(/1\. Port - waits for the user/.test(l) && /2\. Name/.test(l), 'the list names both, waiting for the user')

const port = mine().find((e) => e.title === 'Port').id
adi({ id: 'a1', at: later(5), kind: 'msg', thread: port, text: '9555' })
ok(/1\. Port - the user wrote, not sent yet/.test(await list()), 'an answer not told yet: ' + await list())
adi({ id: 't1', at: later(6), kind: 'told', ids: ['a1'] })
l = await list()
ok(/1\. Port - your turn, last word: the user/.test(l), "once told it is Claude's turn: " + l)
ok(/User: 9555/.test(await list(1)), 'the thread shows the answer')

await new Promise((r) => setTimeout(r, 10))
ok(/Written in question 1/.test((await run(io, 'QuestionReply', { question: 1, text: 'Using 9555.' })).result), 'a reply is written')
ok(mine().find((e) => e.text === 'Using 9555.').thread === port, 'the reply names its question by id')
ok(/1\. Port - waits for the user/.test(await list()), 'after a reply it waits for the user again')
ok(/is done/.test((await run(io, 'QuestionReply', { question: 1, text: 'Done.', done: true })).result), 'done: true closes it')
ok(/1\. Port - done/.test(await list()), 'listed as done')
const [r1, r2] = mine().filter((e) => e.thread === port).sort((x, y) => (x.at < y.at ? -1 : 1))
ok(r1.text === 'Using 9555.' && r2.text === 'Done.' && r1.at < r2.at, "one writer's events are stamped in order")
const ahead = later(1000)
ok(globalThis.__ccQTDerive.stamp([{ at: ahead }]) > ahead, 'a stamp is after the latest event read even when the clock is not')
ok((await run(io, 'QuestionReply', { question: 9, text: 'x' })).deny === 'there is no question 9', 'a reply to no question is refused')

await new Promise((r) => setTimeout(r, 10))
adi({ id: 'o9', at: later(0), kind: 'open', title: 'Logs', text: 'Where do the logs go?' })
adi({ id: 't2', at: later(1), kind: 'told', ids: ['o9'] })
l = await list()
ok(/3\. Logs \(the user asked it\) - your turn/.test(l), "a question the person opened is 3 and Claude's turn: " + l)
ok(/User: Where do the logs go\?/.test(await list(3)), 'its text is the first message')
await new Promise((r) => setTimeout(r, 10))
ok(/Written in question 3/.test((await run(io, 'QuestionReply', { question: 3, text: 'To C:/logs.' })).result), 'Claude answers in it')
ok(mine().some((e) => e.thread === 'o9') && /3\. Logs .* - waits for the user/.test(await list()), "the answer is in the person's thread, which waits for them")

adi({ id: 'o10', at: later(5000), kind: 'open', title: 'Skew', text: 'The clock was set back since?' })
adi({ id: 't3', at: later(5001), kind: 'told', ids: ['o10'] })
ok(/Written in question 4/.test((await run(io, 'QuestionReply', { question: 4, text: 'Yes.' })).result) && /4\. Skew .* - waits for the user/.test(await list()),
  'a reply written after the clock was set back still comes after the question it answers')

adi({ id: 'h9', at: later(6000), kind: 'msg', thread: 'o9', text: 'a draft answer', hold: true })
ok(!/a draft answer/.test(await list(3)) && /3\. Logs .* - the user wrote, not sent yet/.test(await list()),
  'an answer saved and not sent yet is not shown to Claude: ' + await list(3))
adi({ id: 's9', at: later(6001), kind: 'send', ids: ['h9'] })
ok(/a draft answer/.test(await list(3)), 'once the user sends it, Claude sees it')
const D = globalThis.__ccQTDerive
ok(D.prompt([{ t: { n: 3, title: 'B' }, m: { text: 'x' } }, { t: { n: 1, title: 'A' }, m: { text: 'y' } }, { t: { n: 3, title: 'B' }, m: { text: 'z' } }]) ===
  '[Question 1: A]\ny\n\n[Question 3: B]\nx\n\nz', 'answers sent together are one message, by question number')

busy = 2
ok(/Opened question 5/.test((await run(io, 'QuestionAsk', { title: 'Held', text: 'x' })).result) && busy === 0, 'a rename refused for a moment (a scan holding the new file) is tried again')
busy = 99
const held = files('claude').length
ok(await run(io, 'QuestionAsk', { title: 'Held', text: 'x' }).then(() => false, () => true) && files('claude').length === held && ![...disk.keys()].some((k) => k.endsWith('.cc-new')),
  'a rename refused for good fails the call and leaves nothing beside it')
busy = 0

disk.set(`${DIR}/claude.broken.json`, '{ half')
ok(/3\. Logs/.test(await list()), 'an event file that does not parse is left out, the rest stands')

const before = files('claude').length
refuse = DIR
ok(await run(io, 'QuestionAsk', { title: 'T', text: 'x' }).then(() => false, () => true) && files('claude').length === before, 'a listing that fails fails the call and writes nothing')
refuse = `${DIR}/adi.o9.json`
const fresh = await import('../mod/hooks/store.js?again')
ok(await fresh.current(io).then(() => false, () => true), 'a read that fails (not a parse) fails the call')
refuse = null

console.log(pass + ' passed' + (fail ? ', ' + fail + ' failed' : ''))
process.exitCode = fail ? 1 : 0
