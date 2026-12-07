/* input-usage's site: the module-level signal that holds the account's usage
   windows. The host's relay (`case "panel_usage_update"`) hands
   `<msg>.request.unifiedWindows` to a writer; the writer is that function's
   declaration, and the signal is the one it assigns (`<sig>.value = ...`),
   wherever in its body. The getter goes in right before the writer. */
export default {
    web: {
        windows(t) {
            const relay = t.one(t.cases('panel_usage_update'), 'case "panel_usage_update"');
            const call = t.one(t.nodes('CallExpression', (n) => n.callee.type === 'Identifier' &&
                t.isPath(n.arguments[0], '*.request.unifiedWindows'), relay), 'the relay\'s call to the writer');
            const name = call.callee.name;
            const writer = t.one(t.find((n) => (n.type === 'FunctionDeclaration' && n.id.name === name) ||
                (n.type === 'VariableDeclarator' && n.id.name === name && t.isFunction(n.init))), `the writer ${name}`);
            const sets = t.nodes('AssignmentExpression', (n) => n.left.type === 'MemberExpression' &&
                !n.left.computed && n.left.property.name === 'value' && n.left.object.type === 'Identifier', writer);
            const sig = t.one([...new Set(sets.map((a) => a.left.object.name))], 'the signal it writes');
            return { sig, at: t.before(t.statementOf(writer)) };
        },
    },
};
