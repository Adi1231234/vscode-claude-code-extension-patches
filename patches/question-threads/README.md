# question-threads

**Type:** feature
**Touches:** `webview/index.js`, `webview/index.css`, `extension.js`, plus a Claude Code mod copied beside them
**Guard markers:** `/* QUESTIONS */` (panel), `/* QUESTIONSHOST */` (host), `/* QUESTIONSCSS */`, `/* QUESTIONSCHATCSS */`
**Needs:** Claude Code **2.1.287** or later (mods); measured on **2.1.347**

Open questions between Claude and the person, one thread per question, so that
none gets lost in a long chat. A **Questions** button in the panel header (a speech
bubble with a question mark, and the number of questions waiting for you)
opens a view over the whole panel: the questions grouped by state, and each
one as a conversation with a box to answer in. The chat under it goes on
running; the button, the view's close button or Escape close it (Escape
first goes from a question back to the list, and never reaches the app, where
it would stop Claude). While the view is open the rest of the panel is
`inert`: Tab stays in the view instead of reaching the chat's buttons under
it.

- **Claude asks there.** The mod gives Claude three tools and a section of its
  system prompt that says when to use them: `QuestionAsk` (a title and the
  whole question), `QuestionReply` (in a thread; `done: true` closes it) and
  `QuestionList`. In the chat Claude writes one short line ("Question 3: ...").
- **You answer there.** Enter sends, Shift+Enter is a new line. The answer goes
  into the chat as an ordinary message, `[Question 3: <title>]` and your text,
  through the session's own send: while Claude works it reaches Claude at its
  next step, as anything typed then does. Claude answers back in the thread.
- **You ask there too.** "New question" takes a title and the question; it goes
  into the chat the same way, and Claude answers in its thread.
- **Messages are basic markdown:** paragraphs, `-` / `1.` lists, `#` headings,
  code blocks, `**bold**` and `` `code` `` (`runtime/markdown.js`, built as
  elements, never as HTML).
- **While Claude waits on you in the chat** (a permission prompt, the store's
  `permissionRequests`), a strip at the top of the view says so, with a button
  back to the chat - the view covers that prompt.
- **States:** waiting for you, not sent yet, Claude's turn, done. "Mark done"
  and "Reopen" are yours too. A question with a reply you have not opened has
  a dot; panels share it (one localStorage).
- A draft is kept per question, and for the new question, until it is sent -
  the draft it was sent from, even when another question is open by the time
  the host has it.

## Where it lives, and why it survives a restart

    %LOCALAPPDATA%\claude-code-patches\question-threads\<sessionId>\claude.<id>.json   (the mod writes these)
    %LOCALAPPDATA%\claude-code-patches\question-threads\<sessionId>\adi.<id>.json      (the host writes these)

Outside the extension (an update replaces that folder whole) and outside every
worktree. **Every event is a file of its own, written once and never
changed**: written beside its name as `.cc-new`, then renamed onto it, so a
reader never sees half an event. Nothing is ever read, changed and written
back, so no two writers - the mod, the host, two editor windows - can lose
each other's events, and a read that fails can never wipe a file. A question
is both sides' events in time order (`mod/hooks/derive.js`, the one copy of
those rules: the mod imports it, `patch.ps1` puts its text in the panel and
the host). An open is `{ id, at, kind: "open", title, text }`, a message
`{ id, at, kind: "msg", thread, text }` naming its question by the open's id,
so either side can open one: its number is its place among the opens by time,
never written down. Each side stamps a new event after every event it has
read, either side's (`stamp`), so an event comes after what it answers even
within one millisecond, or when the clock was set back meanwhile (a reply
stamped before its question would be dropped). An event file that does not
parse is left out. A rename refused for a moment (an anti-virus scanning the
new file) is tried again for about a second, by both writers.

An answer is saved first, not yet told; once the send went through, a
`{ kind: "told", ids }` event of its own says so, for the conversation the
send was for. Until the host answers that the told is saved, the message is
owed one (`runtime/owed.js`, in localStorage, which every panel shares and a
reload keeps): it is never handed to Claude again, and the told is asked for
again on the next change. The told's id is fixed by the message's, so asking
twice writes one event. Measured in the lab with the told held back and the
window reloaded: the told landed by itself and Claude had the answer once. One that never got that far - the panel closed, the editor or
the computer restarted - is sent by itself the next time that conversation is
open. Measured in the lab: written while the editor was closed, sent exactly
once when the conversation was open again, and nothing sent twice after a
real window reload.

**One panel sends each message.** Two panels on one conversation both see it
not sent, so the host names the sender (`host/senders.js`): the panel it was
written in; when that panel is gone, the first one showing the conversation;
when it is still not told 30 s after it was handed out, another panel showing
it (one timer for that moment, never a poll). A panel never sends one message
twice. A panel that moves to another conversation says so (`leave`) and gets
nothing more of the old one.

## How the halves talk

