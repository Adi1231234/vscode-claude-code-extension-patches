/* worktree-gone-history's sites: every `await <lister>(<repo>)` (a function that
   runs `git worktree list --porcelain`) whose answer is read as "the repo's
   other worktrees" - its loop skips <repo> itself (`<x>===<repo>` -> continue),
   or its length is checked for nothing but the main checkout (`.length<=1`).
   The trust check that a path really is a registered worktree skips nothing
   of the sort, and is left alone. Kinds, by where the answer goes:
     history list - held in a variable whose length is checked
     lookup       - looped over straight from the call
     candidates   - held in a variable that is looped over */
import { listers } from '../../lib/sites/worktrees.mjs';

const skipsItself = (t, loop, repo) => loop.left.type === 'VariableDeclaration' &&
    t.nodes('IfStatement', (n) => n.consequent.type === 'ContinueStatement' &&
        n.test.type === 'BinaryExpression' && n.test.operator === '===' &&
        [n.test.left, n.test.right].every((s) => s.type === 'Identifier') &&
        [n.test.left.name, n.test.right.name].sort().join() ===
            [loop.left.declarations[0].id.name, repo].sort().join(), loop.body).length > 0;

function kindOf(t, call, repo) {
    const p = call.parent.parent;
    if (p.type === 'ForOfStatement' && p.right === call.parent) return skipsItself(t, p, repo) ? 'lookup' : null;
    // held in a variable: assigned (`w = await L(r)`) or declared (`let w = await L(r)`)
    const id = p.type === 'AssignmentExpression' && p.right === call.parent ? p.left :
        p.type === 'VariableDeclarator' && p.init === call.parent ? p.id : null;
    if (id?.type !== 'Identifier') return null;
    const held = id.name;
    const fn = t.up(call, t.isFunction);
    const short = t.nodes('BinaryExpression', (n) => n.operator === '<=' && t.isPath(n.left, `${held}.length`) &&
        n.right.type === 'Literal' && n.right.value === 1, fn.body);
    if (short.length) return 'history list';
    const loops = t.nodes('ForOfStatement', (n) => n.right.type === 'Identifier' && n.right.name === held, fn.body);
    return loops.some((l) => skipsItself(t, l, repo)) ? 'candidates' : null;
}

export default {
    host: {
        calls(t) {
            const names = listers(t).map((f) => f.id.name);
            if (!names.length) t.miss('git worktree list helper not found');
            const found = t.nodes('CallExpression', (n) => n.callee.type === 'Identifier' && names.includes(n.callee.name) &&
                n.arguments.length === 1 && n.arguments[0].type === 'Identifier' && n.parent.type === 'AwaitExpression')
                .map((c) => ({ kind: kindOf(t, c, c.arguments[0].name), f: c.callee.name, a: c.arguments[0].name, at: t.replace(c.parent) }))
                .filter((s) => s.kind);
            if (!found.length) t.miss('no call reads the worktree list as the repo\'s other worktrees');
            return found;
        },
    },
};
