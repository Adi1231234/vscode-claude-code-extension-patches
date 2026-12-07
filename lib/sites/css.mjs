/* The app's CSS-module maps (lib/CssModules.ps1): every object literal whose
   values are all `<key>_<hash>` with one hash, and the overlays among them.

   2.1.334 shipped a second design ("New Look", setting claudeCode.newLook) and
   75 more maps that reuse the old keys under new hashes: messageGradient became
   messageGradient_07S1Yg AND _S9APUw. A key two maps define is ambiguous, so
   every patch naming such a class wrote nothing (20 [miss] on 2.1.334). The
   extra maps are of two kinds, told apart by the bundle's structure:

   1. Overlays (found here). At start-up, whatever the look, the bundle appends
      their classes to an old map's values (measured on a live panel: the
      element carries "messageGradient_07S1Yg messageGradient_S9APUw" with the
      new look off), through one helper, found by what it does:
        function H(a,b){for(let[k,v]of Object.entries(b))if(k in a&&v!==void 0)a[k]+=` ${v}`}
      Every map passed second to it is an overlay; the first is the map the
      element is drawn from, and our rules name that one. No helper (before
      2.1.334): no overlays.
   2. New-look components, whose CSS is only in webview/newLook.css: index.css,
      the sheet the panel loads in the current look and the one our patches
      style, never names them (Test-CssStyled in lib/CssModules.ps1). */
/* `keys` is a list of [key, class] pairs, not an object: CSS modules may hold
   `.Foo` and `.foo` side by side, and Windows PowerShell's JSON reader refuses
   an object whose keys differ only by case - the whole run would stop. */
function mapOf(t, o) {
    if (o.type !== 'ObjectExpression' || !o.properties.length) return null;
    const keys = [];
    let hash;
    for (const p of o.properties) {
        const k = t.keyOf(p);
        if (p.type !== 'Property' || p.computed || typeof k !== 'string' || !t.isString(p.value)) return null;
        const v = p.value.value;
        if (!v.startsWith(`${k}_`)) return null;
        const h = v.slice(k.length + 1);
        if (!/^[\w-]+$/.test(h) || (hash !== undefined && h !== hash)) return null;
        hash = h;
        keys.push([k, v]);
    }
    return { hash, keys };
}

function assignedName(n) {
    const p = n.parent;
    if (p?.type === 'VariableDeclarator' && p.init === n && p.id.type === 'Identifier') return p.id.name;
    if (p?.type === 'AssignmentExpression' && p.right === n && p.left.type === 'Identifier') return p.left.name;
    return '';
}

/* From each `for (... of Object.entries(b))` out to the function whose second
   parameter is that b and whose loop adds to its first: `a[k] += ...`. */
function mergeHelpers(t) {
    const out = new Set();
    for (const loop of t.nodes('ForOfStatement', (l) => t.isCall(l.right, 'Object.entries'))) {
        const f = t.up(loop, t.isFunction);
        const [a, b] = f?.params ?? [];
        if (f?.params.length !== 2 || a.type !== 'Identifier' || b.type !== 'Identifier' ||
            !t.isPath(loop.right.arguments[0], b.name)) continue;
        if (t.nodes('AssignmentExpression', (x) => x.operator === '+=' && x.left.type === 'MemberExpression' &&
            x.left.computed && t.isPath(x.left.object, a.name), loop).length) out.add(f);
    }
    return [...out];
}

export default {
    web: {
        modules(t) {
            const maps = [];
            for (const o of t.nodes('ObjectExpression')) {
                const m = mapOf(t, o);
                if (m) maps.push({ name: assignedName(o), ...m });
            }
            const overlays = [];
            const helpers = mergeHelpers(t);
            if (helpers.length === 1) {
                const f = helpers[0];
                const name = f.id?.name ?? assignedName(f);
                for (const c of t.calls(name))
                    if (c.arguments.length === 2 && c.arguments[1].type === 'Identifier') overlays.push(c.arguments[1].name);
            }
            return { maps, overlays };
        },
    },
};
