/* A fake clock with timers, intervals and animation frames, as a vm context
   for the waits settle.test.js compares. `frames` false is a renderer that
   delivers none; `stallAfter` lets that many through and then stops. */
const vm = require("vm");

function world({ hidden = false, frames = true, stallAfter = Infinity } = {}) {
  let now = 0, seq = 0, delivered = 0;
  const timers = new Map(), logs = [], rafs = new Set(), storage = new Map(), pagehide = [];
  const at = (ms, fn) => { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; };
  const ctx = {
    document: { visibilityState: hidden ? "hidden" : "visible" },
    setTimeout: (fn, ms) => at(ms, fn),
    clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => {
      const id = ++seq;
      const arm = () => timers.set(id, { at: now + ms, fn: () => { arm(); fn(); } });
      arm();
      return id;
    },
    clearInterval: (id) => timers.delete(id),
    requestAnimationFrame: (fn) => {
      const live = frames && delivered < stallAfter;
      const id = live ? at(16, () => { delivered++; rafs.delete(id); fn(); }) : ++seq;
      rafs.add(id);
      return id;
    },
    cancelAnimationFrame: (id) => { timers.delete(id); rafs.delete(id); },
    __ccLog: (...a) => logs.push(a.join(" ")),
    localStorage: { setItem: (k, v) => storage.set(k, v), getItem: (k) => storage.get(k) ?? null },
    addEventListener: (type, fn) => { if (type === "pagehide") pagehide.push(fn); },
    AbortController,
    Date: { now: () => now },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  ctx.advance = (ms) => {
    const end = now + ms;
    for (;;) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      timers.delete(next[0]);
      now = next[1].at;
      next[1].fn();
    }
    now = end;
  };
  ctx.now = () => now;
  ctx.logs = logs;
  ctx.pendingFrames = () => rafs.size;
  ctx.storage = storage;
  ctx.pagehide = pagehide;
  /* The breaker's webview state, as 2.1.349's wait reads and writes it. */
  ctx.store = {
    value: { unfinishedOpen: { sessionId: "s", count: 1 } },
    update(patch) { this.value = { ...this.value, ...patch }; },
  };
  return ctx;
}

module.exports = { world };
