# upstream-check

Every day, `.github/workflows/upstream-check.yml` patches the ten newest Claude
Code releases on OpenVSX with `apply.ps1`, one at a time, and fails when any
patch reports `[miss]`, `[part]` or `[fail]` on any of them. A failure opens
one issue, named after the newest broken version, labelled `upstream-break`.

Why: the pull-request check (`tools/perf`) patches only the version
`tools/perf/budgets.json` pins, so a new release was never tried until someone
bumped the pin, while editors update themselves within hours. 2.1.334 broke 20
patches and was found days later by a user whose panel had lost its background.
The older nine are there because a user whose editor has not updated yet is
still on one of them, and because a site query that holds across ten releases
is one that holds on the next (`lib/ast/README.md`).

Run it by hand:

```
node tools/upstream-check/check.mjs                  # the newest version
node tools/upstream-check/check.mjs --last 10        # what the workflow runs
node tools/upstream-check/check.mjs --version 2.1.334
```

It reuses `tools/perf/prepare.mjs` (only the ~4 MB of the VSIX a panel needs,
cached per version) and `tools/apply-run.mjs` (apply.ps1 run the way
`install.ps1` runs it), so it fails on exactly what the pull-request check
would.
