# Worktree sessions in history

**Type:** bug fix
**Touches:** `extension.js`
**Guard marker:** none - the site answers `already` when every `includeWorktrees` there is on

The history-list handler hardcodes `includeWorktrees:!1`. Flips it to `!0` so `/resume` and the history panel list sessions from every worktree of the repo. Found in the syntax tree by key: the options whose `dir` is `this.cwd` and that set `includeWorktrees`. The replaced fragment lives in `include-worktrees-on.js` (no JS inline in `patch.ps1`).

Exposes a single `Invoke-Patch $Ctx` (dot-sourced and called by `../../apply.ps1`). Idempotent and fail-safe: if its site isn't found it skips instead of corrupting anything.
