# What a run could not apply, for the editor to say (patches/patch-report).
#
# Written on every run, an empty list included, so a fixed install stops
# warning. Held with the bundles (Set-HeldText): on disk only when they are.
function Write-PatchReport {
    param([Parameter(Mandatory)]$Ctx, [string[]]$Missed = @())
    $names = @($Missed | Where-Object { $_ } | Sort-Object -Unique)
    $report = [ordered]@{ version = "$($Ctx.Version)"; missed = $names }
    Set-HeldText (Join-Path $Ctx.Dir 'cc-patch-report.json') (ConvertTo-Json $report -Compress)
}
