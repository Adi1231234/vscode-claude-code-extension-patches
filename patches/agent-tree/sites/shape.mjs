/* What agent-tree's queries share: how a component and its jsx calls look in
   the tree. A candidate for lib/ast/query.mjs. */

/* The jsx call an object literal is the props of: `<jsx>(<Component>, {...})`. */
export const jsxOf = (o) => (o?.parent?.type === 'CallExpression' && o.parent.arguments[1] === o ? o.parent : undefined);

/* The nearest enclosing function that takes destructured props: a component. */
export const componentOf = (t, n) => t.up(n, (f) => t.isFunction(f) && f.params[0]?.type === 'ObjectPattern');

/* Components whose props carry every key, by the name they are declared as. */
export const component = (t, keys, what) => t.one(t.componentsWith(keys).filter((f) => f.body.type === 'BlockStatement'), what);

/* The components rendered inside `root` with props that carry `key`
   (`<jsx>(<Component>, {<key>: ...})`), each name once. */
export function renderedWith(t, root, key, value) {
    const calls = t.nodes('ObjectExpression', (n) => t.keysOf(n).includes(key) &&
        (!value || t.isPath(t.prop(n, key).value, value)), root).map(jsxOf).filter(Boolean);
    return [...new Set(calls.map((c) => t.name(c.arguments[0])))];
}

/* The Agent map dialog's own component: the props the chat view hands it, and
   it reads the session's permission requests (its "waiting" set). */
export const MAP_PROPS = ['session', 'context', 'renderTranscriptRow', 'onClose'];
export const mapComponent = (t) => t.one(t.componentsWith(MAP_PROPS).filter((f) => f.body.type === 'BlockStatement' &&
    t.find((n) => t.isPath(n, '*.permissionRequests.value'), f.body).length), 'the Agent map component');
