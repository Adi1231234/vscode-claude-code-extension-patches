/* The list sorts what it shows into the user's groups with one function, the
   one that answers `{grouped, ungrouped, archived}`, and draws every group,
   an empty one too (with "Drag sessions here"). On Starred an empty group is
   just a group with nothing starred in it, so its call gets wrapped: only
   groups holding a starred session are drawn there. */

const SORTED = ['grouped', 'ungrouped', 'archived'];
const isFunction = (n) => /^(Function|ArrowFunction)/.test(n.type);

/* The name the sorting function is bound to: the function returning an
   object with all three keys. */
function sorter(t) {
    const names = new Set(t.objects(SORTED)
        .filter((o) => o.type === 'ObjectExpression' && o.parent?.type === 'ReturnStatement')
        .map((o) => t.nameOf(t.up(o, isFunction))?.name).filter(Boolean));
    return t.one([...names], 'the function sorting sessions into groups');
}

export function groups(t, body) {
    const name = sorter(t);
    const call = t.one(t.nodes('CallExpression', (n) => n.callee?.type === 'Identifier' && n.callee.name === name, body),
        'the list sorting its sessions into groups');
    return { kind: 'groups', pos: call.start, at: t.replace(call), text: t.text(call) };
}
