/* at-rest-metadata's site: upstream's "does this frame keep the turn over?"
   rule - the one function that answers a `result` frame from its `is_error`,
   and hands the state it was given back (`?<prev>:`) for the frames that keep it. */
const typeTest = (t, n, type) => n?.type === 'BinaryExpression' && n.operator === '===' &&
    t.isPath(n.left, '*.type') && t.isString(n.right, type);

function resultCase(t, fn) {
    const names = fn.params.map((p) => p.name);
    return fn.body.body.find((s) => s.type === 'IfStatement' && s.consequent.type === 'ReturnStatement' &&
        typeTest(t, s.test, 'result') && names.includes(s.test.left.object.name) &&
        t.find((m) => t.isPath(m, `${s.test.left.object.name}.is_error`), s.consequent).length);
}

export default {
    host: {
        rule(t) {
            const fn = t.one(t.functions((n) => n.body.type === 'BlockStatement' &&
                n.params.every((p) => p.type === 'Identifier') && resultCase(t, n)), 'the turn-state rule');
            const names = fn.params.map((p) => p.name);
            // the state handed back unchanged: a parameter returned as a conditional's branch
            const kept = new Set(t.nodes('ConditionalExpression', (n) => n.parent.type === 'ReturnStatement' &&
                n.consequent.type === 'Identifier' && names.includes(n.consequent.name), fn.body).map((n) => n.consequent.name));
            if (kept.size !== 1) t.miss(`the state the rule keeps: ${kept.size} candidates`);
            return { prev: [...kept][0], frame: resultCase(t, fn).test.left.object.name, at: t.at(fn.body.start + 1) };
        },
    },
};
