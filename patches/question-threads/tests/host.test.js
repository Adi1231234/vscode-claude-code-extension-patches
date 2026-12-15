/* The host half over a real folder: derive.js + host/ in load order, the
 * text patch.ps1 puts in cc-host/question-threads.js.
 *
 *     node patches/question-threads/tests/host.test.js
 *
 * Pinned: a panel that subscribes gets the session's questions at once; an
 * event the mod writes reaches the panels by the folder watch; the person's
 * answer is its own file, not told until a told event says so; every write
 * is answered by its id, after the list that has it, and asked again changes
 * nothing; an id that cannot name a file is refused; of two panels
 * only one is handed each message to send - the one it was written in, the
 * other when that one is gone or its lease ran out (and then by itself, on a
 * timer); a panel that left the conversation gets nothing more of it; a
 * question the person opens is theirs; a write asked twice changes nothing;
 * a failed write names itself; the host never writes the mod's files; a
 * session id that is not one is refused. */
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
const A = panel(), B = panel();
const side = (s) => (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((n) => n.startsWith(s + '.') && n.endsWith('.json'));
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

function modWrites(e) {
    const file = path.join(dir, 'claude.' + e.id + '.json');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file + '.cc-new', JSON.stringify(e));
    fs.renameSync(file + '.cc-new', file);
}

(async function () {
    /* Does act, then waits for p's next post that passes pred. */
    const after = (p, act, pred) => { const w = p.has(pred || (() => true)); act(); return w; };
    /* Asks for a write and waits for its answer, which comes after the list that has it. */
    const write = (p, msg) => { const w = p.until((m) => m.saved === msg.id || m.failed === msg.id); p.ask(msg); return w; };

    let got = await after(A, () => ok(A.ask({ op: 'subscribe' }) === true, 'its own message is taken'));
    ok(globalThis.__ccQT.handle({ type: 'other' }, A.view) === false, "the app's messages are left alone");
    ok(got && got.threads.length === 0, 'subscribe answers at once: no questions yet');
    await after(B, () => B.ask({ op: 'subscribe' }));

    got = await after(A, () => modWrites({ id: 'o1', at: new Date().toISOString(), kind: 'open', title: 'Port', text: 'Which port?' }),
        (m) => m.threads.length === 1);
    ok(got && A.thread('o1').state === 'adi' && A.thread('o1').n === 1,
        "the mod's write reaches the panel by the watch, question 1, waiting for the person");

    await write(A, { op: 'say', thread: 'o1', id: 'a1', text: '9555' });
    ok(same(side('adi'), ['adi.a1.json']), 'the answer is a file of its own');
    ok(A.thread('o1').state === 'unsent' && B.thread('o1').state === 'unsent', 'both panels show it as not sent');
    ok(same(A.send(), ['a1']) && same(B.send(), []), 'only the panel it was written in sends it');

    const at = JSON.parse(fs.readFileSync(path.join(dir, 'adi.a1.json'), 'utf8')).at;
    await write(A, { op: 'say', thread: 'o1', id: 'a1', text: 'changed' });
    ok(JSON.parse(fs.readFileSync(path.join(dir, 'adi.a1.json'), 'utf8')).at === at && A.thread('o1').messages[1].text === '9555', 'a write asked twice changes nothing');

    const now = Date.now;
    Date.now = () => now() + 31000;
    await after(B, () => B.ask({ op: 'subscribe' }));
    Date.now = now;
    ok(same(B.send(), ['a1']) && same(A.send(), []), 'not told after the lease: the other panel sends it');

    got = await write(B, { op: 'told', id: 'told-a1', ids: ['a1'] });
    ok(side('adi').length === 2 && A.thread('o1').state === 'work' && same(A.send(), []), "told is an event of its own: Claude's turn, nothing to send");
    ok(got && got.saved === 'told-a1' && B.last().threads[0].messages[1].told, 'a write is answered by its id, after the list that has it');
    const told = fs.readFileSync(path.join(dir, 'adi.told-a1.json'), 'utf8');
    got = await write(B, { op: 'told', id: 'told-a1', ids: ['a1'] });
    ok(got && got.saved === 'told-a1' && side('adi').length === 2 && fs.readFileSync(path.join(dir, 'adi.told-a1.json'), 'utf8') === told,
        'a told asked again is answered as saved and writes nothing');
    got = await write(B, { op: 'say', thread: 'o1', id: '../x', text: 'y' });
    ok(got && got.failed === '../x' && side('adi').length === 2, 'an id that cannot name a file is refused, and says so');

    await write(A, { op: 'say', thread: 'o1', id: 'a2', text: 'or 9556' });
    A.dispose();
    await after(B, () => B.ask({ op: 'subscribe' }));
    ok(same(B.send(), ['a2']), 'its panel closed before sending: the other one sends it');
    await write(B, { op: 'told', id: 'told-a2', ids: ['a2'] });

    await write(B, { op: 'open', id: 'q2', title: 'Logs', text: 'Where do the logs go?' });
    const t = B.thread('q2');
    ok(t && t.n === 2 && t.by === 'adi' && t.state === 'unsent' && same(B.send(), ['q2']), 'a question the person opens: number 2, theirs, to be sent');
    await write(B, { op: 'told', id: 'told-q2', ids: ['q2'] });
    ok(B.thread('q2').state === 'work', "once told it is Claude's turn");
    const count = side('adi').length;
    B.ask({ op: 'open', id: 'q3', title: ' ', text: 'x' });
    await sleep(100);
    ok(side('adi').length === count, 'an open with no title is not saved');

    await write(B, { op: 'status', thread: 'o1', id: 's1', status: 'done' });
    ok(B.thread('o1').state === 'done', 'marked done');
    ok(same(side('claude'), ['claude.o1.json']), "the mod's files are never written by the host");

    const C = panel();
    await after(C, () => C.ask({ op: 'subscribe' }));
    C.ask({ op: 'leave' });
    const heard = C.posts.length;
    got = await after(B, () => modWrites({ id: 'o2', at: new Date().toISOString(), kind: 'open', title: 'More', text: 'x' }),
        (m) => m.threads.length === 3);
    ok(got && C.posts.length === heard, 'a panel that left gets nothing more; the others do');

    fs.writeFileSync(path.join(dir, 'claude.junk.json'), '{ half');
    await after(B, () => B.ask({ op: 'subscribe' }));
    ok(B.last().threads.length === 3, 'an event file that does not parse is left out');

    fs.mkdirSync(path.join(dir, 'adi.a3.json.cc-new'));
    const failed = await write(B, { op: 'say', thread: 'o1', id: 'a3', text: 'again' });
    ok(failed && failed.failed === 'a3' && /not saved/.test(failed.error) && !side('adi').includes('adi.a3.json'), 'a failed write names itself and leaves nothing');

    ok(B.ask({ op: 'subscribe', sessionId: '../../x' }) === true && !fs.existsSync(path.join(base, 'x')), 'a session id that is not one names no folder');

    globalThis.__ccQTWatch.dispose();
    globalThis.__ccQT.dispose();
    fs.rmSync(base, { recursive: true, force: true });
    console.log(pass + ' passed' + (fail ? ', ' + fail + ' failed' : ''));
    process.exitCode = fail ? 1 : 0;
})();
