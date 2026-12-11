/* A panel as the tests drive it: its messages to the host, and what the host
 * posts back. harness.js loads the host first and hands these on. */

/* A panel with its dialog open: next() is the next message carrying the tree's
   rows, with `files` added - the file rows it shows. heard(done) is the first
   message from now on that passes `done`, rows or not: news for the panel (a
   delete's answer, the recorder going down) rides on whichever message goes out,
   and one that a newer delivery overtook carries no rows (host/views.js). */
function panel() {
  const got = [];
  let waiting = null;
  const listeners = new Set();
  let dispose = () => {};
  // Made where the test starts waiting, so its stack names the step that got no answer.
  const timeout = (reject) => {
    const e = new Error('no message from the host');
    setTimeout(() => reject(e), 8000).unref();
  };
  const webview = {
    postMessage: async (m) => {
      got.push(m);
      if (m.rows) m.files = m.rows.filter((r) => r.kind === 'file');
      if (waiting && m.rows) { waiting(m); waiting = null; }
      listeners.forEach((l) => l(m));
      return true;
    }
  };
  return {
    webview, got,
    onDidDispose: (fn) => { dispose = fn; },
    dispose: () => dispose(),
    next: () => new Promise((resolve, reject) => { waiting = resolve; timeout(reject); }),
    heard: (done) => new Promise((resolve, reject) => {
      const l = (m) => { if (done(m)) { listeners.delete(l); resolve(m); } };
      listeners.add(l);
      timeout(reject);
    })
  };
}
const send = (view, msg) => globalThis.__ccCF.handle(Object.assign({ type: 'ccCF' }, msg), view);

/* The messages a panel gets until one passes `done`. The host posts only when
   something a panel shows changed, and a look at what a dialog shows can land
   between two steps, so a step awaits the message it means, not the next one. */
async function until(view, done) {
  for (let i = 0; i < 50; i++) {
    const m = await view.next();
    if (done(m)) return m;
  }
  throw new Error('never came');
}

/* The next tree with every folder open: each closed one is opened, once. */
async function opened(view, first) {
  const asked = new Set();
  for (let m = await first; ; m = await view.next()) {
    const closed = m.rows.filter((r) => r.kind === 'dir' && !r.open);
    if (!closed.length) return m;
    closed.filter((r) => !asked.has(r.key)).forEach((r) => { asked.add(r.key); send(view, { op: 'toggle', key: r.key }); });
  }
}

async function open(id) {
  const view = panel();
  const first = view.next();
  send(view, { op: 'subscribe', sessionId: id });
  send(view, { op: 'view', open: true });
  return { view, data: await opened(view, first) };
}
const names = (m) => m.files.map((f) => f.name).sort();

module.exports = { panel, send, until, opened, open, names };
