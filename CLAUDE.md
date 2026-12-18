# Project guide (for contributors and agents)

Patches for the Claude Code VS Code extension. Each patch edits the
bundled, minified `extension.js` / `webview/index.js` / `webview/index.css`
in place. Read this before changing anything so the structure stays clean.

## Layout

- **`install.ps1`** - one-line bootstrap: downloads the repo zip, runs `apply.ps1`, cleans up. Users never edit this.
- **`apply.ps1`** - orchestrator. Dot-sources `lib/*.ps1`, finds every install (one `$Ctx` each), then runs each patch in the `$order` list against each of them. `-ExtensionsDir <dir>` patches one specific dir instead of auto-discovering.
- **`lib/`** - shared plumbing, one file per concern. Never put patch-specific logic here.
  - `Io.ps1` - `Read-Text` / `Write-Text` / `Add-Text` (UTF-8, no BOM), and `Set-HeldText` for a file written beside the bundles, held with them. Always use these for file I/O; the bundles contain glyphs that a non-UTF-8 write mangles. They also wait out a file another process holds for a moment (a sharing violation, retried for about 3 s - an anti-virus scan of the previous write once left an install half-patched). And every write replaces the file whole or not at all (`WholeFile.ps1`: written to `<file>.cc-new`, then swapped in): Adi Tools kills a run when a newer one starts, and a plain write killed part way left a cut-off file - fatal for a `.pristine`, which every later run restores from. And `apply.ps1` holds an install's three bundles in memory while its patches run (`Open-TextBatch` / `Save-TextBatch`) and writes each one once, at the end: every write of a 5 MB bundle is scanned, and the next open of it waits for the scan (100-560 ms a time, measured - most of a run's time when each patch wrote its own). So mid-run the bundle on disk is still the install as the run found it - even the restore of the original happens in the held copy: read it with `Read-Text`, never with anything else. `lib/tests/run.ps1` runs the proofs (`io-retry`, `io-batch`, `whole-file`, `regression`), on every pull request too.
  - `Regression.ps1` - a run never writes an install with fewer working patches than it found. The patch guards it carries are read before the run; if any is gone afterwards the held bundles are dropped, the install stays as it was, and the run fails naming the patch. Only patches the run applies count (`-Skip` and `$order` are choices), and a fresh extension folder takes a partial run. On 2026-10-09 an `install.ps1` run from a master with a bug in it wrote 47 of 54 patches over a full install and took RTL away.
  - `PublishedOriginal.ps1` - a bundle already patched with no `.pristine` beside it (patched before `.pristine` existed) gets its original from that exact version on Open VSX, kept as the `.pristine`. Measured: the VSIX bundles there are byte-for-byte what a fresh install keeps.
  - `Ast.ps1` + `ast/` - every site a patch edits, found once per run in the
    original bundles' syntax tree (acorn, in Node or the editor's own program -
    `Node.ps1`) and read with `Get-Site` / `Set-SiteEdit`. A patch's queries are
    its `sites.mjs`; shared ones are `sites/*.mjs` (`lib-<file>/<site>`).
    `ast/README.md` has why (the break kinds of 2.1.326-337) and how.
  - `sites/header.mjs` - the panel header's Session history / New session
    buttons (`lib-header/history` / `lib-header/newSession`), where
    `panel-restart-button`, `created-files` and `header-fit` put theirs.
  - `CssRules.ps1` - a stylesheet filled in rule by rule: a selector naming a
    class the bundle no longer has is left out, the rest stands (`[part]`).
  - `PatchReport.ps1` - `Write-PatchReport`: what a run could not apply, for
    the editor to name (`patches/patch-report`).
  - `Ui.ps1` - `Write-Head/Ok/Skip/Miss/Part/Fail/Info` console helpers.
  - `Editors.ps1` - the table of supported VS Code builds and where each keeps its extensions (`.vscode`, `.vscode-insiders`, `.vscode-oss`). The only place that knows about them; add a build = add a row. The project is VS Code only.
  - `Extension.ps1` - `Find-ClaudeExtension` (one dir) / `Find-ClaudeExtensions` (every editor) -> the `$Ctx` object (see below).
  - `CssModules.ps1` - the app's class names, exactly: every CSS-module map in
    the webview bundle, read once into `$Ctx.CssModules`, and `{{key}}` /
    `{{key@within}}` placeholders filled in from it (`Expand-CssClasses`;
    `Add-StyleBlock` does it for every stylesheet). `{{root@toolSummary}}` is
    the `root` of the module that also defines `toolSummary`. A key that
    resolves to no class or to several is a miss; in a stylesheet only the
    selectors naming it are left out (`CssRules.ps1`, reported `[part]`). In a
    stylesheet a `/* comment */` is left as written, so a comment can name
    `{{key}}`. Only today's panel counts: 2.1.334 ships a second design ("New
    Look") and 75 maps that reuse old keys under new hashes, which made 758 keys
    ambiguous and 20 patches `[miss]`. An overlay (the second argument of the
    bundle's merge helper, `lib/sites/css.mjs`) and a map `index.css` never
    styles (a new-look-only part) are left out, so the old key stays exact. The host
    serves `newLook.css` *instead of* `index.css` when the new look is on
    (`getHtmlForWebview`), and then no stylesheet patch of ours loads.
  - `Patch.ps1` - reusable inject helpers.
  - `js/` - shared runtime JS, one copy each: `ccCopyText.js`
    (`window.__ccCopyText`), `ccStore.js` (`__ccStore` / `__ccFiber`, the webview
    session-store finder), `ccRow.js` (`window.__ccRow`, the relative order
    injected footer buttons agree on), `ccModal.js` (`window.__ccModal`, the
    dialog chrome - overlay, head, foot, Esc, backdrop, focus trap) and `ccMenu.js`
    (`window.__ccMenu`, a popup menu in the app's command-menu style, keyboard as
    the WAI-ARIA menu pattern; a dialog passes it keys with `__ccMenu.takeKey`;
    `created-files` and `header-fit` use it, the queue's older row menu does not
    yet; a row can carry an icon), `ccDots.js` (`window.__ccDots`, the "⋯" glyph
    of every overflow button - `footer-fit`, `header-fit`) and
    `ccPlace.js` (`window.__ccPlace`, where a box we float goes in the panel's
    zoom - every menu, tooltip and toast of ours places through it) - each pulled
    into a patch's fragment list with `Get-LibJsPath`. Plus the **webview
    runtime** every patch that watches or ticks is built on (see "The webview
    runtime" under conventions): `ccDom.js` (`__ccDom`, writes only on a real
    change, and the `data-cc` / footer-contract markers), `ccWatch.js`
    (`__ccWatch`, the one shared DOM observer), `ccSession.js` (`__ccSession`,
    the session store's signals as pushes, across conversation switches) and
    `ccClock.js` (`__ccClock`, the one clock, only while visible and needed).
    And `ccHostLink.js` (`__ccHostLink(type)`): a patch's line to its host half -
    sends down the app's own channel and hears the host's answers of that type
    (`created-files`, `question-threads`).
    And `ccBidi.js` (`__ccBidi`): which way a text reads, decided once per
    message by counting words (message-bidi's rule; question-threads uses it
    for its titles and messages too).
    And `ccReply.js` (`__ccReply`): which rows are Claude's own replies, read off
    the store's `messages.value` - a local command's output and the Remote
    Control notice are drawn exactly like one - whether a model answered at all
    (`answered`: an API error or a usage limit replies without one), and
    whether a run was stopped, wherever the stop came from (the phone's Stop
    never passes `interrupt()`).
    `isSynthesizedByLoop` is only "model `<synthetic>`", which API errors carry
    too, so command output is the synthetic row that answers a command row; and
    a mark is a set of rows (uuid, or the row itself when it has none - a reply
    stopped mid-thought leaves one), never a position, because the store trims
    its list.
    And `ccTarget.js` (`__ccTarget`): who the message box talks to - the main
    conversation, or the agent whose view is open (agent-tree sets it,
    agent-input and the queue's lanes read it); `ccOutbox.js` (`__ccOutbox`):
    messages to agents through the host, what was sent, and why one did not go;
    and `ccAgentStore.js` (`__ccAgentStore`): one agent in the shape of a session
    store (busy, send, interrupt, a stop row on its stop), so the queue runs a
    lane for it.
    Host runtimes (prepended to `extension.js`, not the webview):
    `ccProjects.js` (where transcripts live), `ccTranscript.js`
    (`__ccTranscript`: a session's transcript found by id, and its records of
    one type read newest first without loading a tens-of-MB file),
    `ccMods.js` (the mods folder on the CLI's spawn, see `Mods.ps1`) and
    `ccHostModules.js` (`__ccHostModules`: a host part run from a file of its
    own, so `patches/live-update` can swap it while the editor runs) and
    `ccPanelFile.js` (`__ccPanelFile`: `webview/cc-panel.html` read for every
    panel the host builds; `ccPanelSlot.js` is the slot of the panel template
    that calls it).
  - `PanelScripts.ps1` - `Add-PanelScript`: every patch's panel `<script>`
    goes to `webview/cc-panel.html`, never into `extension.js`, and the panel
    template gets one slot that reads that file for each panel it builds. See
    "A patch's two halves" below for why.
  - `HostModule.ps1` - `Get-HostModuleStub`: a patch's host code goes to
    `<ext>/cc-host/<name>.js` (`Set-HeldText`, held with the bundles) and
    `extension.js` gets the loader and the call that runs it. Such a part reaches
    everything through `globalThis` at each use and gives a `dispose()` to each
    value that holds something open (a watch, a timer, a worker): the old copy
    is let go when a new one is swapped in. `created-files` is the worked example.
  - `Mods.ps1` - the Claude Code mods patches ship: `Install-Mod` copies one to
    `<ext>/patches-mods/<name>`, and `Add-ModsToSpawn` hands that folder to the
    chat CLI as its one `--plugin-dir` (a folder with no plugin marker of its
    own loads every child with a `.claude-plugin/plugin.json`). A patch with a
    mod adds a folder and never edits the spawn itself.
  - `css/` - the shared stylesheets: `ccScroll.css` (the scrollbar),
    `ccModal.css` (the dialog chrome that goes with `lib/js/ccModal.js`) and
    `ccMenu.css` (the menu of `lib/js/ccMenu.js`). A patch adds one with
    `Add-SharedStyle $Ctx 'ccMenu.css' '<guard>' '<label>'`: whichever runs
    first appends it, the rest find it in place and say nothing (it is not a
    skip, and a run from the original reports none).
  - `Shared.ps1` - where those live: `Get-LibJsPath`, `Get-LibCssPath`,
    `Add-SharedStyle`.
- **`patches/<name>/`** - one folder per feature or bug fix. Contains:
  - `patch.ps1` - defines a single `function Invoke-Patch { param($Ctx) ... }`.
  - `README.md` - what it does + the proven root cause.
  - optional resources: `*.css`, `queue/*.js`, `cleanup.js`.
- **`tools/`** - developer tooling, not shipped to users and never touched by
  `apply.ps1`.
  - `tools/lab/` - **the way to check a patch for real.** `node tools/lab/lab.mjs up`
    builds a throwaway editor running the patched bundle, with the panel open and a
    debugger attached; then `repatch` + `eval` are the edit-and-look loop. `up`
    opens the panel wide, so add `--width 300` (or `lab.mjs width 300`) whenever the
    behaviour depends on panel width - most edge-placed UI only breaks there. Read
    its README before doing any of that by hand.
  - `tools/cdp/` - drives the Claude panel of a *running* editor over a CDP port
    (see the CDP section below). The lab is built on it.
  - `tools/perf/` - **does a change slow the panel down?** `node tools/perf/perf.mjs`
    runs the real panel, published and patched, in a headless Chrome with a fake
    host and a long made-up conversation, traces opening it, idling, scrolling
    and a streamed working turn, and fails over `budgets.json`; `why.mjs` names
    the code behind a phase's work. It runs on every push to a pull request
    into master, and master will not merge one it fails
    (`.github/workflows/perf.yml`). Its README has what each number means.
    It also fails a pull request whose apply.ps1 run on the current extension has
    any `[fail]`, `[miss]` or `[part]`.
  - `tools/upstream-check/` - every day (`.github/workflows/upstream-check.yml`)
    patches the ten newest versions on OpenVSX and opens an `upstream-break`
    issue when anything misses. The perf check only tries the version
    `budgets.json` pins, so 2.1.334 broke 20 patches unseen for days. Users
    see the same list in the editor (`patches/patch-report`).
  - `tools/apply-run.mjs` - **the one way a tool runs apply.ps1**: `& apply.ps1`,
    the way `install.ps1` does, never `-File` (under `-File` the lib/ functions are
    global and a closure bug that broke seven patches for users passes). The lab,
    its self-test and the perf check all go through it.
  - `tools/temp-dir.cjs` - **the one way a test or tool makes a folder in
    %TEMP%**: `tempDir(prefix)` is removed when the process ends, however it
    ends (`removeTemp(dir)` for sooner). Hand-made ones were left behind: the
    perf check left a 25 MB copy of the extension on every run.
    `tools/check-temp-dirs.mjs` (on every pull request) fails on any other
    `mkdtemp`.

## The `$Ctx` contract

`Find-ClaudeExtension` returns a hashtable every patch receives:
`Editor` (display name, e.g. `VS Code` / `VS Code Insiders`), `Dir`, `Name`, `Version`,
`Js` (extension.js path), `WebJs` (webview/index.js path),
`Css` (webview/index.css path), `Sites` (every site query's answer, read with
`Get-Site`), plus what `Set-BundleContext` reads from the original bundles:
`Nonce` and `CssModules`. An app class is never a `$Ctx` value: the patch names
it as `{{key}}` / `{{key@within}}` in its own CSS or JS (`Add-StyleBlock`,
`Expand-ScriptClasses`), so a class that is not found is that patch's `[miss]`
or `[part]`, never an empty token (`remote-control-pill-icon` once wrote `. {`
and said `[ok]`). Need another value for several patches? Add a query to
`lib/sites/` and read it in `Set-BundleContext` - do not re-scan inside a patch.

## Adding a new patch

1. `mkdir patches/<kebab-name>`; add `patch.ps1` with `function Invoke-Patch { param($Ctx) ... }` and a short `README.md`.
2. Find each place you edit with a query in `patches/<kebab-name>/sites.mjs` (`lib/ast/README.md`), read it in `patch.ps1` with `Get-Site $Ctx '<kebab-name>/<site>'` and edit with `Set-SiteEdit` / `Set-SiteEdits`. Check the query on the last ten releases (`tools/upstream-check --last 10`), not just the current one, and with `--reshape lazy-init`. A value a module holds is read with `t.values(name)` / `t.nameOf(value)`, never from a declarator's `init`: since 2.1.339 such values are declared bare and assigned later.
3. Add `<kebab-name>` to the `$order` array in `apply.ps1`. Order matters only for the panel-script chain (`zoom` -> `input-rtl` -> `prompt-queue`), and `live-update` stays last (its panel script goes after every other); everything else is independent.
4. Put any injected JS in its own `.js` file (never a PS string - see conventions below) and pull it in with the loaders:
   - `Get-InjectedJs <jsPath> @{ '__TOKEN__' = $value; ... }` - read a `.js` resource and substitute its `__TOKEN__` placeholders (literal `.Replace`). This is how zoom / input-rtl / reload-restore inject their scripts.
   - `Expand-JsTokens <string> @{ ... }` - same substitution on an already-built string (e.g. `prompt-queue`, which joins its `queue/*.js` fragments first).
5. Reuse the `lib/Patch.ps1` and `lib/Shared.ps1` helpers instead of re-writing read/guard/inject/write:
   - `Add-StyleBlock $Ctx <cssPath> '<guard>' '<label>' [@{ '__TOKEN__' = … }]` -
     append a CSS resource once. An app class is written `.{{toolSummary}}` (or
     `.{{root@toolSummary}}` when several modules define the key) and filled in
     from the bundle's CSS-module maps (`lib/CssModules.ps1`); a selector whose
     class resolves to no class or to several is left out, a rule with none left
     goes, and the run says `[part]` - the rest of the sheet stands (2.1.336 lost
     every RTL rule to one gone dialog module). Never write a hash down and never
     match a class by substring (see "CSS the browser can index"). The optional
     token table expands `__TOKEN__` placeholders too.
   - `Expand-ScriptClasses $Ctx <script> '<label>'` - the same `{{key}}` filling
     for injected JS that names app classes (`message-cards`, `copy-message`,
     `input-rtl`, `prompt-queue`); returns the text, or `$null` after a
     `[miss]` naming each class not found - a script has no piece to leave out.
   - `Add-PanelScript $Ctx <script> '<guard>' '<label>' [-After @('<marker1>','<marker2>')] [-First]` - add a panel `<script nonce="__NONCE__">` to `webview/cc-panel.html`: after the script of the first marker found, first of all, or at the end. The host fills the nonce for each panel.
   - `Get-LibJsPath '<name>.js'` - the path to a shared runtime in `lib/js/`, to drop into a patch's ordered fragment list (see `copy-message` / `inline-code-copy` pulling in `ccCopyText.js`). Never copy a shared runtime into a patch folder.
   - `Add-SharedStyle $Ctx '<name>.css' '<guard>' '<label>'` - a stylesheet from `lib/css/` that several patches need; quiet when another patch already added it.
   - `Add-WebviewMessageHook $Ctx $js <hookPath>` - put a returning guard at the top of **every** chat surface's `onDidReceiveMessage` in `extension.js`, so a patch can answer messages of its own before the app's protocol switch logs them as unknown. The hook's `__WV__` / `__MSG__` / `__COMMS__` placeholders are filled for you; every listener is found in the syntax tree (`lib/sites/webview-hook.mjs`); returns the new text, or `$null` when none is (then `Write-Miss` and write nothing). Several patches hook the same listener - what is already there is carried through, so their order does not matter (`panel-settings`, `panel-restart-button`).

## Non-negotiable conventions

- **Build-agnostic.** Every VS Code build gets the *same* bundles, so a patch never
  branches on the build: no `.vscode` path anywhere outside `lib/Editors.ps1`, and no
  build name in user-visible strings ("the editor", not "VS Code Insiders"). Everything a
  patch needs about the install is already on `$Ctx`.
- **Guard marker.** Every patch writes a unique `/* NAME */` comment and returns early via `Write-Skip` if it is already present. This is what makes re-running safe.
- **Fail-safe.** When `Get-Site` answers `$null` (the query found none, or more than one) or `Set-SiteEdit(s)` does (the stretch is no longer there exactly once), `Write-Miss` and return - never write a partial or guessed edit. A missing site must leave the file untouched.
- **A site is found in the syntax tree, never by a regex over the bundle.** Each patch asks for its sites in `patches/<name>/sites.mjs` (shared ones in `lib/sites/`), by what the code means: a method name, a `this.` path, a `case` label, a protocol string, an object's keys. `lib/ast/README.md` has the vocabulary and the run. Why, measured over 2.1.326-2.1.337: six of those twelve releases broke patches, and every break was code added between the two ends a regex spelled out, the same code in another form (a named function turned into a memo-wrapped anonymous one), a distance bound outgrown, a reworded UI string, or a CSS module gone. Each fix added one optional piece to one regex and the next release broke it again; a tree query is indifferent to the first three. So: never match UI wording, never match by position among siblings, and when a place has two identifying ends, match those and take what lies between as a node.
- **A minified name is never written down: take it from the tree.** Names are reassigned **every release** - `renameSession(e,t,r)` -> `($,J,X)` -> `($,Q,J)` with no code change between the last two - because the mangler allocates them by global frequency; and in **2.1.245** its alphabet moved to `X J Y Q $ z W G`, so `$` became the commonest name (eleven `\w` anchors across eight patches broke in that one release). A query returns the name it found (`t.name(node)`) and the patch threads it into the injected JS as a `__TOKEN__`. `panel-restart-button` and `electron-run-as-node` once wrote `b(`, `c`, `e`, `r` into their anchors and broke hardest.
- **A changed query reaches every install on its next run.** `apply.ps1` restores the original bundles first (`lib/Pristine.ps1`), so a patch is always applied fresh; there is no partial result from an older run to keep.
- **No JS inside a PowerShell string - ever.** Every piece of JS that gets written into a bundle - a whole `<script>`, an injected runtime, a replacement expression, even a single swapped value like `20000` or `!0` - lives in its own real, formatted `.js` file, never as a string literal in a `.ps1`. Languages do not mix in one file. Pull it in with `Get-InjectedJs` (single resource) or `Expand-JsTokens` (a pre-joined string). The `.ps1` only *locates, fills placeholders, and writes* - it never *contains* authored JS. Parameterize the JS with `__TOKEN__` placeholders (e.g. `__NONCE__`, `__PE__`) that the loader substitutes with `.Replace` (literal, never regex). A name a query found goes in as a token value. Finding code is the job of `sites.mjs`, so a `.ps1` holds no JS at all.
- **The extracted `.js` obeys the same rules as any code.** Injected JS is not exempt: SRP, DRY, reusable helpers, under 150 lines (split into named fragments like `patches/prompt-queue/queue/*.js`), and **properly formatted** - real indentation and line breaks, never a minified one-liner. This includes shared runtimes in `lib/js/`.
- **No duplication.** Shared runtime JS goes in `lib/js/` and is injected via a `lib/Patch.ps1` helper. Shared PowerShell goes in `lib/`. If you copy a block twice, extract it.
- **File size.** Every file under 150 lines (hard), aim under 100. Split large injected JS into descriptively named fragments (see `patches/prompt-queue/queue/*.js`, concatenated in the explicit `$order` list in that patch's `patch.ps1` - do not rely on filename sorting).
- **UTF-8 no BOM.** Only touch files through the `lib/Io.ps1` helpers.
- **A panel script is served as written.** `webview/cc-panel.html` reaches the
  panel byte for byte, so a backtick, a `${` or a backslash in it is just
  JavaScript. Until 2026-11-29 the scripts sat inside the template literal in
  `extension.js`, which ate escapes and broke on a backtick; the
  `String.fromCharCode(10)` and character-class idioms you will find are from
  then and need no rewrite. The one hazard left is HTML's: no `</script>` in
  a script. `tools/check-injected.mjs` and the lab selftest parse the scripts
  in the form the panel gets them.
- **The webview runtime: every panel pays for every patch, on one thread.** The
  Claude panels of *all* editor windows are same-origin iframes, so Chromium runs
  them in **one renderer process on one main thread**. Measured 2026-09-24 with
  16 panels open: that thread sat at 98% busy and every window froze together,
  and 67% of it was the patches - a 150 ms and a 300 ms `setInterval` per panel,
  plus four whole-document `MutationObserver`s waking each other and the app's
  footer fitter (any mutation inside the footer makes it re-fit from stage 0,
  with `getComputedStyle` over every descendant). An idle lab panel went from
  6.7 mutation records and 307 `getComputedStyle` calls a second to **0 and 0**,
  the same as the pristine bundle. The rules that keep it there:
  - **State is a push, never a poll.** `__ccSession.on('busy', fn)` /
    `onStore(fn)` - it re-binds when the conversation changes. A deadline is a
    one-shot `setTimeout` for that deadline, not a check every N ms.
  - **One DOM observer.** Subscribe with `__ccWatch.on(fn, {chars, scope})`; it
    drops mutations inside `[data-cc]`, so a patch never wakes itself or the
    others. Mark every node a patch creates with `__ccDom.own(el)`.
  - **Write only on a real change.** `classList.add` of a class already there
    and `textContent =` of the same text are still mutations. Use `__ccDom`
    (`setText`, `setClass`, `toggle`, `setAttr`, `setStyle`).
  - **Honour the footer contract.** Inside the composer footer, a tooltip or
    anything else out of flow goes under `__ccDom.overlay(el)`, and text that
    changes in place inside a box whose width really is fixed (CSS, not just
    tabular digits) under `__ccDom.fixedWidth(el)` - the fitter ignores exactly
    those. Anything whose width can change must stay unmarked: the row has to be
    re-fitted when it does.
  - **A clock on screen gets `__ccClock.every(fn)`**, which ticks only while
    something is subscribed and the panel is visible; stop it when nothing
    needs it.
  - **Read every layout value, then write.** A write between two reads of
    `scrollHeight` / `getBoundingClientRect` makes the second read lay the
    panel out again. The first `message-cards` did it once per command row and
    held a panel for 1.2-2.0 s whenever a long conversation opened (188 forced
    style passes in one task); collect a pass's reads first, then write. And
    read where the layout is already done: a React ref and a `__ccWatch`
    callback run before it, so a measurement there lays the panel out early.
    Measure from a `ResizeObserver` callback, and to get one for a change that
    moves no box, observe the element again - `observe()` always reports once
    (`patches/header-fit`: 12 forced layouts on open down to 2).
  - **CSS the browser can index: exact classes, no `:has()` on a row.** Blink
    tries a rule only on the elements carrying the class, id or tag its last
    part names; `[class*="x_"]` names none, so it runs on every element of the
    panel on every style pass (48 of them were 40% of all selector matching),
    and any class change anywhere re-checks every element that has a class.
    Name the app's class exactly - `.{{toolSummary}}`, filled in by
    `lib/CssModules.ps1` - and give each tag of an `:is(p, li, ...)` its own
    selector. Tell a transcript row's kind from the row itself (its status
    class, its `aria-label`), never with a `:has()` on it: 7 of those made a
    full style pass ~4x. Same lesson as copy-message's `div:has(...)`.
  - **No sibling combinator over the conversation's turns.** `.turn + .turn`
    marked the list as affected by sibling rules, so every new turn re-checked
    the whole conversation against every sibling rule in the stylesheet (the
    app's own `div + div` among them): 5,000 elements restyled per prompt. Say
    it positionally - `:not(:nth-child(1 of .turn))` - which only touches what
    follows an insertion. Rows appended at the end of a turn are cheap either
    way. The flags outlive the rule: dropping it from a loaded page proves
    nothing, measure with `tools/perf/perf.mjs --skip`.
  `node tools/check-webview-runtime.mjs` (also in the selftest and on every
  pull request) fails on any `setInterval` or `new MutationObserver` in webview code
  outside `lib/js/ccWatch.js`, and on any class matched by substring in a
  stylesheet. `tools/perf/perf.mjs` (on every pull request too) measures the rest
  against `tools/perf/budgets.json`. Host code (`host/`) runs in the extension host and is
  exempt.
- **The extension host is one thread too, and starting a process stops it.** Every
  extension of the window shares it. `child_process.execFile` on Windows does its
  whole start inside the call: it searches the PATH for a bare name, then waits
  while the system looks at the new process. Measured 2026-11-20 starting git: 19-75 ms
  idle, up to 835 ms while or just after many files were opened - the host stood
  still for each, so a host patch that runs a process more than once in a while
  runs it off that thread. **Slices are not enough for work that grows with the user's data:
  put it on a thread of its own.** On 2026-12-09 created-files, sliced with
  `setImmediate` throughout, held the host for 40 minutes and more at a time on
  one chat's 3 GB ledger, and every Claude panel of the window said "Claude Code
  stopped responding in this tab" (upstream shows it after 90 s with no answer
  from the host). Steps that grew faster than the data and a single `Promise.all`
  over millions of promises do not slice. So all of created-files' host work runs
  on a worker thread (`patches/created-files/host/main/worker.js`, its README has
  the numbers), and only what needs the editor's APIs stays on the extension host's
  thread.
  Look for the stall in `renderer.log` ("Extension host ... is unresponsive") and
  in the `exthost-*.cpuprofile` VS Code saves to `%TEMP%` each time.
  **A thread does not get memory of its own.** Electron builds V8 with pointer
  compression in one shared cage, so every thread of the extension host draws on
  one pool: each reports a 4,192 MB heap limit, yet one thread alone stopped at
  3.2 GB, and with another holding 2.5 GB a second stopped at 0.7 GB (measured
  2026-12-09, `Code.exe` with `ELECTRON_RUN_AS_NODE`, Electron 43). A thread that
  fills the pool can take the whole extension host down: in the lab a worker
  with no limit ended it with code 134. So a host worker always gets
  `resourceLimits.maxOldGenerationSizeMb`, which ends only that thread
  (`ERR_WORKER_OUT_OF_MEMORY`) before the pool runs out.
- **Why it is one thread, and how to get one per window.** Two facts put every
  panel of every window in one renderer. VS Code gives all webviews of one
  extension and viewType the same origin (a UUID kept in application storage,
  `ExtensionKeyedWebviewOriginStore`), so every Claude panel is the same site. And
  Chromium places a same-site out-of-process iframe into an existing process of
  that site "in any browsing context group" ("Aggressive Reuse" in
  `docs/process_model_and_site_isolation.md`); the only brake is a process already
  over 512 MB when the new iframe is created, which never happens right after a
  reload. The switch that stops it is Chromium's `DisableProcessReuse` ("OOPIFs
  will not try to reuse compatible processes from unrelated tabs"): with
  `--enable-features=DisableProcessReuse` each window gets its own renderer, while
  panels in one window still share theirs. Measured in the lab (VS Code 1.139): a
  2 s block in a window-1 panel stalled a window-2 panel for 2,004 ms without it
  and 14 ms with it. `argv.json` cannot carry it (VS Code allowlists its keys,
  `main.ts`; the request, microsoft/vscode#134612, was closed as not planned), but
  VS Code merges a command-line `--enable-features` into its own, so it goes on
  the shortcut that starts the editor. Background updates never rewrite an
  existing shortcut (`ShouldUpdateShortcut` in `build/win32/code.iss`); a manual
  installer run does. It only applies to the first start: every later window
  joins the running process.
- **Panels that stay blank after `Reload Window` are a stuck webview renderer, and
  reloading again cannot fix it.** A reload keeps the window's browsing context
  group, so its new panels go back into the renderer the old ones ran in. Measured
  2026-10-18 (VS Code 1.139, four reloads in six minutes): every panel booted, ran
  its patches and launched its CLI, yet never painted - no `paint` performance
  entry, no `requestAnimationFrame` callback - in a renderer that had been up three
  days. A traced resize found the break in the browser process:
  `CrossProcessFrameConnector::OnSynchronizeVisualProperties` arrived and no
  `RenderWidgetHostImpl::SynchronizeVisualProperties` followed (a healthy window
  sends it at once), so the panel never got a surface to draw into and kept its old
  width while its iframe shrank. Why Chromium dropped that link was not reachable
  without a debugger, and none of our code is on that path. The way out is to end
  that renderer, then a real Reload Window: the panels came back in a new process
  and painted in 1.2 s. Find the renderer by spinning the CPU in one of its panels
  over CDP and seeing whose `cpuTime` moves in `SystemInfo.getProcessInfo`, and
  check nothing else lives in it first. Closing the window and reopening the folder
  works too. **Each reload while it paints nothing used to cost the open
  conversations**: the 2.1.301 restore breaker counts an open as unfinished until
  two frames arrive, and the third such reload put an empty chat in every tab.
  `patches/restore-breaker-frames` settles the open without frames when the panel
  is alive; a tab already skipped needs its conversation reopened from history.
- **A floating editor window that is missing after a restart, or shows up empty
  gray, is a VS Code bug, not ours.** A floating window that was maximized when
  the editor closed is restored hidden: `AuxiliaryWindow.tryClaimWindow` applies
  its state before the window exists, so `maximize()` / `show()` do nothing and
  never run again (since VS Code commit d1e225f89d). Opening an editor that lives
  in it then calls `moveTop()`, which shows it without it ever painting. Proven
  on 1.147 on 2026-11-30 (reproduced 3/3, one-variable A/B, and the one-line fix
  tested); upstream issue microsoft/vscode#330650, fix microsoft/vscode#351274.
  The next start or Reload Window brings it back, because the failed restore
  saves it as not maximized; until the fix ships, do not quit with one maximized.
- **The `zoom` patch puts the panel in a second coordinate system.** `patches/zoom`
  sets `document.body.style.zoom`, and the browser then counts in two units.
  Since Chromium's standardized zoom (measured 2026-11-24 at zoom 1.2):
  `getBoundingClientRect()`, `innerWidth` / `innerHeight`,
  `documentElement.clientWidth` and a pointer's `clientX` are **viewport**
  pixels, while `document.body.clientWidth` and any length written into a style
  inside the body are **the body's own** pixels, `zoom` of them to a viewport
  pixel. (An older Chromium had rects at `1/zoom` instead; the first
  `history-dialog-clip` was measured there.) So a rect written straight into
  `style.top` / `left` lands `zoom` times too far from the corner: the queue's
  row menu opened under the message box. Work a position out in rect units and
  turn it into the body's as you write it - `lib/js/ccPlace.js` (`near` for a
  fixed box beside an anchor, `css` for any other length) - never by reading
  the zoom style. A `position: fixed` box that overflows is just clipped, with
  no ellipsis and no scrollbar; the app has 7 more `100vw`, 4 `100vh` and 5 JS
  viewport reads exposed the same way.
- **Injected UI copies the app's design line - measured, never chosen.** Anything
  we add to the panel has to be indistinguishable from what the app draws itself.
  Find the app's own element that plays the same role and take its values off the
  **live DOM**, not off the source: `getComputedStyle` on the real siblings and
  `svg.getBBox()` on their glyphs settle size, colour and spacing in one call and
  catch rules a source read misses. Use the app's custom properties (`--app-*`),
  never a literal colour - a hex breaks on the next theme. When the app disagrees
  with itself, copy **the family that appears more than once** (the bundle ships
  five dialog modules; the outlier had a hardcoded scrim and no spacing tokens).
  Copy the *interaction* too: its confirm dialogs are a numbered option list
  driven by Escape / digits / arrows / Enter, not a Cancel+Confirm button row.
  And mind specificity when overriding an app rule - `.inputFooterV2 .footerButton`
  is (0,2,0) and beats a single class of ours whatever the order; double our own
  class instead of reaching for `!important` or hardcoding a hashed name.
  `patches/panel-settings/` is the worked example (the retired
  `remote-control-chip` was the first one, and `git log` still has it). Three
  things measured off the live DOM that a source read will not tell you, and that
  `patches/prompt-queue/queue/modal.css` now depends on. (1) The app has a real
  token set - `--app-spacing-small/medium/large/xlarge` = 4/8/12/16,
  `--corner-radius-small/medium/large` = 4/6/8, `--app-list-item-padding: 4px 8px`
  with `--app-list-gap: 2px` and `--app-list-hover/active-background`,
  `--app-modal-background: #000000bf` for a scrim - so a hand-picked 6px radius
  or an `rgba(128,128,128,.16)` hover is a value nobody chose. Its
  `--app-warning-foreground` is the menu foreground, a grey; the amber is
  `--app-warning-accent` (`patches/session-status` drew "starting" grey for a
  release by taking the first for the second). (2) Its dialogs
  and its menu popup carry **a 1px border and no shadow**; a drop shadow is the
  loudest thing you can add to this panel. (3) `--app-input-background` and
  `--app-primary-background` are **the same colour** (#191a1b). The app's own
  fields are unbordered because they sit on `--app-menu-background`; put one on
  a dialog surface with no border and it is invisible - it reads as a heading,
  which is exactly what the saved-queues name field did until it was measured.
  The app's own command menu is the reference for any list you inject: 13px
  rows, `4px 8px` padding, 2px gaps, 4px radius, an 11.7px section header.
  Copy its *metrics*, not its 50% opacity on secondary text - that lands near
  3.4:1, and `--app-secondary-foreground` gets you 5.4:1 for free.
- **Before drawing a control, check the app does not already ship it.** It has a
  real **toggle switch** of its own (a 32x18 track at radius 9 going from
  `--app-input-border` to `--app-accent-color`, a 14x14 thumb in
  `--app-primary-foreground` moving `left: 2px -> 16px`, both `.15s`, and *no*
  hover/focus/active state - the row carries those). It is what upstream puts on
  "Focus view" and "Thinking". Reproduce those values against the tokens rather
  than borrowing the hashed class, and note where preferences actually live: the
  app has **no settings dialog**, it registers each one as a command-menu action
  in a `"Settings"` section with the switch as `trailingComponent`. The one
  dialog that does hold preferences is Memory/Instructions, and its group is the
  shape to copy - a hairline `--app-widget-border` box at radius 4, rows at
  `8px 12px` divided by 1px with none after the last, the description stacked
  under the label. `patches/panel-settings/` is the worked example.
- **What the app already draws, draw with its own component, even outside its
  tree.** `patches/question-threads` once rendered Claude's messages with a
  markdown renderer of its own, and it was not CommonMark (list numbers
  dropped, `start` never set). It now draws them with the chat's markdown
  component in a React root of its own: the component, React's `Component`,
  react-dom's client and the JSX factory found by `sites.mjs` and put on a
  getter, the panel's context passed in. Two things to know: a root draws a
  moment later (React 18, and the bundle has no `flushSync`), so measure from a
  ref callback; and `unmount()` a root before its node is dropped, or it keeps
  the app's signal subscriptions. Its README has the rest.
- **`footerButtonInactive` does not exist** (checked on 2.1.278 and still true on
  2.1.280: the footer module defines `footerButton`, `footerButtonPrimary`,
  `footerButtonStatic` only). The retired `remote-control-chip` read it anyway,
  so its off state rendered `class="footerButton_… undefined cc-rc-chip"` - the
  exact CSS-module-miss failure this file warns about two bullets down, shipped
  for months because nobody read the class back off the live module map. Do that
  before using any of them.
- **An icon-only button in the footer row needs `flex-shrink: 0`.**
  `.footerButton` carries `flex-shrink: 1; min-width: 0`, which is right for the
  buttons it was written for - they hold a text label and are meant to ellipsize
  as the row fills. A glyph has nothing to give: measured at a 300px panel, an
  injected 26px button was squeezed to 18px with its 26px svg painting past its
  own box. The app's own icon buttons never shrink because they set no
  min-width, so their glyph is their floor; an injected one has to say so.
- **The footer row has a second, JS-driven size axis: `data-fit-stage`.** The
  footer writes `0` / `1` / `2` on its own container from a `ResizeObserver` as
  the row stops fitting, and rules hang off it - that is how the Remote Control
  pill drops its label and becomes a glyph, and how the model pill is dropped
  entirely at stage 2. It is not a media query and will not show up in a search
  for one. `patches/remote-control-pill-icon/` just lifts that pill's stage-1
  declarations out of the condition.
- **...and `patches/footer-fit/` extends that ladder, so a footer button you
  inject must declare a fold order.** Upstream's ladder stops at stage 2, where
  *its* buttons fit; ours are another 118px, and with no stage of their own they
  squeezed the mode selector to 0px and pushed the send button out of the frame.
  The rungs past 2 are ours (the app still sees a stage capped at 2): the row's
  own narrow form, then our buttons folded one per rung into a "⋯" menu, then a
  wrapped row. Put `data-cc-fold="<n>"` on any button you add to that row, with a
  number from the table in that README - without it the button never folds and
  the row runs out again. Two traps it measured: the app counts an ellipsized
  label as not fitting (a long file name folded everything until rungs past
  compact were made to need a real cut), and its fitter counts a `display:none`
  child as a member of the row (2px of gap each) unless it is also
  `position:absolute`.
- **The panel header has no fitter of its own; `patches/header-fit/` is it.** Its
  icon buttons never shrink and only the title has `min-width: 0`, so a narrow
  panel ate the title and then pushed "+" out of the frame. The patch folds the
  secondary buttons into a "⋯" before "+" (power, "+" and the title never fold).
  A header button you add needs a line in `runtime/units.js` (`LIST`, in fold
  order), or it never folds and the row runs out again.
- **The `rtl` patch flips the whole panel to `direction: rtl`.** Any UI you inject
  inherits that. Watch out for `position: absolute` + `inset-inline-end` on a
  full-width container: the element lands at the *far side of the viewport*, not
  beside its content. Prefer normal flow, and check the result under RTL - a
  browser harness over the patched `webview/index.css` shows it in seconds.
- **Text direction is decided per *message*, never per line, and never with a
  bidi control character.** Two facts behind that. (1) The webview ships a
  Trojan-Source mitigation: it replaces every U+061C / U+200E / U+200F /
  U+202A-202E / U+2066-2069 in message content with the literal text `\uXXXX`, so
  an RLM inserted to force a direction is *printed*, not applied.
  `patches/bidi-mark-strip/` stops the printing - it drops the three implicit marks
  (ALM / LRM / RLM) before that pass and leaves the reordering characters escaped -
  but a mark still never *applies*, so it is no more usable than before. (2) A per-block
  heuristic - the app's own `unicode-bidi:plaintext`, or any letter/word vote of
  our own - flips a Hebrew line the moment one English word outweighs it. The
  standards say to declare the direction once where it is known (HTML calls the
  first-strong heuristic "very crude" and reserves it for text "truly unknown";
  W3C `qa-html-dir` says declare at the root and override a block only on "rare
  occasions"). `patches/message-bidi/` is that declaration - read its README
  before touching direction anywhere.
- **Build the test harness from the markup the app *emits*, not from what the
  source looks like it emits.** A CSS-module lookup that has no matching key
  (`lu.messageHovered` where `lu` never defines it) renders as the literal
  string `undefined` in `class`, so a selector written from reading the JSX
  silently matches nothing. Grep the module map for the key before keying off
  it, and mirror the exact `class` attribute in the harness.
- **UI injected into the message list must add no height.** The chat pins
  itself to the bottom with `stuck = scrollHeight - scrollTop - clientHeight <
  50`, then sets `scrollTop = scrollHeight` in a layout effect. Anything a
  `MutationObserver` adds lands a frame later, i.e. *after* that scroll: the
  view ends up that many pixels off the bottom, the app never notices, and the
  next update re-pins and swallows the gap in one jump. Cancel the contribution
  (a negative margin equal to the box, or take it out of flow) and verify by
  measuring `scrollHeight - scrollTop - clientHeight` both after the app's frame
  and after your own pass - it must stay ~0 in both.
- **...and it must not be a scroll anchor: `overflow-anchor: none`.** Same site,
  the other axis, and it bites even when the height is already cancelled. The
  app keys every content block by `hash + lastModifiedTime` (`class jp`,
  `get key()`), so a streaming reply is **unmounted and re-mounted on every
  chunk**; a fresh mount is attached with `appendChild`, i.e. *after* any node
  of ours already sitting at the end of that child list. For one frame our node
  is above the whole reply body, and our own pass puts it back the frame after.
  Chromium picks it as the scroll anchor and, holding it visually still, moves
  `scrollTop` up by the height of the body it leapt over. While the transcript
  is pinned this is invisible (the app re-pins straight after); past the 50px
  the user is left where the adjustment put them - a jump to the end of the
  previous message on the first scroll away from the bottom. The declaration
  covers descendants, so put it on the node we own, not on its glyph. It shows
  up nowhere else: anchoring adjustments fire **no scroll event** and leave no
  JS stack, so read `scrollTop` inside an instrumented setter on the container
  and compare with `scrollHeight - clientHeight` (healthy is one chunk of
  growth, ~20px; broken is the whole message height).
- **Every Claude panel in a window shares one webview origin, so localStorage is
  shared - across panels and across sessions.** Measured with two panels open
  side by side: both reported `vscode-webview://0c8i409p...` and both read the
  same key, while each still held its own per-session queue. So a key that
  carries a session id is private to that conversation and a key that does not
  is visible to all of them, with no host round-trip - that is what makes
  `patches/prompt-queue/saved/` (a queue saved here, loaded in the next chat)
  possible. It survives a real window reload too, which is how the queue's own
  per-session persistence has always worked.
- **A link that opens inside the editor is the editor's choice, not ours.** Every
  link in the panel (an answer's markdown, the Remote Control message) is a plain
  `<a>` that the webview shell hands to the editor's opener. VS Code then opens
  http(s) links to `localhost`, `*.localhost`, `127.0.0.1`, `[::1]`, `0.0.0.0` or
  `[::]` in its own browser tab whenever `workbench.browser.openLocalhostLinks`
  is on, and sends every other link to the OS browser. The default is off, but
  it is an A/B experiment setting and some installs get it on without any
  settings entry (cached in `memento/experiment.service.memento` in
  `globalStorage/state.vscdb`). Measured 2026-11-05 in the lab with trusted
  clicks and a hook on the main process's `shell.openExternal`: on, a
  `127.0.0.1` link became an editor tab; off, it went to the browser. The fix is
  `"workbench.browser.openLocalhostLinks": false` in the user's settings (per
  profile), not a patch.
- **Never wrap `window.acquireVsCodeApi`.** Reassigning it (to intercept the VS Code messaging api) silently breaks the whole webview - the panel renders blank. Read what you need from the session object or the webview URL (`?session=<uuid>` carries the conversation id) instead.
- **A patch's two halves do not load at the same moment, and the host half is
  the one that goes stale.** `webview/index.js` is read when a panel opens, so
  the panel runs what the last `apply.ps1` wrote. `extension.js` is loaded
  **once, when that window's extension host starts**, and only a real
  `Developer: Reload Window` replaces it - so a window left open across an
  `apply.ps1` run can show a control whose behaviour lives in code that window
  has never loaded. Measured on 2026-09-23: a window on the `2026-09-22T08:43Z`
  host raised a Claude-finished toast on every run while its own "Stay quiet
  while this window is focused" switch was on, because the gate is applied in
  the host and arrived hours after that host did - and the switch is a shared
  `localStorage` key, so it read as on in every window. Ask which windows are
  behind the bundle on disk (`node tools/which-build.mjs` compares each
  extension host's start with the bundle's write time), and for anything a user
  can *toggle*, have the host
  **answer** its messages so the panel can feature-detect it and say so
  (`patches/panel-settings`: `done` -> `{op:"decided",shown,focused}`, `ping` ->
  `{op:"pong"}`, a warning box in the dialog when nothing comes back). A version
  compare would not have helped: what matters is whether that code is behind
  this panel. Since `patches/live-update`, a window whose host started with it
  takes a run up by itself (below); one started before it still needs one reload.
  **Never put panel code where only the host reads it.** Measured 2026-11-29:
  a panel crashed with `window.__ccPlace.body is not a function`. Its inline
  scripts came from the template in the host's copy of `extension.js` (old),
  `webview/index.js` came from disk (new), the old copy of the shared
  `ccPlace` loaded first and won (`window.__ccPlace || ...`), and the new
  `index.js` called a function only the new copy has. So the panel scripts
  live in `webview/cc-panel.html`, read for each panel like `index.js`
  (`lib/PanelScripts.ps1`): both halves of the panel always come from the
  same run.
- **A change reaches open windows by itself, and a panel can be rebuilt without
  restarting its Claude: `patches/live-update`.** New panel code rebuilds every
  panel, which takes back the Claude it had (upstream's own started-chat
  handover, 2.1.331+, with the frames the new page missed replayed). The new
  page's `init` sweep stays upstream's and spares only that channel and its
  waiting requests: skipping the sweep left the old page's other channels,
  requests and voice input open. A host module is swapped in place. Any other
  host code waits until every channel is at rest, with no sign-in and no
  Remote Control still connecting, no process is starting and no debug session
  runs, then the extension host restarts, drafts kept. Not upstream's
  `mayRestartNow`: it also waits for a *connected* Remote Control, which
  `remoteControlAtStartup` keeps on in every chat, so the restart never came;
  live-update turns it back on after the restart instead, on the same phone
  session. And `atRest` only comes back after a turn with
  `patches/at-rest-metadata` (the CLI's post-turn `task_summary` read as work).
  So host code that changes often
  belongs in a host module (`lib/HostModule.ps1`). Measured in the lab on
  2026-11-28, mid-command and with a permission prompt waiting: its README.
- **One panel can be reloaded on its own, and that restarts its CLI too.**
  Re-assigning `webview.html` (rebuilt by the host's own `getHtmlForWebview`,
  which mints a fresh nonce every call, so the string always differs) re-runs
  `webview/index.js` from scratch in that view alone. The booting client then
  sends `init` with **no `channelId`**, which is upstream's own "the client
  reloaded" signal: the `init` case closes every channel that comms object
  still holds, because the webview comms class sets
  `clientInitImpliesFreshClient = true`. So the `claude` process behind that
  panel is torn down and relaunched resuming the same session id - reconnecting
  is upstream behaviour to trigger, never something to reimplement. That is
  `patches/panel-restart-button`; measured in a live editor, the clicked panel
  got a new document and a new channel while its neighbours kept theirs, and
  exactly one `claude.exe` was left running.
- **The folder a session is launched in becomes its anchor, and the panel
  relaunches worktree sessions inside the worktree.** `EnterWorktree` moves the
  transcript into the worktree's projects folder and `ExitWorktree` moves it back
  - unless the CLI was *started* in that worktree, which is what the panel does
  when it restores a session whose cwd is one (`fromServer`: `cwd =
  worktree.path`). Then `ExitWorktree` logs `not moving the permission anchor`,
  still answers "Session is now back in ...", leaves the transcript behind, and
  deleting the worktree drops the session from history (it only scans folders of
  worktrees git still lists). Measured 2026-10-08 after two sessions vanished;
  `patches/worktree-resume-origin` launches such sessions from where they came
  from, and its `recover-sessions.ps1` brings stranded ones back.
  `patches/worktree-gone-history` keeps a session findable when its worktree is
  deleted with the session still inside; every session lookup goes through
  `git worktree list`, and only the security check that trusts a worktree path
  must keep git's answer as is. When that call fails (it gets 5 s, and an editor
  starting many panels at once can exceed that) the lister used to answer "no
  worktrees" and the tab opened an empty chat; `patches/worktree-list-fallback`
  reads the same list from `.git/worktrees/*/gitdir` instead. Never raise the
  timeout for it - that only moves where the same failure happens.
- **A session started from the phone is an SDK session, and the editor's
  history hides SDK sessions.** `claude remote-control` runs each phone session
  as `--print --sdk-url ...`, and the CLI stamps every non-interactive run
  `"entrypoint":"sdk-cli"`. The history list drops `sdk-cli` / `sdk-ts` /
  `sdk-py` rows unless asked to include them, and the editor's comms class asks
  only when `claudeCode.claudeProcessWrapper` is set. Nothing in a transcript
  tells a phone session from any other SDK run, so `patches/phone-sessions-history`
  lists them all (9 non-phone ones on the machine it was measured on). Never
  relabel the entrypoint instead: the CLI gates behaviour on it.
- **An OS notification has to leave the editor, and only the host can send it.**
  Upstream already has a `show_notification` request the webview calls in a
  dozen places - message, severity, buttons, even an `onlyIfNotVisible` gate -
  but it ends at `vscode.window.showInformationMessage`, drawn *inside* the
  window you are not looking at. There is nothing to turn on instead: the CLI's
  `preferredNotifChannel` only offers terminal escape-sequence channels
  (`iterm2`, `kitty`, `ghostty`, `terminal_bell`), all inert here, and the only
  completion signals in the bundle are the tab icon swapping to
  `claude-logo-done.svg` and the sidebar badge. For a real Action Center toast
  the host has to shell out to PowerShell (WinRT is unreachable from Node here
  without a native module). Three things that keep that clean, all in
  `patches/panel-settings/host/`: the PowerShell stays a real `.ps1` and is
  base64'd into the injected JS at patch time and run with `-EncodedCommand`, so
  no language is embedded in another and there is no command line to quote
  wrong; every dynamic value travels in the **environment** and is XML-escaped
  in the script, so no conversation title can break the toast or inject into it;
  and the toast wears the running editor's own name and icon **without the patch
  branching on the editor**, because both publish a `win32AppUserModelId` in the
  `product.json` beside `vscode.env.appRoot`. Toasts can be read back for a test
  with `ToastNotificationManager.History.GetHistory(<appId>)`.
- **To raise a specific editor window from outside, go through the editor's
  COMMAND LINE, not its uri.** `Code.exe "<folder>"` focuses the window already
  holding that folder, asks nothing, and shows no console because the editor is
  a windowed app. Everything else costs something, all measured:
  - `SetForegroundWindow` from a background process returns **false** - Windows
    refuses a caller that did not receive the last input.
  - The editor's uri (`scheme://file/<folder>/`) *does* focus the right window,
    but every `file:` uri from an external app first raises **"An external
    application wants to open ..."** - `shouldBlockOpenable`, whose only switch
    is the user's `security.promptForLocalFileProtocolHandling`. That prompt
    lives in `handleProtocolUrl`; **the CLI never goes near it**.
  - Its uri is also fussy in two ways worth knowing if you ever use it:
    `getWindowOpenableFromProtocolUrl` passes `gotoLineMode`, so a path is a
    *file* unless it ends in `/` (`if (e.charCodeAt(e.length-1) !== 47)`) -
    without the slash you open a tab, and a folder without one lands in an
    **empty new window**. And an extension authority
    (`vscode://Anthropic.claude-code/...`) cannot do this at all: it is handled
    *inside* whichever window the uri is routed to.
  - A toast click cannot run code of ours for free either - the BurntToast
    author's own write-up says PowerShell cannot subscribe to a toast's WinRT
    events before **7.1**, and every published recipe registers a custom scheme
    pointing at a `.cmd` or a `powershell`, both of which **flash a console**.
  So the click runs a **shortcut** (target: the editor binary, argument: the
  window's folder), which needs no registry, no settings and no parsing at
  click time. `patches/panel-settings/host/toast.ps1` writes it under
  `%LOCALAPPDATA%\claude-code-patches\focus\`, one per folder, outside the
  extension so an update does not take it with it. Measured with five windows
  open and the setting removed: clicking the toast moved the foreground to the
  right window, window count unchanged, nothing opened inside it, no prompt and
  no console.
- **"Is this editor window focused?" is a host question, never a panel one.**
  There is exactly one extension host per window, so `vscode.window.state.focused`
  in it *is* the answer, with nothing to match up. The panel cannot stand in for
  it: it is an out-of-process iframe, so `document.hasFocus()` is about the panel
  and reads false whenever the caret is in the editor beside it. A setting that
  depends on focus therefore lives in the panel but is *applied* in the host -
  send it along with the message (`patches/panel-settings` sends
  `skipWhenFocused`). Fail open when focus cannot be read: a notification nobody
  needed beats a silence somebody was relying on. **A lab window reports itself
  focused**, which is the opposite of what its own desktop object suggests: it
  is the only window on that desktop, so Windows hands it the focus there and
  `state.focused` is `true` even though nothing is on your screen. Measured by
  the one experiment that separates the two branches - same run twice, one bit
  changed: with the setting on, no toast; with it off, `Claude finished |
  Pineapple`. So the lab tests the *quiet* branch, and the notifying branch has
  to be tested by loading the host module in Node with `require` shadowed
  (`patches/panel-settings/tests/notify.test.js`).
- **`session.busy` is the run-state signal, and it is subscribable.** `busy` is
  set true once on the SDK's `system`/`init` frame and false only in the store's
  own `endTurn()` on the `result` frame, so it does **not** flap between tool
  calls and one rising-then-falling pair is one run. Signals carry
  `.subscribe()`, so the edge is a push - do not add a poll loop for it; take it
  from `__ccSession.on('busy', ...)` (the queue does). Two traps: `.subscribe()` fires immediately with the
  **current** value, so the first callback must only prime the edge detector or
  opening a panel mid-run reads as a finish (`__ccSession` passes `initial` for
  exactly this); and **Stop is indistinguishable
  from a finish** on this signal, so decorate the store's `interrupt()` - which
  runs synchronously with the click, before the signal flips - the way
  `prompt-queue` and `panel-settings` both do. The store object
  is replaced when the conversation changes; `__ccSession` follows the app's
  `sessions.activeSession` signal and moves every subscription across, so
  subscribe through it rather than to one store once at load. And "is more work lined up behind
  this run?" has an answer already published: the queue exports `window.__qAuto`
  with `count()` (parked items already excluded), `paused()` and `busy()` - read
  that rather than reaching into the queue's own state, the way `panel-settings`
  does. Treat a **paused** queue as nothing pending: it
  will not send anything, so the run that just ended was the last one.
- **A turn refused by a usage limit ends exactly like a finished one.** `busy`
  falls, and the only row it leaves is `<synthetic>` text ("You've hit your
  weekly limit · resets ..."). What says *this run* was refused is its own
  `result` frame (`is_error` with `api_error_status: 429`); which limit and
  until when is the `rate_limit_event` frame (`status: "rejected"`, not covered
  by `overageStatus` allowed). Measured with a real 429 from a local proxy: the
  frame comes only when the state **changes** - a second refusal at the same
  reset brings none - so act on the result, not on the state. The store keeps
  neither readable; read both on their way in through the store's
  `processIncomingMessage`, the way `patches/prompt-queue/queue/usage-limit.js`
  does. Anything that sends on a turn's end (the queue) has to ask
  this first, or it drains itself into the limit. And never read an `allowed`
  frame as "a run went through": a side call (a cheap model, a title) can come
  back allowed while the main call is refused - ask the run
  (`__ccReply.since(...).answered`). `tools/lab/limit-proxy.mjs` reproduces all
  of this with a real 429. The queue then puts a `continue` first in line
  (`limit-resume.js`): sent by itself a minute past the reset for the
  five-hour limit (the settings dialog's "Continue after the session limit",
  on by default), waiting for Play for any other limit.
- **A feature that is silent by design has to say why it was silent.** When
  nothing happens there is no way to tell from the outside whether it decided to
  stay quiet or never saw the event at all - one run in testing raised no toast
  and could not be explained afterwards, because nothing had been written down.
  The queue patch owns the only in-panel log (`Ctrl+Alt+L` opens the viewer,
  `window.__ccLogs()` reads the ring programmatically), and it now hands the
  writer out as `window.__ccLog(tag, ...)`, so any patch can leave a trace under
  its own tag. Log the *decision*, not just the event, and where the decision
  is taken somewhere else - `panel-settings` sends the message but the **host**
  applies the focus gate - say so in the line, or a reader chasing a silence
  reads `sent` and concludes the message was lost.
- **A Claude Code mod cannot draw in this panel; anything you want to *see*
  here is a patch.** Checked 2026-10-07 on CLI 2.1.292 and the newest extension
  (2.1.292): the CLI answers `ui_render` / `ui_attach` for a `vscode` surface and
  sends `ui_status` / `ui_toast`, but neither bundle of the extension ever sends
  the first two or handles the last two (0 occurrences), so a mod's message
  rewrites, its band above the prompt and its status line never appear. Its
  hooks and slash commands do run (`patches/phone-queue` relies on that).
  `patches/input-usage` is the worked example of doing it as a patch instead.
- **Typing to an agent from the panel: the CLI has the request and refuses it.**
  `send_task_message` is in every allow list of 2.1.331 and answers
  `Unsupported control request subtype`; every user frame the panel sends goes
  to the main agent. So `patches/agent-input` tries it first and falls back to
  its mod: a host `mcp_call` with `check_permissions` reaches a mod's tool
  (a plain one only gets the plugin server's "no hook answered"), and
  `$.session.send` hands the text over - at the agent's next tool round, or
  waking a finished one. Read its README before changing either end.
- **The name other sessions see is not the tab title.** `ListAgents` and
  `SendMessage` read the CLI's registry (`~/.claude/sessions/<pid>.json`,
  `name` + `nameSource`); the tab shows the transcript's newest `custom-title`.
  The registry only learns a title from a `rename_session` sent to a CLI
  already running that session, and a CLI the panel starts never restores it
  from the transcript (the SDK resume path skips that step). Measured
  2026-10-21; `patches/session-name-sync` sends the title at each channel's
  start.

## Testing a change (without touching your real install)

1. Download the exact pristine version from OpenVSX, e.g.
   `https://open-vsx.org/api/Anthropic/claude-code/win32-x64/<version>/file/Anthropic.claude-code-<version>@win32-x64.vsix`
   (it is a zip; the files are under `extension/`).
2. Place them in `<tmp>/.vscode/extensions/anthropic.claude-code-<version>-win32-x64/`
   (and/or `<tmp>/.vscode-insiders/extensions/...` - discovery patches every build it finds).
3. Run with a redirected home so nothing real is touched:
   `$env:USERPROFILE='<tmp>'; ./apply.ps1`
   (or point it at one dir: `./apply.ps1 -ExtensionsDir '<tmp>/.vscode/extensions'`)
4. Verify: `node --check` on the patched `extension.js` and `webview/index.js`,
   confirm the guard markers landed, then re-run `apply.ps1` and confirm every
   patch reports `[skip]` (idempotency).
5. **For any panel-script change, parse what the panel gets**:
   `node tools/check-injected.mjs --all` parses the fragment lists as
   assembled, and the lab selftest parses every script in the patched
   `webview/cc-panel.html`.
6. **Run it for real** - a parse-clean bundle can still fail to render. Do not
   assemble a throwaway editor by hand; `node tools/lab/lab.mjs up` does the
   whole thing (pristine VSIX -> `apply.ps1` -> editor -> panel open -> a CDP
   port), and `repatch` + `eval` are then the edit-and-look loop. It exists
   because every step of that has a trap that fails **silently** - workspace
   trust, `extensions.json`, where `argv.json` is read from, occluded windows.
   `tools/lab/README.md` lists them; do not re-derive them.
   Two facts about the real install still worth knowing:
   **VS Code does not re-verify a patched extension** - its own log says
   `Extension signature verification result for anthropic.claude-code: Success`
   with the patched bundle in place, because verification covers the installed
   VSIX, not the files afterwards. What *does* bite is **auto-update**: both
   editors replace the folder on an extension update and the patches go with it
   (hence: re-run).
7. **For anything that touches the panel, measure it**: `node tools/perf/perf.mjs`
   (published against patched, same conversation, medians over rounds). It is
   what the push will run; `why.mjs --phase <name>` names the code when a
   phase goes over. A change meant to cost more raises its budget in the same
   PR, with the reason.

## Attaching a real debugger to the webview (CDP)

`Developer: Open Webview Developer Tools` is enough for a quick look. For scripted
inspection (evaluate in the page, read the DOM, drive it from a CDP client), open a
Chrome DevTools Protocol port:

**Reach for CDP, not for desktop automation.** Anything you need from a running
editor - what the panel rendered, which window owns which webview, the console, a
command, a reload - goes through `tools/cdp/` or a direct CDP call. Do **not** drive
the editor with screenshot / click / type MCPs (`adi-tools` and friends): they see
pixels instead of the DOM, act on whatever window happens to be in front, need the
window focused and visible, and leave no evidence anyone can re-check. CDP answers
with the actual DOM, addresses a window by name, works on an occluded window, and
every step is a script that can be re-run. Screenshots are for showing a human what
something looks like - never as the way to find out what the panel is doing.

- **VS Code: put it in `argv.json`** (`Preferences: Configure Runtime Arguments`,
  i.e. `~/.vscode/argv.json`). `main.js` allowlists `remote-debugging-port` next to
  `disable-hardware-acceleration`, and calls `appendSwitch` **only for a string
  value**: `"remote-debugging-port": "9333"` opens the port, unquoted `9333` is
  silently ignored. This is the only way to get the port on the *normal* profile,
  with no `--user-data-dir` and no flags to remember.
- **It is read once, when the main process starts.** The editor is single-instance,
  so closing one window and reopening it just rejoins the process that is already
  running and nothing changes. The port appears only after every window is closed
  and the editor starts cold.
- `http://127.0.0.1:<n>/json/list` then lists one `page` per window (titled by
  `window.title`) plus one `iframe` per webview, tagged
  `extensionId=Anthropic.claude-code`. That iframe is the webview *shell*
  (`vscode-webview://.../index.html`, one `<script>`, empty body) - the panel's own
  DOM is one frame deeper.
- **Port open but zero targets = a pending editor update**, not a CDP problem. While
  the `vscode-updating` mutex is held (`new_Code.exe` + `updating_version` in the
  install dir), a new instance waits 30s and dies with `Code is currently being
  updated`. Chromium has already bound the port by then, so `/json/version` answers
  while no renderer exists and `Target.getTargets` returns `[]`.
- **Do not hand-roll a client - use `tools/cdp/`** (`cdp.mjs list` / `cdp.mjs eval
  <window> <script.js>`, no dependencies). It runs a script *inside the panel* of a
  named window, so `document` is the panel's document and `new MouseEvent(...)` is
  built in the right realm. Its README carries the rules for driving a live editor
  safely (`Alt+Enter` parks the queue so nothing is sent, put the DOM back, do not
  clobber the clipboard). For a *test* editor rather than your own, `tools/lab/`
  starts one already patched and already attached.
- **Keyboard-driven steps need a page that is visible and not holding focus
  somewhere useless.** Both failures look identical - the palette simply does not
  open - and neither raises anything. Windows occlusion marks a covered window
  `visibilityState: "hidden"` and Chromium then delivers it no input at all
  (`--disable-features=CalculateNativeWinOcclusion` at launch); and a fresh
  profile opens a modal *"Sign in to use GitHub Copilot"* whose button holds
  focus, from where `Ctrl+Shift+P` arrives, trusted, and does nothing (the lab
  turns that dialog off with `workbench.welcomePage.experimentalOnboarding`, and
  `palette.mjs` blurs to the body as a backstop). A key event that the page's own
  listener sees is *not* proof the keybinding fired.
- **A webview iframe is out-of-process, which breaks the two obvious ways to find
  it.** `Page.getFrameTree` on a *window* target does not list its webviews at all.
  Screen geometry (an OOPIF reports its top-level window's `screenX`/`screenY`)
  does group them, but silently mislabels every window stacked in the same place.
  What is exact: the window's own DOM still holds the `<iframe>` **element**, and
  its `src` carries the same `?id=<uuid>` as the webview target's url.
- **After patching a bundle under a running editor, only a real `Developer: Reload
  Window` picks it up.** A renderer-level reload (`Page.reload`, the
  `vscode:reloadWindow` channel, Ctrl+R - all three are `webContents.reload()`)
  brings the panel back **blank**, with a `SyntaxError` blamed on `index.js` at a
  line/column that does not match the file on disk; it survives further renderer
  reloads until the real command runs. The command reaches
  `INativeHostService.reload()` -> `CodeWindow.reload()`, which rebuilds the window
  configuration. The workbench renderer exposes no command API, so the only way in
  is keystrokes: `node tools/cdp/cdp.mjs reload <window>` types the palette over
  CDP's Input domain and waits for the panel to come back.
- The port has no authentication and any local process can attach, so take the line
  back out when you are done.
