/* When does an open count as finished? The patched wait beside the app's own
   (2.1.301's `wait(done)` and 2.1.349's `wait(store, done)`), on a fake clock,
   in the states a panel can be in.
 *     node patches/restore-breaker-frames/tests/settle.test.js */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { world } = require("./world");

const here = __dirname;
let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) passed++;
  else { failed++; console.log("  FAIL " + msg); }
}

/* The patch as apply.ps1 writes it over either shape of the app's wait. */
const SHAPES = { "2.1.301": { params: "e", done: "e" }, "2.1.349": { params: "e, t", done: "t" } };
function patched(shape) {
  return (opts) => {
    const ctx = world(opts);
    const tokens = { __NAME__: "wait", __PARAMS__: SHAPES[shape].params, __DONE__: SHAPES[shape].done, __DELAY__: "3000" };
    let src = fs.readFileSync(path.join(here, "..", "js", "settle.js"), "utf8");
    for (const k in tokens) src = src.split(k).join(tokens[k]);
    vm.runInContext(src, ctx);
    return ctx;
  };
}
function upstream(version, name) {
  return (opts) => {
    const ctx = world(opts);
    vm.runInContext(fs.readFileSync(path.join(here, "upstream-" + version + ".js"), "utf8"), ctx);
    ctx.wait = ctx[name];
    return ctx;
  };
}

/* Starts the wait the way its breaker calls it and reports when `done` ran
   (or null within 60 s). */
function run(make, shape, opts, cancelAt) {
  const w = make(opts);
  let doneAt = null;
  const done = () => { doneAt = w.now(); };
  const cancel = shape === "2.1.349" ? w.wait(w.store, done) : w.wait(done);
  if (cancelAt !== undefined) { w.advance(cancelAt); cancel(); }
  w.advance(60000);
  return { doneAt, logs: w.logs, pending: w.pendingFrames(), open: w.store.value.unfinishedOpen, pagehide: w.pagehide };
}

const BASELINES = { "2.1.301": upstream("2.1.301", "qx5"), "2.1.349": upstream("2.1.351", "xRn") };
for (const shape of Object.keys(SHAPES)) {
  const up = BASELINES[shape], ours = patched(shape);
  const say = (m) => shape + ": " + m;

  /* A panel that paints: both settle after two frames and the app's 3 s. */
  let u = run(up, shape), p = run(ours, shape);
  ok(u.doneAt === 3032, say("upstream settles after two frames + 3000 ms (" + u.doneAt + ")"));
  ok(p.doneAt === 3032, say("patched settles at the same moment (" + p.doneAt + ")"));
  ok(p.logs.length === 0, say("and says nothing"));

  /* A hidden document: neither asks for frames. */
  u = run(up, shape, { hidden: true }); p = run(ours, shape, { hidden: true });
  ok(u.doneAt === 3000 && p.doneAt === 3000, say("hidden: both settle at 3000 ms"));

  /* A visible panel that gets no frames - the docvoice window of 2026-10-18. */
  u = run(up, shape, { frames: false }); p = run(ours, shape, { frames: false });
  ok(u.doneAt === null, say("no frames: upstream never settles, so the open stays counted"));
  ok(p.doneAt === 3000, say("no frames: patched settles once the timer proves the panel alive (" + p.doneAt + ")"));
  ok(p.logs.length === 1 && /not painting/.test(p.logs[0]), say("and logs why"));
  ok(p.pending === 0, say("and leaves no frame request behind"));
  ok(p.open.unseenAt === undefined && p.pagehide.length === 0,
    say("and leaves upstream's unseen-open mark alone: nothing for the next boot to forgive"));

  /* One frame, then nothing. */
  p = run(ours, shape, { stallAfter: 1 });
  ok(p.doneAt === 3000 && p.pending === 0, say("a stall after the first frame settles too, its second frame cancelled"));

  /* Cancelled before it settles (the conversation changed): nothing runs. */
  p = run(ours, shape, { frames: false }, 1000);
  ok(p.doneAt === null && p.pending === 0 && p.logs.length === 0, say("cancel stops the frames, the timer and the log"));
  p = run(ours, shape, {}, 1000);
  ok(p.doneAt === null, say("cancel during the 3 s stops it as well"));
}

/* What 2.1.349 does instead: no frame in 3 s marks the open unseen and, on
   pagehide, leaves a key the next boot uses to take one count back. */
const u = run(BASELINES["2.1.349"], "2.1.349", { frames: false });
ok(u.open.unseenAt === 3000 && u.pagehide.length === 1, "2.1.349 marks a frameless open unseen at 3000 ms");

console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
