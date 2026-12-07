/* message-time's sites.
   predicate: the app's time getter returns a row's createdAt unless the row is
     refused by one predicate (`!<pred>(<row>)`) or still streaming (a block
     with isPartial); the predicate's declaration is the site, the early answer
     goes right after its `{`.
   fold: the synthetic row a run of Read calls is folded into (2.1.292+), built
     by the function that also builds the folded call's input (`{fileReads:
     ...}`): `new <Row>("assistant", <blocks>, {uuid, hiddenFromChat:
     <first of rows>.hiddenFromChat})`. createdAt goes after hiddenFromChat. The
     first row is `<rows>[0]` up to 2.1.332 and `<at>(<rows>, 0)` since 2.1.334.
     A bundle that builds no such input folds nothing: { folds: false }. */
const isPartialCheck = (t, n) => t.isCall(n, '*.content.some') && n.arguments[0]?.type === 'ArrowFunctionExpression' &&
    t.isPath(n.arguments[0].body, `${n.arguments[0].params[0]?.name}.isPartial`);

/* `<rows>[0]` or `<at>(<rows>, 0)`: the rows array. */
function firstOf(t, n) {
    if (n?.type === 'MemberExpression' && n.computed && n.property.value === 0) return t.name(n.object);
    if (t.isCall(n) && n.arguments.length === 2 && n.arguments[1].value === 0) return t.name(n.arguments[0]);
    return t.miss('hiddenFromChat is not read from the first folded row');
}

export default {
    web: {
        predicate(t) {
            /* From each `return <x>.createdAt` out to the functions around it that take <x>. */
            const around = new Set();
            for (const r of t.nodes('ReturnStatement', (x) => t.isPath(x.argument, '*.createdAt'))) {
                const x = t.bare(r.argument).object;
                for (let f = t.up(r, t.isFunction); f; f = t.up(f, t.isFunction))
                    if (x.type === 'Identifier' && f.params.length === 1 && f.params[0].name === x.name) around.add(f);
            }
            const getters = [...around].filter((n) => t.nodes('CallExpression', (x) => isPartialCheck(t, x) &&
                t.isPath(t.bare(x.callee).object.object, n.params[0].name), n.body).length);
            const getter = t.one(getters, 'the message-time getter');
            const row = getter.params[0].name;
            const refused = t.one([...new Set(t.nodes('UnaryExpression', (n) => n.operator === '!' &&
                t.isCall(n.argument) && n.argument.callee.type === 'Identifier' && n.argument.arguments.length === 1 &&
                t.isPath(n.argument.arguments[0], row), getter.body).map((n) => n.argument.callee.name))], 'its predicate');
            const pred = t.one(t.nodes('FunctionDeclaration', (n) => n.id.name === refused), `the predicate ${refused}`);
            return { pred: refused, msg: t.name(pred.params[0]), at: t.at(pred.body.start + 1) };
        },
        fold(t) {
            const inputs = t.objects(['fileReads']).filter((o) => o.type === 'ObjectExpression');
            if (!inputs.length) return { folds: false };
            const builder = t.one([...new Set(inputs.map((o) => t.up(o, t.isFunction)))], 'the folded reads builder');
            const row = t.one(t.nodes('NewExpression', (n) => t.isString(n.arguments[0], 'assistant') &&
                t.keysOf(n.arguments[2]).includes('hiddenFromChat'), builder), 'the folded reads row');
            const hidden = t.prop(row.arguments[2], 'hiddenFromChat');
            if (!t.isPath(hidden.value, '*.hiddenFromChat')) t.miss('hiddenFromChat is not a row\'s own');
            return { folds: true, rows: firstOf(t, t.bare(hidden.value).object), at: t.after(hidden) };
        },
    },
};
