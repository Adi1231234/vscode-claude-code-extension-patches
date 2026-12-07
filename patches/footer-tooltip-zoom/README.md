# Footer tooltips off the edge under zoom

**Type:** bug fix
**Touches:** `webview/index.js`
**Guard marker:** `/* FOOTERTIPZOOM */`

The tooltips of the footer's status items - the context ring, the prompt-cache
clock, the usage button - run off the left edge of the panel: the first words of
the sentence are cut, with the line wrapped short.

## Proven root cause

The same split as `history-dialog-clip`: `patches/zoom` sets
`document.body.style.zoom`, and the page then counts in two units (CLAUDE.md, the
zoom bullet). A rect is viewport pixels; a length written into a style in the
body is the body's own pixels, `zoom` of them to a viewport pixel.

The app's footer tooltip is anchored to the right edge of its button and, when
that makes it start left of the panel, pulls it back:

```js
let i = host.getBoundingClientRect();                 // viewport pixels
if (tip.getBoundingClientRect().left < 0)
  tip.style.right = "auto", tip.style.left = `${-i.left}px`;   // written as body pixels
```

`-i.left` body pixels is `-i.left * zoom` on screen, so the tooltip lands
`i.left * (zoom - 1)` past the edge instead of on it. Measured in a live panel at
zoom 1.32, 1030px wide: the context ring's host starts at x = 169 and the cache
clock's at 206, so their tooltips would land 54px and 66px past the left edge.
The flip below the button has the same mix (`offsetHeight` and the 8px gap are
body pixels, compared with rects).

Native `title` tooltips (the gear, "/") are drawn by the OS and never leave the
screen; the queue's own tooltips hang from buttons at the right end of the row.

## The fix

The two rects the tooltip reads - its host's, and the scrolling box it must stay
inside - go through `__ccPlace.body` (`lib/js/ccPlace.js`) as they are read, so
every value it compares and writes is in the body's pixels. Nothing else of the
app's logic changes: the tooltip still pulls back to the panel's left edge, it
just gets there.

Exposes a single `Invoke-Patch $Ctx` (dot-sourced and called by `../../apply.ps1`).
Idempotent and fail-safe: it writes only when its site (`sites.mjs`: the reads of
the host's offsetParent rect and of its clipping bounds) is found exactly once.
