/* electron-run-as-node's sites: every env the extension builds from
   process.env for a child process, found by what it is made of - never by the
   statements around it. Each one is optional; the patch takes whichever it finds. */
const isProcessEnv = (t, n) => n?.type === 'SpreadElement' && t.isPath(n.argument, 'process.env');
/* `{...process.env}` and nothing else */
const isEnvCopy = (t, n) => n?.type === 'ObjectExpression' && n.properties.length === 1 && isProcessEnv(t, n.properties[0]);
const ownBody = (t, fn) => (n) => t.up(n, t.isFunction) === fn;

/* Since 2.1.339 upstream does the builder's part itself: the builder takes its
   env from a call to a function that copies process.env and deletes
   ELECTRON_RUN_AS_NODE from the copy. Then there is nothing to add there. */
function takesCleanCopy(t, fn) {
    const called = t.nodes('VariableDeclarator', (n) => n.init?.type === 'CallExpression' &&
        n.init.callee.type === 'Identifier' && ownBody(t, fn)(n), fn.body).map((n) => n.init.callee.name);
    return called.some((name) => t.declarations(name).some((f) => f.type === 'FunctionDeclaration' &&
        t.nodes('VariableDeclarator', (n) => isEnvCopy(t, n.init), f.body).some((copy) =>
            t.nodes('UnaryExpression', (u) => u.operator === 'delete' &&
                t.isPath(u.argument, `${copy.id.name}.ELECTRON_RUN_AS_NODE`), f.body).length > 0)));
}

export default {
    host: {
        /* The env builder that reads the "environmentVariables" setting and copies
           process.env into a local: the delete goes after that declaration. */
        builder(t) {
            const fns = [...new Set(t.strings('environmentVariables').map((s) => t.up(s, t.isFunction)).filter(Boolean))];
            const decls = fns.flatMap((fn) => t.nodes('VariableDeclarator', (n) =>
                isEnvCopy(t, n.init) && ownBody(t, fn)(n), fn.body));
            if (!decls.length && fns.some((fn) => takesCleanCopy(t, fn))) return { upstream: true };
            const d = t.one(decls, 'the environmentVariables env builder');
            return { env: t.name(d.id), at: t.after(d.parent) };
        },
        /* The SDK transport's `env = {...process.env}` default, in its options pattern. */
        defaults(t) {
            const list = t.nodes('AssignmentPattern', (n) => t.keyOf(n.parent) === 'env' &&
                n.parent.parent?.type === 'ObjectPattern' && isEnvCopy(t, n.right));
            if (!list.length) t.miss('no env default of process.env');
            return list.map((n) => ({ at: t.replace(n.right) }));
        },
        /* `{...process.env,...<x>.env}`: numbered by distinct text, in source order. */
        merges(t) {
            const list = t.nodes('ObjectExpression', (n) => n.properties.length === 2 &&
                isProcessEnv(t, n.properties[0]) && n.properties[1].type === 'SpreadElement' &&
                t.isPath(n.properties[1].argument, '*.env') && n.properties[1].argument.object.type === 'Identifier')
                .sort((a, b) => a.start - b.start);
            if (!list.length) t.miss('no process.env spread merged with an env');
            const seen = [];
            return list.map((n) => {
                const text = t.text(n);
                if (!seen.includes(text)) seen.push(text);
                return { extra: t.text(n.properties[1].argument), n: seen.indexOf(text) + 1, at: t.replace(n) };
            });
        },
    },
};
