/* The questions list's width rules (runtime/list-width.js), with a stand-in
 * for localStorage and for the view it writes to.
 *
 *     node patches/question-threads/tests/list-width.test.js
 *
 * Pinned: it starts at 240 and wide; a drag clamps to 160..520 and to what
 * leaves the question beside it 260; below halfway to 160 it snaps to the
 * numbers only and opening it gives back the width it had before the drag;
 * the keys step it and narrow it past 160; a panel with no room shows the
 * numbers only and ignores the person, without losing the width they set;
 * what is set survives a reload (a new copy reading localStorage). */
const fs = require('fs'), path = require('path'), vm = require('vm');

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL: ' + m)); };

const code = fs.readFileSync(path.join(__dirname, '..', 'runtime', 'list-width.js'), 'utf8');
const store = new Map();
const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
const root = { style: {}, attrs: {} };
const __ccDom = {
    setStyle: (n, p, v) => { n.style[p] = v; },
    setAttr: (n, a, v) => { n.attrs[a] = v; },
};

/* A fresh copy, as a reload loads it. */
function load() {
    const window = { __ccDom };
    vm.runInNewContext(code, { window, localStorage, JSON, Math });
    return window.__ccQTWidth;
}

let W = load();
let f = W.fit(root, 800);
ok(f.px === 240 && !f.narrow && root.attrs['data-list'] === 'wide' && root.style['--cc-qt-list-w'] === '240px', 'starts at 240, wide');
ok(f.max === 520, 'at most 520 on a wide panel');

W.begin(); W.drag(400); W.save();
ok(W.fit(root, 800).px === 400, 'a drag sets the width');
W.begin(); W.drag(700); ok(W.fit(root, 800).px === 520, 'no wider than 520');
W.drag(130); ok(W.fit(root, 800).px === 160, 'no narrower than 160 above the snap');
W.drag(100); f = W.fit(root, 800);
ok(f.narrow && f.px === 48 && root.attrs['data-list'] === 'narrow', 'below halfway to 160 it snaps to the numbers only');
W.save(); W.toggle();
ok(W.fit(root, 800).px === 400, 'opened again: the width it had before the drag');

W.begin(); W.drag(500); W.drag(400); W.save();
ok(W.fit(root, 600).px === 340, 'the question beside it keeps 260');
W.fit(root, 800); W.step(-16); ok(W.fit(root, 800).px === 384, 'a key steps it');
W.reset(); ok(W.fit(root, 800).px === 240, 'reset: 240');
W.step(-64); W.step(-64); ok(W.fit(root, 800).narrow, 'stepping past 160 gives the numbers only');
W.step(16); ok(W.fit(root, 800).px === 176, 'and a step back opens it');
W.largest(); ok(W.fit(root, 800).px === 520, 'End: the widest');
W.smallest(); ok(W.fit(root, 800).narrow, 'Home: the numbers only');
W.toggle(); W.fit(root, 800);

f = W.fit(root, 400);
ok(f.narrow && !f.roomy, 'no room for 160 beside 260: the numbers only');
W.toggle(); W.step(100); W.begin(); W.drag(300);
ok(W.fit(root, 400).narrow && W.fit(root, 800).px === 520, 'with no room nothing the person does changes it');

W.begin(); W.drag(300); W.save();
W = load();
ok(W.fit(root, 800).px === 300, 'a reload keeps the width');
W.smallest(); W = load();
ok(W.fit(root, 800).narrow, 'and the numbers only');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
