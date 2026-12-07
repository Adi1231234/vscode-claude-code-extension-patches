/* The app's CSS-module maps (lib/CssModules.ps1): every object literal whose
   values are all `<key>_<hash>` with one hash, and the maps the bundle merges
   into others at start-up (lib/CssOverlays.ps1 has why those are left out).

   The merge helper is found by what it does - for each entry of its second
   argument, `first[key] += ...` - and every map passed second to it is an
   overlay. No helper (before 2.1.334): none. */
function mapOf(t, o) {
    if (o.type !== 'ObjectExpression' || !o.properties.length) return null;
    const keys = {};
    let hash;
    for (const p of o.properties) {
        const k = t.keyOf(p);
        if (p.type !== 'Property' || p.computed || typeof k !== 'string' || !t.isString(p.value)) return null;
        const v = p.value.value;
        if (!v.startsWith(`${k}_`)) return null;
        const h = v.slice(k.length + 1);
        if (!/^[\w-]+$/.test(h) || (hash !== undefined && h !== hash)) return null;
        hash = h;
        keys[k] = v;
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
    for (const loop of t.find((l) => l.type === 'ForOfStatement' && t.isCall(l.right, 'Object.entries'))) {
        const f = t.up(loop, t.isFunction);
        const [a, b] = f?.params ?? [];
        if (f?.params.length !== 2 || a.type !== 'Identifier' || b.type !== 'Identifier' ||
            !t.isPath(loop.right.arguments[0], b.name)) continue;
        if (t.find((x) => x.type === 'AssignmentExpression' && x.operator === '+=' && x.left.type === 'MemberExpression' &&
            x.left.computed && t.isPath(x.left.object, a.name), loop).length) out.add(f);
    }
    return [...out];
}

export default {
    web: {
        modules(t) {
            const maps = [];
            for (const o of t.find((n) => n.type === 'ObjectExpression')) {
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
