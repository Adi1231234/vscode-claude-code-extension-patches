/* prompt-queue's sites.
   tryAgain (panel): the words the app's own "Try again" button sends after a
     failed connection (queue/network-retry.js sends the same, by itself). The
     button is the TryAgain component the panel exports for mods (a getter
     `TryAgain: () => <component>`, since 2.1.334). Its send() is given one of
     two texts (a short one when nothing has been answered yet); the words are
     the one its tooltip also names - the only name both the send argument
     and a template string of the component use - as the source of its string
     literal. Never the wording itself: a reworded text is still found, and
     sent as reworded. */
export default {
    web: {
        tryAgain(t) {
            const getters = t.objects(['TryAgain']).map((o) => t.prop(o, 'TryAgain').value)
                .filter((v) => v.type === 'ArrowFunctionExpression' && v.body.type === 'Identifier');
            const fnName = t.name(t.one(getters, 'the export of TryAgain').body);
            const fn = t.one(t.declarations(fnName), 'the TryAgain component');
            const send = t.one(t.calls('*.send', fn), 'the send() of TryAgain');
            const named = new Set(t.nodes('TemplateLiteral', () => true, fn)
                .flatMap((l) => l.expressions).filter((e) => e.type === 'Identifier').map((e) => e.name));
            const words = t.one(choices(t, fn, send.arguments[0]).filter((n) => named.has(n)), 'the words its tooltip names');
            const decl = t.one(t.declarations(words).filter((d) => d.init && t.isString(d.init)), 'the words\' declaration');
            return { text: t.text(decl.init) };
        },
    },
};

/* The names the send argument can stand for: itself, or both branches of the
   conditional it was given. */
function choices(t, fn, arg) {
    const name = t.name(arg);
    const local = t.declarations(name, fn);
    if (!local.length) return [name];
    const init = t.one(local, 'the send argument').init;
    if (init?.type !== 'ConditionalExpression') t.miss('the send argument is neither the words nor a choice of them');
    return [init.consequent, init.alternate].filter((b) => b.type === 'Identifier').map((b) => b.name);
}
