/* Do the newest published extensions still take every patch?

   The pull-request check patches only the version tools/perf/budgets.json pins,
   so a new upstream release was never tried until someone bumped it - and an
   editor updates itself within hours. 2.1.334 shipped a second design and 20
   patches stopped applying; it was found days later, by a user, from a panel
   that had lost its background. This runs the same clean-run check every day
   (.github/workflows/upstream-check.yml), on the newest release and the ones
   before it: someone whose editor has not updated yet is still on one, and a
   site query that holds across ten releases is one that will hold on the next.

   Usage: node tools/upstream-check/check.mjs [--version <v> | --last <n>] [--report <file>]
   Exits 1 when apply.ps1 did not patch one of them cleanly. --report writes a
   Markdown summary of what failed, for the workflow to file as an issue. */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareExtension, recentVersions } from '../perf/prepare.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const opt = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};

const versions = opt('--version') ? [opt('--version')] : await recentVersions(Number(opt('--last') || 1));
const log = (s) => console.log(s);
log(`checking ${versions.join(', ')}`);
const broken = [];
for (const version of versions) {
  try {
    await prepareExtension({ repo, version, log });
    log(`${version}: every patch applied`);
  } catch (e) {
    log(String(e.message));
    const lines = String(e.message).split('\n').filter((l) => /^\[(miss|part|fail)\]/.test(l));
    broken.push({ version, lines, tail: String(e.message).slice(-3000) });
  }
}

const report = opt('--report');
if (broken.length && report) {
  writeFileSync(report, [
    `apply.ps1 did not patch Claude Code **${broken[0].version}** cleanly` +
      (broken.length > 1 ? `, nor ${broken.slice(1).map((b) => b.version).join(', ')}.` : '.'),
    ...broken.flatMap((b) => ['', `### ${b.version}`, '',
      ...(b.lines.length ? b.lines.map((l) => `- \`${l}\``) : ['```', b.tail, '```'])]),
    '',
    'Every user whose editor is on one of these versions loses these patches.',
    'lib/ast/README.md has how a site is found, and how to check a query across versions.',
  ].join('\n'));
}
if (broken.length) process.exitCode = 1;
