# Finding sites in the syntax tree

Every patch edits a place in the minified bundles. Until 2026-12 each place was
found by a regex that spelled out the code around it; now it is found by a
query over the bundle's syntax tree, by what the code *means*.

## Why

Measured over the twelve releases 2.1.326-2.1.337: six of them broke at least
one patch, 2.1.336 and 2.1.337 seven each. Every break was one of five kinds:

1. A statement, argument or property was added between the two ends a regex
   spelled out (about half of all breaks).
2. The same code took another form: a named function became an anonymous one
   wrapped in a memo call, an arrow got wrapped in a call, a block body became
   an expression.
3. A `.{0,N}` distance bound was outgrown.
4. A UI string the anchor quoted was reworded.
5. A CSS module was renamed or removed, and one unresolved `{{key}}` refused
   the whole stylesheet (2.1.336 took every RTL rule this way).

Each fix added one more optional piece to one regex, so the next release broke
it again. Of the 73 anchors then in the repo, 53 spelled out the code between
their two ends. A tree query does not care about any of 1-3: it asks for "the
`setupPanel` method", "the `case "launch_claude":`", "the object with `type:
"init_response"`", and whatever was added around them is just more nodes.
Kind 4 is avoided by anchoring on protocol strings and property names, never
on wording. Kind 5 is `lib/CssRules.ps1`: only the selector that names a gone
class is left out, and the run says `[part]`.

2.1.339 broke six queries. Two of them by a new form of the bundler's: many
modules became lazy inits, so a module's values are declared bare at the top
(`var a, b;`) and assigned inside its init (`a = {...}`). So a query never
reads a declarator's `init` for a value a module holds: it asks `t.values(x)`
(what x is given, in any form) or `t.nameOf(v)` (the name v is given), and
`--reshape lazy-init` (below) proves it on every release. Rewriting 2.1.337
into that form found three more queries that would have broken the same way.
Three more were kind 2 (a
destructured parameter, a `?? param` default, a flag read through a local),
and in one upstream now does the patch's work itself
(`patches/electron-run-as-node`).

## How a run uses it

1. `apply.ps1` restores the originals, then `Find-AstSites` (`lib/Ast.ps1`)
   runs `locate.mjs` once, in Node, over the `.pristine` bundles, with every
   query of the run: each `patches/<name>/sites.mjs` and each
   `lib/sites/<x>.mjs` (answers keyed `lib-<x>/<site>`).
2. Each bundle is parsed once (acorn, about 1 s for both). Each query returns
   names it captured and places to edit.
3. A place becomes text PowerShell can find again (`points.mjs`): the shortest
   stretch of the original that occurs once and ends (or starts) at the
   place, `{find, at, remove}`. It grows on one side only, so two patches
   inserting at the same point stack up instead of breaking each other.
4. A patch reads its answer with `Get-Site $Ctx '<name>/<site>'` and edits with
   `Set-SiteEdit` / `Set-SiteEdits` (all or none). The stretch must still be
   there exactly once, or the patch writes nothing (`[miss]`).

The runtime is `node` when it is on the PATH, else the editor's own program
with `ELECTRON_RUN_AS_NODE=1` (`lib/Node.ps1`), so users need nothing extra.

## Writing a query

```js
// patches/<name>/sites.mjs
export default {
    host: {               // extension.js; `web` is webview/index.js
        launch(t) {       // answer key: <name>/launch
            const c = t.one(t.cases('launch_claude'), 'the launch case');
            const call = t.one(t.calls('this.launchClaude', c), 'the launch call');
            return { m: t.name(call.arguments[0]), at: t.before(call) };
        },
    },
};
```

- Return names as strings (`t.name(node)`) and places as `t.after(n)`,
  `t.before(n)`, `t.at(offset, side)` or `t.replace(n)`. Anything else in the
  answer goes through as JSON.
- `t.one(list, what)` when exactly one must exist; zero or several is a miss
  with that reason, never a guess. `t.miss(why)` for any other dead end.
- Find by what cannot change: method and property names, `this.` paths,
  `case` labels, protocol strings, object keys. Never by a minified name, never
  by position among siblings, never by UI wording.
- Match the two ends you need, and capture what lies between as a node.

The vocabulary on `t` (`query.mjs`, `tree.mjs`): `nodes(type or [types],
pred, root)` - start every search over the whole bundle here, it reads an index
by type; `find(pred, root)` walks every node (a million of them) and is for a
small `root` - `functions(pred, root)`, `methods(name)`, `cases(label)`, `calls(path, root)` (`'this.x'`,
`'*.webview.html'`, `?.` counts as `.`), `strings(value, root)`,
`objects(keys, root)`, `componentsWith(keys)`, `bound(pattern, key)`,
`declarations(name, root)`, `values(name, root)` (what a name is given:
`function x`, `var x = v` or `x = v`), `nameOf(v)` (the name a value is given,
in the same forms), `isPath`, `isCall`, `isString`, `isTrue` (`!0`), `keyOf`, `keysOf`, `prop`, `up(n, pred)`, `ownsThis` (`up(n, t.ownsThis)`: the method around an arrow),
`statementOf(n)`, `bare(n)` (unwraps `a?.b()`), `text(n)`.

## Checking a query

`node lib/ast/locate.mjs <extension.js> <webview/index.js> <name>=<sites.mjs>`
prints every answer, or the reason it missed. Run it against several cached
versions (`tools/upstream-check`), not just the current one, and once with
`--reshape lazy-init`: the release rewritten into the form 2.1.339 took, which
every pull request and the daily check also run.

A query is judged by what the next release can do to it. Measured 2026-12-07
on 2.1.337, by rewriting both bundles before a run:

- **Every name re-mangled** (terser, `mangle.toplevel`, nothing else changed):
  every site found. The one break it showed was a query reading a template's
  `raw` text, where `</script>` had become `<\/script>`; read `cooked` to match
  and the source itself for an offset (`lib/sites/panel.mjs`).
- **Statements re-formed** (esbuild `minifySyntax`: `if (a) b()` to `a && b()`,
  an if-chain to one `?:`, statements merged into a sequence): 62 of 64 found;
  `at-rest-metadata/rule` and `live-update/launch` miss. That is the intended
  answer, since their edit is placed by the statement form, and upstream's
  bundler has not re-formed statements in any release checked (2.1.294-2.1.337).
- Over 2.1.294-2.1.337 (20 releases) the bundles patched by these queries are
  the regex era's, byte for byte, but for comments and whitespace.

Keep a query to `t.one`, never the first of several, and let a candidate it
cannot read be skipped rather than miss the whole query.

`vendor/acorn.mjs` is acorn 8.19.0 (MIT, `vendor/LICENSE`), one file, as
published; it is exempt from the file-size rule and is never edited.
