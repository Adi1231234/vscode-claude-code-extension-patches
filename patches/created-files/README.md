# created-files

A **header icon** in the Claude panel, beside Session history, with a **live
count badge** of the files *this chat* created that still exist, and a **dialog**
that shows them as a folder tree, with reveal and delete per file, copy per
folder, and copy-all.

## Where the data comes from

The files are recorded by a separate elevated helper that ships with **Adi Tools**
(`adi-tools`, `resources/createdFiles`), which watches the Windows kernel's file
events and writes, per chat, an append-only ledger of the files that chat's
processes created - the one category nothing in the panel can otherwise see:
files made by **commands, scripts and builds**. This patch is a pure **reader**
of that ledger; it never records anything and never needs admin. If the helper
has never run (no Adi Tools, recording off), there is no ledger, and the icon
stays hidden.

Ledger location and line contract (shared with the Adi Tools tab, owned by
`adi-tools/packages/created-files`):

    %LOCALAPPDATA%\claude-code-patches\created-files\<sessionId>.jsonl
    %LOCALAPPDATA%\claude-code-patches\created-files\status.json

One JSON object per line: `op` of `new` / `rename` (the file appeared; rename's
`path` is the final name) / `delete` / `move` (a folder renamed or moved: `from`
is its old path, `path` its new one) / `repo` (the chat's git made a repository:
`dir` is its working tree, and the line has no `path`) / `gap` (recording was off
across a window, so the list may be incomplete). A reader replays the lines,
ignoring case.

A `repo` line makes the reader forget which folders under `dir` are repositories
(`host/newRepos.js`, `forget(dir)` in `host/tracked.js`), so the chat's files there
are filtered again. Before it, a `git init` and a commit over files a chat had
made changed no index the filter knew of, and the files stayed listed for as long
as the window ran. A repository made outside any chat (the user's own `git init`)
writes no line. The recorder's side is in adi-tools' `resources/createdFiles/README.md`
("A new repository").

A `move` takes every file the reader holds under `from` to the same place under
`path` (`host/moves.js`), because a folder's files take their new paths with no
line of their own. Claude Code removes a worktree by renaming it to
`<name>.removing-<pid>` and deleting that: before the `move` line, every file of a
removed worktree stayed held under its old name, and one chat's reader looked for
825,000 files that were gone on every cold read (measured 2026-11-24). The
recorder's side is in adi-tools' `resources/createdFiles/README.md` ("A moved
folder").

## What is listed

A ledger holds everything the chat's processes touched, and much of that is not
for deleting. Measured on real ledgers (2026-11-19), 96 of 181 existing entries
were folders, git's objects or the CLI's own files, and `~/.claude.json` was
listed because the CLI saves it by renaming a temp over it. So a file is listed
only when (`host/replay.js`):

- the chat really made it: a `new` line, or a `rename` the change journal
  confirmed. A `rewrite` (an existing file saved again) adds nothing;
- it is still that file: the same NTFS id, and not older than its creation;
- it is not internal: `.git`, a bare repository, `~/.claude`, `~/.claude.json`,
  the CLI's cache and temp files (a chat's `scratchpad` is its work), Windows'
  per-user data, the Recycle Bin, side streams;
- git does not track it (case folded). When git cannot answer, nothing from
  that repository is listed.

The same rules live in `adi-tools/packages/created-files`; change the two together.
The host looks at a file afresh before acting on it, so a button can only ever
reach a file that is on this chat's list at that moment, and Delete all moves
nothing unless the list is exactly the one the user confirmed, and moves exactly
that list.

## A chat the recorder did not see

On 2026-11-20 only 41 of 278 chats had a ledger: every chat older than the
recorder had none, and its panel showed nothing. So for a chat whose transcript
began before its ledger, or that has no ledger, two more records are read
(`host/sources.js`), and where the ledger names a path its word stands. A chat
is decided again whenever its ledger's start moves, above all when it gets its
first line: a panel asks about a new chat before the recorder writes for it, and
until 2026-12-09 every new chat was taken for an old one. A start that stays put
is not decided again, so a chat with no ledger does not look for its transcripts
on every read.

- **Its scratchpad** (`host/scratch.js`): `%TEMP%\claude\<project>\<id>\scratchpad`
  carries the chat's id, so every file in it is the chat's, whatever made it.
  Most of what old chats left sits there: 204,000 files in 103 of them. The folder
  is walked without opening a file, links are not followed, `.git` is skipped, and
  it is walked again when the dialog opens. Since December 2026 the CLI makes it
  `%TEMP%\claude\s\<number>\scratchpad`, one per CLI process, and nothing in that
  path names the chat. So it is found where the chat's transcript says: every
  environment record names its `scratchpadDirectory` (`host/pads.js`). Measured
  2026-12-08: 263 such folders, and each of the 17 that held files was named by a
  transcript. A process that runs several chats one after another keeps one folder,
  so its files are listed under each of those chats.
- **Which agent made each file** (`host/agent*.js`, `runtime/agents.js`): the chat
  itself, one of its subagents (named by what the chat called it), or "Unclear".
  Subagents run inside the chat's own process, so the recorder notes the chat's
  tool shell each file came from (`via`, a `spawn` line with its command line), and
  the host pairs that shell with the call in the chat's or a subagent's transcript:
  Bash by its exact command, background calls by task id, foreground PowerShell in
  order. Read only while a dialog shows the chat. A chip row above the tree shows
  one agent's files alone; a file a subagent made carries its name. The same as
  adi-tools' `packages/created-files/agents` (its README has the rules).
- **What Claude wrote itself** (`host/transcript.js`): each Write result in the
  chat's transcript, and its subagents'. Only lines naming `structuredPatch` are
  parsed: 7 GB of transcripts read in 32 s, the largest chat (505 MB) in 1.8 s.
  A subagent's transcript has no such line (277 of 277 with a Write or Edit, CLI
  2.1.330), so there its Write/Edit call is paired with its result by id
  (`host/toolPairs.js`); before that, nothing a subagent wrote itself was listed.
  An edit replaces the file whole, so the file's birth moves to each edit: a file
  is still the chat's when it was born while the chat wrote it, from 120 s before a
  Write or Edit line to 2 s after. 6,410 of 6,973 such files on disk passed; the
  rest were made again later by git or another chat, and git tracks most of them.

