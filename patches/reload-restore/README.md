# Reload restore

**Type:** bug fix
**Touches:** `extension.js`
**Guard marker:** `/* RELOADFIX */`

Blank / new-chat tabs after "Reload Window". This started as four sub-fixes; the
app has since grown a restore of its own, and a third was replaced by a root-cause
fix, so one is left:

1. **Recovery: re-load a webview whose iframe never ran.**

The injected piece is `js/blank-iframe-recovery.js`, filled via `Get-InjectedJs`
(`__PE__` and `__HTML_ARGS__`). `patch.ps1` only reads its site, fills the `__TOKEN__`
placeholders, and writes. Idempotent and fail-safe: a site that is not found
leaves the file untouched.

## What the app now does by itself

The webview persists `{sessionID, sessionUpdatedAt}` in its own VS Code webview
state and, on boot, offers it as `sessionToResume`; the host reads the same two
fields in `deserializeWebviewPanel` and binds the panel with
`registerPanelSession`. The panel's boot decision is a small table -
`keep_opened` / `resume_saved` / `teleport` / `open_session` /
`fresh_after_missing_saved` / `fresh_with_prompt` / `blank`.

## What was removed

**The `git worktree list` timeout bump, 5s -> 20s** (2.1.309). A timeout there
makes the lister answer "no worktrees", so a worktree session is not found and
its tab opens a new empty chat. The bump only moved that point: on 2026-10-23 a
restart with five windows lost four tabs this way while the bump was not yet
in the bundle, and under that load a slower git would cross 20 s just as well.
`patches/worktree-list-fallback` answers a failed list from git's own files
instead, so the timeout is upstream's again and a tab waits at most 5 s.

**The webview half** (2.1.278). It replaced the branch that called
`activateSessionFromServer` once and silently opened a new chat if it returned
false. That boot path was rewritten upstream: `activateSessionFromServer` now
looks in the local list, asks the server with `listSessions("activate")`, checks
an `isSuperseded` callback and looks again - the retry this patch used to add.

**Seeding the saved `sessionID` on deserialize** (2.1.295). Both halves of the
upstream restore still carry a 10-minute constant, and this sub-fix put the saved
id into `data-initial-session` regardless, so a tab reloaded later would come
back to its conversation. Its text anchor went dark in 2.1.287, when the second
argument to `setupPanel` stopped being a bare `void 0`, and nobody noticed -
because it is no longer needed. Measured on 2.1.295 in the lab, with a past
conversation opened from history in an editor tab: unpatched and patched side by
side, left idle, then a real Reload Window - after 12 minutes and again after 27,
**the unpatched tab came back to its conversation too**. The seeding did land
once its anchor was fixed (`data-initial-session` set with it, absent without), it just
changed nothing a user sees. `git log` has its code.

## The site

Found in the syntax tree (`sites.mjs`): the `setupPanel` method, its first
parameter (the panel), the one statement in it that calls
`<panel>.webview.onDidReceiveMessage`, and its
`<panel>.webview.html=this.getHtmlForWebview(...)`. The recovery goes right
after the listener statement, ahead of whatever follows it (since 2.1.331 a
`let ...;return <panel>.onDidChangeViewState(...)`, whose value is left
untouched), and replays the render's argument list verbatim, so the retry is
the same render whatever its arity (seven arguments since 2.1.292, the last a
"reopened after restart" flag).

Text anchors for it went dark from 2.1.292 to 2.1.295 and from 2.1.326 to
2.1.328, and broke again in 2.1.331 and 2.1.336, each time over a parameter, an
argument, a wrapper call or a statement added beside the listener.

Upstream's own "lost tab" watch (`checkForLostTabs`, 2.1.294) is not the same
thing: it reopens a Claude tab that VS Code shows with **no panel behind it**.
An iframe that was given its HTML and never ran still has its panel, so that
watch does not see it - sub-fix (1) stays.
