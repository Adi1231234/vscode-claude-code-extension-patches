/* worktree-history's site: the history list's own options - every object whose
   `dir` is `this.cwd` and that sets `includeWorktrees` - by key, whatever else
   it carries or in what order. `already` when every one of them is on. */
const isOn = (n) => n?.type === 'UnaryExpression' && n.operator === '!' && n.argument.value === 0;

export default {
    host: {
        include(t) {
            const opts = t.nodes('ObjectExpression', (n) => t.isPath(t.prop(n, 'dir')?.value, 'this.cwd') &&
                t.prop(n, 'includeWorktrees'));
            if (!opts.length) t.miss('includeWorktrees anchor not found');
            const off = opts.map((o) => t.prop(o, 'includeWorktrees').value).filter((v) => !isOn(v));
            return { already: !off.length, at: off.map((v) => t.replace(v)) };
        },
    },
};
