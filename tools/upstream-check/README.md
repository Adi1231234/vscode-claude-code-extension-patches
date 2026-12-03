# upstream-check

Every day, `.github/workflows/upstream-check.yml` patches the newest Claude Code
on OpenVSX with `apply.ps1` and fails when any patch reports `[miss]` or
`[fail]`. A failure opens one issue per version, labelled `upstream-break`.

Why: the pull-request check (`tools/perf`) patches only the version
`tools/perf/budgets.json` pins, so a new release was never tried until someone
bumped the pin, while editors update themselves within hours. 2.1.334 broke 20
patches and was found days later by a user whose panel had lost its background.

Run it by hand:

```
node tools/upstream-check/check.mjs                  # the newest version
node tools/upstream-check/check.mjs --version 2.1.334
```

It reuses `tools/perf/prepare.mjs` (only the ~4 MB of the VSIX a panel needs,
cached per version) and `tools/apply-run.mjs` (apply.ps1 run the way
`install.ps1` runs it), so it fails on exactly what the pull-request check
would.
