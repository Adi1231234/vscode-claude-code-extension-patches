/* panel-settings' site: the input footer, by its props (session, mode,
   availablePermissionModes) - named function or not, wrapped or not - and the
   flex spacer it draws, where the gear goes after. */
export default {
    web: {
        footer(t) {
            const fn = t.one(t.componentsWith(['session', 'mode', 'availablePermissionModes']), 'the input footer');
            const spacer = t.first(t.find((n) => n.type === 'CallExpression' && t.isString(n.arguments[0], 'div') &&
                n.arguments[1]?.type === 'ObjectExpression' && t.isPath(t.prop(n.arguments[1], 'className')?.value, '*.spacer'),
                fn.body), 'its spacer');
            return {
                session: t.bound(fn.params[0], 'session'),
                jsx: t.name(spacer.callee),
                css: t.name(t.prop(spacer.arguments[1], 'className').value.object),
                at: t.after(spacer),
            };
        },
    },
};
