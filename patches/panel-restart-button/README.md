# Panel restart button

**Type:** feature
**Touches:** `webview/index.js + extension.js`
**Guard markers:** `/* PANELRESTARTBTN */` (webview) + `/* PANELRESTART */` (host)

A **Restart Claude** icon in the panel header, immediately left of Session
history. Clicking it reloads *that one panel* - the webview and the CLI process
behind it - and comes back on the same session, leaving every other Claude panel
and the rest of the window alone.

Today the only way out of a wedged panel is `Developer: Reload Window`, which
takes every panel and the whole workbench with it.

## What the click actually does

1. **webview** - the button posts `{type:"ccReloadPanel", sessionId}` down the
   existing webview -> host channel (`context.comms.connection.value.send`).
   Nothing wraps `acquireVsCodeApi`; the app's own transport is reused.
2. **host** - `__ccReloadWebview` re-assigns `webview.html`, rebuilt by
   upstream's own `getHtmlForWebview` with the session the panel is showing
   *now* and no initial prompt. `getHtmlForWebview` mints a fresh nonce on every
   call, so the string always differs and the assignment always re-renders.
3. **webview, again** - `webview/index.js` runs from scratch, reads
   `data-initial-session`, and `activateSessionFromServer` restores the
   conversation.
4. **CLI** - the fresh client sends `init` with no `channelId`. That is
   upstream's own "the client reloaded" signal: `processRequest`'s `init` case
   closes every channel the comms object still holds
   (`clientInitImpliesFreshClient` is `true` for the webview comms class). The
   old `claude` process is torn down and the booting webview launches a new one
   resuming the same session id. Reconnecting is therefore upstream behaviour we
   trigger, not behaviour we reimplement.

So one message buys both halves: the panel is rebuilt *and* Claude is restarted
under it.

## Why the shape flags are recorded

The same `getHtmlForWebview` serves three different surfaces - the editor-tab
panel, the sidebar view and the session-list view - and only the call site knows
which flags a given view was built with (`IS_SIDEBAR` / `IS_FULL_EDITOR` /
`IS_SESSION_LIST_ONLY`). Rather than duplicating that knowledge at each of the
three `onDidReceiveMessage` sites, the patch records the three flags per webview
in a `WeakMap` as `getHtmlForWebview` runs, and replays them on reload. The
interception is then the *same* one-line wrapper at all three sites, and a view
reloads exactly as it was first built.

## Sites

- **Header button** - put in before the Session history button, found in the
  syntax tree as the icon button right before New session (the button whose
  onClick opens a new conversation tab or creates a session). It captures the
  app's icon-button component, the context and the sessions store from that
  existing markup, so the injected button is upstream's own component with
  upstream's own `iconSize` - nothing about its size, hover, focus ring or
  aria/title wiring is chosen here. Nothing is consumed, so no existing code is
  retyped. Shared with `created-files` in `lib/sites/header.mjs`. Since 2.1.334
  Session history is drawn by a wrapper of its own (`{ref,sessions,ariaLabel:...}`),
  so the icon button is captured from New session.
- **`getHtmlForWebview(<6 params>[, more]){`** - the method definition, by its
  name in the syntax tree (`sites.mjs`). 2.1.292 added a seventh,
  `<reopenedAfterRestart>=!1`, and the text anchor of the time, which listed
  six, went `[miss]` until 2.1.295. Anything after the
  sixth is now allowed, and left out of the replay: a reload by hand is not a
  reopen after a restart, and the default is what a fresh render passes. Measured on 2.1.295:
  the click gives the panel a new document on the same session, the old `claude`
  process exits and one new one resumes the same id.
- **Every chat surface's message listener** - the shared
  `Add-WebviewMessageHook` (`lib/sites/webview-hook.mjs`): each
  `<view>.webview.onDidReceiveMessage` arrow that hands the message to a comms
  object, three of them. The hook goes right after the arrow's `{`; the
  original body is left as it is.

All three are resolved before anything is written: a button with no host handler
behind it is worse than no button, so a single missing site leaves both
bundles untouched and reports `[miss]`.

## The glyph

Drawn on the neighbouring clock icon's own geometry: centre `10,10`, a filled
annulus between `r=6.5` and `r=7.5` - a 1px ring, the same weight the Session
history icon uses - swept 293 degrees clockwise from 65 to 132 degrees, closed
by an arrowhead whose base lies across that ring end and whose tip runs on to
108 degrees. The gap therefore sits at the top and the arrow reads clockwise.
`fill:"currentColor"`, so it themes with everything else in the header.

## Not a confirmation dialog

The button restarts without asking, like New session beside it. A restart while
Claude is mid-turn kills that turn; the transcript is on disk either way and the
session resumes, but the in-flight answer is lost.

Exposes a single `Invoke-Patch $Ctx` (dot-sourced and called by `../../apply.ps1`).
Idempotent and fail-safe.
