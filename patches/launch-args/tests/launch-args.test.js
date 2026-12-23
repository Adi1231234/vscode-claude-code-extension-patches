/* The flags a chat's spawn gets from ide-launch-args.json: js/launch-args.js
 * run as the patch writes it, against a Claude config dir of its own.
 *
 *     node patches/launch-args/tests/launch-args.test.js
 *
 * Pinned: a chat the file does not name gets nothing added (no file, a new
 * chat, an unlisted id, a file that does not parse), and a named one gets its
 * rule's args, from an inline list or from a file of ids. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const { tempDir } = require('../../../tools/temp-dir.cjs');

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL: ' + m)); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const home = tempDir('cc-launch-args-');
const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'launch-args.js'), 'utf8');
const ctx = { require, console: { warn() {} }, process: { env: { CLAUDE_CONFIG_DIR: home } } };
ctx.globalThis = ctx;
vm.runInNewContext(src, ctx);
const args = (id) => JSON.parse(JSON.stringify(ctx.__ccLaunchArgs.args(id)));
const config = (rules) => fs.writeFileSync(path.join(home, 'ide-launch-args.json'), rules);

const LISTED = '11111111-2222-3333-4444-555555555555';
const INLINE = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
const OTHER = '99999999-8888-7777-6666-555555555555';
const DENY = { disallowedTools: 'Agent(general-purpose),Agent(claude)' };

ok(same(args(LISTED), {}), 'no file: nothing added');

fs.mkdirSync(path.join(home, 'lists'));
fs.writeFileSync(path.join(home, 'lists', 'ids.txt'), '# a comment line\r\n  ' + LISTED + '  \r\n\r\n');
config(JSON.stringify([
    { sessions: 'lists/ids.txt', args: DENY },
    { sessions: [INLINE], args: { 'strict-mcp-config': null } },
]));
ok(same(args(undefined), {}), 'a new chat (nothing resumed): nothing added');
ok(same(args(OTHER), {}), 'an unlisted chat: nothing added');
ok(same(args(LISTED), DENY), 'a chat in the ids file: its rule\'s args');
ok(same(args(INLINE), { 'strict-mcp-config': null }), 'a chat in an inline list: a bare flag as null');
ok(same(args('# a comment line'), {}), 'a comment line is not an id');

config(JSON.stringify([{ sessions: [LISTED], args: DENY }, { sessions: [LISTED], args: { agents: '{}' } }]));
ok(same(args(LISTED), { ...DENY, agents: '{}' }), 'every rule that names the chat adds its args');

config(JSON.stringify([{ sessions: 'lists/missing.txt', args: DENY }, { args: DENY }, null]));
ok(same(args(LISTED), {}), 'a missing ids file, a rule with no sessions, a null rule: nothing added');

config('{"not": "a list"}');
ok(same(args(LISTED), {}), 'a file that is not a list: nothing added');
config('[{ broken');
ok(same(args(LISTED), {}), 'a file that does not parse: nothing added');

console.log(pass + ' passed' + (fail ? ', ' + fail + ' failed' : ''));
process.exitCode = fail ? 1 : 0;
