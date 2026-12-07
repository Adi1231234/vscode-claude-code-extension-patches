/* mcp-self-control's sites.
   launch: the hand-over to this.registerVSCodeMcpServerTools in launchClaude;
     the chat's channel id is the one name launchClaude asks this.channels.get
     for (one of its own parameters).
   zod: the getDiagnostics tool's registration (registerTool with the name
     "getDiagnostics", by its constant); its `uri` schema opens with the app's
     z.string(), `qe()` or `$1.string()`, under `.optional()...`. */
const isMethod = (t, n) => t.isFunction(n) && n.type !== 'ArrowFunctionExpression';

/* The innermost call of a chain like `a().optional().describe(...)`. */
function chainStart(t, n) {
    while (t.isCall(n) && n.callee.type === 'MemberExpression' && t.isCall(n.callee.object)) n = n.callee.object;
    return n;
}

export default {
    host: {
        launch(t) {
            const reg = t.one(t.calls('this.registerVSCodeMcpServerTools'), 'the claude-vscode tools hand-over');
            const arrow = reg.parent;
            if (arrow.type !== 'ArrowFunctionExpression' || arrow.params.length !== 1 ||
                !reg.arguments.some((a) => a.type === 'Identifier' && a.name === arrow.params[0].name)) {
                t.miss('the hand-over is not an arrow passing its server on');
            }
            const launch = t.up(arrow, (n) => isMethod(t, n));
            if (t.keyOf(launch?.parent) !== 'launchClaude') t.miss('the hand-over is not in launchClaude');
            const ids = [...new Set(t.calls('this.channels.get', launch.body).map((c) => c.arguments[0])
                .filter((a) => a?.type === 'Identifier').map((a) => a.name))];
            const own = launch.params.map((p) => (p.type === 'AssignmentPattern' ? p.left : p).name);
            const channel = t.one(ids.filter((x) => own.includes(x)), 'launchClaude\'s channel id');
            return { arg: arrow.params[0].name, channel, at: t.replace(arrow) };
        },
        zod(t) {
            const names = t.nodes('VariableDeclarator', (n) => n.id.type === 'Identifier' &&
                t.isString(n.init, 'getDiagnostics')).map((n) => n.id.name);
            const reg = t.one(t.calls('*.registerTool').filter((c) => c.arguments[0]?.type === 'Identifier' &&
                names.includes(c.arguments[0].name)), 'the getDiagnostics registration');
            const schema = t.prop(reg.arguments[1], 'inputSchema')?.value ?? t.miss('no inputSchema');
            const uri = t.prop(schema, 'uri')?.value ?? t.miss('no uri in the schema');
            const z = chainStart(t, uri);
            if (z === uri || z.arguments.length || !t.isPath(z.parent, '*.optional')) t.miss('the uri schema does not open with z.string().optional()');
            return { zod: t.text(z.callee), at: t.replace(z) };
        },
    },
};
