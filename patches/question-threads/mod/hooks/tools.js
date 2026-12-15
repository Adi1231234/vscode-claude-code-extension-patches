// The three tools Claude has for the session's questions, and what each does.
// Each answer is text for the model; a refusal is { deny }, which the model
// reads as the tool's error.
// io is what register.js lets the tools do (only that file may hold $).
import { change, current } from './store.js'

const id = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2))
const now = () => new Date().toISOString()
const str = (v) => (typeof v === 'string' ? v.trim() : '')

export const SPECS = [
  {
    name: 'QuestionAsk',
    description: 'Opens a new question thread for the user, in the Questions view of their editor panel. ' +
      'One question per thread: a short title and the whole question. Returns its number.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'A few words the user knows the question by' },
        text: { type: 'string', description: 'The whole question, with what the user needs to answer it and your recommendation' },
      },
      required: ['title', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'QuestionReply',
    description: 'Writes in an open question thread: an answer to what the user wrote there, a follow-up, or the outcome. ' +
      'done: true closes the question when nothing is left to settle.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'number', description: 'The question number' },
        text: { type: 'string', description: 'What to write in the thread' },
        done: { type: 'boolean', description: 'true when the question is settled' },
      },
      required: ['question', 'text'],
      additionalProperties: false,
    },
  },
  {
    name: 'QuestionList',
    description: 'Lists this session\'s question threads and their state; with question, that whole thread.',
    inputSchema: {
      type: 'object',
      properties: { question: { type: 'number', description: 'One question number, for its whole thread' } },
      additionalProperties: false,
    },
    isReadOnly: true,
  },
]

const STATE = { adi: 'waits for the user', unsent: 'the user wrote, not sent yet', work: 'your turn', done: 'done' }

function ask(io, input) {
  const title = str(input.title), text = str(input.text)
  if (!title || !text) return { deny: 'a question needs a title and a text' }
  return change(io, (mine, threads) => {
    const n = threads.length + 1   // the newest open: its place by time (derive.js)
    return {
      add: [{ id: id(), at: now(), kind: 'open', title, text }],
      answer: `Opened question ${n}. Say so in the chat in one short line ("Question ${n}: ${title}"). ` +
        `The user's answer comes as a message that starts with "[Question ${n}: ${title}]".`,
    }
  })
}

function reply(io, input) {
  const n = input.question, text = str(input.text)
  if (!text) return { deny: 'nothing to write' }
  return change(io, (mine, threads) => {
    const t = threads.find((x) => x.n === n)
    if (!t) return { answer: { deny: `there is no question ${n}` } }
    const e = { id: id(), at: now(), kind: 'msg', thread: t.id, text }
    if (input.done === true) e.status = 'done'
    return { add: [e], answer: input.done === true ? `Question ${n} is done.` : `Written in question ${n}.` }
  })
}

function line(t) {
  const who = t.last ? (t.last.from === 'adi' ? 'the user' : 'you') : ''
  const by = t.by === 'adi' ? ' (the user asked it)' : ''
  return `${t.n}. ${t.title}${by} - ${STATE[t.state] || t.state}${who ? `, last word: ${who}` : ''}`
}

function thread(t) {
  const rows = t.messages.map((m) => m.from === 'sys'
    ? `(${m.by === 'adi' ? 'the user' : 'you'} marked it ${m.status === 'done' ? 'done' : 'open'})`
    : `${m.from === 'adi' ? 'User' : 'You'}: ${m.text}`)
  return [`Question ${t.n}: ${t.title} (${STATE[t.state] || t.state})`, ...rows].join('\n\n')
}

async function list(io, input) {
  const threads = await current(io)
  if (typeof input.question === 'number') {
    const t = threads.find((x) => x.n === input.question)
    return t ? thread(t) : { deny: `there is no question ${input.question}` }
  }
  return threads.length ? threads.map(line).join('\n') : 'No questions in this session yet.'
}

const RUN = { QuestionAsk: ask, QuestionReply: reply, QuestionList: list }

// The tool's answer as tool.run gives it back. e is the tool.run event: the
// model's arguments are its own keys, beside the engine's (tool, tool_use_id);
// an older engine had them under e.input.
export async function run(io, name, e) {
  const input = e && e.input && typeof e.input === 'object' ? e.input : (e || {})
  const out = await RUN[name](io, input)
  return typeof out === 'string' ? { result: out } : out
}
