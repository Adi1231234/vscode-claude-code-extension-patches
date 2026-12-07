# How a run ends: what missed, what landed in part, what failed, and the exit
# code apply.ps1 states.
#
# Returns 1 when any patch failed, else 0. apply.ps1 exits with it, said rather
# than left over: under `& apply.ps1` a caller reads $LASTEXITCODE, which
# otherwise still holds whatever the last native command before it returned.
# A miss or a part is not an exit code: either is legitimate on an older
# extension. The checks that must not let one through (tools/perf,
# tools/upstream-check) read the lines instead.
function Write-RunSummary {
    param($Installs, [string[]]$Missed = @(), [string[]]$Failures = @(), [string[]]$Parted = @())
    $editors = ($Installs | ForEach-Object { $_.Editor }) -join ' / '
    Write-SummaryList $Missed DarkYellow 'patch(es) reported [miss] - they are NOT in the bundle:' `
        'A site a new release no longer has looks exactly like this (lib/ast/README.md).'
    Write-SummaryList $Parted DarkYellow 'patch(es) reported [part] - in the bundle, with a piece left out:' `
        'A class the new release no longer has; the rest of the patch works.'
    if ($Failures) {
        Write-SummaryList $Failures Red 'failure(s):' `
            'An install is written only if it keeps every patch it had (lib/Regression.ps1).'
        return 1
    }
    Write-Host "`nDone ($editors). A window already running live-update (Claude Code 2.1.331+) takes this up by itself; any other needs Developer: Reload Window once." -ForegroundColor Cyan
    return 0
}

function Write-SummaryList {
    param([string[]]$Items, [string]$Color, [string]$Title, [string]$Note)
    if (-not $Items) { return }
    Write-Host "`n$($Items.Count) $Title" -ForegroundColor $Color
    foreach ($i in $Items) { Write-Host "  $i" -ForegroundColor $Color }
    if ($Note) { Write-Host "  $Note" -ForegroundColor $Color }
}
