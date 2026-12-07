# Bidi mark strip

**Type:** bug fix
**Touches:** `webview/index.js`
**Guard marker:** `/* BIDIMARKS */`

An answer that contained an invisible directional mark rendered it as **printable
escape text** in the middle of the sentence - the mark was shown instead of being
applied, and it broke the very line it was meant to fix.

## Root cause (proven)

`webview/index.js` ships a Trojan-Source mitigation. Up to 2.1.268 it read:

```js
var rpt=/[؜‎‏‪-‮⁦-⁩]/g;
function uc(e){
  if(typeof e==="string")
    return e.replace(rpt,(t)=>`\\u${t.codePointAt(0).toString(16).toUpperCase().padStart(4,"0")}`);
  ...
}
```

`uc()` recurses over every string the panel renders - message content, permission
dialogs, subagent task descriptions, action labels - and rewrites each bidi control
character into its own escape text. The character is therefore never applied by the
bidi algorithm; it is displayed. On 2.1.280 it has **64 call sites**, among them the
message path itself:

```js
typeof $.message.content==="string"?[new q$({type:"text",text:q5($.message.content)})]:...
```

The mitigation is right to neutralise these characters (CVE-2021-42574 - source that
reads differently than it executes). Rendering them as visible text is the part that
misfires here: nothing in a chat panel needs to *see* a stray mark, it just needs the
mark not to take effect.

The escaping is the panel's, not the CLI's: the transcript for a `‎`-printing
message holds the real characters. The line from the report reads, in `<sid>.jsonl`,
`05E9 05DC 0020 200E 0024 0032 0039 ... 200E` - two genuine U+200E either side of
`$29.99`. `extension.js` carries its own copy of the same sanitiser, but with two
call sites only, neither of them on the message path (it guards
`updatedPermissions`).

## The fix: drop the marks, keep escaping the reordering characters

The set the mitigation covers is not uniform:

- **Implicit marks** - ALM `U+061C`, LRM `U+200E`, RLM `U+200F`. Each one only
  supplies a direction for the neutral characters beside it (UAX #9 treats them as
  ordinary strong characters). One mark cannot reorder a run, and cannot hide a
  second reading of the text.
- **Explicit formatting** - embeddings and overrides `U+202A`-`U+202E`, isolates
  `U+2066`-`U+2069`. These open a scope that lays a whole run out backwards, and they
  are the actual Trojan-Source vector.

So the patch inserts one `.replace()` **before** the mitigation that removes the three
implicit marks, and leaves the app's own class - whatever it holds in this version -
to escape everything else. The app's class is left as it is, so a version that adds
a character to it keeps that
character escaped.

Result: a stray mark disappears silently, an override or isolate is still surfaced as
escape text, and no text is ever reordered by injected content.

## Why not just let the marks through

Because the panel's base direction is not a per-character question. It is decided
once per message by [`patches/message-bidi`](../message-bidi/README.md), following
the W3C guidance quoted in that README. A mark that survived would be a second,
competing direction mechanism operating one character at a time - the per-block
heuristic failure that patch exists to remove.

## Site

Found in the syntax tree (`sites.mjs`), by what the site does: the one
`.replace(<rx>, <callback>)` whose callback prints a character as escape text (a
template that opens with `\u`), and the declaration of `<rx>`, a regex literal.
The marks' class goes in before that declaration, and `.replace(<marks>, "")`
right after the `.replace()`'s receiver. The query keys on none of these:

- no literal `\u` sequence of the class, so a change to it does not move it - and
  it does change: 2.1.227 covers `U+200E` onwards, 2.1.241 added `U+061C`;
- not the body that wraps the `.replace()`. The first version of this patch
  matched that body as text (`function <fn>(<arg>){if(typeof <arg>==="string")return
  <arg>.replace(<rx>,`) and went silent for eleven releases when **2.1.269
  replaced the recursive body with a generic deep-map helper plus a callback**:

  ```js
  var iP0=/[؜‎‏‪-‮⁦-⁩]/g;
  function q5($){return qD($,(J)=>J.replace(iP0,(Z)=>{return`\\u${...}`}))}
  ```

  Nothing announced it. `apply.ps1` printed `[miss] bidi sanitiser not found` in a
  sixty-line run and the panel simply went back to printing `‎`;
- not how the callback reads the code point (2.1.334 swapped `codePointAt(0)` for
  a helper) or whether its body is a block (up to 2.1.333) or an expression.

The same class also feeds two display forms (`«U+...»`, `<U+...>`) whose callbacks
print something else, so they are not the site. A version without the mitigation,
or with more than one, reports `[miss]` and is left untouched.
