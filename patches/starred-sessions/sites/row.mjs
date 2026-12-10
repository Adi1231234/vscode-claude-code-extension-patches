/* One row of the session list and the hover actions it draws
   (`<span className=*.sessionActions>[rename, archive, unarchive]`). The row
   is the component that takes a session, a rename state and a highlight and
   draws those actions: its other props changed shape in 2.1.341 (callbacks
   became `can*` flags and an actions ref). The star goes in first, built by
   the same factory and class map, and described by the row name the app's own
   actions point at, where they point at one (not before 2.1.333). */
const actionsOf = (t, fn) => t.nodes('ObjectExpression', (o) =>
    t.isPath(t.prop(o, 'className')?.value, '*.sessionActions') &&
    t.prop(o, 'children')?.value.type === 'ArrayExpression', fn.body);

export function row(t) {
    const fn = t.one(t.componentsWith(['session', 'isRenaming', 'isHighlighted'])
        .filter((f) => actionsOf(t, f).length), 'the session row');
    const actions = t.one(actionsOf(t, fn), 'the row\'s hover actions');
    const list = t.prop(actions, 'children').value;
    const buttons = t.nodes('CallExpression', (n) => t.isString(n.arguments[0], 'span') &&
        n.arguments[1]?.type === 'ObjectExpression' && t.isString(t.prop(n.arguments[1], 'role')?.value, 'button'), list);
    if (!buttons.length) t.miss('the row\'s actions have no button');
    const described = t.prop(buttons[0].arguments[1], 'aria-describedby');
    return {
        session: t.bound(fn.params[0], 'session'),
        jsx: t.name(buttons[0].callee),
        css: t.name(t.prop(actions, 'className').value.object),
        describedBy: described ? t.text(described.value) : 'void 0',
        edits: [{ kind: 'row', pos: list.start + 1, at: t.at(list.start + 1) }],
    };
}
