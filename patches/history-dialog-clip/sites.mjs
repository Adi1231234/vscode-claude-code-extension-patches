/* history-dialog-clip's site: the Session history dropdown's placement, one
   `let` that reads the anchor's rect (`<ref>.current?.getBoundingClientRect()`),
   the viewport width (`document.documentElement.clientWidth`) and builds the
   box's style from the rect (`<rect> ? {top: ...} : {}`). Found by those three
   reads, in any order; the declaration is replaced whole, so one that holds
   anything else is a miss rather than a guess. */
export default {
    web: {
        placement(t) {
            const decls = t.nodes('VariableDeclaration', (n) =>
                n.declarations.some((d) => t.isPath(d.init, 'document.documentElement.clientWidth')) &&
                n.declarations.some((d) => t.isCall(d.init, '*.current.getBoundingClientRect')));
            const decl = t.one(decls, 'the history dropdown placement');
            const by = (pred, what) => t.one(decl.declarations.filter(pred), what);
            const rect = by((d) => t.isCall(d.init, '*.current.getBoundingClientRect'), 'its anchor rect');
            const view = by((d) => t.isPath(d.init, 'document.documentElement.clientWidth'), 'its viewport width');
            const style = by((d) => d.init?.type === 'ConditionalExpression' && t.isPath(d.init.test, rect.id.name) &&
                t.keysOf(d.init.consequent).includes('top'), 'its box style');
            if (decl.declarations.length !== 3) t.miss('the placement declares more than the rect, the viewport and the style');
            return {
                rect: t.name(rect.id),
                ref: t.name(t.bare(t.bare(rect.init).callee).object.object),
                view: t.name(view.id),
                style: t.name(style.id),
                at: t.replace(decl),
            };
        },
    },
};
