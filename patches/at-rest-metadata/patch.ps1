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

    # function <rule>(<prev>,<frame>,<waiting>,<tasks>){
    #   if(<frame>.type==="result")return <frame>.is_error!==!0&&<waiting>===0&&<tasks>===0;
    #   ...the frames that keep or end the turn... return!1}
    #
    # The signature and its `{` are the site; the result case that opens the body
    # is what identifies it, matched ahead and left as it is. Exactly one in
    # 2.1.332.
    $id = '([\w$]+)'
    $rx = "function $id\($id,$id,$id,$id\)\{" +
          "(?=if\(\3\.type===""result""\)return \3\.is_error!==!0&&\4===0&&\5===0;)"
    $hits = [regex]::Matches($js, $rx)
    if ($hits.Count -ne 1) {
        Write-Miss "the turn-state rule was not found ($($hits.Count) matches, expected 1)"
        return
    }

    $check = Get-InjectedJs (Join-Path $PSScriptRoot 'js\neutral.js') ([ordered]@{
            '__PREV__'  = '${2}'
            '__FRAME__' = '${3}'
        })
    Write-Text $Ctx.Js ([regex]::Replace($js, $rx, '${0}' + $check))
    Write-Ok 'a status frame after a turn no longer counts as work'
}
