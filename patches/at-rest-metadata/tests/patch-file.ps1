# Runs this patch on one file, the way apply.ps1 runs it on extension.js.
# tests/rule.test.js calls it on a copy of the upstream sample.
#   powershell -NoProfile -ExecutionPolicy Bypass -File patch-file.ps1 <file>
param([Parameter(Mandatory)][string]$Js)
$ErrorActionPreference = 'Stop'
$lib = Join-Path $PSScriptRoot '..\..\..\lib'
foreach ($f in 'Ui', 'Io', 'Patch') { . (Join-Path $lib "$f.ps1") }
. (Join-Path $PSScriptRoot '..\patch.ps1')
Invoke-Patch @{ Js = $Js }
