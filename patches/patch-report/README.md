# patch-report

When patches did not apply to the installed extension, the editor says so with
its own warning: how many, which ones, and the version. "Don't show again"
quiets that exact list; a different list (another version, another patch) is
shown again.

## Why

A `[miss]` was a line in a console nobody watched: `install.ps1` runs after
each extension update, in the background, and a run with misses still writes
what did apply and exits 0. 2.1.334 shipped a second design, 20 patches
stopped applying, and the only sign was a panel that had lost its background,
noticed days later.

## How

- `apply.ps1` writes `cc-patch-report.json` beside `extension.js` on every run
  (`lib/PatchReport.ps1`): `{ "version": "...", "missed": [...] }`, an empty
  list included, so a fixed install stops warning. A patch that threw counts
  as missed.
- `host/report.js` is prepended to `extension.js` and reads it when the
  extension starts, once per window.
- What was dismissed is kept outside the extension
  (`%LOCALAPPDATA%\claude-code-patches\report-seen\`), so an update does not
  bring back a list already seen.

`tests/report.test.js` runs the host code in Node with `vscode` faked.
