/* agent-tree's sites: the two it writes at in the chat view (the Agent map's
   render site, the view's root row), the dialog component whose body it takes
   over, and the app's pieces the kit hands the sidebar (sites/rows.mjs). Each
   is found by the props a component takes and the keys of the objects it
   builds, never by the text around it: a prop added (2.1.334's isInName), a
   branch wrapped around a child (2.1.334's new-look rows), a statement moved
   between two ends (2.1.331, 2.1.334) or a wrapper taking over a read (the
   agents prop) does not move what it finds. */
import rows from './sites/rows.mjs';
import { jsxOf, componentOf, mapComponent, MAP_PROPS } from './sites/shape.mjs';

/* The chat view's `open && <AgentMap .../>`, an element of a children array. */
function mapCall(t) {
    const calls = t.objects(MAP_PROPS).map(jsxOf).filter((c) => c && c.parent.type === 'LogicalExpression' &&
        c.parent.operator === '&&' && c.parent.right === c && c.parent.parent.type === 'ArrayExpression');
    return t.one(calls, 'the Agent map render site');
}

/* A component's top-level `let` declarators. */
const declarators = (fn) => fn.body.body.filter((s) => s.type === 'VariableDeclaration').flatMap((s) => s.declarations);

/* `<useMemo>(() => <build>(<agents>...), [...])`: the tree built from the agents. */
function treeMemo(t, d, agents) {
    const [fn, deps] = t.isCall(d.init) ? d.init.arguments : [];
    const body = fn?.type === 'ArrowFunctionExpression' && fn.body;
    return deps?.type === 'ArrayExpression' && body?.type === 'CallExpression' &&
        body.callee.type === 'Identifier' && t.isPath(body.arguments[0], agents);
}

/* The agents the tree is built from: the `agents` prop, or, before a wrapper
   passed them in (2.1.294-2.1.32x), the memo that fills in each store agent's
   parent - built from the component's own read of `<session>.agentMapAgents.value`. */
function agentsOf(t, fn, decls) {
    if (t.keysOf(fn.params[0]).includes('agents')) return t.bound(fn.params[0], 'agents');
    const read = t.one(decls.filter((d) => d.id.type === 'Identifier' && t.isPath(d.init, '*.agentMapAgents.value')),
        'its read of the store\'s agents');
    return t.one(decls.filter((d) => d.id.type === 'Identifier' && treeMemo(t, d, read.id.name)),
        'its agents with their parents').id.name;
}

export default {
    web: {
        ...rows,
        // removed whole, with the comma that parts it from the next child
        mapCall(t) {
            const call = mapCall(t);
            const el = call.parent;
            const props = call.arguments[1];
            const close = t.prop(props, 'onClose').value;
            const set = t.one(t.nodes('CallExpression', (n) => n.callee.type === 'Identifier' &&
                n.arguments.length === 1 && t.text(n.arguments[0]) === '!1', close), 'its close handler\'s setOpen(false)');
            const list = el.parent.elements;
            const i = list.indexOf(el);
            const span = list[i + 1] ? { start: el.start, end: list[i + 1].start } : { start: list[i - 1].end, end: el.end };
            const value = (k) => t.text(t.prop(props, k).value);
            return {
                open: t.name(el.left), jsx: t.name(call.callee), map: t.name(call.arguments[0]),
                session: value('session'), context: value('context'), row: value('renderTranscriptRow'),
                setOpen: t.name(set.callee), at: t.replace(span),
            };
        },
        // the chat view's root row: the sidebar goes in as its first child
        layout(t) {
            const view = componentOf(t, mapCall(t)) ?? t.miss('no component around the Agent map render site');
            const o = t.one(t.nodes('ObjectExpression', (n) =>
                t.isPath(t.prop(n, 'className')?.value, '*.sessionLayout') &&
                t.prop(n, 'children')?.value.type === 'ArrayExpression', view.body), 'the sessionLayout row');
            return { at: t.at(t.prop(o, 'children').value.start + 1) };
        },
        // the dialog's own component, and the hooks it is built with
        mapBody(t) {
            const fn = mapComponent(t);
            const top = fn.body.body;
            const decls = declarators(fn);
            const session = t.bound(fn.params[0], 'session');
            const agents = agentsOf(t, fn, decls);
            const track = t.one(top.filter((s) => s.type === 'ExpressionStatement' && t.isCall(s.expression) &&
                s.expression.callee.type === 'Identifier' && !s.expression.arguments.length), 'its signal-tracking hook');
            const states = [...new Set(decls.filter((d) => d.id.type === 'ArrayPattern' && t.isCall(d.init) &&
                d.init.callee.type === 'Identifier').map((d) => d.init.callee.name))];
            const waiting = t.one(decls.filter((d) => t.isCall(d.init) && d.init.callee.type === 'Identifier' &&
                t.isPath(d.init.arguments[0], `${session}.permissionRequests.value`)), 'its waiting set');
            const memo = t.one(decls.filter((d) => treeMemo(t, d, agents)), 'its tree builder');
            return {
                track: t.name(track.expression.callee),
                useState: t.one(states, 'its state hook'),
                waiting: t.name(waiting.init.callee),
                useMemo: t.name(memo.init.callee),
                buildTree: t.name(memo.init.arguments[0].body.callee),
                at: t.at(fn.body.start + 1),
            };
        },
        // the store's agents, each one's parent filled in from the messages
        withParents(t) {
            const reads = t.nodes('VariableDeclarator', (n) => n.id.type === 'Identifier' &&
                t.isPath(n.init, '*.agentMapAgents.value'));
            const memos = reads.flatMap((read) => t.nodes('ArrowFunctionExpression', (n) => !n.params.length &&
                n.body.type === 'CallExpression' && n.body.callee.type === 'Identifier' &&
                t.isPath(n.body.arguments[0], read.id.name) && t.isCall(n.parent), t.up(read, t.isFunction)));
            return { fn: t.name(t.one(memos, 'the agents-with-parents memo').body.callee) };
        },
        // the main-conversation row, `onClick: () => select({kind: "main"})`: the jsx factory
        mainRow(t) {
            const calls = t.nodes('ObjectExpression', (n) => t.isString(t.prop(n, 'kind')?.value, 'main'),
                mapComponent(t).body).map((o) => t.up(o, (p) => p.type === 'Property' && t.keyOf(p) === 'onClick'))
                .map((p) => p && jsxOf(p.parent)).filter(Boolean);
            return { jsx: t.name(t.one(calls, 'the main-conversation row').callee) };
        },
    },
};
