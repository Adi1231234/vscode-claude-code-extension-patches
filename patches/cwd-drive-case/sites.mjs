/* cwd-drive-case's sites: the cwd of the options the panel launches every chat
   with - the one object that carries `onUserDialog` beside `cwd`, `resume` and
   `canUseTool` (the SDK's own copy of those options has no onUserDialog) - and
   the cwd of the start folder spread into it when trust is withheld (2.1.330+),
   which resets additionalDirectories with it. A lone `...x&&{cwd:x}` (2.1.337,
   the home folder) was never rewritten and is left alone. */
export default {
    host: {
        cwds(t) {
            const o = t.one(t.objects(['cwd', 'resume', 'canUseTool', 'onUserDialog'])
                .filter((n) => n.type === 'ObjectExpression'), 'the launch options');
            const spread = o.properties.filter((p) => p.type === 'SpreadElement')
                .map((p) => p.argument.type === 'LogicalExpression' ? p.argument.right : null)
                .filter((n) => ['cwd', 'additionalDirectories'].every((k) => t.keysOf(n).includes(k)));
            return [t.prop(o, 'cwd'), ...spread.map((n) => t.prop(n, 'cwd'))].map((p) => ({
                value: t.text(p.value),
                at: t.replace(p.value),
            }));
        },
    },
};
