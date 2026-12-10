/* live-update's edits inside upstream's own code, found by what they are:
   the comms class's send() and its init case, the init_response it builds,
   the launch_claude case; in the panel, the init_response reader and the
   launch's channel id. */
const initCase = (t) => t.one(t.cases('init').filter((c) =>
    t.calls('this.outstandingRequests.clear', c).length), 'the init case that sweeps requests');

export default {
    host: {
        // every frame to the panel passes send(); a held one goes no further
        send(t) {
            const m = t.one(t.methods('send').filter((m) =>
                t.calls('this.heldForStartedChat', m.value.body).length), 'send() with heldForStartedChat');
            const first = m.value.body.body[0];
            if (!(first?.type === 'IfStatement' && t.isCall(first.test, 'this.heldForStartedChat')))
                t.miss('send() no longer opens with its heldForStartedChat check');
            return { arg: t.name(m.value.params[0]), at: t.before(first) };
        },
        // the init sweep's channel filter spares the started chat; and the kept one
        channelSweep(t) {
            const arrow = t.one(t.nodes('ArrowFunctionExpression', (n) => n.params.length === 1 &&
                n.body.type === 'BinaryExpression' && n.body.operator === '!==' &&
                t.isPath(n.body.right, 'this.startedChat.channelId') &&
                t.isCall(n.parent, '*.filter'), initCase(t)), 'the channel sweep filter');
            return { id: t.name(arrow.params[0]), at: t.after(arrow.body) };
        },
        // the requests the old page left are cleared; the kept channel's are spared
        requestSweep(t) {
            const c = initCase(t);
            const clear = t.one(t.nodes('ExpressionStatement', (n) =>
                t.isCall(n.expression, 'this.outstandingRequests.clear'), c), 'outstandingRequests.clear()');
            const list = t.one(t.nodes('VariableDeclarator', (n) => n.init?.type === 'ArrayExpression' &&
                n.init.elements.some((e) => e?.type === 'SpreadElement' &&
                    t.isCall(e.argument, 'this.outstandingRequests.values')), c), 'the list of requests');
            return { list: t.name(list.id), at: t.before(clear) };
        },
        // init_response names the kept channel to the new page
        initResponse(t) {
            const o = t.one(t.nodes('ObjectExpression', (n) =>
                n.properties.some((p) => t.keyOf(p) === 'type' && t.isString(p.value, 'init_response')) &&
                t.keysOf(n).includes('startedChannelId')), 'the init_response object');
            const type = o.properties.findIndex((p) => t.keyOf(p) === 'type');
            return { at: t.before(o.properties[type + 1] ?? t.miss('nothing follows its type')) };
        },
        // launch_claude on the kept channel replays instead of starting a process
        launch(t) {
            const c = t.one(t.cases('launch_claude'), 'case "launch_claude"');
            const took = t.one(t.nodes('IfStatement', (n) => t.isCall(n.test, 'this.tookStartedChat'), c),
                'its tookStartedChat check');
            return { arg: t.text(took.test.arguments[0]), at: t.before(took) };
        },
    },
    web: {
        // the connection reads the started channel off init_response
        started(t) {
            const a = t.one(t.nodes('AssignmentExpression', (n) => t.isPath(n.left, 'this.startedChannelId') &&
                n.right.type === 'MemberExpression' && n.right.property.name === 'startedChannelId'), 'startedChannelId read');
            return { res: t.name(a.right.object), at: t.replace(a) };
        },
        // the launch's channel id: upstream takes the started id only for a
        // launch with no session (and since 2.1.341 no spend tags, one branch
        // deeper); a rebuilt page has a session and takes it first. Matched as
        // the outermost choice holding both calls, not by its branches' order.
        adopt(t) {
            const has = (n, path) => t.nodes('CallExpression', (x) => t.isCall(x, path), n).length > 0;
            const both = (n) => n.type === 'ConditionalExpression' &&
                has(n, '*.takeStartedChannelId') && has(n, 'this.sessionId.peek');
            const c = t.one(t.nodes('ConditionalExpression', (n) => both(n) && !t.up(n, both)),
                'the launch channel id choice');
            return { at: t.before(c) };
        },
    },
};
