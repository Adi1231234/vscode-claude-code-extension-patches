# launch-args

CLI flags for the chats you name, and only for them: the panel's answer to
what `claude --disallowedTools "Agent(general-purpose)"` does for one terminal
session.

## The problem

A terminal `claude` takes per-session flags (`--disallowedTools`, `--agents`,
`--append-system-prompt`, ...). The panel has no way to pass any
([anthropics/claude-code#78143](https://github.com/anthropics/claude-code/issues/78143)),
and the levers it does have, `claudeCode.environmentVariables` and
`claudeCode.claudeProcessWrapper`, are `machine`-scoped settings: they reach
every chat of every window.

## The fix

The panel starts each chat through the bundled SDK's `query()`, and the
`extraArgs` object it passes (the one carrying `replay-user-messages`) is what
the SDK turns into the CLI's flags: a key is the flag without `--`, a value is
its argument, `null` a bare flag. The patch spreads one more object at its end:
the flags a user file names for the session the launch resumes
(`js/launch-args.js`, read at every spawn).

`%USERPROFILE%\.claude\ide-launch-args.json` (`CLAUDE_CONFIG_DIR` when set):

```json
[
  {
    "sessions": "hooks/zipspeed-goals/sessions.txt",
    "args": { "disallowedTools": "Agent(general-purpose),Agent(claude)" }
  }
]
```

- `sessions` is a list of session ids, or a file of them (one per line, `#`
  starts a comment), relative to the config dir. Every rule that names the
  chat adds its `args`.
- Keyed by session, not folder: a folder rule would reach every chat started
  there, and the chats that want flags share their folder with the ones that
  must not.
- A chat the file does not name - no file, a new chat (nothing to resume yet),
  an unlisted id, a file that does not parse - gets nothing added: its flags
  are the app's own, argument for argument.
- A chat is matched when its process starts. One added to the list while it
  runs gets the flags at its next start: the header's Restart Claude
  (`panel-restart-button`), or any reload.
- `settings` is not one to set here: the SDK writes the app's own `--settings`
  over that key.

## Proof

- `tests/launch-args.test.js`: the runtime against a config dir of its own.
- The spawn's flags built by the bundle's own code (its `extraArgs` evaluated,
  its argv helpers), master against this patch on 2.1.355: identical for no
  file, a new chat, an unlisted chat (with safe mode and launch args too) and a
  broken file; a listed chat adds exactly
  `--disallowedTools Agent(general-purpose),Agent(claude)`.
- In the lab (2.1.355), the `claude.exe` command lines: a listed session
  reopened came up with its earlier resume command line plus exactly that
  flag, byte for byte; a new chat beside it, file in place, had the command
  line it had before the file existed.
- The site is found on 2.1.337-2.1.356 and on 2.1.357 reshaped to `lazy-init`.
