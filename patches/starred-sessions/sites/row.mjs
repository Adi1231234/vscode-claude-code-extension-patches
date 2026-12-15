/* One row of the session list and the hover actions it draws
   (`<span className=*.sessionMeta>[time, shown && <span
   className=*.sessionActions>[rename, archive, unarchive]>]`). The row is the
   component that takes a session, a rename state and a highlight and draws
   those actions: its other props changed shape in 2.1.341 (callbacks became
   `can*` flags and an actions ref).

   The star goes in just before the meta, as an actions group of its own:
   inside the meta the time and the actions share one cell, so a star kept in
   view there would sit on the time. It is built by the same factory and class
   map, and described by the row name the app's own actions point at, where
   they point at one (not before 2.1.333).

   The app draws its actions on a condition, `!renaming && ... && hovered &&
   (canRename || ...)`, whose `hovered` turns true the first time the pointer
   or the focus reaches the row (the row's `onMouseOver: hovered ? void 0 :
   ...`): a row nobody pointed at has no actions at all. A starred row shows
   its star from the start, so the star is drawn on the rest of the condition
   and is told `hovered` (runtime/ui.js). */
const actionsOf = (t, fn) => t.nodes('ObjectExpression', (o) =>
    t.isPath(t.prop(o, 'className')?.value, '*.sessionActions') &&
    t.prop(o, 'children')?.value.type === 'ArrayExpression', fn.body);

/* The parts of `a && b && c`, in order. */
const andParts = (n) => n.type === 'LogicalExpression' && n.operator === '&&' ? [...andParts(n.left), ...andParts(n.right)] : [n];

/* The row's first-hover flag: the test of its `onMouseOver: flag ? void 0 : ...`. */
function hoverFlagOf(t, fn) {
    const over = t.nodes('Property', (p) => t.keyOf(p) === 'onMouseOver' &&
        p.value.type === 'ConditionalExpression' && p.value.test.type === 'Identifier', fn.body);
    return over.length === 1 ? over[0].value.test.name : null;
}

/* When the star is drawn, and the flag it is told: the app's condition for
   its actions (the left of `condition && <actions>`) without the first-hover
   flag. A row with no such flag draws its actions from the start. */
function conditionOf(t, fn, call) {
    const p = call.parent;
    const parts = p.type === 'LogicalExpression' && p.operator === '&&' && p.right === call ? andParts(p.left) : [];
    const flag = hoverFlagOf(t, fn);
    const rest = parts.filter((n) => !(n.type === 'Identifier' && n.name === flag));
    const hovered = flag && rest.length < parts.length ? flag : '!0';
    return { ready: rest.length ? rest.map((n) => '(' + t.text(n) + ')').join('&&') : '!0', hovered };
}

export function row(t) {
    const fn = t.one(t.componentsWith(['session', 'isRenaming', 'isHighlighted'])
        .filter((f) => actionsOf(t, f).length), 'the session row');
    const actions = t.one(actionsOf(t, fn), 'the row\'s hover actions');
    const list = t.prop(actions, 'children').value;
    const buttons = t.nodes('CallExpression', (n) => t.isString(n.arguments[0], 'span') &&
        n.arguments[1]?.type === 'ObjectExpression' && t.isString(t.prop(n.arguments[1], 'role')?.value, 'button'), list);
    if (!buttons.length) t.miss('the row\'s actions have no button');
    const meta = t.up(actions.parent, (o) => o.type === 'ObjectExpression' &&
        t.isPath(t.prop(o, 'className')?.value, '*.sessionMeta')) ?? t.miss('the row\'s actions are in no meta');
    if (meta.parent.parent?.type !== 'ArrayExpression') t.miss('the row\'s meta is no child of the row');
    const described = t.prop(buttons[0].arguments[1], 'aria-describedby');
    const { ready, hovered } = conditionOf(t, fn, actions.parent);
    return {
        session: t.bound(fn.params[0], 'session'),
        jsx: t.name(buttons[0].callee),
        css: t.name(t.prop(actions, 'className').value.object),
        describedBy: described ? t.text(described.value) : 'void 0',
        ready,
        hovered,
        edits: [{ kind: 'row', pos: meta.parent.start, at: t.before(meta.parent) }],
    };
}
