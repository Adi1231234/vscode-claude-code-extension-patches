/* agent-tree: the app's pieces the kit hands the sidebar - the rows of the
   Agent map, the views it opens, and two helpers - each by the props its
   component takes or the keys of what it builds. */
import { jsxOf, component, renderedWith } from './shape.mjs';

export default {
    // an agent's row: its status (from the agent and the waiting set), the dot
    // drawn from it, and the list-item module the row's class comes from
    agentRow(t) {
        const fn = component(t, ['agent', 'waiting', 'onClick'], 'the agent row');
        const agent = t.bound(fn.params[0], 'agent');
        const waiting = t.bound(fn.params[0], 'waiting');
        const status = t.one(t.nodes('VariableDeclarator', (n) => t.isCall(n.init) &&
            n.init.callee.type === 'Identifier' && t.isPath(n.init.arguments[0], agent) &&
            n.init.arguments.some((a) => t.isPath(a, waiting)), fn.body), 'its status');
        const s = t.name(status.id);
        const dot = t.one(t.nodes('ObjectExpression', (n) => t.keysOf(n).length === 1 &&
            t.isCall(t.prop(n, 'state')?.value) && t.isPath(t.prop(n, 'state').value.arguments[0], s) && jsxOf(n), fn.body),
            'its status dot');
        const item = t.one(t.nodes('MemberExpression', (n) => !n.computed &&
            n.property.name === 'serverItem' && n.parent.type === 'TemplateLiteral', fn.body), 'its list-item class');
        return {
            status: t.name(status.init.callee), list: t.name(item.object),
            dot: t.name(jsxOf(dot).arguments[0]), dotState: t.name(t.prop(dot, 'state').value.callee),
        };
    },
    // an agent's elapsed time and tokens, rendered in its row with the agent
    agentMeta(t) {
        const fn = component(t, ['agent', 'waiting', 'onClick'], 'the agent row');
        return { fn: t.one(renderedWith(t, fn.body, 'agent', t.bound(fn.params[0], 'agent')), 'its time') };
    },
    // a background task's row: the label in its title, the time it renders
    taskRow(t) {
        const fn = component(t, ['task', 'onClick'], 'the task row');
        const task = t.bound(fn.params[0], 'task');
        const title = t.one(t.nodes('Property', (n) => t.keyOf(n) === 'title' && t.isCall(n.value) &&
            n.value.callee.type === 'Identifier' && t.isPath(n.value.arguments[0], task), fn.body), 'its title');
        return {
            label: t.name(title.value.callee),
            time: t.one(renderedWith(t, fn.body, 'task', task), 'its time'),
        };
    },
    // the app's "Open transcript" view: a session, an agent, whether it runs
    transcript(t) {
        const calls = t.objects(['session', 'agent', 'running', 'renderRow']).map(jsxOf).filter(Boolean);
        return { view: t.name(t.one(calls, 'the transcript view').arguments[0]) };
    },
    // a shell task's output view, shown for a `local_bash` task
    taskOut(t) {
        const calls = t.objects(['session', 'taskId', 'running']).map(jsxOf).filter((c) => c &&
            c.parent.type === 'LogicalExpression' && t.nodes('BinaryExpression', (n) =>
                t.isString(n.right, 'local_bash') && t.isPath(n.left, '*.taskType'), c.parent.left).length);
        return { view: t.name(t.one(calls, 'the shell output view').arguments[0]) };
    },
    // which agent ran a tool call: the message's sdkParentToolUseId, else its parentToolUseId
    owner(t) {
        // the return may sit inside a loop over the messages (2.1.294-2.1.300)
        const fns = t.nodes('FunctionDeclaration', (n) => n.params.length === 2 && t.nodes('ReturnStatement', (s) =>
            s.argument?.type === 'ConditionalExpression' && t.isPath(s.argument.test.left, '*.sdkParentToolUseId') &&
            t.isPath(s.argument.alternate, '*.parentToolUseId'), n).length);
        return { fn: t.name(t.one(fns, 'the tool call owner').id) };
    },
    // the status labels, by their keys: `var x = {...}`, or since 2.1.339
    // `x = {...}` inside its module's lazy init
    labels(t) {
        const o = t.one(t.objects(['working', 'waiting', 'finished', 'failed']).filter((n) =>
            boundTo(n) && n.properties.every((p) => t.isString(p.value))), 'the status labels');
        return { table: t.name(boundTo(o)) };
    },
};

// the name a value is given: a declaration's, or a plain assignment's
function boundTo(n) {
    const p = n.parent;
    if (p.type === 'VariableDeclarator' && p.init === n) return p.id;
    if (p.type === 'AssignmentExpression' && p.right === n && p.operator === '=' &&
        p.left.type === 'Identifier') return p.left;
    return null;
}
