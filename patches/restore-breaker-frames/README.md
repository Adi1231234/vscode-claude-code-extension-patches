# Restore breaker: an open settles without frames

**Type:** bug fix
**Touches:** `webview/index.js`
**Guard marker:** `/* RESTOREFRAMES */`

A Reload Window replaced open conversations with empty chats. On 2026-10-18 it
took six tabs of one window at once.

## The cause, proven

2.1.301 added a restore breaker. When a panel starts opening a conversation it
saves `unfinishedOpen: {sessionId, count + 1}` in its webview state. Once the
conversation has loaded it waits for **two animation frames, then 3 s**, and
only then clears it. On the next boot, `count >= 2` for the conversation it
would restore makes the tab skip it: a new empty chat, plus a notice
("... was not reopened. It did not finish opening the last 2 times") with
**Open it anyway**. The notice is gone after one more reload.

The breaker equates "no frames" with "this conversation froze the panel". A
visible panel can get no frames while its scripts run fine:

- a window whose webview renderer had stopped compositing (measured live:
  `requestAnimationFrame` never fired in ten minutes, no `paint` entry);
- every background tab: the editor hides the iframe, the document still reports
  `visibilityState: "visible"`, and frames stop (measured on five background
  tabs in three windows).

What happened on 2026-10-18, from the transcripts and the saved tab state:

- Every one of the six conversations was opened by the 1st reload (14:52) and
  by the 2nd (14:55:45), ran about 190 s and 55 s, and was never opened again.
- After the 3rd reload (14:56:47) each tab held a new empty chat, with the old
  conversation only in `unfinishedOpen: {..., count: 2}`.
- Nothing had painted since the 1st reload, so the notice was never seen.

Reproduced in the lab (2.1.301), with the overlays hidden so the panel runs but
gets no frames, and three real reloads. Unpatched: count 1, count 2, then an
empty chat and the notice. Patched: the conversation came back all three times,
state clean, and the log says why.

## The fix

`js/settle.js` replaces the breaker's wait. The two frames race a timer with
the same 3 s. If no frame comes but the timer runs, the panel has been alive
for those 3 s and is only not painting, so the open settles then, as the app
already settles it for a hidden document. A panel the conversation really
froze runs neither the frames nor the timer, so the breaker still trips for
it. The decision goes to the panel log as `[restore] no frame in 3000 ms: ...`.

The site (`sites.mjs`) is the function the default of the breaker's settling
parameter calls, checked to be only that wait. It has two shapes:

- **Through 2.1.348**: `function B(store, session, gate, settle = wait)`, and
  `wait(done)` asks for the two frames itself.
- **Since 2.1.349**: `settle = (r) => wait(store, r)`, and `wait(store, done)`
  asks for each frame through a helper that also starts upstream's own answer
  to this bug (below). The replacement keeps the parameters as they are and
  calls back the last one.

`tests/settle.test.js` runs the patched wait beside the verbatim app functions
(`tests/upstream-2.1.301.js`, `tests/upstream-2.1.351.js`) on a fake clock
(`tests/world.js`), in both shapes: same result when frames flow or the
document is hidden, and only the patched one settles without frames.

Bundles without the breaker (2.1.300 and before) report `[skip]`: whether it
is there is told by the state it writes (`unfinishedOpen`), so a reshaped
breaker is a `[miss]`.

## 2.1.349: upstream's own fix, and why this patch stays

2.1.349 added a watchdog to the wait: when no frame comes for 3 s it marks the
open `unseenAt` and, on `pagehide`, writes the key
`claude-vscode-unseen-open.<time>` to localStorage. The next boot finds the
key, removes it and takes one count back. It still loses conversations, in two
ways (2.1.351 in the lab, frames starved the same way):

- **A panel booted twice in one window lifetime** (the editor does this on a
  reload now and then): the second document replayed the state the window
  started with, count 2 with an `unseenAt` whose key the first document had
  already removed. Nothing was taken back, and the reload after it opened an
  empty chat with the notice.
- **A reload within 3 s of the open** leaves the count up with no `unseenAt`
  (the watchdog had not run yet), so nothing takes it back, and one more such
  reload is enough to skip the conversation.

With this patch the open settles at 3 s and `unfinishedOpen` is cleared, so
the watchdog is never started, no key is written, and the boot's take-back
finds nothing to do (an `unseenAt` an unpatched run left behind is still taken
back once). Measured on 2.1.352 with the patch, frames starved: 7 real Reload
Windows, 2 more issued as soon as the restored panel counted its open (the next
boot still found it counted), and a Developer: Reload Webviews; boots seen twice, three and four
times in one window lifetime. The conversation came back every time, the count
never passed 2 and was cleared 4-7 s after each open, and no unseen-open key
was ever written.

## A tab that was already skipped

The patch stops the count from growing. It does not touch a count that is
already 2: such a tab still opens empty, once. Open the conversation from
Session history in that tab, or click **Open it anyway** if the notice is
still showing. Two reloads in a row each cut short within 3 s of the open
still count twice, by design: from the inside that is what a panel the
conversation froze looks like.