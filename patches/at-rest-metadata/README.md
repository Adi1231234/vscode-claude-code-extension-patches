# at-rest-metadata

A chat with Remote Control on counts as at rest again after a turn.

## Root cause

The extension keeps two flags per chat, from the frames its CLI sends:
`turnComplete` and `atRest`. Both come from one upstream rule, "does this frame
keep the turn over?" (minified `n8` in 2.1.332; `atRest` goes through a wrapper
around it, `tBe`). A `result` with nothing waiting sets them; any frame the rule
does not list clears them.

After a turn's `result` the CLI sends `{type: "system", subtype: "task_summary",
detail: null}`: its clear of the progress line, sent when the session goes idle.
It does that only while something watches the session (its `detectSurfaces` /
`sinksFor`), which Remote Control does. The rule has no case for it, so with
Remote Control on every turn ended with both flags false, until the next turn.

Upstream already treats this frame as metadata where it reads the CLI's output:
`post_turn_summary`, `task_summary` and `session_metadata` are passed on as one
group. The rule just never learned them.

What read the wrong answer:

- `mayRestartNow`, upstream's check before it restarts a chat's process (after
  a settings change or a sign-in);
- the "Claude exited unexpectedly" banner, which upstream hides for a process
  that ends at an idle turn boundary (`turnComplete`);
- `patches/live-update`, which restarts the extension host only once every chat
  is at rest.

## Proof (2026-11-28, a real window, 2.1.332)

- Recorded from the host: each turn ended `result`, then `task_summary` with
  `detail: null`, then nothing.
- Upstream's own rule, called inside that host: `result` with nothing waiting
  gave `true`, then `task_summary` gave `false`.

## Fix

At the top of the rule, those three frames return the state as it was
(`js/neutral.js`). They never end a turn by themselves and never start one.
Found in the syntax tree (`sites.mjs`): the one function that answers a
`result` frame from its `is_error`; the state it keeps is the parameter it
hands back from a conditional. Exactly one, or `[miss]`.

## Tests

`node tests/rule.test.js` runs the patch on the verbatim 2.1.332 rule
(`tests/upstream-2.1.332.js`), then compares the published and patched rules
on the frames a turn ends with.
