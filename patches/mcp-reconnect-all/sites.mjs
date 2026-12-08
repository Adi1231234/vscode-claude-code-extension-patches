/* mcp-reconnect-all's sites, all in the MCP servers dialog: its own Reconnect
   handler, which names everything the button needs, and the filter field the
   button goes before. Found by what they do, never by the dialog's wording. */
const tail = (t, seq, from) => t.src.slice(seq.expressions[from].end, seq.expressions.at(-1).end);

/* The one statement of a block, as a comma sequence (a lone call is a sequence of one). */
function sequenceOf(t, block, what) {
    const s = block.body;
    if (s.length !== 1 || s[0].type !== 'ExpressionStatement') t.miss(`${what} is not one expression`);
    const e = s[0].expression;
    return e.type === 'SequenceExpression' ? e : { expressions: [e] };
}

function handler(t) {
    const all = t.nodes('ArrowFunctionExpression', (n) => n.async && n.params.length === 1 &&
        n.body.type === 'BlockStatement' && t.calls('*.reconnectMcpServer', n.body).length &&
        t.nodes('ObjectExpression', (o) => t.isString(t.prop(o, 'action')?.value, 'reconnect'), n.body).length);
    // a second one reconnects after an auth (2.1.336+); the plain one opens by clearing the message line
    return t.one(all.filter((h) => {
        if (h.body.body[0]?.type !== 'ExpressionStatement') return false;
        const first = sequenceOf(t, { body: [h.body.body[0]] }, 'the handler\'s first statement').expressions[0];
        return first.type === 'CallExpression' && first.arguments.length === 0;
    }), 'the dialog\'s plain Reconnect handler');
}

export default {
    web: {
        dialog(t) {
            const h = handler(t);
            const p = t.name(h.params[0]);
            const open = sequenceOf(t, { body: [h.body.body[0]] }, 'its first statement').expressions;
            const busyCall = t.one(t.nodes('CallExpression', (n) => n.arguments[0]?.type === 'ObjectExpression' &&
                t.isPath(t.prop(n.arguments[0], 'server')?.value, p), h.body), 'its busy setter');
            const trial = t.one(h.body.body.filter((s) => s.type === 'TryStatement'), 'its try');
            const op = t.one(t.calls('*.reconnectMcpServer', trial.block), 'its reconnect call');
            const done = t.one(sequenceOf(t, trial.block, 'its try').expressions.filter((e) => e.type === 'CallExpression'),
                'its success line');
            const caught = sequenceOf(t, trial.handler.body, 'its catch');
            const fin = sequenceOf(t, trial.finalizer, 'its finally');
            const refresh = t.one(fin.expressions.filter((e) => e.type === 'AwaitExpression'), 'its list refresh');
            const setBusy = t.name(busyCall.callee);
            const comp = t.up(h, (n) => t.isFunction(n) && n.body.type === 'BlockStatement');
            const busy = t.one(t.nodes('VariableDeclarator', (n) => n.id.type === 'ArrayPattern' &&
                n.id.elements[1]?.name === setBusy, comp), 'its busy state');
            // the filter field: the one input of the dialog that takes the focus, shown once servers are listed
            const field = t.one(t.nodes('CallExpression', (n) => n.arguments[1]?.type === 'ObjectExpression' &&
                ['value', 'onChange', 'placeholder', 'autoFocus'].every((k) => t.keysOf(n.arguments[1]).includes(k)) &&
                n.parent.type === 'LogicalExpression' && n.parent.right === n, comp), 'the filter field');
            const shown = field.parent;
            const servers = t.one(t.nodes('BinaryExpression', (n) => n.operator === '>' &&
                t.isPath(n.left, '*.length'), shown.left), 'the server count');
            const empty = t.one([...new Set(t.nodes('Property', (n) => t.keyOf(n) === 'className' &&
                t.isPath(n.value, '*.emptyState') && n.value.object.type === 'Identifier', comp)
                .map((n) => n.value.object.name))], 'the empty-state line\'s module');
            return {
                cond: t.src.slice(shown.start, field.start),
                jsx: t.name(field.callee),
                css: empty,
                servers: t.name(servers.left.object),
                busy: t.name(busy.id.elements[0]),
                setBusy,
                clear: t.name(open[0].callee),
                ops: t.text(op.callee.object),
                setDone: t.name(done.callee),
                setError: t.name(caught.expressions[0].callee),
                onError: tail(t, caught, 0),
                refresh: t.name(refresh.argument.callee),
                onRead: tail(t, fin, fin.expressions.indexOf(refresh)),
                at: t.before(shown),
            };
        },
    },
};
