# question-threads

**Type:** feature
**Touches:** `webview/index.js`, `webview/index.css`, `extension.js`, plus a Claude Code mod copied beside them
**Guard markers:** `/* QUESTIONS */` (panel), `/* QUESTIONSMD */` (the app's markdown, in the panel bundle), `/* QUESTIONSHOST */` (host), `/* QUESTIONSPALETTECSS */`, `/* QUESTIONSCSS */`, `/* QUESTIONSCHATCSS */`, `/* QUESTIONSTEXTCSS */`, `/* QUESTIONSBUTTONSCSS */`, `/* QUESTIONSLISTCSS */`, `/* QUESTIONSSIDECSS */`, `/* QUESTIONSCOMPOSECSS */`, `/* QUESTIONSNARROWCSS */`
**Needs:** Claude Code **2.1.287** or later (mods); measured on **2.1.347-348**

Open questions between Claude and the person, one thread per question, so that
none gets lost in a long chat. A **Questions** button in the panel header (a speech
bubble with a question mark, and the number of questions waiting for you)
opens a view over the whole panel: the questions grouped by state in a list
at its start side (the right in the RTL panel), and beside it one question
as a conversation with a box to answer in. The list is always there, and
you size it: drag the strip at its inner edge, or use the keys on it, or the button at its top that shows
only each question's number (in its state's colour, with the unread dot) and
back. A panel too narrow for a wide list beside the question gets the
numbers only by itself. See "Resizing the list" below. A question is always shown: the one you opened last (kept per
conversation), else the first in the list, and while the view stays open it
does not jump as the list re-sorts. Shown so is not read: Claude's replies
there keep their dot until you pick the question or act in it (a click or
the focus in its pane) - `runtime/selection.js`. The chat under the view
goes on running; the button, the view's close button or Escape close it
(Escape first leaves a new question, and never reaches the app, where it
would stop Claude). While the view is open the rest of the panel is `inert`:
Tab stays in the view instead of reaching the chat's buttons under it.

- **Claude asks there.** The mod gives Claude three tools and a section of its
  system prompt that says when to use them: `QuestionAsk` (a title and the
  whole question), `QuestionReply` (in a thread; `done: true` closes it) and
  `QuestionList`. In the chat Claude writes one short line ("Question 3: ...").
- **You answer there, and send your answers together.** Enter (or Save) saves
  the answer and keeps it back, "Not sent yet", so you can go through the
  questions one by one; **Send all (n)** in the view's head sends every one
  saved. **Send now** (Ctrl+Enter) sends that question's saved answers at
  once, this one with them. Shift+Enter is a new line. Whatever goes at once
  goes into the chat as ONE ordinary message - each question's text under its
  own `[Question 3: <title>]` line, by number - through the session's own
  send: while Claude works it reaches Claude at its next step, as anything
  typed then does. Claude answers back in each thread. This is the original
  "DocVoice chats" page's model: answer each, then one send.
- **You ask there too.** "New question" takes a title and the question, saved
  or sent the same way, and Claude answers in its thread.
- **Claude's messages are drawn by the app's own markdown**, as in the chat:
  CommonMark and GFM, with the chat's styles, code blocks with their copy
  button, file links that open. Yours are shown as written, as the chat shows
  what you typed. See "Messages: the app's own markdown" below.
- **While Claude waits on you in the chat** (a permission prompt, the store's
  `permissionRequests`), a strip at the top of the view says so, with a button
  back to the chat - the view covers that prompt.
- **States:** waiting for you, not sent yet (saved, or on its way), Claude's
  turn, done. A saved answer says "Not sent yet" under it, one on its way
  "Sending". `QuestionList` does not show Claude an answer you saved and
  have not sent: it is yours to send. "Mark done"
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

