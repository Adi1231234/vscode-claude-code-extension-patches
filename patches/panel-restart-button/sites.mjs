/* panel-restart-button's host site: the getHtmlForWebview method, the one place
   that knows how a view was built. Its signature up to the body's `{` is the
   span the shape record goes after; the first six parameters are the webview,
   session, prompt and the three shape flags, in that order (a method's own
   parameters, so by position). Parameters added after the sixth (2.1.294's
   reopenedAfterRestart) are left out of the replay. Its header button is
   lib/sites/header.mjs.
   The first parameter was the webview up to 2.1.337; since 2.1.339 it is the
   view itself, destructured (`{webview: e, onDidDispose: t}`), and the method
   uses onDidDispose to release the session - so a replay must hand it the
   view. `renderWith` says which of the two the reload passes. */
function firstParam(t, p) {
    if (p.type === 'Identifier') return { webview: p.name, renderWith: 'webview' };
    if (p.type === 'ObjectPattern') return { webview: t.bound(p, 'webview'), renderWith: 'view' };
    return t.miss(`getHtmlForWebview's first parameter is a ${p.type}`);
}

export default {
    host: {
        render(t) {
            const fn = t.one(t.methods('getHtmlForWebview'), 'getHtmlForWebview').value;
            const def = fn.parent;
            if (fn.params.length < 6) t.miss(`getHtmlForWebview takes ${fn.params.length} parameters, not 6 or more`);
            const [sidebar, fullEditor, listOnly] = fn.params.slice(3, 6).map(t.name);
            const span = { start: def.start, end: fn.body.start + 1 };
            return {
                signature: t.src.slice(span.start, span.end),
                ...firstParam(t, fn.params[0]), sidebar, fullEditor, listOnly,
                at: t.replace(span),
            };
        },
    },
};
