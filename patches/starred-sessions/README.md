# starred-sessions

**Type:** feature
**Touches:** `webview/index.js`, `webview/index.css`, `extension.js` (+ `cc-host/starred-sessions.js`)
**Guard markers:** `/* STARREDSESSIONS */`, `/* STARREDSESSIONSHOST */`, `/* STARREDSESSIONSCSS */`, `/* STARREDSESSIONSSTARCSS */`

Session history gets a star beside each local session's hover actions, first
before rename and archive, and a **Starred** tab beside Local and Cloud. A
starred session's star stays in view on its row; an empty one shows on hover
only, as rename and archive do. The
tab lists the starred sessions exactly as Local lists them all (search, groups,
rename, archive all work there), and a star stays until it is taken off.

## How

- **The tab is a third value of the list's own tab state.** The list keeps
  `"local"` / `"remote"` and every check of its own reads the side derived
  from it. Starred maps to the Local side, so nothing else in the list has to
  know about it; only what is shown (`pick`), which tab looks pressed, the tab
  the list follows when a session opens, and the empty text ask the tab
  itself. Hook dependency lists that name the side get the tab too, so what
  resets on a side change resets on Starred.
- **On Starred a group shows only when a starred session is in it.** The list
  draws every group, an empty one too ("Drag sessions here"), and on Starred
  every group without a star would be such a row. Groups are drawn only in the
  Sessions view (the history dialog has none).
- **In a narrow row the tabs drop their labels.** The Sessions view is as
  narrow as the side bar (170px at its least), and three tabs with icon and
  label need about 240px: Starred was cut off (upstream's own two already
  missed by a pixel). `tabs.css` makes the row a size container and shows
  each tab's icon alone below that width; the names stay for screen readers.
  Only in the classic look: the new look's tabs fit, and its stylesheet does
  not load ours.
- **The star and the tab are built with the app's own element factory and
  class map**, taken from the tree (the Cloud tab button, the row's rename
  action), so they carry the app's exact classes in both looks. The glyph is
  drawn on the 16px grid with the 1.25 outline of the app's row icons, and
  carries their `data-icon="regular"` mark.
- **The list lives with the host, in
  `%LOCALAPPDATA%\claude-code-patches\starred-sessions.json`.** A panel's own
  storage would not do: VS Code gives webviews one origin per extension and
  view type (root `CLAUDE.md`), and the sidebar, an editor tab and the session
  list view are three view types, so they would not share it. The file is
  outside the extension (an update keeps it) and outside any editor profile or
  build (every window sees the same stars).
- **A star is one change, never a whole list.** The host applies it to what
  the file holds at that moment, so two windows cannot undo each other.
- **Every panel is told; nothing polls.** The host sends the list to a panel
  the first time that panel speaks, each time its page starts (the app's own
  `init` request: a panel reloaded in place, by Restart Claude or a live
  update, keeps its webview object), and to every panel whenever it changes.
  A change from another window (another extension host) arrives through a
  watch on the folder: the file is replaced by a rename, which ends a watch on
  the file itself.
- **The star is an actions group of its own, just before the row's time.**
  Inside the row's meta the time and the actions share one grid cell, and
  the time hides on hover to make room, so a star kept in view there would
  sit on the time. As a group of the app's own actions class it is hidden
  at rest and shown on hover by the app's rules; `star.css` keeps a filled
  one in view and takes back the row's wider gap, so on hover it sits beside
  rename as one of them. It stands where it stands on hover, so it does not
  move when the pointer arrives.
- **The app draws a row's actions only once the pointer or the focus has
  reached it** (2.1.341+, a `hovered` flag the row's `onMouseOver` sets).
  The star is drawn on the rest of the app's condition and told that flag:
  an empty star waits for it, a filled one does not (`sites/row.mjs`).
- **The star is a component of its own that follows the stars itself.**
  Since 2.1.341 a row is memoized and does not render again with the list,
  so a star drawn as part of the row would not fill when clicked. It uses the
  app's own state and effect hooks, which the list hands over.
- **Nothing is drawn until the host has answered.** A star that a host
  without this patch would drop is worse than no star.
- A panel reaches the host through a session's connection. A listed session
  that never ran has none yet (`connection.value` is undefined); its
  `connectionProvider()` resolves to the panel's one connection.

Cloud sessions get no star: the row draws no actions on the Cloud tab. The
Starred tab shows where the app shows its tabs (a claude.ai sign-in); with an
API key the app draws no tabs at all.

## Checked

Applied on every release 2.1.331-2.1.341 (`tools/upstream-check --last 10`,
and `--reshape lazy-init`). In the lab on 2.1.340, both looks: star, tab,
filled star on a starred row, unstar from the Starred tab, the empty text,
stars kept across a window reload, a panel restarted with its history closed
getting the stars, groups on Starred, the Sessions view at 170px and the
history dialog at 300px, and a write to the file from outside
showing in the open panel with no click; on 2.1.341, star and tab with its
memoized rows. On 2.1.346 (classic look), the star in view: a filled star
at rest beside the time with no overlap (and after a reload, before any
hover), empty stars hidden, and on hover the star 2px from rename.
`tests/host.test.js` runs the host half as the editor loads it.

In the new look our stylesheets do not load, so there every star shows on
hover only, as before.
