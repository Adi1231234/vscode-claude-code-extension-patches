# Context ring tokens

**Type:** feature
**Touches:** `webview/index.js`, `webview/index.css`
**Guard markers:** `/* CTXTOKENS */`, `/* CTXTOKENSCSS */`

The footer's context ring shows how full the conversation is, but not how much
that is. Now it says so beside it: `243k / 267k` - the conversation's tokens,
then the mark where the ring reads 100% (the auto-compact point when the CLI has
reported one, else the context window less the output reserve). The tooltip
gets the exact numbers: `242,718 tokens in this conversation. Auto-compact at
267,000 (9% left).`

Both numbers are the ones the app already divides to draw the ring
(`usageData.totalTokens` and `contextGaugeFull`), so the label and the ring
always agree. The label copies the prompt-cache clock beside it ("59m"): same
size and colour, no gap after the glyph, 8px before the button's end.

## Showing the ring all the time

Upstream shows the ring only past a threshold, its own setting:
`claudeCode.contextUsageThreshold` (default 50, "Set to 0 to show it from the
first reply"). This patch leaves that choice where it is; set it to `0` in the
editor's user settings to see the ring and its number from the first reply.
Older releases (2.1.294 had it) have no setting and show the ring past half.

## Narrow panels

The label goes first: it is hidden at `compact`, the first rung
`patches/footer-fit` adds past the app's own top stage - the moment the
permission mode drops its label. Without footer-fit it stays.

## Site

The two components that draw the ring, found in the syntax tree (`sites.mjs`) by
their props: the gate takes `usedTokens` and `contextWindow` and renders the
button with `percentageUsed`; the button takes `percentageUsed`, draws the old
ring with `{percentage: <pct>}` and builds its tooltip text from
`Math.round(<left>)`. The tooltip's words are not used, and the gate's other
props (`onCompact` up to 2.1.294, `threshold` since) do not matter. Every
identifier is captured. Four insertions, each a file in `sites/`:

- the gate hands the button `__ccTokens: { used, full }` (`pass.js`)
- the button takes it (`param.js`)
- the ring gets the label beside it (`children.js`, `runtime/ctx.js`). Since
  2.1.334 the child picks the ring by look
  (`<nl>&&<gate>()?<nl>.contextRing(<pct>):<jsx>(<ring>,...)`); the whole
  expression is taken, so the label sits beside either ring
- the tooltip's sentence carries the numbers (`tip.js`)

Exposes a single `Invoke-Patch $Ctx` (dot-sourced and called by `../../apply.ps1`).
Idempotent and fail-safe: it writes only when its site is found exactly once.