Commands leave no line in a transcript, so for the part of a chat that ran before
recording began on this machine (the earliest first line of any ledger) the dialog
says its list holds only these two. The Adi Tools tab reads the same records with
the same rules (`adi-tools/packages/created-files`: `sources.mjs`, `scratch.mjs`, `pads.mjs`,
`transcript.mjs`, `stillTheChats.mjs`, adi-tools#60); change the two together. Over
every chat on this machine the two gave the same files for 280 of 281, the one
left being a chat that was writing files between the two reads.

## What a change costs

A chat that installs packages leaves 60,000 files and a 20 MB ledger. Reading all
of it and looking at every file on every change took seconds each time, and on
Windows looking at a file opens it: 65,000 looks were 25 s of processor time
(measured in Adi Tools, 2026-11-19). So a chat a panel shows is followed (`follow.js`,
`files.js`): a change reads only the lines its ledger gained and looks only at the
files they name. A chat read for the first time answers with its newest files
looked at, and the rest are looked at a batch at a time behind that answer; the
dialog says it is still looking, and Copy all and Delete all wait for it. A file
deleted outside any chat leaves no line, so the dialog looks again at each file
the first time it shows it after opening (opening a folder shows more). A panel
hears from the host only when something it shows changed. What git tracks is
filtered again over every file only when a repository's index changed, or a `repo`
line came, so a commit still takes committed files off. Files
are looked at through `original-fs` (`fs.js`): Electron's fs opens any `*.asar`
as an archive, keeps it open and calls it a folder.

A followed chat keeps each file it lists in one map of the replay (`alive`; only the deleted ones
also wait in a second, for a rewrite) and one of the chat (`rows`), with one shared string per
process name and op: 209 MB for a 199,000-file chat (adi-tools#62).

## A thread of its own

All of the reading runs on a thread of its own (`host/main/worker.js`), never on
the extension host's thread, which every extension of the window shares and which
answers every Claude panel of the window.

Measured 2026-12-09: one chat that built a compiler for two weeks had a 3 GB
ledger (19.4 million lines, 10.5 million paths, a million files listed). On the
extension host's thread, reading it kept the host from answering for 40 minutes
and more at a time, and every Claude panel of the window said "Claude Code stopped
responding in this tab" (upstream shows it after 90 s without an answer). Each of VS Code's
16 profiles of the unresponsive host that morning had 80-99% of its time in this
code. Slices and `setImmediate` between them could not prevent it: three steps
grew faster than the chat, and one step held the thread in a single call.

- The list's name hashed every path, once per batch of files looked at: 254 s of
  one read. Now a number for each set of paths (`ledger.js`), new only when a path
  joins or leaves the list: a size that changes (a log still being written) must
  not undo a "Delete all" the user confirmed.
- Every listed file's repository was asked in one `Promise.all`: over 2 million
  settled promises it takes 1.2 s, over 2.5 million it had not ended after 90 s
  (Node 22). Now once per folder, a slice of folders at a time (`owners.js`).
- Each `repo` line went over every folder known, one line at a time (3,251 lines).
  Now one pass for all of them.
- Each folder `move` went over every file held: 93 s of the first read, through
  675 moves among 1.8 million files. Now the maps know their folders (`held.js`),
  and a move reaches only the files under it.
- Each answer to an open dialog builds its tree and its agents again, over every
  listed file, and the files not looked at yet were looked at 2,000 at a time:
  after an hour a million were still waiting. Now each batch is as large as the
  list already is (`live.js`), so a million files take about ten answers.

The thread is started when a panel first asks. If it ends by itself, it starts
again after a second, longer each time it keeps ending, and the new one is told
what each panel said that still holds: its chat, and what its dialog was told
since (open, the folders opened, the pages, the agent picked). Out of memory is
different: the same chats would fill it again, so it starts again only when a panel
next asks. Every thread of the extension host draws on one pool of about 3.2 GB
(V8's shared pointer cage in Electron), and in the lab a thread with no limit
that filled it ended the whole extension host. So the thread has a limit of its
own (2,560 MB, `worker.js`), and running out ends only it. The chat above peaked at
3.4 GB while read: the follower kept every path the ledger ever named (10.7
million, 1.6 GB) until the read ended. A read from the start now names only what
the record holds (`follow.js`): 1.8 GB at the peak, 0.9-1.4 GB once read. Each end is written to the extension host's log, and so
is a rejection nobody handled (Node would end the thread for it; the extension host
only logs it). What the editor answers goes back only to the thread that asked: a
new thread numbers its requests from 1. Only reveal, copy and the trash, which need
the editor's APIs, run on the extension host's thread (`host/main/editor.js`), a
part of a delete at a time.

Two earlier fixes for that thread, measured over all 278 chats here (2026-11-20):
**starting git** is one blocking call on Windows (up to 835 ms, now it only stops
the created-files thread), and **what git tracks** in a cloned repository of
100,000 files and more is turned into keys in slices (`tracked.js`).

## The two halves

- **webview** (`runtime/`) - `icon.js` the glyph, `link.js` the line to the host,
  `state.js` the live badge (a push from the host, re-applied through `__ccDom`
  after the app re-renders the header, never a poll), `rows.js` the tree's rows,
  matched by key so an update keeps the scroll position and focus, `dirRow.js`
  a folder's row, `rowMenu.js` what a row's menu holds, `feedback.js` what a copy
  said, `parts.js` the element and buttons all of them are made
  of, `glyphs.js` the small icons, `dialog.js` the dialog built on the shared
  `__ccModal` chrome. `button-call.js` is inserted beside the
  Session history button, found by the same header site as `panel-restart-button` (`lib/sites/header.mjs`).
- **the extension host's thread** (`host/main/`, in the order its `load-order.json` gives) -
  `worker.js` starts the created-files thread with `host/` as its code (patch.ps1
  builds it in), `bridge.js` passes each panel's messages to it and its answers
  back, and `editor.js` does what only the editor can.
- **the created-files thread** (`host/`, in the order its `load-order.json` gives) -
  `port.js` is its end of the line to the extension host's thread, `ledger.js`
  keeps one followed chat per chat a panel shows (`follow.js` reads what a ledger
  or a transcript gained, `sources.js` puts a chat's records together, `files.js`
  applies the rule above, `replay.js` the line rules), `tracked.js` asks git
  (through `git.js`; `breathe.js` lets the thread answer other panels between
  slices of a long loop), `actions.js` asks the extension host's thread to
  reveal, copy and trash (`host/main/editor.js`, through the editor's own APIs, so
  nothing is shelled out for those and neither editor is branched on), and
  `acting.js` checks a path before any of them. `watch.js` is the folder watch, which survives the folder being
  removed. It hears a ledger grow only because the recorder sets the ledger's
  write time after its lines: Windows does not report a file held open
  (adi-tools `resources/createdFiles/README.md`, "Readers hear every line"). `live.js` answers the panel's messages, keeps that one watch for
  every panel of the window while a panel listens, and pushes a fresh state when that chat's
  ledger changes, one read per chat at a time (`reads.js`); what a subscribed
  panel asks after that goes through `ops.js`. A panel always
  receives the counts. It receives the tree's rows
  only while its dialog is open (`views.js`, `tree.js`, `treeRows.js`). Copy all
  and Delete all work on that thread, so they cover every file.
- **Swapped while the editor runs.** Both run from
  `<ext>/cc-host/created-files.js` (`lib/HostModule.ps1`), so a change to them
  reaches open windows without restarting their Claude (`patches/live-update`).
  `host/main/worker.js` gives a `dispose()` that ends the thread, and with it the
  watch and the timers, when the old copy is let go.

## The tree

The dialog shows the files as a folder tree.

- **Joined chains.** A chain of folders that holds only the next folder is one
  row, so a scratchpad ten folders deep is one click.
- **Copying.** Shaped by common UX guidance (2026-11-22): one visible action a
  click away, the rest in a menu that is not only behind a right-click, feedback
  only once the copy took, and every part of a path a target of its own, as in
  a file manager's path bar.
  - A folder row's copy button copies its own path in one click, a joined row's
    too (its deepest folder).
  - Its "more" button, a right-click or Shift+F10 open its menu: copy its path,
    copy the paths of what is directly in it (the first level, one per line,
    made on the host), and in a joined row the path of each folder of the chain.
  - Each folder's name in a joined row is its own target: hovering shows its
    path, and right-clicking it opens that folder's menu.
  - A file's menu repeats its buttons with "Copy path" added.
  - The row says "Copied" (or why not) in place of its count for a moment, and a
    live region says it to a screen reader.
  - The menu is the shared `lib/js/ccMenu.js`.
- **What is open.** The top level starts open; every other folder opens on a
  click. A folder shows 200 entries, and "Show more" adds the next 200. Each
  panel keeps which folders are open in it.
- **Built on the created-files thread**, in slices. Only a chat some
  dialog shows gets a tree, one build at a time. A list that changed during a
  build is built once that one ends.
- **Cost.** 270 ms for a chat of 372,000 files, against 0.8 s when every path was
  walked (2026-11-22).
- **A window loaded before the tree.** Its host still sends the newest files as
  a list, and the dialog shows them as plain file rows.

## Visibility

The icon appears only when the recorder is running **or** there is at least one
file to show; otherwise it is hidden. The badge shows the count (capped at `999+`).
When part of the chat went unwatched the dialog says the list may be incomplete.

Delete all asks once before it acts: the first press only names how many files it
will move to the Recycle Bin, a second press within 0.6 s (a double click) is
ignored, and the question lapses when the list changes.

## Why it is a patch and not a mod

As of 2.1.292 the VS Code extension never asks for or shows mod drawing, so any
visible panel UI must be a webview patch. See the repo's notes on that.