An answer (or a question of yours) is saved with `hold: true` and stays back
until a `{ kind: "send", ids }` event names it - Send all, or Send now for
one question; an open or a message without `hold` (written before it
existed) goes at once, as it always did. Once released it is not yet told;
once the send went through, a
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
  draws the frame and its panes, `head.js` its head (Send all), `nudge.js` its
  Remind Claude button, `selection.js`
  which question is shown and whether it counts as read, `list.js` the list,
  `side.js` the list's column, with `sash.js` (the resizing strip) and
  `list-width.js` (its width), `chat.js` one question (`chat-head.js` its
  head, `bubble.js` its messages), `filter.js` which states the list shows, `nav.js` the next and previous question,
  `ask.js` a new one, with `composer.js` (the box), `app-markdown.js` (a message's text),
  `glyphs.js` (the small icons) and `parts.js` under them. Every node is ours (`__ccDom.own`), so the shared observer
  never wakes for it. The line to the host is `lib/js/ccHostLink.js`.
- **Host** (`host/`, a host module: `patches/live-update` swaps it in place):
  `files.js` reads and writes, `watch.js` is one recursive `fs.watch` on the folder, so
  what the mod writes reaches the panel at once - a push, never a poll -
  `bridge.js` answers `{ type: "ccQT", op: subscribe | leave | open | say | send | told | status }`
  and tells each panel which messages it sends (`senders.js`). Every write is
  answered to its panel by its id, after the list that has it: `saved`, or
  `failed` with why. A save waits for that answer, not for the list, so one
  answered after the panel moved to another conversation still counts; the
  panel keeps what was typed until then, and says why when it was not saved
  (or got no answer in 10 s). An id that cannot name a file is refused.
- **Mod** (`mod/`, copied to `<ext>/patches-mods/question-threads`, which
  `lib/Mods.ps1` hands the CLI): `register.js` holds `$`, `store.js` and
  `tools.js` get only the `io` it builds.

## Messages: the app's own markdown

Until 2026-12-18 the view had a small markdown renderer of its own, and it
was not CommonMark: a numbered item's number was dropped and `<ol start>`
never set, so "1. a / - x / 2. b / - y" (one list item, a bullet list, the
next item: CommonMark makes `<ol>`, `<ul>`, `<ol start="2">`) showed "1."
three times; a list starting at 5 showed 1, 2; a blank line split a list; an
indented bullet was not nested; "text / 2. b" became a list. Now Claude's
messages are drawn by the chat's own renderer (micromark, mdast, hast and
react-markdown in the bundle), so they read exactly as in the chat:
- `sites.mjs` finds the app's markdown component (the one taking `content`,
  `context` and `links`), the `Component` class its error boundaries extend,
  react-dom's client (what every `createRoot` is called on) and the JSX
  factory, and `app/expose.js` puts a getter for them after the component.
  Found on 2.1.294 and on every release 2.1.337-2.1.353, also in the
  lazy-init form.
- `runtime/app-markdown.js` draws each message in a React root of its own,
  with the panel's context, the one the chat hands the component (the header
  button's ref passes it on): file links open in the editor, code is
  coloured. A root is let go of before its message is drawn again
  (`release`): it holds the app's signal subscriptions.
- A root draws a moment later, not during the call: `bubble.js` calls back
  once every message is in, and `chat.js` keeps the messages scrolled to their
  end then; the direction is declared per message at that moment
  (`lib/js/ccBidi.js`, and `question-threads-text.css` lets it reach the
  blocks, as message-bidi does in the chat).
- Safe as the chat: raw HTML in a message is text (react-markdown's own
  rule, no raw-HTML plugin), and links go through its URL filter.
- **Never blank.** A bundle where the site is not found gets no getter:
  apply.ps1 says `[miss]` for `question-threads/markdown`, the rest of the
  view lands, and Claude's messages show as written (`white-space: pre-wrap`).
  A message the markdown throws on falls back to its text the same way (an
  error boundary on the app's `Component`). Checked in the lab with the
  getter taken away.
- Your own messages are shown as written, as the chat shows a prompt.

Checked in the lab on 2.1.352 with the rtl patch on: the same text drew the
same tree in the chat and in a question (`<ol>`, `<ul>`, `<ol start="2">`, ...);
the real message that showed "1." three times shows 1 to 5, right to left;
nested lists, a code block in an item (with its copy button), and the edge
cases as CommonMark draws them. `tests/markdown.test.mjs` pins the cases
against micromark's CommonMark HTML in the perf panel (tools/perf pins
2.1.294).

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

## How it looks, and why

Measured off the live panel and kept to the app's own design line
(`--app-*` tokens only, no shadow), then checked against polished
references (shadcn/ui's Bubble, Vercel AI Elements' Message) and the
research below:
- One spacing scale, 2 / 4 / 8 / 12 / 16, and three type sizes, 13 / 12 /
  11 - read back off the rendered view, not assumed.
