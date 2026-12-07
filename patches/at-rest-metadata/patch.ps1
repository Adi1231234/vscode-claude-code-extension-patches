# A chat with Remote Control on never counted as at rest after its first turn.
# The CLI follows a turn's result with a `system/task_summary` frame (its clear
# of the progress line), and upstream's rule for "does this frame keep the turn
# over?" has no case for it, so it answers "working" until the next turn. That
# rule decides when upstream may restart a chat's process, whether a process
# that ends is reported as having ended unexpectedly, and when live-update may
# restart the extension host. Fix: the three metadata frames keep the state as
# it was. The added check lives in js/neutral.js; __PREV__ and __FRAME__ map to
# the captured parameters.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* AT-REST-METADATA */')) { Write-Skip 'already patched'; return }

    # The site is found in the syntax tree (sites.mjs): the one function that
    # answers a `result` frame from its `is_error`; the check opens its body. It
    # holds however the rule's other cases or its parameter list change.
    $s = Get-Site $Ctx 'at-rest-metadata/rule'
    if (-not $s) { return }
    $check = Get-InjectedJs (Join-Path $PSScriptRoot 'js\neutral.js') ([ordered]@{
            '__PREV__'  = $s.prev
            '__FRAME__' = $s.frame
        })
    $js = Set-SiteEdit $js $s.at $check
    if ($null -eq $js) { Write-Miss 'the turn-state rule changed before this patch ran'; return }
    Write-Text $Ctx.Js $js
    Write-Ok 'a status frame after a turn no longer counts as work'
}