- **Panel** (`runtime/`): `state.js` follows the session (`__ccSession`) and asks
  the host; `deliver.js` saves and sends what the person writes, `owed.js`
  sees each send's told saved; `view.js`
  draws the frame and its panes, `list.js` the list, `chat.js` one question,
  `ask.js` a new one, with `composer.js` (the box), `markdown.js` and
  `parts.js` under them. Every node is ours (`__ccDom.own`), so the shared observer
  never wakes for it. The line to the host is `lib/js/ccHostLink.js`.
- **Host** (`host/`, a host module: `patches/live-update` swaps it in place):
  `files.js` reads and writes, `watch.js` is one recursive `fs.watch` on the folder, so
  what the mod writes reaches the panel at once - a push, never a poll -
  `bridge.js` answers `{ type: "ccQT", op: subscribe | leave | open | say | told | status }`
  and tells each panel which messages it sends (`senders.js`). Every write is
  answered to its panel by its id, after the list that has it: `saved`, or
  `failed` with why. A save waits for that answer, not for the list, so one
  answered after the panel moved to another conversation still counts; the
  panel keeps what was typed until then, and says why when it was not saved
  (or got no answer in 10 s). An id that cannot name a file is refused.
- **Mod** (`mod/`, copied to `<ext>/patches-mods/question-threads`, which
  `lib/Mods.ps1` hands the CLI): `register.js` holds `$`, `store.js` and
  `tools.js` get only the `io` it builds.

## Facts it is built on (2.1.346-347, measured)

- **A tool's arguments arrive as the `tool.run` event's own keys**, beside
  `tool` and `tool_use_id`, not under `e.input`: the first lab run refused
  every call ("a question needs a title and a text") until `tools.js` read them
  there.
- **Only the hooks module that registers may hold `$`.** `claude plugin
  validate` refuses `$` passed to an imported function or a computed callee,
  and a `.catch` handler is `($, e, next)` with the error on `next.error`.
- **An answer sent while Claude works arrives at its next step.** In the lab an
  answer sent during a 25 s command reached Claude when it ended, and Claude
  replied in the thread before going on.

- **A send from the view must not cancel Claude's own question in the chat.**
  The store's `send(text, attachments, includeSelection, origin, options)`
  cancels a waiting `AskUserQuestion` unless `options.cancelParkedDialogs` is
  `false`; `deliver.js` passes it.
- **An answer sent mid-turn and then Stop still reaches Claude**: it is a user
  row in the transcript before the "Interrupted" one.
- **Claude did not use the tools on its own until the prompt said when.** With
  a general "use QuestionAsk for questions" it left a name, a license and an
  offer of more work in the chat. `mod/hooks/guide.js` now names the cases
  (a decision, a placeholder or default it chose, an offer, a confirmation)
  and says one question per call; on the same task Claude then opened two
  questions, used both answers and closed them.

## Limits

- One sender per **window**: two editor windows on the same conversation each
  have a host of their own, and could each send a not-yet-sent message once
  (their writes no longer collide: every event is its own file).
- A message sent while Claude works waits in the app's own queue and counts as
  told once it is there. Deleted from that queue, it never reaches Claude in
  the chat; Claude still sees it in `QuestionList`.
- When both sides open a question at nearly the same moment (within one file
  millisecond), the person's may be saved first with the earlier time, and the number
  Claude's tool answered with is then one too low until it lists them again.
- Markdown is the basic set above; tables, links and images show as written.

## Tests

    node patches/question-threads/tests/mod.test.mjs    # the tools over an in-memory folder, a question of the person's included
    node patches/question-threads/tests/host.test.js    # the host over a real folder: the watch, two panels, one sender

Checked for real in `tools/lab` on 2.1.347 with real turns, and real key
presses (CDP `Input`) where keys matter:
- Claude opened a question and the count showed on the button; an answer
  typed in the view (Shift+Enter a new line, Enter sends) reached Claude, which
  replied in the thread and closed it. A subagent's `QuestionAsk` lands in the
  same conversation's list.
- An answer sent mid-command arrived at the next step; one left unsent while
  the editor was closed was sent exactly once on reopening.
- A question opened from "New question" got the next number, the view opened
  it, and Claude answered in its thread. Markdown rendered on both sides.
- Escape while Claude worked went back, then closed the view; Claude went on.
  Tab and Shift+Tab stayed in the view; closing gave the panel back.
- A draft in the chat's own box was untouched by a send from the view.
- At zoom 1.2 the view still covers the panel exactly; at 246px the button
  folds into header-fit's "⋯" and opens from there.
- On the per-event files: Claude's question, the typed answer, the told event
  and Claude's closing reply each landed as a file of their own, and the panel
  showed each within the watch's settle time. A Hebrew question with an
  English word showed right to left in the title, the list and the messages.
- 202 questions: the view opened in about 30 ms, a question in about 35 ms,
  and while closed it draws nothing. A light theme takes the app's colours
  (every colour is an `--app-*` token).
