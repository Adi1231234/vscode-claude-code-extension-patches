/* reload-restore's site: inside setupPanel, right after the panel's own
   message listener, and the render call the recovery replays. */
export default {
    host: {
        listener(t) {
            const fn = t.one(t.methods('setupPanel'), 'setupPanel').value;
            const panel = t.name(fn.params[0]);
            const listen = t.one(t.find((n) => n.type === 'ExpressionStatement' &&
                t.isCall(n.expression, `${panel}.webview.onDidReceiveMessage`), fn.body), 'its message listener');
            const html = t.one(t.find((n) => n.type === 'AssignmentExpression' &&
                t.isPath(n.left, `${panel}.webview.html`) && t.isCall(n.right, 'this.getHtmlForWebview'), fn.body),
                'its render of the panel');
            const args = html.right.arguments;
            return {
                panel,
                htmlArgs: t.src.slice(args[0].start, args.at(-1).end),
                after: t.after(listen),
            };
        },
    },
};
