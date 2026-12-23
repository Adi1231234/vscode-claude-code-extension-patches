/* launch-args' site: the end of the chat spawn's `extraArgs` (the one that
   carries "replay-user-messages", as lib/sites/mods.mjs finds it), and the
   name of the session the same launch options resume. Both sit in the one
   options object every panel chat is started with, so the name is in scope
   where the spread goes. */
export default {
    host: {
        spawn(t) {
            const o = t.one(t.nodes('ObjectExpression', (n) => t.keyOf(n.parent) === 'extraArgs' &&
                t.keysOf(n).includes('replay-user-messages')), 'the chat spawn\'s extraArgs');
            const resume = t.prop(o.parent.parent, 'resume') ?? t.miss('no resume beside extraArgs');
            return { resume: t.name(resume.value), at: t.after(o.properties.at(-1)) };
        },
    },
};
