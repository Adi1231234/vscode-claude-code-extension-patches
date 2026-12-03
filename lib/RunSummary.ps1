# How a run ends: what missed, what failed, and the exit code apply.ps1 states.
#
# Returns 1 when any patch failed, else 0. apply.ps1 exits with it, said rather
# than left over: under `& apply.ps1` a caller reads $LASTEXITCODE, which
# otherwise still holds whatever the last native command before it returned.
function Write-RunSummary {
    param($Installs, [string[]]$Missed = @(), [string[]]$Failures = @())
    $editors = ($Installs | ForEach-Object { $_.Editor }) -join ' / '
    if ($Missed) {
        Write-Host "`n$($Missed.Count) patch(es) reported [miss] - they are NOT in the bundle:" -ForegroundColor DarkYellow
        foreach ($m in $Missed) { Write-Host "  $m" -ForegroundColor DarkYellow }
        Write-Host "  An anchor that stopped matching in a new release looks exactly like this." -ForegroundColor DarkYellow
    }
    if ($Failures) {
        Write-Host "`n$($Failures.Count) patch(es) failed - the install below is only partly patched:" -ForegroundColor Red
        foreach ($f in $Failures) { Write-Host "  $f" -ForegroundColor Red }
        return 1
    }
    Write-Host "`nDone ($editors). A window already running live-update (Claude Code 2.1.331+) takes this up by itself; any other needs Developer: Reload Window once." -ForegroundColor Cyan
    return 0
}