- The list keeps three signals apart, so one never stands for another: the
  state is the number's colour (a soft fill), a reply not read yet is the dot
  and a bold title, the question shown is the row's background; a done
  question's title steps back. Up / Down / Home / End move through it.
- Colours in one file, `question-threads-palette.css`, and every one of
  them is the Claude panel's own, measured off the live panel: the
  conversation and the head on the panel's background (the editor's colour,
  with patches/panel-background), the list on the side bar's, the person's
  messages and Claude's drawn as theirs in the chat (patches/message-cards),
  the box as the app's message box with its clay focus. So it follows any
  theme. Colour beyond grey is kept for what it says: a state on its number
  (waiting amber, not sent blue, done green), a reply not read (the dot) and
  the actions (the clay). A palette of our own (Radix Slate) was tried
  first and set aside: the view should look like the panel it opens over.
- Messages as a messenger draws them: Claude's at the start side, the
  person's at the end; a side's messages in a row are one group (4px apart, 12
  between groups); a short conversation sits by the box; an answer saved for
  Send all is drawn as a draft (dashed) until it goes; a new message eases
  in (180 ms, none under `prefers-reduced-motion`).
- The box is the app's own: one frame, its row of hint and buttons inside,
  the focus colour on the frame. A new question's box follows its title.
- Each action is a glyph and a word (Send all, New question, Mark done), and
  the view is a size container: below 480px the head keeps the glyphs (and
  Send all its count), below 360px it drops its own glyph.
- After Send all the head says "Sent n answers to Claude" for 2.5 s: the
  button goes away, so that line is the sign the click worked.
- An empty view says why it is empty and offers New question.
- Answering several in a row: "Next waiting (n)" in a question's head goes to
  the next question that waits for the person (hidden when none other does),
  and Alt+Down / Alt+Up move to the next / previous question from anywhere
  in the view (the button shows the keys; below 480px the keys go).
- While it is Claude's turn, three dots and "Claude's turn" stand where its
  answer will come (`role="status"`; the dots stay still under reduced
  motion).
- An answer started and not saved is kept per question, and its row says
  "Draft:" with the text, so a question left half answered is not lost.
- The messages carry a divider for each day: Today, Yesterday, then a date.

Sources: Radix Colors (radix-ui.com/colors, the steps' roles); Material's
dark theme (m2.material.io/design/color/dark-theme: #121212, lighter
surfaces sit higher); NN/g and Laws of UX (proximity, recognition over recall); inbox
patterns (saasui.design, "unread, selected and urgent states visually
distinct"); chat bubbles (Visa design system, MUI X Chat, CometChat:
alignment by sender, grouping, quiet timestamps); motion (web.dev, Smashing:
short ease-out, respect reduced motion); WCAG 2.2 (contrast, a name for
every icon button).

## Right to left

The view mirrors with the panel. It used to say `direction: ltr` on its
root and lay the list out at the right with `order`, `border-left`,
`right:` and `text-align: left`; and it hangs from `document.body`, outside
the message list the `rtl` patch turns RTL, so nothing would have reached
it anyway. Now `patches/rtl/rtl.css` names `.cc-qt` beside the message
list (the one place that says the panel reads RTL), and every side in the
view is logical, so in an RTL panel everything mirrors: the list at the
start (right), the strip and the question at the end, the number at a
row's start and the time at its end, the chips from the right, Claude's
messages at the right and the person's at the left. The list stays where it
was in the RTL panel, which is also where a sidebar sits in RTL; without
the `rtl` patch it goes to the left. What CSS cannot ask of a direction
(a cursor's way, a drag's sign, a glyph that points: the send arrow and
the side bar) reads `data-dir`, which `view.js` writes from the computed
direction on open. Remind Claude's speech bubble keeps its way: a question
mark does not mirror.

- A question's title, preview and messages read the way message-bidi
  decides a chat message: words counted, RTL above 0.4
  (`lib/js/ccBidi.js`, which both use), not `dir="auto"`. So "Docker או
  ..." reads RTL, which first-strong got wrong. A title in either
  direction starts at the number: it is as wide as its text, so it sits
  at the row's start (`text-align: match-parent` would say it, and
  Chromium only knows it prefixed).
- The view's own words are English and read LTR as isolates (the
  `question-threads.css` rule): unisolated in an RTL frame, "Loading..."
  shows as "...Loading" and "Next waiting (3)" as "(Next waiting (3".
  "You:" and "Draft:" are isolates too, with the space after them outside.
