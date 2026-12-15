# live-update

After `apply.ps1`, every open window takes up the change by itself: no
`Developer: Reload Window`, and no Claude stopped in the middle of its work.

- **Panel code** (the patches' panel scripts, `webview/index.js`,
  `webview/index.css`): every panel is rebuilt and takes back the Claude it had,
  mid-turn, with a permission prompt waiting, with a draft in the box.
- **A host module** (`cc-host/<name>.js`, `lib/HostModule.ps1`): swapped in place
  (`lib/js/ccHostModules.js`), then the panels are rebuilt so they subscribe to
  the new copy. Today that is `created-files` and `question-threads`.
- **Any other host code**: the extension host restarts once no Claude in the
  window works, or at once from the notification's **Restart now**. Every
  Claude of the window comes back on its own session, drafts kept.

What it did and why is written to the **Claude Code Patches** output channel
(`[live-update] ...`).

## Why a window needed a reload

- `extension.js` is loaded once, when the window's extension host starts. A
  newer copy on disk reaches no panel until that host restarts.
- Rebuilding one panel (`panel-restart-button`) restarts its CLI: the new page
  sends `init` with no `channelId`, and the comms class
  (`clientInitImpliesFreshClient`) closes every channel it holds.
- Restarting the host ends every `claude.exe` of the window.

## How

1. **Panel code is always the copy on disk.** The patches' panel scripts are
   in `webview/cc-panel.html`, read for every panel the host builds
   (`lib/PanelScripts.ps1`), the same way `webview/index.js` always was. So a
   panel rebuilt now gets both halves from the same run, whatever else
   changed. They are never held back for new host code: until 2026-11-29 they
   were, the panel scripts stayed old while `index.js` was new, and an old
   `ccPlace` without `body` crashed the panel
   (`window.__ccPlace.body is not a function`). New host code is
   `extension.js` changing (`host/disk.js`, a hash, cached by size and mtime).
2. **The handover.** 2.1.331 added a way to hand a chat started in one page to
   the next (`heldForStartedChat`, `tookStartedChat`, `takeStartedChannelId`).
   Five edits in the comms class and two in the webview reuse it
   (`sites.ps1`, `edits/*.js`):
   - the panel asks for its own rebuild (`ccLiveReload`: session, channel, draft
     key); a page still booting asks once it shows a conversation;
   - the `init` sweep of the new page runs as upstream wrote it, but spares that
     channel the way it spares a started chat, and the requests it is waiting on
     (`keeps`, `spare`). Everything else the old page left goes as always: its
     other channels, its other requests, its own requests to the host, voice
     input;
   - the host holds what is sent to the channel meanwhile, and answers
     `init_response` with `ccLive: {channelId, draft}`;
   - the new page launches on that channel, and the host replays what it missed
     (`host/frames.js`): the status snapshot, the `init` of a turn still open,
     the stream since `message_start`, what it held, and then the channel's
     requests still waiting for an answer (a permission prompt). Nothing
     finished is replayed;
   - a page that does not come back within 60 s, or launches another channel or
     another conversation, lets go of the kept one (`closeChannel`). Upstream
     refuses a launch on an id still taken, so its own launch waits until the
     kept one is gone.
3. **Watching, not polling.** `fs.watch` on the extension folder, `webview/` and
   `cc-host/`, settled for 1.5 s (`host/watch.js`), then `host/decide.js`.
   `apply.ps1` writes each file once, at the end of a run (`lib/Io.ps1`), the
   host modules together with the bundles.
4. **The restart** (`host/restart.js`). It waits while any channel has
   `atRest` false (a turn, a queued message, a background task), a sign-in
   running or Remote Control still connecting, while a process is still
   starting (`processStarted`), and while a debug session runs. The Output
   view ("Claude Code Patches") names what it waits for each time that
   changes. Every frame sent to a panel looks again, and so does a debug
   session's end. After 10 s of rest the panels keep their drafts, then
   `workbench.action.restartExtensionHost` runs. That command never answers
   the host it stops: the call ends `Canceled`. An answer means something in
   the window turned it down; from then on only the notification's button asks.
   - A **connected** Remote Control does not hold it, unlike upstream's own
     `mayRestartNow`. With `remoteControlAtStartup` every chat is connected for
     as long as it is open, so the first version, which used that check, never
     restarted (measured 2026-11-28 in a real window: both chats idle for four
     minutes, the restart still waiting). Instead `host/remote.js` notes each
     chat that has it on (an empty file per session under
     `%LOCALAPPDATA%\claude-code-patches\live-update\remote-control`) and turns
     it back on with upstream's own toggle once that chat runs again and its
     launch has decided about Remote Control. A resumed chat reattaches to the
     phone's bridge session: same `cse_` session, its message count went on,
     connected about 4 s after the launch.
   - `atRest` also has to come back after a turn: `patches/at-rest-metadata`
     stops the CLI's status-line clear after a turn from counting as work.
5. **Drafts.** Kept in `localStorage` (shared by every panel of a window), read
   once the new page's connection has its `init` answer (which carries the
   key), put back only into an empty box, and only if under 2 minutes old
   (`panel/draft.js`). One never read back (its page was closed) is removed by
   the next page that boots.

## Measured (lab, 2.1.332, 2026-11-28)

- A panel change with a permission prompt waiting: the panel was rebuilt on the
  same channel, the prompt came back, and answering it ran the command.
- A second change mid-command with a draft typed: the draft came back, the same
  `claude.exe` processes kept running, the command finished and Claude answered.
  No error and no "interrupted" notice.
- A `created-files` host change: swapped in place, both panels rebuilt on their
  channels, and its header button was answered by the new copy.
- A host change while a 35 s command ran: the restart waited, came 10 s after
  the turn ended, and the session and the draft came back on a new `claude.exe`.
- Again with the narrower sweep: a reload with a permission prompt waiting
  showed Claude working, asked the prompt again, and the answer given in the
  new page reached the same `claude.exe`.

## Limits

- Claude Code 2.1.331 or later; an older install is left alone (`[info]`).
- Needs `panel-restart-button`, which rebuilds a panel.
- A window whose extension host started before live-update was installed runs
  none of this: it needs one `Developer: Reload Window`.
- A window whose extension host started before 2026-11-29 holds the panel
  scripts in its own copy of `extension.js`: it gets the file only after its
  next host restart (the first host change restarts it by itself).
- Editor tabs that are not visible come back when shown; the editor restores
  them lazily, as after any reload.

## Tests

`node tests/handover.test.js`, `update.test.js`, `gate.test.js` (what holds a
restart) and `remote.test.js` (Remote Control across one), in the pull
request check: the host half with `vscode` stubbed, on a clock the tests move.
