/* The panel header's Session history + New session pair, where patches put a
   header icon button of their own (panel-restart-button, created-files before
   Session history; header-fit's overflow button before New session).

   New session is the icon button whose onClick opens a new conversation tab or
   else creates a session (`<ctx>.startNewConversationTab()`,
   `<store>.createSession()`); Session history is the icon button right before
   it in the same row. Neither is told by its label, so 2.1.334's wrapper around
   Session history (a component of its own taking a `sessions` prop) does not
   move it. The icon-button component comes from New session. */
function newSession(t) {
    const calls = t.nodes('CallExpression', (n) => n.arguments[1]?.type === 'ObjectExpression' &&
        t.keysOf(n.arguments[1]).includes('ariaLabel') && opensSession(t, t.prop(n.arguments[1], 'onClick')?.value));
    return t.one(calls, 'the New session button');
}

const opensSession = (t, fn) => t.isFunction(fn) &&
    t.calls('*.startNewConversationTab', fn).length === 1 && t.calls('*.createSession', fn).length === 1;

export default {
    web: {
        newSession(t) {
            const call = newSession(t);
            return { jsx: t.name(call.callee), button: t.name(call.arguments[0]), at: t.before(call) };
        },
        history(t) {
            const call = newSession(t);
            const row = call.parent.type === 'ArrayExpression' ? call.parent.elements : [];
            const prev = row[row.indexOf(call) - 1];
            const props = t.isCall(prev) ? prev.arguments[1] : undefined;
            if (!['ref', 'ariaLabel', 'onClick'].every((k) => t.keysOf(props).includes(k))) {
                t.miss('no icon button right before New session');
            }
            if (t.name(prev.callee) !== t.name(call.callee)) t.miss('the two buttons are drawn by different factories');
            const onClick = t.prop(call.arguments[1], 'onClick').value;
            return {
                factory: t.name(call.callee),
                button: t.name(call.arguments[0]),
                context: t.name(t.bare(t.calls('*.startNewConversationTab', onClick)[0].callee).object),
                store: t.name(t.bare(t.calls('*.createSession', onClick)[0].callee).object),
                at: t.before(prev),
            };
        },
    },
};
