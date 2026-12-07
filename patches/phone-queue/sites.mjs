/* phone-queue's site: the env of the SDK options the chat spawn builds - the
   object that is given its `pathToClaudeCodeExecutable` - where `this` is still
   the panel's comms object (inside arrows only). Ours goes at the env object's
   end, so it wins; whatever upstream spreads into it is left as it is. */
const assigns = (t, path, root) => t.nodes('AssignmentExpression', (n) => n.operator === '=' &&
    t.isPath(n.left, path), root);

export default {
    host: {
        env(t) {
            const exec = t.one(assigns(t, '*.pathToClaudeCodeExecutable'), 'the spawn options\' executable');
            const o = t.name(exec.left.object);
            const method = t.up(exec, (n) => t.isFunction(n) && n.type !== 'ArrowFunctionExpression') ?? t.miss('no method');
            const env = t.one(assigns(t, `${o}.env`, method.body).filter((n) => n.right.type === 'ObjectExpression' &&
                t.up(n, (f) => t.isFunction(f) && f.type !== 'ArrowFunctionExpression') === method), `${o}.env`);
            // after its last property, with a comma only when there is one
            // before it: `{}` and a trailing `,` stay valid
            const last = env.right.properties.at(-1);
            return { at: t.at(last ? last.end : env.right.start + 1, 'left'), sep: last ? ',' : '' };
        },
    },
};
