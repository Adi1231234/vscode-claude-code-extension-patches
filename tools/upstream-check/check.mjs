/* Does the newest published extension still take every patch?

   The pull-request check patches only the version tools/perf/budgets.json pins,
   so a new upstream release was never tried until someone bumped it - and an
   editor updates itself within hours. 2.1.334 shipped a second design and 20
   patches stopped applying; it was found days later, by a user, from a panel
   that had lost its background. This runs the same clean-run check on the
   newest version every day (.github/workflows/upstream-check.yml).

   Usage: node tools/upstream-check/check.mjs [--version <v>] [--report <file>]
   Exits 1 when apply.ps1 did not patch it cleanly. --report writes a Markdown
   summary of what failed, for the workflow to file as an issue. */
import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { latestVersion, prepareExtension } from '../perf/prepare.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const opt = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};

const version = opt('--version') || (await latestVersion());
const log = (s) => console.log(s);
log(`newest published extension: ${version}`);
try {
  await prepareExtension({ repo, version, log });
  log(`${version}: every patch applied`);
} catch (e) {
  const lines = String(e.message).split('\n').filter((l) => /^\[(miss|part|fail)\]/.test(l));
  log(String(e.message));
  const report = opt('--report');
  if (report) {
    writeFileSync(report, [
      `apply.ps1 did not patch Claude Code **${version}** cleanly.`,
      '',
      ...(lines.length ? lines.map((l) => `- \`${l}\``) : ['```', String(e.message).slice(-3000), '```']),
      '',
      'Every user whose editor updates to this version loses these patches.',
      'CLAUDE.md ("Version tolerance") has how to re-anchor one.',
    ].join('\n'));
  }
  process.exitCode = 1;
}
