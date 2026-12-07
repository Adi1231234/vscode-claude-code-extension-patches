/* panel-restart-button's host site: the getHtmlForWebview method, the one place
   that knows how a view was built. Its signature up to the body's `{` is the
   span the shape record goes after; the first six parameters are the webview,
   session, prompt and the three shape flags, in that order (a method's own
   parameters, so by position). Parameters added after the sixth (2.1.294's
   reopenedAfterRestart) are left out of the replay. Its header button is
   lib/sites/header.mjs. */
export default {
    host: {
        render(t) {
            const fn = t.one(t.methods('getHtmlForWebview'), 'getHtmlForWebview').value;
            const def = fn.parent;
            if (fn.params.length < 6) t.miss(`getHtmlForWebview takes ${fn.params.length} parameters, not 6 or more`);
            const [webview, , , sidebar, fullEditor, listOnly] = fn.params.slice(0, 6).map(t.name);
            const span = { start: def.start, end: fn.body.start + 1 };
            return {
                signature: t.src.slice(span.start, span.end),
                webview, sidebar, fullEditor, listOnly,
                at: t.replace(span),
            };
        },
    },
};
