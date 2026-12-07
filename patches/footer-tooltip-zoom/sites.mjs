/* footer-tooltip-zoom's sites: the footer tooltip's placement. It takes its
   host's offsetParent (`<r> = <o>?.offsetParent`), that box's rect
   (`<r>.getBoundingClientRect()`) and the bounds of what clips it, worked out by
   a helper from the same box (`<bounds>(<r>)`). Both reads are the two rects
   the fix converts; found by those calls inside the function that reads the
   offsetParent, with no distance or neighbouring statement spelled out. */
export default {
    web: {
        rects(t) {
            const hits = t.nodes('VariableDeclarator', (n) => n.id.type === 'Identifier' &&
                n.init?.type === 'ChainExpression' && t.isPath(n.init, '*.offsetParent')).flatMap((parent) => {
                const fn = t.up(parent, t.isFunction);
                const r = parent.id.name;
                const rect = t.calls(`${r}.getBoundingClientRect`, fn);
                const bounds = t.nodes('CallExpression', (n) => n.callee.type === 'Identifier' &&
                    n.arguments.length === 1 && t.isPath(n.arguments[0], r), fn);
                return rect.length === 1 && bounds.length === 1 ? [{ rect: rect[0], bounds: bounds[0] }] : [];
            });
            const { rect, bounds } = t.one(hits, 'the footer tooltip placement');
            return {
                rect: t.text(rect), rectAt: t.replace(rect),
                bounds: t.text(bounds), boundsAt: t.replace(bounds),
            };
        },
    },
};
