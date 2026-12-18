# A reload replaced open conversations with empty chats when the panel could not
# paint. The restore breaker (2.1.301) marks an open as finished only after two
# animation frames; a panel that gets no frames never marks it, and two reloads
# like that make the tab skip its conversation. Fix: the frames race a timer, so
# a panel whose scripts still run settles the open the way a hidden one already
# does. The replacement lives in js/settle.js; __NAME__, __PARAMS__, __DONE__ and
# __DELAY__ are filled with what the site query captured, so the function keeps
# its minified name, its parameters (2.1.349 added one before the callback) and
# the app's delay.
function Invoke-Patch {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* RESTOREFRAMES */')) { Write-Skip 'already patched'; return }

    # The breaker's frame wait, what the default of the breaker's settle
    # parameter calls, replaced whole (sites.mjs). The breaker arrived in 2.1.301; before it
    # there is nothing to fix. Whether it is there is told by the state it
    # writes (unfinishedOpen), so a breaker that is present but reshaped is
    # still a [miss], never a quiet skip.
    $s = Get-Site $Ctx 'restore-breaker-frames/frameWait'
    if (-not $s) { return }
    if (-not $s.breaker) {
        Write-Skip 'no restore breaker in this version (it arrived in 2.1.301)'
        return
    }

    $new = Get-InjectedJs (Join-Path $PSScriptRoot 'js\settle.js') ([ordered]@{
            '__NAME__'   = $s.name
            '__PARAMS__' = $s.params
            '__DONE__'   = $s.done
            '__DELAY__'  = $s.delay
        })
    $out = Set-SiteEdit $wc $s.at $new
    if ($null -eq $out) { Write-Miss 'the restore breaker''s frame wait changed before this patch ran'; return }
    Write-Text $Ctx.WebJs $out
    Write-Ok 'an open settles without frames when the panel cannot paint'
}
