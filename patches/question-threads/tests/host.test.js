/* The host half over a real folder: derive.js + host/ in load order, the
 * text patch.ps1 puts in cc-host/question-threads.js.
 *
 *     node patches/question-threads/tests/host.test.js
 *
 * Pinned: a panel that subscribes gets the session's questions at once; the
 * person's answer is saved as not sent, then told; of two panels on one
 * conversation only one is handed each message to send - the one it was
 * written in, the other when that one is gone or its lease ran out; a
 * question the person opens is a thread of theirs; a mark of done lands; a
 * file the mod replaces reaches the panels by the folder watch; the host
 * never writes the mod's file; a session id that is not one is refused. */
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm');

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL: ' + m)); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ccqt-'));
process.env.LOCALAPPDATA = base;
const root = path.join(__dirname, '..');
const order = JSON.parse(fs.readFileSync(path.join(root, 'host', 'load-order.json'), 'utf8'));
const text = [path.join(root, 'mod', 'hooks', 'derive.js')].concat(order.map((f) => path.join(root, 'host', f)))
    .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
vm.runInThisContext('(function (require) {' + text + '\n})')(require);

const SID = '11111111-2222-3333-4444-555555555555';
const dir = path.join(base, 'claude-code-patches', 'question-threads');
function panel() {
    const p = { posts: [], dispose: null };
    p.view = {
        webview: { postMessage: (m) => { p.posts.push(m); return Promise.resolve(true); } },
        onDidDispose: (fn) => { p.dispose = fn; },
    };
    p.ask = (m) => globalThis.__ccQT.handle(Object.assign({ type: 'ccQT', sessionId: SID }, m), p.view);
    p.last = () => p.posts[p.posts.length - 1];
    p.send = () => (p.last() && p.last().send) || [];
    return p;
}
const A = panel(), B = panel();
const adi = () => JSON.parse(fs.readFileSync(path.join(dir, SID + '.adi.json'), 'utf8')).events;
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

function modWrites(events) {
    const file = path.join(dir, SID + '.claude.json');
    fs.writeFileSync(file + '.cc-new', JSON.stringify({ events }));
    fs.renameSync(file + '.cc-new', file);
}

(async function () {
    ok(A.ask({ op: 'subscribe' }) === true, 'its own message is taken');
    ok(globalThis.__ccQT.handle({ type: 'other' }, A.view) === false, "the app's messages are left alone");
    ok(A.last() && Array.isArray(A.last().threads) && A.last().threads.length === 0, 'subscribe answers at once: no questions yet');
    B.ask({ op: 'subscribe' });

    modWrites([{ id: 'o1', at: new Date().toISOString(), kind: 'open', title: 'Port', text: 'Which port?' }]);
    const before = A.posts.length;
    await sleep(400);
    const pushed = A.posts.slice(before).pop();
    ok(pushed && pushed.threads.length === 1 && pushed.threads[0].state === 'adi' && pushed.threads[0].n === 1,
        "the mod's write reaches the panel by the watch, question 1, waiting for the person");

    A.ask({ op: 'say', thread: 'o1', id: 'a1', text: '9555' });
    await sleep(200);
    ok(adi().length === 1 && adi()[0].told === false && adi()[0].thread === 'o1', 'the answer is saved in its thread, not sent yet');
    ok(A.last().threads[0].state === 'unsent' && B.last().threads[0].state === 'unsent', 'and both panels show it as not sent');
    ok(same(A.send(), ['a1']) && same(B.send(), []), 'only the panel it was written in sends it');

    const now = Date.now;
    Date.now = () => now() + 31000;
    B.ask({ op: 'subscribe' });
    Date.now = now;
    ok(same(B.send(), ['a1']) && same(A.send(), []), 'not told after the lease: the other panel sends it');

    B.ask({ op: 'told', ids: ['a1'] });
    await sleep(200);
    ok(adi()[0].told === true && A.last().threads[0].state === 'work' && same(A.send(), []) && same(B.send(), []), "told: Claude's turn, nothing to send");

    A.ask({ op: 'say', thread: 'o1', id: 'a2', text: 'or 9556' });
    await sleep(200);
    A.dispose();
    B.ask({ op: 'subscribe' });
    ok(same(B.send(), ['a2']), 'its panel closed before sending: the other one sends it');
    B.ask({ op: 'told', ids: ['a2'] });
    await sleep(200);

    B.ask({ op: 'open', id: 'q2', title: 'Logs', text: 'Where do the logs go?' });
    await sleep(200);
    let t = B.last().threads.find((x) => x.id === 'q2');
    ok(t && t.n === 2 && t.by === 'adi' && t.state === 'unsent' && same(B.send(), ['q2']), 'a question the person opens: number 2, theirs, to be sent');
    B.ask({ op: 'told', ids: ['q2'] });
    await sleep(200);
    t = B.last().threads.find((x) => x.id === 'q2');
    ok(t.state === 'work', "once told it is Claude's turn");
    ok(B.ask({ op: 'open', id: 'q3', title: ' ', text: 'x' }) === true && !adi().some((e) => e.id === 'q3'), 'an open with no title is not saved');

    B.ask({ op: 'status', thread: 'o1', id: 's1', status: 'done' });
    await sleep(200);
    ok(B.last().threads.find((x) => x.id === 'o1').state === 'done', 'marked done');
    ok(JSON.parse(fs.readFileSync(path.join(dir, SID + '.claude.json'), 'utf8')).events.length === 1, "the mod's file is never written by the host");

    ok(B.ask({ op: 'subscribe', sessionId: '../../x' }) === true && !fs.existsSync(path.join(base, 'x.adi.json')), 'a session id that is not one names no file');

    fs.writeFileSync(path.join(dir, SID + '.adi.json'), '{ half');
    const from = B.posts.length;
    B.ask({ op: 'say', thread: 'o1', id: 'a3', text: 'again' });
    await sleep(300);
    const errors = B.posts.slice(from).map((p) => p.error || '');
    ok(errors.some((e) => /not saved/.test(e)) && errors.every(Boolean), 'a file that does not parse: the panel is told, never given an empty list');
    ok(fs.readFileSync(path.join(dir, SID + '.adi.json'), 'utf8') === '{ half', 'and it is not written over');

    globalThis.__ccQTWatch.dispose();
    fs.rmSync(base, { recursive: true, force: true });
    console.log(pass + ' passed' + (fail ? ', ' + fail + ' failed' : ''));
    process.exitCode = fail ? 1 : 0;
})();
