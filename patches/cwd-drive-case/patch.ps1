# Sessions started from the IDE cannot be resumed: "cannot resume into worktree".
# VS Code derives every workspace path from a file:// URI, and URI.fsPath
# lower-cases the drive letter, so the extension launches the CLI in "c:\project".
# git reports the same directory as "C:/project", and Claude Code >= 2.1.222
# compares the two case-sensitively when it adopts an isolation worktree -> it
# refuses and the process exits 1. Fix: upper-case the drive letter on the cwd
# handed to the SDK query every panel session is launched through, so the
# spelling the CLI records is the one Windows itself reports. See README.md.
#
# The sites are found in the syntax tree (sites.mjs): the cwd of the launch
# options object (the one with `onUserDialog`), and of the withheld-trust start
# folder spread into it (2.1.330+). Each value is wrapped as it is, whatever
# expression it became (a variable up to 2.1.322, the trust conditional since).
# The wrapper lives in js/sdk-cwd-expr.js; __V1__ is the value.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* CWDDRIVECASE */')) { Write-Skip 'already patched'; return }

    $s = Get-Site $Ctx 'cwd-drive-case/cwds'
    if (-not $s) { return }
    $edits = foreach ($c in @($s)) {
        @{ Edit = $c.at; New = (Get-InjectedJs (Join-Path $PSScriptRoot 'js\sdk-cwd-expr.js') @{ '__V1__' = $c.value }).Trim() }
    }
    $js = Set-SiteEdits $js @($edits)
    if ($null -eq $js) { Write-Miss 'the launch cwd changed before this patch ran'; return }

    $helper = (Read-Text (Join-Path $PSScriptRoot 'js\drive-case.js')).Trim()
    Write-Text $Ctx.Js ("/* CWDDRIVECASE */`n" + $helper + "`n" + $js)
    Write-Ok 'launch cwd normalised to the canonical drive-letter spelling (SDK query)'
}
