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
            const arrow = t.one(t.find((n) => n.type === 'ArrowFunctionExpression' && n.params.length === 1 &&
                n.body.type === 'BinaryExpression' && n.body.operator === '!==' &&
                t.isPath(n.body.right, 'this.startedChat.channelId') &&
                t.isCall(n.parent, '*.filter'), initCase(t)), 'the channel sweep filter');
            return { id: t.name(arrow.params[0]), at: t.after(arrow.body) };
        },
        // the requests the old page left are cleared; the kept channel's are spared
        requestSweep(t) {
            const c = initCase(t);
            const clear = t.one(t.find((n) => n.type === 'ExpressionStatement' &&
                t.isCall(n.expression, 'this.outstandingRequests.clear'), c), 'outstandingRequests.clear()');
            const list = t.one(t.find((n) => n.type === 'VariableDeclarator' && n.init?.type === 'ArrayExpression' &&
                n.init.elements.some((e) => e?.type === 'SpreadElement' &&
                    t.isCall(e.argument, 'this.outstandingRequests.values')), c), 'the list of requests');
            return { list: t.name(list.id), at: t.before(clear) };
        },
        // init_response names the kept channel to the new page
        initResponse(t) {
            const o = t.one(t.find((n) => n.type === 'ObjectExpression' &&
                n.properties.some((p) => t.keyOf(p) === 'type' && t.isString(p.value, 'init_response')) &&
                t.keysOf(n).includes('startedChannelId')), 'the init_response object');
            const type = o.properties.findIndex((p) => t.keyOf(p) === 'type');
            return { at: t.before(o.properties[type + 1] ?? t.miss('nothing follows its type')) };
        },
        // launch_claude on the kept channel replays instead of starting a process
        launch(t) {
            const c = t.one(t.cases('launch_claude'), 'case "launch_claude"');
            const took = t.one(t.find((n) => n.type === 'IfStatement' && t.isCall(n.test, 'this.tookStartedChat'), c),
                'its tookStartedChat check');
            return { arg: t.text(took.test.arguments[0]), at: t.before(took) };
        },
    },
    web: {
        // the connection reads the started channel off init_response
        started(t) {
            const a = t.one(t.find((n) => n.type === 'AssignmentExpression' && t.isPath(n.left, 'this.startedChannelId') &&
                n.right.type === 'MemberExpression' && n.right.property.name === 'startedChannelId'), 'startedChannelId read');
            return { res: t.name(a.right.object), at: t.replace(a) };
        },
        // a launch with no session takes the started id; a rebuilt page too
        adopt(t) {
            const c = t.one(t.find((n) => n.type === 'ConditionalExpression' &&
                t.find((x) => x.type === 'CallExpression' && t.isCall(x, '*.takeStartedChannelId'), n.consequent).length &&
                t.find((x) => x.type === 'CallExpression' && t.isCall(x, 'this.sessionId.peek'), n.test).length),
                'the launch channel id choice');
            return { at: t.after(c.test) };
        },
    },
};
