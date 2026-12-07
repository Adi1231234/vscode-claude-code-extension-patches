/* Every chat surface's webview message listener (lib/Patch.ps1,
   Add-WebviewMessageHook): `<view>.webview.onDidReceiveMessage(<arrow>)`, the
   arrow wrapped in a helper call or not, whose body hands the message to a
   comms object (`<comms>?.fromClient(<msg>)`). The doc preview's listener has
   no comms and is not one. A hook goes right after the arrow's `{`. */
export default {
    host: {
        listeners(t) {
            const out = [];
            for (const call of t.calls('*.webview.onDidReceiveMessage')) {
                let cb = call.arguments[0];
                if (t.isCall(cb) && cb.arguments.length === 1) cb = cb.arguments[0];
                if (cb?.type !== 'ArrowFunctionExpression' || cb.params.length !== 1 || cb.body.type !== 'BlockStatement') continue;
                const msg = t.name(cb.params[0]);
                const hand = t.calls('*.fromClient', cb.body).find((c) => t.isPath(c.arguments[0], msg));
                // the view is a plain variable; one on `this.x.webview` is skipped, not fatal to the rest
                const view = t.bare(call.callee).object.object;
                if (!hand || view.type !== 'Identifier') continue;
                out.push({
                    wv: view.name,
                    msg,
                    comms: t.text(t.bare(hand.callee).object),
                    at: t.at(cb.body.start + 1, 'left'),
                });
            }
            return out.length ? out : t.miss('no chat surface listener');
        },
    },
};
