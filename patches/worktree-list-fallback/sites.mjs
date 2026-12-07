/* worktree-list-fallback's sites: the extension's `git worktree list` helpers
   (one in each bundled copy of that code) - every named function that runs git
   with "worktree","list","--porcelain" - whose paths go through a mapper
   (`.map((x)=><map>(x.slice(9)))`) and whose catch answers nothing. The catch
   is replaced; the cwd is what the git call is given as its `cwd`. */
const isPorcelain = (t, a) => a.type === 'ArrayExpression' && a.elements.some((e, i) => t.isString(e, 'worktree') &&
    t.isString(a.elements[i + 1], 'list') && t.isString(a.elements[i + 2], '--porcelain'));

/* Every named function that lists the repo's worktrees (also read by worktree-gone-history). */
export const listers = (t) => [...new Set(t.nodes('ArrayExpression', (n) => isPorcelain(t, n)).map((a) => t.up(a, t.isFunction)))]
    .filter((f) => f?.id);

/* `.map((x)=><map>(x.slice(9)))`: the mapper a listed path goes through. */
function mapperIn(t, root) {
    const maps = t.calls('*.map', root).map((c) => c.arguments[0]).filter((f) => f?.type === 'ArrowFunctionExpression' &&
        f.params.length === 1 && t.isCall(f.body) && f.body.callee.type === 'Identifier' &&
        t.isCall(f.body.arguments[0], `${f.params[0].name}.slice`));
    return maps.length === 1 ? maps[0].body.callee.name : undefined;
}

const answersNothing = (h) => h && !h.param && h.body.body.length === 1 && h.body.body[0].type === 'ReturnStatement' &&
    h.body.body[0].argument?.type === 'ArrayExpression' && !h.body.body[0].argument.elements.length;

export default {
    host: {
        listers(t) {
            const found = listers(t).flatMap((fn) => {
                const tries = t.nodes('TryStatement', (n) => answersNothing(n.handler) &&
                    t.up(n, t.isFunction) === fn, fn.body);
                if (tries.length !== 1) return [];
                const map = mapperIn(t, tries[0].block);
                const cwd = t.nodes('Property', (p) => t.keyOf(p) === 'cwd' && p.value.type === 'Identifier' &&
                    fn.params.some((x) => x.name === p.value.name), tries[0].block);
                return map && cwd.length === 1 ? [{ cwd: cwd[0].value.name, map, at: t.replace(tries[0].handler) }] : [];
            });
            if (!found.length) t.miss('git worktree list helper with an empty catch not found');
            return found;
        },
    },
};
