/* restore-breaker-frames' site: the restore breaker's frame wait. The breaker
   (2.1.301) is the function that records an open as unfinished
   (`<store>.update({unfinishedOpen: ...})`); the wait is what the default of
   its settling parameter calls, a function declared on its own. Through
   2.1.348 the default names it (`o = wait`, `wait(done)`); since 2.1.349 it is
   an arrow that hands it the state store too (`o = (r) => wait(store, r)`,
   `wait(store, done)`), and each frame goes through a helper that also starts
   upstream's unseen-open watchdog. The wait is replaced whole, so it must be
   only what the fix replaces: two frames (requested directly or through such
   a helper), or none when the document is hidden, then a timeout on its last
   parameter - nothing else called in it, or it is a miss. A bundle with no
   unfinishedOpen at all predates the breaker. */
const WAIT_CALLS = new Set(['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame']);

/* The function a settling default calls: `wait`, or `(r) => wait(..., r)`. */
function calledBy(t, d) {
    if (d.type === 'Identifier') return d.name;
    if (d.type !== 'ArrowFunctionExpression' || d.params.length !== 1 || d.params[0].type !== 'Identifier') return undefined;
    const call = t.bare(d.body);
    if (call?.type !== 'CallExpression' || call.callee.type !== 'Identifier') return undefined;
    return t.isPath(call.arguments.at(-1), d.params[0].name) ? call.callee.name : undefined;
}

/* A function that requests one animation frame (2.1.349's per-frame helper). */
const requestsFrame = (t, name) => t.values(name).some((f) => t.isFunction(f) &&
    t.calls('requestAnimationFrame', f.body).length === 1);

/* The wait's `setTimeout(done, delay)`, or undefined when fn is not the wait. */
function frameWait(t, fn) {
    if (!fn.params.length || fn.params.some((p) => p.type !== 'Identifier')) return undefined;
    const done = fn.params.at(-1).name;
    const timer = t.find((n) => t.isCall(n, 'setTimeout') && t.isPath(n.arguments[0], done), fn.body);
    const hidden = t.nodes('BinaryExpression', (n) => t.isPath(n.left, 'document.visibilityState') &&
        t.isString(n.right, 'hidden'), fn.body);
    const local = new Set(t.find((n) => n.type === 'VariableDeclarator', fn.body).map((d) => d.id.name));
    const calls = t.find((n) => n.type === 'CallExpression', fn.body)
        .filter((c) => !(c.callee.type === 'Identifier' && (WAIT_CALLS.has(c.callee.name) || local.has(c.callee.name))));
    const helper = calls.length === 2 && calls.every((c) => c.callee.type === 'Identifier' &&
        c.callee.name === calls[0].callee.name) && requestsFrame(t, calls[0].callee.name);
    const frames = helper ? calls : t.calls('requestAnimationFrame', fn.body);
    const other = helper ? [] : calls;
    return timer.length === 1 && frames.length === 2 && hidden.length && !other.length ? timer[0] : undefined;
}

export default {
    web: {
        frameWait(t) {
            const breakers = [...new Set(t.nodes('ObjectExpression', (n) => t.keysOf(n).includes('unfinishedOpen') &&
                t.isCall(n.parent, '*.update')).map((o) => t.up(o, (f) => f.type === 'FunctionDeclaration')))]
                .filter(Boolean);
            if (!breakers.length) return { breaker: false };
            const waits = new Set(breakers.flatMap((b) => b.params.filter((p) => p.type === 'AssignmentPattern')
                .map((p) => calledBy(t, p.right)).filter(Boolean)));
            const fns = [...waits].flatMap((w) => t.values(w).filter((f) => t.isFunction(f) && frameWait(t, f)));
            const fn = t.one(fns, 'the restore breaker\'s frame wait');
            return {
                breaker: true,
                name: t.name(t.nameOf(fn)),
                params: fn.params.map((p) => t.name(p)).join(', '),
                done: t.name(fn.params.at(-1)),
                delay: t.text(frameWait(t, fn).arguments[1]),
                at: t.replace(fn),
            };
        },
    },
};
