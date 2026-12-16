/* The host half of question-threads loaded as patch.ps1 puts it in
 * cc-host/question-threads.js (derive.js + host/ in load order), over a
 * temp folder, and a stand-in for a panel: what it posts is kept, and it can
 * wait for the next post that passes a test. Used by host.test.js. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { tempDir } = require('../../../tools/temp-dir.cjs');

const base = tempDir('ccqt-');
process.env.LOCALAPPDATA = base;
const root = path.join(__dirname, '..');
const order = JSON.parse(fs.readFileSync(path.join(root, 'host', 'load-order.json'), 'utf8'));
const text = [path.join(root, 'mod', 'hooks', 'derive.js')].concat(order.map((f) => path.join(root, 'host', f)))
    .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
vm.runInThisContext('(function (require) {' + text + '\n})')(require);

const SID = '11111111-2222-3333-4444-555555555555';
const dir = path.join(base, 'claude-code-patches', 'question-threads', SID);
function panel() {
    const p = { posts: [], dispose: null, waits: [] };
    p.view = {
        webview: { postMessage: (m) => { p.posts.push(m); p.waits = p.waits.filter((w) => !w(m)); return Promise.resolve(true); } },
        onDidDispose: (fn) => { p.dispose = fn; },
    };
    p.ask = (m) => globalThis.__ccQT.handle(Object.assign({ type: 'ccQT', sessionId: SID }, m), p.view);
    p.last = () => p.posts.filter((x) => x.threads).pop();
    p.send = () => (p.last() && p.last().send) || [];
    p.thread = (id) => p.last().threads.find((t) => t.id === id);
    /* The next post that passes test (or 3 s without one): no fixed sleeps. */
    p.until = (test) => new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), 3000);
        p.waits.push((m) => { if (!test(m)) return false; clearTimeout(timer); resolve(m); return true; });
    });
    p.has = (pred) => p.until((m) => m.threads && pred(m));
    return p;
}
function modWrites(e) {
    const file = path.join(dir, 'claude.' + e.id + '.json');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file + '.cc-new', JSON.stringify(e));
    fs.renameSync(file + '.cc-new', file);
}

module.exports = { base, dir, panel, modWrites };
