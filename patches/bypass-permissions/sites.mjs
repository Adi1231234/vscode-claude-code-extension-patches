/* bypass-permissions' sites.
   seed (panel): the session store's `permissionMode` field, a signal made with
     one seed ("default" up to 2.1.221, `void 0` since) - the whole field, from
     its key to the signal call. `already` when it seeds bypassPermissions.
   initial (host): getInitialPermissionMode, by name - its head up to the `{`
     that opens its body, whatever its body holds. */
export default {
    web: {
        seed(t) {
            const f = t.one(t.nodes('PropertyDefinition', (n) => !n.static && t.keyOf(n) === 'permissionMode' &&
                t.isCall(n.value) && n.value.callee.type === 'Identifier' && n.value.arguments.length <= 1),
            'the permissionMode signal');
            return {
                fn: f.value.callee.name,
                already: t.isString(f.value.arguments[0], 'bypassPermissions'),
                at: t.replace({ start: f.key.start, end: f.value.end }),
            };
        },
    },
    host: {
        initial(t) {
            const m = t.one(t.methods('getInitialPermissionMode'), 'getInitialPermissionMode()');
            if (m.value.body.type !== 'BlockStatement') t.miss('getInitialPermissionMode() has no block body');
            return { at: t.replace({ start: m.key.start, end: m.value.body.start + 1 }) };
        },
    },
};
