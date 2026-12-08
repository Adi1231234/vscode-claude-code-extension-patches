/* A bundle as a syntax tree, and the questions a site query asks of it.

   Every node gets a `parent`. A query asks by meaning - a method's name, a
   member path, an object's keys, a case label - never by the text around the
   site, so a statement added beside it, a call wrapped around it, or a name
   the mangler changed does not move what it finds (lib/ast/README.md). */
import { parse } from './vendor/acorn.mjs';

const OPTIONS = {
    ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true,
    allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true,
};

function children(n, visit) {
    for (const k in n) {
        if (k === 'parent') continue;
        const v = n[k];
        if (Array.isArray(v)) { for (const c of v) if (c && typeof c.type === 'string') visit(c); }
        else if (v && typeof v.type === 'string') visit(v);
    }
}

/* Every node under `root` (itself included) that `pred` accepts, in source order. */
export function within(root, pred) {
    const out = [];
    const stack = [root];
    while (stack.length) {
        const n = stack.pop();
        if (pred(n)) out.push(n);
        const kids = [];
        children(n, (c) => kids.push(c));
        for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
    return out;
}

/* The tree with parent links, every node in source order (`all`), and the
   nodes of each type (`byType`), so a question about one kind of node does not
   walk the million others. */
export function loadTree(src) {
    const ast = parse(src, OPTIONS);
    const all = [];
    const byType = new Map();
    const stack = [ast];
    ast.parent = null;
    while (stack.length) {
        const n = stack.pop();
        all.push(n);
        let list = byType.get(n.type);
        if (!list) byType.set(n.type, (list = []));
        list.push(n);
        const kids = [];
        children(n, (c) => kids.push(c));
        for (let i = kids.length - 1; i >= 0; i--) {
            kids[i].parent = n;
            stack.push(kids[i]);
        }
    }
    return { src, ast, all, byType };
}

/* `a?.b` and `f?.()` are wrapped in a ChainExpression; a question looks through it. */
export const bare = (n) => (n?.type === 'ChainExpression' ? n.expression : n);

/* `this.launchClaude`, `*.webview.html`, `x.y`: a member chain read right to
   left; `*` takes any object, a bare name is that identifier. `?.` counts as `.`. */
export function isPath(n, path) {
    const parts = path.split('.');
    for (let i = parts.length - 1; i >= 0; i--) {
        n = bare(n);
        if (!n) return false;
        const p = parts[i];
        if (i === 0) {
            if (p === '*') return true;
            if (p === 'this') return n.type === 'ThisExpression';
            return n.type === 'Identifier' && n.name === p;
        }
        if (n.type !== 'MemberExpression' || n.computed || n.property.name !== p) return false;
        n = n.object;
    }
    return false;
}

export const keyOf = (p) => p?.key && (p.key.type === 'Identifier' ? p.key.name : p.key.value);
export const isFunction = (n) => /Function/.test(n?.type ?? '');
export const isCall = (n, path) => bare(n)?.type === 'CallExpression' && (!path || isPath(bare(n).callee, path));
export const isString = (n, value) => n?.type === 'Literal' && typeof n.value === 'string' &&
    (value === undefined || (value instanceof RegExp ? value.test(n.value) : n.value === value));
/* `!0`, the minifier's `true`. */
export const isTrue = (n) => n?.type === 'UnaryExpression' && n.operator === '!' && n.argument?.type === 'Literal' &&
    n.argument.value === 0;
/* A function with a `this` of its own (a method or `function`, not an arrow):
   `up(n, ownsThis)` is the method an arrow callback is in. */
export const ownsThis = (n) => isFunction(n) && n.type !== 'ArrowFunctionExpression';
export const keysOf = (o) => o?.type === 'ObjectExpression' || o?.type === 'ObjectPattern'
    ? o.properties.map(keyOf).filter((k) => k !== undefined) : [];
export const prop = (o, key) => o?.properties?.find((p) => keyOf(p) === key);
/* The name a value is given, in any form it can be written: `var x = v`, or
   `x = v` - since 2.1.339 a module's values are declared bare at the top and
   assigned in its lazy init - or the declaration itself (`function x`). */
export function nameOf(v) {
    const p = v?.parent;
    if (v?.type === 'FunctionDeclaration' || v?.type === 'ClassDeclaration') return v.id ?? undefined;
    if (p?.type === 'VariableDeclarator' && p.init === v) return p.id.type === 'Identifier' ? p.id : undefined;
    if (p?.type === 'AssignmentExpression' && p.operator === '=' && p.right === v &&
        p.left.type === 'Identifier') return p.left;
    return undefined;
}
/* The value a declarator, an assignment or a declaration gives its name. */
export const valueIn = (n) => (n.type === 'VariableDeclarator' ? n.init
    : n.type === 'AssignmentExpression' ? (n.operator === '=' ? n.right : null) : n);
/* The nearest ancestor `pred` accepts. */
export function up(n, pred) {
    for (let p = n?.parent; p; p = p.parent) if (pred(p)) return p;
    return undefined;
}
/* The statement that holds `n`, or `n` itself if it is one. */
export function statementOf(n) {
    while (n && !/Statement$|Declaration$/.test(n.type)) n = n.parent;
    return n;
}
