# header-fit

The panel header (the title and the buttons beside it) fits the panel at every
width. Its secondary buttons fold, one at a time, into a "⋯" button right before
"+"; the title, the power button and "+" always stay.

## The problem

In a narrow panel the title disappeared and then the last buttons ran out past
the frame, clipped by the panel. Measured in the lab on 2.1.332 (zoom 1, title
"Untitled", every patch applied):

- 250px: the title squeezed to 41px.
- 214px: the title at 5px.
- 160px: Session history and "+" outside the frame.

At zoom 1.34 (the `zoom` patch) all of that starts a third wider, and a long
title or a files size ("593 MB") brings it on earlier still.

## Root cause

The header is a plain flex row with no fitter at all. Its icon buttons are
`flex-shrink: 0` (28px at zoom 1), and the title group is the only child with
`min-width: 0`, so every pixel the row lacks comes out of the title, and once the
title is gone the row simply overflows. Upstream's own buttons fitted; ours (the
power button, Restart, the files icon and its size) are another 140px or so.

## What the patch does

A "⋯" button is rendered right before "+", with the app's own icon-button
component, so it is the twin of its neighbours. A fitter beside it decides how
many items fold:

- **One read, then the writes.** The row is measured once (`runtime/measure.js`),
  a pure function picks how many items fold (`runtime/rung.js`), and only a real
  change is written (`data-cc-out` on the item, `data-cc-in` on the "⋯").
- **Measured only after a layout.** A fit runs only from the ResizeObserver, so
  every read is of a page already laid out. The first version also fitted from
  the button's ref (in the middle of the app's render) and straight from the DOM
  observer, and changed an attribute to read the title loose: opening a panel
  forced 12 layouts from patch code instead of 2 (`tools/perf`, over budget). A
  DOM change now just observes the header afresh, and the title's own width is
  read off what its clipped elements hide (`scrollWidth - clientWidth`), within
  a pixel of the title let loose.
- **The title keeps a floor.** An item folds before the title is squeezed below
  8em (about a dozen characters); a shorter title keeps its own width. Only when
  everything has folded does the title give up the rest.
- **The spacer counts at its minimum.** It grows into whatever is free, the room
  a folded item left included; counted as it stood, a short title kept two items
  folded at 400px that fit, and a width depended on the way the panel came to it.
- **A folded item keeps its box.** `fit.css` takes it out of flow and hides it
  (`position: absolute; visibility: hidden; pointer-events: none`), so it reads
  the same folded or not and the answer at a given width does not depend on the
  width before it. Hidden that way it is also out of the tab order.
- **The menu clicks the real button.** Picking a row calls the folded button's
  own `click()`, so every control keeps its own handler and dialog. The menu is
  the shared `lib/js/ccMenu.js`; each row carries the button's own glyph.
- **Push, never a poll.** A ResizeObserver on the header and each item (the
  panel narrowing, the size growing, created-files appearing) and the shared DOM
  observer for a renamed title or a button the app mounts. Idle, it does nothing.

### Fold order

Lowest folds first (`runtime/units.js`, the `LIST` table). The app's buttons are
found by their `aria-label`, created-files' and question-threads' by the ids they render with.

- 1 - the files size ("593 MB"), on its own: the files icon stays. It never gets
  a row of its own; once the icon folds, its row carries the size as a hint.
- 2 - Bookmarks (the app's)
- 3 - Files this chat created (`created-files`)
- 4 - Restart Claude (`panel-restart-button`)
- 5 - Questions (`question-threads`); its row carries the waiting count as a hint
- 6 - Session history (the app's)

The power button (`session-status`), "+" and the title never fold. The first
button to fold always takes a second with it: the "⋯" costs the slot it freed.
A new header button of ours gets a line in `LIST`, or it never folds.

## Sites

All in `webview/index.js`, resolved before anything is written:

- the New session button, found in the syntax tree as the icon button whose
  onClick opens a new conversation tab or creates a session
  (`lib/sites/header.mjs`) - it only captures the jsx factory and the
  icon-button component, and the "⋯" is inserted in front of it;
- the app's classes `titleGroup` and `iconButton` (of the module that defines
  `iconButton16`), by key through `lib/CssModules.ps1`; a key that resolves to
  no single class writes nothing.

## Verified

In `tools/lab` on 2.1.332, with a held page session sweeping the width:

- zoom 1, "Untitled": nothing folds down to 260px, Bookmarks and Restart at
  240px, Session history at 200px, and power, "⋯", "+" and the title stay inside
  the frame down to 150px. The same items at every width going down and back up.
- zoom 1.34, a long Hebrew title and "593 MB": the size goes at 450px, Bookmarks
  and the files icon at 400px, Restart at 350px, Session history at 300px; the
  title keeps its floor until only the never-folding items are left. The same
  both ways.
- A renamed title at 400px: "short" brings Bookmarks and the files icon back
  and the "⋯" goes; the long title folds them again. Two passes each - the
  rename, and the one its writes cause, which finds nothing to do.
- The menu: `aria-expanded` and `aria-haspopup="menu"` on the "⋯", the first row
  focused, inside the viewport at 300px, a glyph on every row and the size as the
  files row's hint; picking Session history opened its dialog, Escape closed it.
- Idle: no pass and no write at all.
- `tools/perf/perf.mjs` within budget; mount `forcedInline` 2, the same as with
  header-fit left out (`--skip header-fit`).

Unit tests: `node patches/header-fit/tests/rung.test.js`.
