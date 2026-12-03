# The editor warns when patches did not apply (README.md). apply.ps1 writes the
# list (lib/PatchReport.ps1); this prepends the host code that reads it when the
# extension starts.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* PATCHREPORT */')) { Write-Skip 'already patched'; return }
    $runtime = (Read-Text (Join-Path $PSScriptRoot 'host\report.js')).Trim()
    Write-Text $Ctx.Js ("/* PATCHREPORT */`n" + $runtime + "`n" + $js)
    Write-Ok 'the editor names any patch that did not apply'
}
