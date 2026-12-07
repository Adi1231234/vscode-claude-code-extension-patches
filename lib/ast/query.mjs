/* The `t` every site query receives: the tree of one bundle and the questions
   a query asks of it (lib/ast/README.md has the whole vocabulary). */
import * as tree from './tree.mjs';
import { marker } from './points.mjs';

export class Miss extends Error {}

export function queryContext(src) {
    const { ast, all } = tree.loadTree(src);
    const t = {
        ...tree,
        src, ast, all,
        /* Every node of the bundle `pred` accepts, or under `root` when given. */
        find: (pred, root) => (root ? tree.within(root, pred) : all.filter(pred)),
        text: (n) => src.slice(n.start, n.end),
        name: (n) => (n?.type === 'Identifier' ? n.name : t.miss(`expected a name, found ${n?.type}`)),
        miss: (why) => { throw new Miss(why); },
        /* Exactly one, or the site is not there: a guess is never made. */
        one: (list, what) => (list.length === 1 ? list[0] : t.miss(`${what}: ${list.length} matches`)),
        first: (list, what) => list[0] ?? t.miss(`${what}: not found`),
        after: (n) => marker(n.end, n.end, 'left'),
        before: (n) => marker(n.start, n.start, 'right'),
        /* An insertion at an offset, the stretch growing on the given side. */
        at: (pos, side = 'left') => marker(pos, pos, side),
        replace: (n, side = 'left') => marker(n.start, n.end, side),
        /* Methods, object methods and class fields that hold a function, by name. */
        methods: (name) => all.filter((n) => (n.type === 'MethodDefinition' || n.type === 'Property' ||
            n.type === 'PropertyDefinition') && tree.keyOf(n) === name && tree.isFunction(n.value)),
        /* `case "<label>":` */
        cases: (label) => all.filter((n) => n.type === 'SwitchCase' && tree.isString(n.test, label)),
        /* Calls whose callee is the member path (`this.x`, `*.webview.html`). */
        calls: (path, root) => t.find((n) => n.type === 'CallExpression' && tree.isCall(n, path), root),
        /* String literals equal to (or matching) `value`. */
        strings: (value, root) => t.find((n) => tree.isString(n, value), root),
        /* Object literals or patterns that carry every key. */
        objects: (keys, root) => t.find((n) => {
            const k = tree.keysOf(n);
            return k.length && keys.every((x) => k.includes(x));
        }, root),
        /* Functions whose first parameter is an object pattern with every key. */
        componentsWith: (keys) => all.filter((n) => tree.isFunction(n) && n.params[0]?.type === 'ObjectPattern' &&
            keys.every((k) => tree.keysOf(n.params[0]).includes(k))),
        /* The local name a destructured parameter key is bound to. */
        bound: (pattern, key) => {
            const p = tree.prop(pattern, key) ?? t.miss(`no ${key} in the pattern`);
            const v = p.value.type === 'AssignmentPattern' ? p.value.left : p.value;
            return t.name(v);
        },
    };
    return t;
}
