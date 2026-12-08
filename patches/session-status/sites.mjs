/* session-status's sites.
   store: what the runtime calls on the session store, by member name - a
     release that renamed any would draw a button that cannot do what it says.
   learn: the header's Learn button, the child `<gate>(<ctx>.isOnboardingEnabled
     .value) && ... && <jsx>(<button>, {...})` of the header component (props
     sessions, context), replaced whole. Told by the onboarding flag it reads,
     not its label - directly, or (2.1.339) through a local the header works
     it out into first.
   banner: the error banner (props error, onStartNewConversation, ...), which
     returns `<jsx>("div", {className: <m>.errorBanner})`; the guard goes right
     before that return, with the value that decides whether "Start a new
     conversation" is offered (`<resume> && ...onAction: <onStartNewConversation>`). */
const METHODS = [['endProcess'], ['launchClaude', true], ['interrupt', true], ['openOutputPanel']];

export default {
    web: {
        store(t) {
            if (!t.nodes('PropertyDefinition', (n) => t.keyOf(n) === 'claudeChannelIdSignal').length) {
                t.miss('the session store has no claudeChannelIdSignal');
            }
            for (const [name, async] of METHODS) {
                if (!t.methods(name).some((m) => !async || m.value.async)) t.miss(`the session store has no ${name}()`);
            }
            return {};
        },
        learn(t) {
            const header = t.one(t.componentsWith(['sessions', 'context']).filter((f) =>
                t.find((n) => t.isPath(n, `${t.bound(f.params[0], 'context')}.isOnboardingEnabled.value`), f.body).length),
                'the header');
            const ctx = t.bound(header.params[0], 'context');
            const readsFlag = (root) => t.find((x) => t.isPath(x, `${ctx}.isOnboardingEnabled.value`), root).length > 0;
            /* Since 2.1.339 the gate is worked out first, into a local
               (`X = ... && <gate>(<ctx>.isOnboardingEnabled.value) && ...`),
               and the button is `X && <jsx>(...)`. */
            const gates = new Set(t.nodes('VariableDeclarator', (d) => d.id.type === 'Identifier' && d.init &&
                readsFlag(d.init), header.body).map((d) => d.id.name));
            const els = t.nodes('LogicalExpression', (n) => n.operator === '&&' &&
                n.parent.type === 'ArrayExpression' && t.isCall(n.right) && n.right.arguments[1]?.type === 'ObjectExpression' &&
                (readsFlag(n.left) || (n.left.type === 'Identifier' && gates.has(n.left.name))), header.body);
            const el = t.one(els, 'the Learn button');
            return {
                jsx: t.name(el.right.callee), button: t.name(el.right.arguments[0]),
                sessions: t.bound(header.params[0], 'sessions'), context: ctx, at: t.replace(el),
            };
        },
        banner(t) {
            const fn = t.one(t.componentsWith(['error', 'onStartNewConversation']).filter((f) =>
                f.type !== 'ArrowFunctionExpression'), 'the error banner');
            const start = t.bound(fn.params[0], 'onStartNewConversation');
            const ret = t.one(fn.body.body.filter((s) => s.type === 'ReturnStatement' && t.isCall(s.argument) &&
                t.isPath(t.prop(s.argument.arguments[1], 'className')?.value, '*.errorBanner')), 'its errorBanner return');
            const gates = t.nodes('LogicalExpression', (n) => n.operator === '&&' && n.left.type === 'Identifier' &&
                t.nodes('Property', (p) => t.keyOf(p) === 'onAction' && t.isPath(p.value, start), n.right).length, ret);
            return { resume: t.one([...new Set(gates.map((g) => g.left.name))], 'what offers a new conversation'), at: t.before(ret) };
        },
    },
};
