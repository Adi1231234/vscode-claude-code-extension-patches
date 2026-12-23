# The panel cannot start a chat with CLI flags of its own (anthropics/claude-code
# #78143): `--disallowedTools`, `--agents` and the like reach one terminal session
# only, and the editor's environmentVariables / claudeProcessWrapper settings
# reach every chat on the machine. Fix: the chat spawn's extraArgs - the object
# the SDK turns into the CLI's flags - also takes the flags a user file names for
# the session being resumed (js/launch-args.js). A chat it does not name gets
# nothing added, so its command line is the app's own. See README.md.
#
# The site is found in the syntax tree (sites.mjs): the end of the extraArgs
# that carries "replay-user-messages", and the name of the session the same
# launch options resume. js/spread.js is the spread; __RESUME__ is that name.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* LAUNCH-ARGS */')) { Write-Skip 'already patched'; return }

    $s = Get-Site $Ctx 'launch-args/spawn'
    if (-not $s) { return }
    $spread = (Get-InjectedJs (Join-Path $PSScriptRoot 'js\spread.js') @{ '__RESUME__' = $s.resume }).Trim()
    $js = Set-SiteEdit $js $s.at $spread
    if ($null -eq $js) { Write-Miss 'the chat spawn arguments changed before this patch ran'; return }

    $runtime = (Read-Text (Join-Path $PSScriptRoot 'js\launch-args.js')).Trim()
    Write-Text $Ctx.Js ("/* LAUNCH-ARGS */`n" + $runtime + "`n" + $js)
    Write-Ok 'chats named in ide-launch-args.json start with their own CLI flags'
}
