/* agent-input's sites.
   send (panel): the chat's submit - the one awaited `<session>.send(...)` that
     passes a `{kind:"human"}` origin and an options object with `inlinePastes`,
     and whose third argument (is the text for the CLI, isCommand in route.js)
     is worked out, not fixed. The message that opens a fork (2.1.354) passes a
     fixed `true`; it goes to the forked session, never to the agent on screen.
     What follows its `(` is left as it is, whatever options it grows.
   request (host): the host's request switch, at the app's own `case
     "stop_subagent"`; the message is what its `.channelId` is read from. */
const hasArg = (t, call, pred) => call.arguments.some((a) => a.type === 'ObjectExpression' && pred(a));

export default {
    web: {
        send(t) {
            const call = t.one(t.calls('*.send').filter((c) => c.parent.type === 'AwaitExpression' &&
                c.callee.object.type === 'Identifier' && c.arguments[2]?.type === 'Identifier' &&
                hasArg(t, c, (o) => t.isString(t.prop(o, 'kind')?.value, 'human')) &&
                hasArg(t, c, (o) => t.keysOf(o).includes('inlinePastes'))), 'the chat submit send');
            return { store: call.callee.object.name, at: t.replace({ start: call.parent.start, end: call.callee.end + 1 }) };
        },
    },
    host: {
        request(t) {
            const c = t.one(t.cases('stop_subagent'), 'case "stop_subagent"');
            const ids = [...new Set(c.consequent.flatMap((s) => t.find((n) => t.isPath(n, '*.channelId') &&
                n.object.type === 'Identifier', s)).map((n) => n.object.name))];
            if (ids.length !== 1) t.miss(`the request's channelId: ${ids.length} candidates`);
            return { msg: ids[0], at: t.before(c) };
        },
    },
};
