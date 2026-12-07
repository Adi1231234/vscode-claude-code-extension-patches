# cwd-drive-case

Stops IDE-started sessions from becoming unresumable with
`Error: Claude Code process exited with code 1`, whose real cause is hidden
behind a wall of MCP shutdown logging:

```
[worktree] declining to resume into c:\...\.claude\worktrees\<name> (work-tree-elsewhere):
Refusing to use c:\...\.claude\worktrees\<name> as an isolation worktree:
git resolves its working tree to C:/.../.claude/worktrees/<name>
```

Both paths are the same directory. They differ only in the case of the drive letter.

## Root cause (proven)

1. **VS Code produces a lower-cased drive letter.** Every workspace entry in
   `%APPDATA%\Code\User\workspaceStorage\*\workspace.json` is stored as
   `file:///c%3A/...`, and `URI.fsPath` renders that as `c:\...`. The extension
   passes it straight through: `Spawning Claude with SDK query function - cwd: c:\...`.
2. **Node does not normalise a spawn `cwd`.** A child spawned with `cwd: "c:\\..."`
   reports exactly `c:\...` from `process.cwd()`, so the spelling survives into the
   CLI and into the `{"type":"worktree-state","worktreeSession":{"worktreePath":...}}`
   record `EnterWorktree` writes to the transcript.
3. **git reports the canonical spelling.** `git rev-parse --show-toplevel` returns
   `C:/...` for the same directory.
4. **Claude Code >= 2.1.222 compares the two case-sensitively.** The isolation-worktree
   guard calls `Fye(topLevel, pin)`, which bottoms out in `gyr(a, b, false)` - the
   case-*sensitive* arm of a helper whose sibling `mBt` (used for the containment
   checks right next to it) passes `true`. The win32 canonicaliser normalises
   separators but never touches letter case, so `c:\...` and `C:\...` compare as
   two different directories, the guard returns `reason:"work-tree-elsewhere"`,
   and the CLI exits 1.

Isolating the variable in a clean repo, with only the recorded spelling changed:

- `C:\` + backslashes (what the OS reports) - resumes, exit 0
- `c:\` + backslashes (only the drive letter differs) - refused, exit 1
- `C:/` + forward slashes - resumes, exit 0, so separators are normalised and are
  not the trigger
- `C:\appdata\...` (one interior segment miscased) - refused, exit 1, so this is a
  plain case-sensitive comparison of the whole path, not drive-letter handling

Across CLI versions with identical lower-cased input: 2.1.221 resumes, 2.1.222
refuses, 2.1.226 refuses. The strings `work-tree-elsewhere`, `as an isolation
worktree` and `cannot resume into worktree` are absent from the 2.1.220 and
2.1.221 binaries and present from 2.1.222 - the release whose changelog reads
"isolation now applies to file edits and Bash in every session type".

The CLI-side comparison is an upstream bug. This patch removes the *input* that
trips it, which is the extension's own non-canonical spelling.

## What it does

Wraps the `cwd` of the SDK query every panel session is launched through in
`__ccDriveCase`, which upper-cases a leading drive letter and passes anything
else (UNC, POSIX, non-strings) through untouched.

- Site (syntax tree, `sites.mjs`): the launch options object - the one with
  `onUserDialog` beside `cwd`, `resume` and `canUseTool` - its own `cwd`, and
  the `cwd` of the start folder spread into it with `additionalDirectories`
  (2.1.330+, see below). Two text anchors before it went dark over a value or a
  key added between the cwd and `resume:`.
- Not covered: 2.1.337's lone `...x&&{cwd:x}` (the home folder of a launch
  whose trust is withheld), which the text anchor never matched either.
- Guard: `/* CWDDRIVECASE */`

## Dark on 2.1.330

2.1.330 put more options between the cwd and `resume:` - a second, conditional
cwd for a launch whose workspace trust is withheld
(`...L!==void 0&&{cwd:L,additionalDirectories:[]}`, a folder under the
extension's storage or the workspace itself), and a denied-MCP-servers list.
The anchor expected `resume:` right after the cwd and went `[miss]`. It now
wraps every cwd of those options, the second one included: the CLI records
whichever it is given. Checked on 2.1.329 (one) and 2.1.330 (two).

## Dark again from 2.1.323 to 2.1.325

The anchor captured the cwd as a single identifier (`{cwd:S,resume:...`).
2.1.323 added a workspace-trust gate, and the value became an expression:
`{cwd:T.viaProcessWrapper===!1&&w.kind==="trusted"?w.directory:b,resume:t,...`.
Both branches still carry the lowercase drive. `b` is `path.resolve(this.cwd, ...)`,
`this.cwd` comes from a plain `realpathSync` of the workspace `fsPath`, and the
CLI's trust answer (`w.directory`) echoes back the cwd it was asked about. The
new anchor matches once in every bundle from 2.1.296 to 2.1.325.

The terminal site (`cwd:<arg>||this.cwd,`) is gone. It only fed the collaborator
tmux terminal, whose request throws "not available on Windows", and a drive
letter only exists on Windows.

## It was half-dark from 2.1.241 to 2.1.292

The patch used to anchor on `cwd:<arg>||this.cwd,` alone. The SDK query stopped
inlining that expression at least as far back as 2.1.241 (checked on 2.1.241,
2.1.258, 2.1.278, 2.1.280, 2.1.287 and 2.1.292): it now resolves
`N=Y||this.cwd` first and passes `{cwd:N,resume:J,canUseTool:...}`. The old
anchor still matched the terminal path, so the patch kept reporting `[ok]` and
writing its guard, while every panel session went on launching at `c:\`.

What that cost, measured on 2026-10-08: `EnterWorktree` by name refuses in every
panel session (`git resolves its working tree to C:/...`), so sessions fall back
to entering the worktree by path. A session that entered by path is not its
owner, so `ExitWorktree remove` refuses too, and sessions delete their worktree
by hand. See `patches/worktree-resume-origin/` for where that ends.

The SDK site is now required: if it is missing, nothing is written. Re-running
`apply.ps1` is enough to reach an install patched before this fix, since every
run starts again from the pristine copy it kept (`lib/Pristine.ps1`).

## Repairing transcripts written before the patch

Sessions recorded before this patch still hold the lower-cased spelling and stay
unresumable. `repair-transcripts.ps1` rewrites the drive letter in the
`worktree-state` records under `~/.claude/projects`. It is deliberately *not* run
by `apply.ps1` - it touches your session history, not the extension:

```powershell
./patches/cwd-drive-case/repair-transcripts.ps1 -WhatIf   # list what would change
./patches/cwd-drive-case/repair-transcripts.ps1           # rewrite, after a backup
```

Close your other Claude Code windows first. A transcript is rewritten as a whole
file, so anything a live session appends between the read and the write is lost.
Pass `-SkipSessionId <uuid>` to leave a session you cannot close alone. Originals
are copied to a timestamped folder under `%TEMP%` unless you pass `-NoBackup`.
