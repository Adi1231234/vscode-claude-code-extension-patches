/* bidi-mark-strip's site: the Trojan-Source pass. It is the .replace() whose
   callback prints a character as escape text - a template that opens with
   `\u` - over a character class declared as a variable of its own. Found by
   that callback, an expression or a block body (2.1.334 / 2.1.333), however
   the code point is read (2.1.334 swapped codePointAt for a helper) and
   whatever wraps the .replace() (a recursive body up to 2.1.268, a deep-map
   callback since). The class also feeds two display forms whose callbacks
   print something else, so they are not it. The marks' own class goes in
   before the class's declaration (classDeclaration: inline or, since
   2.1.339, bare at the top), and the receiver drops them right before that
   .replace(). */
const printsEscape = (t, fn) => {
    const body = fn?.body?.type === 'BlockStatement' && fn.body.body.length === 1 &&
        fn.body.body[0].type === 'ReturnStatement' ? fn.body.body[0].argument : fn?.body;
    return t.isFunction(fn) && body?.type === 'TemplateLiteral' && body.quasis[0].value.cooked === '\\u';
};

export default {
    web: {
        sanitiser(t) {
            const call = t.one(t.nodes('CallExpression', (n) => t.isCall(n, '*.replace') &&
                n.arguments[0]?.type === 'Identifier' && printsEscape(t, n.arguments[1])), 'the escaping .replace()');
            const rx = call.arguments[0].name;
            return { decl: t.before(classDeclaration(t, rx).parent), recv: t.after(t.bare(call.callee).object) };
        },
    },
};

/* Where the class is declared: `var rx = /[...]/g` up to 2.1.337; since
   2.1.339 its module is a lazy init, so it is declared bare at the top
   (`var rx, ...;`) and the regex assigned inside the init. The marks' class
   goes before the top-level declaration either way, so it exists before
   anything that runs the init. */
function classDeclaration(t, rx) {
    const inline = t.nodes('VariableDeclarator', (n) => n.id.name === rx && n.init?.regex);
    if (inline.length) return t.one(inline, `the class ${rx}`);
    t.one(t.nodes('AssignmentExpression', (n) => n.left.type === 'Identifier' && n.left.name === rx &&
        n.right.regex), `the class ${rx}`);
    return t.one(t.nodes('VariableDeclarator', (n) => n.id.name === rx && !n.init &&
        n.parent.parent.type === 'Program'), `the top-level declaration of ${rx}`);
}
