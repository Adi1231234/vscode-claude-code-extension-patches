/* phone-sessions-history's sites: every class member `includeProgrammaticSessions`
   that does not answer a plain yes (`!0`) - the editor's comms class, as a getter
   (2.1.3xx) or a field (2.1.294). The base class's own yes is left alone. */
const isTrue = (n) => n?.type === 'UnaryExpression' && n.operator === '!' && n.argument.type === 'Literal' && n.argument.value === 0;

export default {
    host: {
        overrides(t) {
            const members = t.nodes(['MethodDefinition', 'PropertyDefinition'], (n) =>
                (n.type === 'PropertyDefinition' || n.kind === 'get') && !n.static && t.keyOf(n) === 'includeProgrammaticSessions');
            const no = members.filter((n) => {
                if (n.type === 'PropertyDefinition') return !isTrue(n.value);
                const body = n.value.body.body;
                return !(body.length === 1 && body[0].type === 'ReturnStatement' && isTrue(body[0].argument));
            });
            if (!no.length) t.miss('the editor\'s includeProgrammaticSessions override not found');
            return no.map((n) => n.type === 'PropertyDefinition'
                ? { form: 'field', at: t.replace({ start: n.key.start, end: n.value.end }) }
                : { form: 'getter', at: t.replace(n) });
        },
    },
};
