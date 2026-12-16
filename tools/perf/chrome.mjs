/* A headless Chrome of its own: a throwaway profile, a debugging port Chrome
   picks (read back from DevToolsActivePort), and none of the throttling a
   background page gets - the measured page must run every frame it would run
   on screen. CHROME_PATH overrides where it is looked for. */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, watch } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from '../cdp/client.mjs';
import { tempDir, removeTemp, leaveTemp } from '../temp-dir.cjs';

const CANDIDATES = [
  process.env.CHROME_PATH,
  join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe'),
  join(process.env['ProgramFiles(x86)'] || '', 'Google/Chrome/Application/chrome.exe'),
  join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function findChrome() {
  const hit = CANDIDATES.find((p) => existsSync(p));
  if (!hit) throw new Error(`no Chrome found - set CHROME_PATH (looked in: ${CANDIDATES.join(', ')})`);
  return hit;
}

/* The port Chrome writes into <profile>/DevToolsActivePort once it listens -
   watched for, not polled. Every change in the folder is a reason to look:
   Chrome writes the file under a temporary name and renames it, and Windows
   reports only the temporary name. Not read off stderr: the chrome.exe that
   starts can be a launcher handing off to another build, whose output never
   reaches us. */
function debuggingPort(profile) {
  const file = join(profile, 'DevToolsActivePort');
  const port = () => {
    try { return Number(readFileSync(file, 'utf8').split('\n')[0]) || undefined; } catch { return undefined; }
  };
  return whenFolder(profile, port, 20000).then((p) => p || Promise.reject(new Error('Chrome did not open a debugging port')));
}

/* Resolves with what found() answers once it answers something, asked again
   on every change in dir; with undefined after timeoutMs. */
function whenFolder(dir, found, timeoutMs) {
  return new Promise((resolve) => {
    const done = (v) => { watcher.close(); clearTimeout(timer); resolve(v); };
    const read = () => { const v = found(); if (v !== undefined) done(v); };
    const watcher = watch(dir, read);
    const timer = setTimeout(() => done(undefined), timeoutMs);
    read();
  });
}

/* Every profile is made under one folder. Chrome holds <profile>/lockfile
   open while it runs, and its helper processes can hold the profile for
   seconds after the browser has closed - the crash handler for 10 s and more,
   with the lockfile among what it held (measured; the flags meant to stop it
   did not). So a profile is removed at close once its lockfile is gone, and
   one still held then (or removed only in part) is removed by a later
   launch: a profile with no lockfile, made over a minute ago. Any other is
   left alone - one with a lockfile is a Chrome still running, and one just
   made may be another run's whose Chrome has not started yet. */
const PROFILES = join(tmpdir(), 'cc-perf', 'chrome');   // beside the VSIX cache (prepare.mjs)
const STARTED_MS = 60000;   // a Chrome holds its lockfile well before this

function sweep() {
  if (!existsSync(PROFILES)) return;
  for (const name of readdirSync(PROFILES)) {
    const dir = join(PROFILES, name);
    const old = Date.now() - statSync(dir).birthtimeMs > STARTED_MS;
    if (old && !existsSync(join(dir, 'lockfile'))) removeTemp(dir);
  }
}

const unlocked = (profile) => whenFolder(profile, () => (existsSync(join(profile, 'lockfile')) ? undefined : true), 5000);

export async function launchChrome({ width = 520, height = 1000 } = {}) {
  sweep();
  const profile = tempDir('p-', PROFILES);
  const proc = spawn(findChrome(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', `--window-size=${width},${height}`,
    // The component updater downloads through BITS into %TEMP%\chrome_chrome_BITS_*
    // and leaves the file there (4.6 MB from one perf run, measured 2026-12-16).
    '--disable-component-update', 'about:blank',
  ], { stdio: 'ignore' });
  let port;
  try { port = await debuggingPort(profile); } catch (e) { proc.kill(); throw e; }
  return {
    port,
    /* Closed through CDP, not by killing the process we started: that one can
       be a launcher that has already handed off to the real browser (a 60 KB
       chrome.exe that starts another build was measured doing exactly that),
       and killing it leaves a headless Chrome running for good. */
    close: async () => {
      const ended = unlocked(profile);
      try {
        const ver = await (await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(3000) })).json();
        const browser = await connect(ver.webSocketDebuggerUrl);
        await browser.send('Browser.close');
      } catch { /* already gone */ }
      proc.kill();
      if (await ended) removeTemp(profile);
      else leaveTemp(profile);   // still held: the next launch removes it (sweep)
    },
  };
}
