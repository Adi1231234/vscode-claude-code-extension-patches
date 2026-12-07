# Runs this patch on one file, the way apply.ps1 runs it on extension.js:
# the file's original kept beside it as .pristine, its sites found there first.
# tests/rule.test.js calls it on a copy of the upstream sample.
#   powershell -NoProfile -ExecutionPolicy Bypass -File patch-file.ps1 <file>
param([Parameter(Mandatory)][string]$Js)
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..\..\..'
foreach ($f in 'Ui', 'Io', 'Patch', 'Node', 'Ast') { . (Join-Path $root "lib\$f.ps1") }
. (Join-Path $PSScriptRoot '..\patch.ps1')
if (-not (Test-Path "$Js.pristine")) { Copy-Item $Js "$Js.pristine" }
$ctx = @{ Js = $Js; WebJs = (Join-Path (Split-Path $Js) 'none.js') }
Find-AstSites $ctx (Resolve-Path $root).Path @('at-rest-metadata')
Invoke-Patch $ctx
