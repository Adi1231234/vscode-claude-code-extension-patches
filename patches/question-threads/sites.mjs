/* question-threads' site: what the Questions view needs to draw Claude's
   messages with the app's own markdown, exactly as the chat draws them
   (runtime/app-markdown.js).

   - the markdown component: the one function component taking `content`,
     `context` and `links` (2.1.294 to 2.1.352 at least; the third prop it
     takes has been `isPartialText`, then `streaming`)
   - React's Component class: what the app's error boundaries (a static
     `getDerivedStateFromError`) all extend; the view's boundary extends it too
   - react-dom's client: the object every `<x>.createRoot(...)` is called on
   - the JSX factory the markdown component draws its own root with

   A getter for the four (app/expose.js) goes in after the top-level statement
   that holds the component, where every one of them is in scope: each must be
   bound at the top level, or the getter could not see it. */

/* The name a value is given, through any call wrapped around it (a memo). */
function named(t, v) {
    for (let n = v; n; n = n.parent) {
        const id = t.nameOf(n);
        if (id) return id.name;
        if (n.parent?.type !== 'CallExpression') break;
    }
    return t.miss('the markdown component has no name of its own');
}

/* Bound at the program's top level: a function or class declared there, or
   a `var` / `let` there (assigned later or not). */
function topLevel(t, name) {
    const at = (n) => n.parent?.type === 'Program';
    const found = t.nodes(['FunctionDeclaration', 'ClassDeclaration', 'VariableDeclarator'], (n) => n.id?.name === name &&
        (n.type === 'VariableDeclarator' ? at(n.parent) : at(n)));
    if (!found.length) t.miss(`${name} is not bound at the top level`);
    return name;
}

/* The statement directly under the program that holds n. */
function topStatement(n) {
    while (n.parent && n.parent.type !== 'Program') n = n.parent;
    return n;
}

export default {
    web: {
        markdown(t) {
            const md = t.one(t.componentsWith(['content', 'context', 'links']), 'the markdown component');
            const ret = md.body.body?.at(-1);
            const draw = t.isCall(ret?.argument) && t.bare(ret.argument);
            if (!draw || draw.callee.type !== 'Identifier') t.miss('the markdown component does not end by drawing its root');
            const bases = [...new Set(t.nodes(['ClassDeclaration', 'ClassExpression'], (c) => c.superClass?.type === 'Identifier' &&
                c.body.body.some((m) => m.static && t.keyOf(m) === 'getDerivedStateFromError')).map((c) => c.superClass.name))];
            const roots = [...new Set(t.calls('*.createRoot').map((c) => t.bare(c.callee).object)
                .map((o) => (o.type === 'Identifier' ? o.name : '')))];
            return {
                markdown: topLevel(t, named(t, md)),
                component: topLevel(t, t.one(bases, 'the class the error boundaries extend')),
                roots: topLevel(t, t.one(roots.filter(Boolean), 'the object createRoot is called on')),
                jsx: topLevel(t, draw.callee.name),
                at: t.after(topStatement(md)),
            };
        },
    },
};
