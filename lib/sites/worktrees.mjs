/* The extension's `git worktree list` helpers, shared by the patches that read
   them (worktree-list-fallback edits them, worktree-gone-history edits their
   callers): every named function that runs git with
   "worktree","list","--porcelain". It asks no question of its own. */
const isPorcelain = (t, a) => a.elements.some((e, i) => t.isString(e, 'worktree') &&
    t.isString(a.elements[i + 1], 'list') && t.isString(a.elements[i + 2], '--porcelain'));

export const listers = (t) => [...new Set(t.nodes('ArrayExpression', (n) => isPorcelain(t, n))
    .map((a) => t.up(a, t.isFunction)))].filter((f) => f?.id);

export default {};
