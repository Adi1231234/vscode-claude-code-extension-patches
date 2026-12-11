/* What a chat's list may hold.   node patches/created-files/tests/list.test.js */
const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { root, stateDir, unit, touch, added, state, append, repo, open, names, until, run } = require('./harness');

const listed = async (id) => { const { view, data } = await open(id); view.dispose(); return names(data); };
/* Makes a folder a repository whose one commit holds every file in it. */
const commitAll = (name) => {
  const git = (...a) => execFileSync('git', ['-C', path.join(root, name), '-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { stdio: 'pipe' });
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'all');
};
const dirs = async (id) => {
  const { view, data } = await open(id);
  view.dispose();
  return data.rows.filter((r) => r.kind === 'dir' && r.whole).map((r) => path.basename(r.path)).sort();
};

run({
  async 'only the chat\'s own leftovers are listed'() {
    const r = repo('repo');
    const committed = touch('repo', 'src', 'app.ts');
    r.commitAll();
    state('listed', [
      committed,
      touch('repo', '.git', 'objects', 'ab', 'cdef'),
      touch('wt', '.git'),
      touch('home', '.claude', 'projects', 'p', 'chat.jsonl'),
      touch('home', '.claude.json'),
      touch('home', '.claude.json.backup'),
      touch('local', 'claude-cli-nodejs', 'Cache', 'mcp.log'),
      `${touch('stream.txt')}:Zone.Identifier`,
      touch('repo', 'left-behind.log'),
      touch('outside.txt')
    ]);
    assert.deepStrictEqual(await listed('listed'), ['left-behind.log', 'outside.txt']);
  },

  async 'a folder the chat made whole stays, unless git tracks files under it; a clone stays'() {
    const r = repo('host-repo');
    touch('host-repo', 'src', 'app.ts');
    r.commitAll();
    touch('host-repo', 'build', 'out.js');
    const clone = repo('own-clone');
    touch('own-clone', 'a.txt');
    clone.commitAll();
    touch('loose', 'x.txt');
    const at = (...p) => path.join(root, ...p);
    state('folders', [at('host-repo', 'src'), at('host-repo', 'build'), at('own-clone'), at('loose')], true);
    assert.deepStrictEqual(await dirs('folders'), ['build', 'loose', 'own-clone']);
  },

  async 'a bare repository is never listed'() {
    for (const part of ['HEAD', path.join('objects', 'ab', 'cd'), path.join('refs', 'heads', 'main')]) touch('bare.git', part);
    state('bare', [path.join(root, 'bare.git', 'HEAD'), path.join(root, 'bare.git', 'objects', 'ab', 'cd')]);
    assert.deepStrictEqual(await listed('bare'), []);
  },

  async 'a tracked file named in another case stays hidden'() {
    const r = repo('cased');
    const tracked = touch('cased', 'Docs', 'README.md');
    r.commitAll();
    state('cased', [tracked.toLowerCase().replace(root.toLowerCase(), root)]);
    assert.deepStrictEqual(await listed('cased'), []);
  },

  async 'tracked names with Hebrew, spaces and glob characters are recognised'() {
    const r = repo('names');
    const tracked = [touch('names', 'תיקייה', 'קובץ עם רווח.txt'), touch('names', 'pages', '[id].tsx')];
    r.commitAll();
    state('names', [...tracked, touch('names', 'תיקייה', 'נשאר.log'), touch('names', 'pages', 'i.tsx')]);
    assert.deepStrictEqual(await listed('names'), ['i.tsx', 'נשאר.log']);
  },

  async 'more tracked files than fit on a command line stay hidden'() {
    const r = repo('huge');
    const tracked = Array.from({ length: 900 }, (_, i) => touch('huge', 'a-fairly-long-generated-folder', `generated-source-${i}.ts`));
    r.commitAll();
    state('huge', [...tracked, touch('huge', 'left.log')]);
    assert.deepStrictEqual(await listed('huge'), ['left.log']);
  },

  async 'a file committed after the list was read stops being listed'() {
    const r = repo('later');
    const a = touch('later', 'one.txt');
    touch('later', 'seed.txt');
    r.git('add', 'seed.txt'); r.git('commit', '-qm', 'seed');
    state('later', [a]);
    assert.deepStrictEqual(await listed('later'), ['one.txt']);
    r.commitAll();
    assert.deepStrictEqual(await listed('later'), []);
  },

  async 'a stray .git folder does not hide the files below it'() {
    fs.mkdirSync(path.join(root, 'stray', '.git'), { recursive: true });
    state('stray', [touch('stray', 'deep', 'kept.log')]);
    assert.deepStrictEqual(await listed('stray'), ['kept.log']);
  },

  async 'the recorder\'s repo line takes off the list what the chat\'s git then tracks'() {
    const [mine, other] = [touch('made-repo', 'src', 'a.txt'), touch('beside', 'b.txt')];
    state('made-repo', [mine, other]);
    assert.deepStrictEqual(await listed('made-repo'), ['a.txt', 'b.txt']);
    commitAll('made-repo');
    append('made-repo', [{ t: '2026-11-19T00:01:00Z', op: 'repo', dir: path.join(root, 'made-repo') }]);
    // The panel shows what it held at once, then the tree the new line changed: a.txt gone, its folder
    // with it, so the one left is a new row, closed. Opened again, every folder is open.
    const { view, data } = await open('made-repo');
    const gone = (m) => m.rows.length > 0 && !m.rows.some((r) => r.name === 'a.txt');
    if (!gone(data)) await until(view, gone);
    view.dispose();
    assert.deepStrictEqual(await listed('made-repo'), ['b.txt']);
  },

  async 'a repo line forgets what the filter knew of its folder only'() {
    unit('breathe.js', 'fs.js', 'git.js', 'owners.js', 'tracked.js');
    const T = globalThis.__ccCFTracked;
    const [x, y] = [touch('forgot', 'x.txt'), touch('kept-known', 'y.txt')];
    assert.deepStrictEqual((await T.drop([x, y])).sort(), [x, y].sort());   // both looked at: neither is in a repository
    commitAll('forgot');
    commitAll('kept-known');   // made with no line, so what was known of it stands
    T.forget([path.join(root, 'forgot')]);
    assert.deepStrictEqual(await T.drop([x, y]), [y]);
  },

  async 'a damaged state file does not break the list'() {
    const ok = touch('damaged-ok.txt');
    fs.writeFileSync(path.join(stateDir, 'bad.jsonl'), '{"op":"state","v":1,"t":"2026-11-19T00:00:00Z"}\n' +
      'null\n42\n{"op":"add"}\n{"op":"add","id":"x"}\n{half\n' + JSON.stringify(added(ok)) + '\n');
    assert.deepStrictEqual(await listed('bad'), ['damaged-ok.txt']);
  }
});
