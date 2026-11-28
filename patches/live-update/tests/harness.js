/* The host half of live-update, loaded with vscode stubbed against a made-up
 * extension folder, on a clock the tests move by hand. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOST = path.join(__dirname, '..', 'host');
const LIB = path.join(__dirname, '..', '..', '..', 'lib', 'js');
const TICK = '`';

/* setTimeout / clearTimeout that only move when the test says so. */
const clock = { now: 0, seq: 0, timers: [] };
global.setTimeout = (fn, ms) => {
  const t = { id: ++clock.seq, at: clock.now + (ms || 0), fn, unref: () => t, ref: () => t };
  clock.timers.push(t);
  return t;
};
global.clearTimeout = (t) => { clock.timers = clock.timers.filter((x) => x !== t); };
const flush = () => new Promise((r) => setImmediate(r));
async function advance(ms) {
  const end = clock.now + ms;
  await flush();
  for (;;) {
    clock.timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const t = clock.timers[0];
    if (!t || t.at > end) break;
    clock.timers.shift();
    clock.now = t.at;
    t.fn();
    await flush();
  }
  clock.now = end;
}

const vs = {
  logs: [], shown: [], ran: [], debugEnd: null, pick: null,
  window: {
    createOutputChannel: () => ({ info: (t) => vs.logs.push(t) }),
    showInformationMessage: (text) => { vs.shown.push(text); return new Promise((r) => { vs.pick = r; }); }
  },
  /* A restart never answers the host it stops: its call ends "Canceled". With
     veto set, something in the window turned it down and the call answers. */
  veto: false,
  commands: {
    executeCommand: (c) => {
      vs.ran.push(c);
      if (vs.veto) return Promise.resolve();
      const e = new Error('Canceled');
      e.name = 'Canceled';
      return Promise.reject(e);
    }
  },
  debug: { activeDebugSession: undefined, onDidTerminateDebugSession: (fn) => { vs.debugEnd = fn; } }
};
const req = (m) => (m === 'vscode' ? vs : require(m));

/* extension.js as the patch leaves it: host code, then the wrapped run. */
const bundle = (host, run) => host + '\nvar html=' + TICK + '<html>$' + '{globalThis.__ccLivePanel?.(p)??' +
  TICK + run + TICK + '}</html>' + TICK + ';\n';
const script = (body) => '<script nonce="$' + '{p}">' + body + '</script>';

/* A fresh extension folder and a fresh copy of the runtime, minus the watcher. */
function fresh(host = 'var a=1;', run = script('/* A */1')) {
  Object.keys(globalThis).filter((k) => k.startsWith('__cc')).forEach((k) => delete globalThis[k]);
  Object.assign(vs, { logs: [], shown: [], ran: [], debugEnd: null, pick: null, veto: false });
  vs.debug.activeDebugSession = undefined;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));
  fs.mkdirSync(path.join(dir, 'webview'));
  fs.mkdirSync(path.join(dir, 'cc-host'));
  fs.writeFileSync(path.join(dir, 'extension.js'), bundle(host, run));
  fs.writeFileSync(path.join(dir, 'webview', 'index.js'), 'web1');
  fs.writeFileSync(path.join(dir, 'webview', 'index.css'), 'css1');
  new Function('require', fs.readFileSync(path.join(LIB, 'ccHostModules.js'), 'utf8'))(req);
  require('../host/load-order.json').filter((f) => f !== 'watch.js').forEach((f) =>
    new Function('require', '__dirname', fs.readFileSync(path.join(HOST, f), 'utf8'))(req, dir));
  return dir;
}

/* A panel's comms object, shaped like upstream's: send() goes through the
   edit live-update makes there, closeChannel() is noted. */
function comms(channels = {}) {
  const c = {
    out: [], closed: [],
    channels: new Map(Object.entries(channels)),
    pendingChannels: new Map(),
    outstandingRequests: new Map(),
    send(f) { if (globalThis.__ccLive.hold(this, f)) return; this.out.push(f); },
    closeChannel(id) { this.closed.push(id); this.channels.delete(id); return Promise.resolve(); }
  };
  return c;
}

/* A view the hook has seen; posted messages are noted. */
function view(provider, c) {
  const v = { posted: [], webview: { postMessage: (m) => { v.posted.push(m); return Promise.resolve(true); } }, onDidDispose: () => {} };
  globalThis.__ccLiveViews.note(provider, v, c);
  return v;
}

const io = (channelId, message) => ({ type: 'io_message', channelId, message, done: false });

async function run(tests) {
  let failed = 0;
  for (const [name, fn] of Object.entries(tests)) {
    try { await fn(); console.log('ok   ' + name); }
    catch (e) { failed++; console.log('FAIL ' + name + '\n' + (e && e.stack)); }
  }
  console.log(failed ? failed + ' failed' : 'all passed');
  process.exit(failed ? 1 : 0);
}

module.exports = { clock, advance, flush, vs, fresh, bundle, script, comms, view, io, run };
