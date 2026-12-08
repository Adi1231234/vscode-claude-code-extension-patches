# ELECTRON_RUN_AS_NODE leak fix. The extension host runs with
# ELECTRON_RUN_AS_NODE=1 (upstream VS Code behaviour - see README.md); the extension
# re-spreads process.env unfiltered into every env it builds for the child CLI,
# leaking the flag into every subprocess the CLI spawns.
# Strip it at each construction site. Each site is optional (some may not
# exist on a given version); the patch applies whatever it finds.
# The sites are found in the syntax tree (sites.mjs), by what each env is made
# of: the `{...process.env}` copy of the function that reads the
# "environmentVariables" setting, the SDK transport's `env = {...process.env}`
# default, and every `{...process.env,...<x>.env}`. The authored JS lives in js/*.js;
# each distinct merge gets its own `__ccErd<n>` / `__ccBase<n>` names, so two
# rewrites can never collide.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js -match '/\* ELECTRONFIX \*/') { Write-Skip 'already patched'; return }
    $dir = Join-Path $PSScriptRoot 'js'

    $sites = @(
        @{ Key = 'builder'; Label = 'environmentVariables env builder'
           New = { param($e) Get-InjectedJs (Join-Path $dir 'delete-flag.js') @{ '__ENV__' = $e.env } } }
        @{ Key = 'defaults'; Label = 'SDK transport initialize() default env'
           New = { param($e) Get-InjectedJs (Join-Path $dir 'env-object.js') } }
        @{ Key = 'merges'; Label = 'process.env spreads (auth spawn, runClaudeCommandRaw)'
           New = { param($e) Get-InjectedJs (Join-Path $dir 'spread-merge.js') ([ordered]@{
                   '__EXTRA__' = $e.extra; '__ERD__' = "__ccErd$($e.n)"; '__REST__' = "__ccBase$($e.n)" }) } }
    )

    $any = $false
    foreach ($site in $sites) {
        $s = Get-Site $Ctx "electron-run-as-node/$($site.Key)"
        if (-not $s) { continue }
        if ($s.PSObject.Properties['upstream']) { Write-Info ($site.Label + ': upstream drops the flag there itself (2.1.339+)'); continue }
        $found = @($s)
        $edits = foreach ($e in $found) { @{ Edit = $e.at; New = (& $site.New $e) } }
        $next = Set-SiteEdits $js @($edits)
        if ($null -eq $next) { Write-Miss ($site.Label + ' changed before this patch ran'); continue }
        $js = $next; $any = $true
        if ($site.Key -eq 'merges') {
            $distinct = ($found | Measure-Object -Property n -Maximum).Maximum
            Write-Ok ($site.Label + " ($($found.Count) occurrences, $distinct distinct)")
        } else { Write-Ok $site.Label }
    }

    if ($any) {
        Write-Text $Ctx.Js ("/* ELECTRONFIX */`n" + $js)
        Write-Ok 'ELECTRON_RUN_AS_NODE fix applied'
    } else {
        Write-Miss 'no ELECTRON_RUN_AS_NODE sites matched'
    }
}
