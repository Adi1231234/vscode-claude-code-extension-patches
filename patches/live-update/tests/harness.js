/* The host half of live-update, loaded with vscode stubbed against a made-up
 * extension folder, on a clock the tests move by hand. */
const fs = require('fs');
const os = require('os');
const path = require('path');

const HOST = path.join(__dirname, '..', 'host');
const LIB = path.join(__dirname, '..', '..', '..', 'lib', 'js');
const TICK = '`';
const RESTART = 'workbench.action.restartExtensionHost';

/* Where remote.js notes a chat's Remote Control, away from the real one. */
process.env.LOCALAPPDATA = fs.mkdtempSync(path.join(os.tmpdir(), 'live-app-'));
const MARKS = path.join(process.env.LOCALAPPDATA, 'claude-code-patches', 'live-update', 'remote-control');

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

/* extension.js as apply.ps1 leaves it: host code, and a template whose panel
   scripts come from the slot (lib/js/ccPanelSlot.js); the scripts themselves in
   webview/cc-panel.html (lib/PanelScripts.ps1). */
const bundle = (host) => host + '\nvar html=' + TICK + '<html>$' + '{globalThis.__ccPanelFile?.(p)??""}</html>' + TICK + ';\n';
const script = (body) => '<script nonce="__NONCE__">' + body + '</script>';
function write(dir, host, run) {
  fs.writeFileSync(path.join(dir, 'extension.js'), bundle(host));
  if (run !== undefined) fs.writeFileSync(path.join(dir, 'webview', 'cc-panel.html'), run);
}

/* A fresh extension folder and a fresh copy of the runtime, minus the watcher. */
function fresh(host = 'var a=1;', run = script('/* A */1')) {
  Object.keys(globalThis).filter((k) => k.startsWith('__cc')).forEach((k) => delete globalThis[k]);
  Object.assign(vs, { logs: [], shown: [], ran: [], debugEnd: null, pick: null, veto: false });
  vs.debug.activeDebugSession = undefined;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));
  fs.mkdirSync(path.join(dir, 'webview'));
  fs.mkdirSync(path.join(dir, 'cc-host'));
  write(dir, host, run);
  fs.writeFileSync(path.join(dir, 'webview', 'index.js'), 'web1');
  fs.writeFileSync(path.join(dir, 'webview', 'index.css'), 'css1');
  new Function('require', fs.readFileSync(path.join(LIB, 'ccHostModules.js'), 'utf8'))(req);
  new Function('require', '__dirname', fs.readFileSync(path.join(LIB, 'ccPanelFile.js'), 'utf8'))(req, dir);
  require('../host/load-order.json').filter((f) => f !== 'watch.js').forEach((f) =>
    new Function('require', '__dirname', fs.readFileSync(path.join(HOST, f), 'utf8'))(req, dir));
  return dir;
}

/* Upstream's init sweep (2.1.332) for a page that booted with no channel, with
   the two edits live-update makes in it, read from their files. */
const edit = (name, from, to) =>
  fs.readFileSync(path.join(__dirname, '..', 'edits', name + '.js'), 'utf8').trim().split(from).join(to);
const SWEEP = 'let o=[...this.channels.keys(),...this.pendingChannels.keys()]' +
  '.filter((i)=>i!==this.startedChat?.channelId' + edit('sweep', '__ID__', 'i') + ');' +
  'let s=[...this.outstandingRequests.values()];' + edit('spare', '__LIST__', 's') +
  'this.outstandingRequests.clear();' +
  'for(let i of s)i.reject(Error("The client reloaded before this request was answered"));' +
  'for(let i of o)this.closeChannel(i,!1);';

/* A panel's comms object, shaped like upstream's: send() goes through the
   edit live-update makes there, closeChannel() is noted, init() is the sweep,
   toggleRemoteControl() is noted. */
function comms(channels = {}) {
  const c = {
    out: [], closed: [], toggled: [],
    channels: new Map(Object.entries(channels)),
    pendingChannels: new Map(),
    outstandingRequests: new Map(),
    activeOAuthQuery: null,
    send(f) { if (globalThis.__ccLive.hold(this, f)) return; this.out.push(f); },
    closeChannel(id) { this.closed.push(id); this.channels.delete(id); return Promise.resolve(); },
    toggleRemoteControl(id, on) { this.toggled.push([id, on]); return Promise.resolve(); },
    init: new Function(SWEEP)
  };
  return c;
}

/* A request the host is waiting on, the way upstream's sendRequest keeps it. */
function ask(c, requestId, channelId) {
  const r = { requestId, rejected: null };
  c.outstandingRequests.set(requestId, { resolve() {}, reject(e) { r.rejected = e.message; } });
  c.send({ type: 'request', requestId, channelId });
  return r;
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

module.exports = { RESTART, MARKS, advance, vs, fresh, bundle, script, write, comms, ask, view, io, run };
