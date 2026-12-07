/* session-name-sync's sites: the host methods every channel passes through,
   by name, and their parameters by what the body does with them - the channel
   id is what `this.channels.get` is asked for, the channel is what gets the
   `sessionId`, the session id is what it gets - never their order. The call
   opens each body. */
const params = (fn) => fn.params.map((p) => p.name);

function method(t, name) {
    const fn = t.one(t.methods(name).filter((m) => m.value.body.type === 'BlockStatement'), name).value;
    if (!fn.params.every((p) => p.type === 'Identifier')) t.miss(`${name}: a destructured parameter`);
    return fn;
}

const channelLookup = (t, fn) => t.one([...new Set(t.calls('this.channels.get', fn.body).filter((c) =>
    c.arguments[0]?.type === 'Identifier' && params(fn).includes(c.arguments[0].name)).map((c) => c.arguments[0].name))],
    'its channel lookup');

export default {
    host: {
        initialized(t) {
            const fn = method(t, 'channelInitialized');
            return { chId: channelLookup(t, fn), at: t.at(fn.body.start + 1) };
        },
        arrived(t) {
            const fn = method(t, 'sessionIdArrived');
            const set = t.one(t.nodes('AssignmentExpression', (n) => t.isPath(n.left, '*.sessionId') &&
                n.left.object.type === 'Identifier' && n.right.type === 'Identifier' &&
                [n.left.object.name, n.right.name].every((x) => params(fn).includes(x)), fn.body), 'its sessionId assignment');
            return { ch: set.left.object.name, sid: set.right.name, at: t.at(fn.body.start + 1) };
        },
    },
};
