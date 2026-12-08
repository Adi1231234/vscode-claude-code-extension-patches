/* worktree-list-fallback's sites: the extension's `git worktree list` helpers
   (one in each bundled copy of that code) - every named function that runs git
   with "worktree","list","--porcelain" - whose paths go through a mapper
   (`.map((x)=><map>(x.slice(9)))`) and whose catch answers nothing. The catch
   is replaced; the cwd is the parameter the git call is given as its `cwd`
   (directly, or as the fallback of a `??`). */
import { listers } from '../../lib/sites/worktrees.mjs';

/* `.map((x)=><map>(x.slice(9)))`: the mapper a listed path goes through. */
export function mapperIn(t, root) {
    const maps = t.calls('*.map', root).map((c) => c.arguments[0]).filter((f) => f?.type === 'ArrowFunctionExpression' &&
        f.params.length === 1 && t.isCall(f.body) && f.body.callee.type === 'Identifier' &&
        t.isCall(f.body.arguments[0], `${f.params[0].name}.slice`));
    return maps.length === 1 ? maps[0].body.callee.name : undefined;
}

/* The parameter a `cwd` value names: the parameter itself, or, since 2.1.339
   (`cwd: o?.cwd ?? e`), the one it falls back to. */
function paramOf(fn, v) {
    const id = v?.type === 'LogicalExpression' && v.operator === '??' ? v.right : v;
    return id?.type === 'Identifier' && fn.params.some((x) => x.name === id.name) ? id.name : undefined;
}

const answersNothing =(h) => h && !h.param && h.body.body.length === 1 && h.body.body[0].type === 'ReturnStatement' &&
    h.body.body[0].argument?.type === 'ArrayExpression' && !h.body.body[0].argument.elements.length;

export default {
    host: {
        listers(t) {
            const found = listers(t).flatMap((fn) => {
                const tries = t.nodes('TryStatement', (n) => answersNothing(n.handler) &&
                    t.up(n, t.isFunction) === fn, fn.body);
                if (tries.length !== 1) return [];
                const map = mapperIn(t, tries[0].block);
                const cwd = t.nodes('Property', (p) => t.keyOf(p) === 'cwd' && paramOf(fn, p.value), tries[0].block);
                return map && cwd.length === 1 ? [{ cwd: paramOf(fn, cwd[0].value), map, at: t.replace(tries[0].handler) }] : [];
            });
            if (!found.length) t.miss('git worktree list helper with an empty catch not found');
            return found;
        },
    },
};
