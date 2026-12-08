# lib/CssModules.ps1: every CSS-module map in the bundle is read, whatever its
# keys look like. Run:
#   powershell -NoProfile -ExecutionPolicy Bypass -File lib/tests/css-modules.test.ps1
# Exits 1 when a check failed.
#
#   1. a map with a quoted key (a class with a hyphen) is read whole
#   2. classes of that map resolve, alone and as {{root@...}}
#   3. a map of bare keys is read as before
#   4. an object whose values are not <key>_<hash> is not a module
#   5. a new-look overlay or new-look-only map does not make an old key
#      ambiguous (2.1.334: 20 patches wrote nothing, lib/sites/css.mjs)
#
# The fixtures are the shapes of 2.1.301's markdown module (KaTeX's classes
# quoted beside codeBlockWrapper) and of a plain one. A reader that took bare
# keys only dropped the first, and rtl and message-bidi wrote nothing.
$ErrorActionPreference = 'Stop'
foreach ($f in 'CssModules', 'Editors', 'Node', 'Io') { . (Join-Path $PSScriptRoot "..\$f.ps1") }

# The maps as the run reads them: lib/sites/css.mjs over the text, in Node.
$runtime = Find-NodeRuntime
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) "cc-css-test-$PID.js"
function Read-Maps([string]$Js) {
    [System.IO.File]::WriteAllText($tmp, $Js)
    $r = Invoke-NodeScript $runtime (Join-Path $PSScriptRoot '..\ast\locate.mjs') @($tmp, $tmp, "lib-css=$(Join-Path $PSScriptRoot '..\sites\css.mjs')")
    ($r.Out | ConvertFrom-Json).sites.'lib-css/modules'
}

$failed = 0
function Check([string]$Name, [bool]$Ok) {
    if ($Ok) { Write-Host "PASS  $Name" } else { Write-Host "FAIL  $Name"; $script:failed++ }
}

$bundle = 'var PU={root:"root_-a7MRw","katex-display":"katex-display_-a7MRw",' +
          'codeBlockWrapper:"codeBlockWrapper_-a7MRw"};' +
          'var aJ1={root:"root_o3SSrg",toolSummary:"toolSummary_o3SSrg"};' +
          'var cfg={mode:"fast",level:"high"};'
$mods = Get-CssModules (Read-Maps $bundle)
$md = @($mods | Where-Object { $_.ContainsKey('codeBlockWrapper') })

Check 'a map with a quoted key is read whole' ($md.Count -eq 1 -and $md[0].Count -eq 3 -and
    $md[0]['katex-display'] -eq 'katex-display_-a7MRw')
$Ctx = @{ CssModules = $mods }
$r = Expand-CssClasses $Ctx '.{{codeBlockWrapper}} .{{root@codeBlockWrapper}} .{{root@toolSummary}}'
Check 'its classes resolve, alone and as root@' ($r.Missing.Count -eq 0 -and
    $r.Text -eq '.codeBlockWrapper_-a7MRw .root_-a7MRw .root_o3SSrg')
Check 'a map of bare keys is read as before' (@($mods | Where-Object { $_.ContainsKey('toolSummary') }).Count -eq 1)
Check 'an object that is not a module is left out' ($mods.Count -eq 2)

# 2.1.334's shape: the old chat map, a new-look overlay merged into it by the
# bundle's helper, and a new-look-only component that index.css never styles.
# The old key stays exact; neither of the other two makes it ambiguous.
$look = 'var me={messageGradient:"messageGradient_07S1Yg",turn:"turn_07S1Yg"};' +
        'var Ott={messageGradient:"messageGradient_S9APUw",turn:"turn_S9APUw"};' +
        'var Ln={otherInput:"otherInput_hONcXw"};var U4e={otherInput:"otherInput_DQw33w"};' +
        'function Xe(e,t){for(let[n,o]of Object.entries(t))if(n in e&&o!==void 0)e[n]+=` ${o}`}' +
        'function Fin(){for(let e of[Vo,fn,me])Xe(e,Ott)}'
$css = '.messageGradient_07S1Yg{} .turn_S9APUw{} .otherInput_hONcXw{}'
$Ctx = @{ CssModules = (Get-CssModules (Read-Maps $look) $css) }
$r = Expand-CssClasses $Ctx '.{{messageGradient}} .{{otherInput}}'
Check 'an overlay and an unstyled new-look map leave the old class exact' ($r.Missing.Count -eq 0 -and
    $r.Text -eq '.messageGradient_07S1Yg .otherInput_hONcXw')
Check 'without the stylesheet only the overlay is ruled out' (
    (Expand-CssClasses @{ CssModules = (Get-CssModules (Read-Maps $look)) } '.{{messageGradient}} .{{otherInput}}').Missing -join ',' -eq '{{otherInput}}')

# Names and keys are compared as written. 2.1.336's overlay `Kt` once threw out
# the real map `kt` (a PowerShell @{} ignores case), and a module may hold `.Foo`
# beside `.foo`, which Windows PowerShell's JSON reader refused as an object.
$case = 'var kt={chip:"chip_lower1",Chip:"Chip_lower1"};var Kt={chip:"chip_upper2"};' +
        'function Xe(e,t){for(let[n,o]of Object.entries(t))if(n in e&&o!==void 0)e[n]+=` ${o}`}' +
        'function Fin(){for(let e of[me])Xe(e,Kt)}'
$Ctx = @{ CssModules = (Get-CssModules (Read-Maps $case) '.chip_lower1{} .chip_upper2{}') }
$r = Expand-CssClasses $Ctx '.{{chip}} .{{Chip}}'
Check 'an overlay named like a map in another case leaves that map in' ($r.Missing.Count -eq 0 -and
    $r.Text -eq '.chip_lower1 .Chip_lower1')

Remove-Item $tmp -ErrorAction SilentlyContinue
if ($failed) { exit 1 }
