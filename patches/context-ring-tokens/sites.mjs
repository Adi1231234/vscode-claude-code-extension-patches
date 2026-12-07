/* context-ring-tokens' site: the footer's context ring, two components.
   The gate takes the token count and the gauge's full mark (props usedTokens,
   contextWindow) and renders the button with only a percentage
   (`<jsx>(<button>, {percentageUsed: ...})`): __ccTokens goes in before that
   prop. The button (props percentageUsed, ...) takes __ccTokens; the child
   that draws the ring (`children: ...`, the old ring drawn with
   `{percentage: <pct>}`, a new-look branch around it since 2.1.334) gets the
   label beside it; and its tooltip text, a template of
   `Math.round(<left>)`, carries the numbers. Found by those props and keys,
   whatever other props come and go (the gate's onCompact / threshold). */
const fnName = (t, f) => (f.id ? f.id.name : f.parent.type === 'VariableDeclarator' ? f.parent.id.name : undefined);

export default {
    web: {
        ring(t) {
            const gates = t.componentsWith(['usedTokens', 'contextWindow']).flatMap((g) => t.find((n) =>
                n.type === 'CallExpression' && n.arguments[0]?.type === 'Identifier' &&
                t.keysOf(n.arguments[1]).includes('percentageUsed'), g.body).map((call) => ({ g, call })));
            const { g, call } = t.one(gates, 'the context ring gate');
            const name = call.arguments[0].name;
            const button = t.one(t.componentsWith(['percentageUsed']).filter((f) => fnName(t, f) === name), `the ring button ${name}`);
            const pct = t.bound(button.params[0], 'percentageUsed');
            const old = t.one(t.nodes('ObjectExpression', (n) => t.isPath(t.prop(n, 'percentage')?.value, pct) &&
                t.isCall(n.parent), button.body), 'the ring it draws');
            const child = t.up(old, (p) => p.type === 'Property' && t.keyOf(p) === 'children') ?? t.miss('the ring is no child');
            const tip = t.one(t.nodes('Property', (n) => t.keyOf(n) === 'text' && n.value.type === 'TemplateLiteral' &&
                n.value.expressions.some((e) => t.isCall(e, 'Math.round')), button.body), 'the ring\'s tooltip text');
            const left = tip.value.expressions.find((e) => t.isCall(e, 'Math.round')).arguments[0];
            return {
                used: t.bound(g.params[0], 'usedTokens'), full: t.bound(g.params[0], 'contextWindow'),
                jsx: t.name(call.callee), button: name, ring: t.text(child.value), left: t.name(left),
                pass: t.before(t.prop(call.arguments[1], 'percentageUsed')),
                param: t.before(t.prop(button.params[0], 'percentageUsed')),
                child: t.replace(child.value),
                tip: t.replace(tip.value),
            };
        },
    },
};