- The boxes keep `dir="auto"`, as `patches/input-rtl` gives the app's own.

## Filtering the list

Over the list, a toggle per state with its count (All, Waiting, Not sent,
Claude's turn, Done). Any number can be on together; All, every state or
none on is all of them. The choice is kept in localStorage (`cc-qt-filter`),
so the view opens on the last one chosen, in every panel and conversation;
with none kept it is All. Up / Down and Alt+Up / Alt+Down go through what the
list shows; "Next waiting" looks at every question, shown or not, so a filter
never hides one that waits for you. The numbers-only list has no room for the
toggles, and the choice still holds there.

## Reminding Claude

The guide in the system prompt tells every session to ask here, and a
session can still ask in the chat. **Remind Claude** in the view's head puts
one ordinary message in the chat (`runtime/nudge.js`): use the Questions view
for everything left for the person, and move there any question already
asked in the chat and not answered. It goes through the same send as an
answer (`deliver.js` `chat`), so it never cancels a question waiting in the
chat. Measured in the lab: a session that had asked in the chat opened that
question here after the click. No Claude running in the panel yet: the head
says it was not sent.

## Resizing the list

Built to the W3C window-splitter pattern and the editor's own sashes:
- The strip is 4px over the list's border and takes no room. It lights up
  after 300 ms of hover, at once while dragged or focused (the editor's
  `workbench.sash.size` 4 and `workbench.sash.hoverDelay` 300, in its
  `--vscode-sash-hoverBorder`). Its cursor says which way it can still go.
- `role="separator"`, its value the list's width in pixels; Tab reaches it.
  Left / Right move it 16px (64 with Shift) the way the arrow points, Home gives the numbers only, End
  the widest, Enter the numbers only and back. A double-click gives 240 back.
- Wide is 160-520px, and the question beside it always keeps 260px. A drag
  below halfway to 160 snaps to the numbers only (48px); opening it again
  gives the width it had before that drag.
- WCAG 2.2 2.5.7 asks for a way without dragging that a single pointer can
  use; the keys do not count. That is the button at the top of the list.
- Kept in localStorage (`cc-qt-list`), so every panel and conversation share
  it and a reload keeps it. The panel's own size is pushed by a
  `ResizeObserver`; a drag works in rect pixels and turns them into the
  body's (`__ccPlace.css`), so the zoom patch does not throw it off.

## Tests

    node patches/question-threads/tests/mod.test.mjs    # the tools over an in-memory folder, a question of the person's included, a held answer
    node patches/question-threads/tests/host.test.js    # the host over a real folder: the watch, two panels, one sender, Send all
    node patches/question-threads/tests/list-width.test.js  # the list's width: limits, the snap, the keys, no room, a reload
    node patches/question-threads/tests/markdown.test.mjs   # Claude's messages as CommonMark, in the real patched panel (headless Chrome, ~35 s)

In the lab, close the view before `lab.mjs prompt`: while it is open the
rest of the panel is inert, and the prompt is silently not sent.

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
- On 2.1.348 (2026-12-16): two answers saved in two questions waited as "Not
  sent yet" with "Send all (2)" in the head; Send all handed both to Claude in
  one chat message and Claude answered in each thread. Send now (Ctrl+Enter)
  sent that question's two saved answers together. With no question opened
  yet the first in the list was shown with its dot kept; the focus in its box
  cleared the dot; saving moved the question to "Not sent yet" and the view
  stayed on it. At a 350px panel the list was the numbers only, at the right.
- On 2.1.351 (2026-12-18) in the RTL panel: the number right of the title
  and the time left of it on every row, Hebrew and English; real mouse input
  dragged the strip left 100px and the list grew by 100, right 150 and it
  shrank by 150, ArrowLeft widened it 16; with the view set LTR the list
  went to the left and the same moves went the other way.
  Real mouse input (CDP `Input`) dragged the list from 240 to 390px; the
  strip lit after 300 ms of hover, not at 100 ms; the keys, End and Home, the
  double-click and the button each did as above; a drag to the edge snapped
  to the numbers only and the button gave 240 back. With the view 400px wide
  the list was the numbers only and the strip and button were gone; at 490 it
  was 230 wide; back at 790 it was 240 again. A window reload kept the width.
- 202 questions: the view opened in about 30 ms, a question in about 35 ms,
  and while closed it draws nothing. A light theme takes the app's colours
  (every colour is an `--app-*` token).
