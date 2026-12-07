# Reload restore - what is left of "blank / new-chat tabs after Reload Window"
# once the app grew a restore of its own (see README). One host-side edit:
# re-load a webview whose iframe never ran.
# Retired: the `git worktree list` timeout bump (5s -> 20s), because
# worktree-list-fallback answers a failed list from git's own files instead of
# waiting longer for git. And, because the app now does it: the webview half (retry
# activateSessionFromServer, 2.1.278) and seeding the saved sessionID on
# deserialize (a tab comes back after 27 idle minutes unpatched, 2.1.295).
#
# The site is found in the syntax tree (sites.mjs): setupPanel's own message
# listener, and its render of the panel, whose arguments the recovery replays.
# Text anchors for it broke four times (2.1.295, 2.1.326, 2.1.331, 2.1.336),
# every time over a statement added or wrapped beside it.
function Invoke-Patch {
    param($Ctx)

    $js = Read-Text $Ctx.Js
    if ($js -match '/\* RELOADFIX \*/') { Write-Skip 'host reload fixes already patched'; return }

    $s = Get-Site $Ctx 'reload-restore/listener'
    if (-not $s) { return }
    $rec = Get-InjectedJs (Join-Path $PSScriptRoot 'js/blank-iframe-recovery.js') ([ordered]@{
        '__PE__' = $s.panel; '__HTML_ARGS__' = $s.htmlArgs
    })
    $js = Set-SiteEdit $js $s.after $rec
    if ($null -eq $js) { Write-Miss 'setupPanel listener: its text changed before this patch ran'; return }
    Write-Text $Ctx.Js ("/* RELOADFIX */`n" + $js)
    Write-Ok 'blank-iframe recovery'
}
