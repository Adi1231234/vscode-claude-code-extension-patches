/* The `t` every site query receives: the tree of one bundle and the questions
   a query asks of it (lib/ast/README.md has the whole vocabulary). */
import * as tree from './tree.mjs';
import { marker } from './points.mjs';

export class Miss extends Error {}

const FUNCTIONS = ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression'];
const GIVERS = ['FunctionDeclaration', 'ClassDeclaration', 'VariableDeclarator', 'AssignmentExpression'];

export function queryContext(src) {
    const { ast, all, byType } = tree.loadTree(src);
    /* The nodes of these types, in source order. */
    const ofType = (...types) => {
        const lists = types.map((x) => byType.get(x) ?? []);
        return lists.length === 1 ? lists[0] : lists.flat().sort((a, b) => a.start - b.start);
    };
    /* Nodes of these types that `pred` accepts: under `root`, or in the whole bundle. */
    const scan = (types, pred = () => true, root) => {
        types = [].concat(types);
        return root ? tree.within(root, (n) => types.includes(n.type) && pred(n)) : ofType(...types).filter(pred);
    };
    const t = {
        ...tree,
        src, ast, all,
        /* Nodes of a type (or a list of types) that `pred` accepts, in the bundle or
           under `root`: `t.nodes('IfStatement', (n) => ..., root)`. Fast over the
           whole bundle, where `find` walks a million nodes. */
        nodes: scan,
        /* Every node of the bundle `pred` accepts, or under `root` when given. */
        find: (pred, root) => (root ? tree.within(root, pred) : all.filter(pred)),
        text: (n) => src.slice(n.start, n.end),
        name: (n) => (n?.type === 'Identifier' ? n.name : t.miss(`expected a name, found ${n?.type}`)),
        miss: (why) => { throw new Miss(why); },
        /* Exactly one, or the site is not there: a guess is never made. */
        one: (list, what) => (list.length === 1 ? list[0] : t.miss(`${what}: ${list.length} matches`)),
        after: (n) => marker(n.end, n.end, 'left'),
        before: (n) => marker(n.start, n.start, 'right'),
        /* An insertion at an offset, the stretch growing on the given side. */
        at: (pos, side = 'left') => marker(pos, pos, side),
        replace: (n, side = 'left') => marker(n.start, n.end, side),
        /* Methods, object methods and class fields that hold a function, by name. */
        methods: (name) => ofType('MethodDefinition', 'Property', 'PropertyDefinition')
            .filter((n) => tree.keyOf(n) === name && tree.isFunction(n.value)),
        /* `case "<label>":` */
        cases: (label) => ofType('SwitchCase').filter((n) => tree.isString(n.test, label)),
        /* Calls whose callee is the member path (`this.x`, `*.webview.html`). */
        calls: (path, root) => scan(['CallExpression'], (n) => tree.isCall(n, path), root),
        /* String literals equal to (or matching) `value`. */
        strings: (value, root) => scan(['Literal'], (n) => tree.isString(n, value), root),
        /* Object literals or patterns that carry every key. */
        objects: (keys, root) => scan(['ObjectExpression', 'ObjectPattern'], (n) => {
            const k = tree.keysOf(n);
            return k.length && keys.every((x) => k.includes(x));
        }, root),
        /* The function declarations and variable declarators that bind `name`. */
        declarations: (name, root) => scan(['FunctionDeclaration', 'VariableDeclarator'], (n) => n.id?.name === name, root),
        /* What `name` is given, in any form (`nameOf`): a function or class
           declaration, the value of `var name = v`, or of `name = v`. Ask this,
           never a declarator's `init`, for a value a module holds. */
        values: (name, root) => scan(GIVERS, (n) => {
            const v = tree.valueIn(n);
            return !!v && tree.nameOf(v)?.name === name;
        }, root).map(tree.valueIn),
        /* Functions (declarations, expressions, arrows) that `pred` accepts. */
        functions: (pred, root) => scan(FUNCTIONS, pred, root),
        /* Functions whose first parameter is an object pattern with every key. */
        componentsWith: (keys) => ofType(...FUNCTIONS).filter((n) => n.params[0]?.type === 'ObjectPattern' &&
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
