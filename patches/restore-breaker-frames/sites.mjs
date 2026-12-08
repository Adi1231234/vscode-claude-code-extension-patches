/* restore-breaker-frames' site: the restore breaker's frame wait. The breaker
   (2.1.301) is the function that records an open as unfinished
   (`<store>.update({unfinishedOpen: ...})`); the wait is the default of its
   parameter that settles an open (`<settle> = <wait>`), a function declared
   on its own. It is replaced whole, so it must be only what the fix replaces:
   two animation frames, or none when the document is hidden, then a timeout
   on its callback - nothing else called in it, or it is a miss. A bundle with
   no unfinishedOpen at all predates the breaker. */
const WAIT_CALLS = new Set(['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame']);

function frameWait(t, fn) {
    if (fn.params.length !== 1 || fn.params[0].type !== 'Identifier') return undefined;
    const done = fn.params[0].name;
    const timer = t.find((n) => t.isCall(n, 'setTimeout') && t.isPath(n.arguments[0], done), fn.body);
    const frames = t.calls('requestAnimationFrame', fn.body);
    const hidden = t.nodes('BinaryExpression', (n) => t.isPath(n.left, 'document.visibilityState') &&
        t.isString(n.right, 'hidden'), fn.body);
    const local = new Set(t.find((n) => n.type === 'VariableDeclarator', fn.body).map((d) => d.id.name));
    const other = t.find((n) => n.type === 'CallExpression', fn.body).filter((c) =>
        !(c.callee.type === 'Identifier' && (WAIT_CALLS.has(c.callee.name) || local.has(c.callee.name))));
    return timer.length === 1 && frames.length === 2 && hidden.length && !other.length ? timer[0] : undefined;
}

export default {
    web: {
        frameWait(t) {
            const breakers = [...new Set(t.nodes('ObjectExpression', (n) => t.keysOf(n).includes('unfinishedOpen') &&
                t.isCall(n.parent, '*.update')).map((o) => t.up(o, (f) => f.type === 'FunctionDeclaration')))];
            if (!breakers.length) return { breaker: false };
            const waits = breakers.flatMap((b) => b.params.filter((p) => p.type === 'AssignmentPattern' &&
                p.right.type === 'Identifier').map((p) => p.right.name));
            const fns = t.nodes('FunctionDeclaration', (n) => waits.includes(n.id.name) && frameWait(t, n));
            const fn = t.one(fns, 'the restore breaker\'s frame wait');
            return { breaker: true, name: t.name(fn.id), delay: t.text(frameWait(t, fn).arguments[1]), at: t.replace(fn) };
        },
    },
};
