# lib/CssRules.ps1: a stylesheet is filled rule by rule, and a class that is
# not there takes only its own selector with it. Run:
#   powershell -NoProfile -ExecutionPolicy Bypass -File lib/tests/css-rules.test.ps1
#
#   1. a sheet whose classes all resolve comes out exactly as a whole-text fill
#   2. a missing class drops its selector, the rule keeps the others
#   3. a rule left with no selector goes, the next rule stays
#   4. inside @media the same holds; :is(a, b) is not split at its comma
#   5. a comment naming a missing class is left alone and drops nothing
#   6. @keyframes naming a missing class goes whole
#   7. a comma, ; or { inside a string, a comment or [ ] breaks nothing
#   8. an @supports condition is filled; naming a missing class takes the block
$ErrorActionPreference = 'Stop'
foreach ($f in 'CssModules', 'CssRules') { . (Join-Path $PSScriptRoot "..\$f.ps1") }

$failed = 0
function Check([string]$Name, [bool]$Ok) {
    if ($Ok) { Write-Host "PASS  $Name" } else { Write-Host "FAIL  $Name"; $script:failed++ }
}

$Ctx = @{ CssModules = @(@{ a = 'a_H1'; b = 'b_H1' }, @{ c = 'c_H2' }) }
$fill = { param([string]$Css) Expand-CssClasses $Ctx $Css -Stylesheet }

$sheet = "/* {{gone}} explains */`n.{{a}}, .{{b}} .x{color:red}`n@media (max-width: 9px){.{{c}}{top:0}}"
$r = & $fill $sheet
Check 'all resolved: same as a whole-text fill' ($r.Dropped -eq 0 -and $r.Kept -eq 2 -and
    $r.Text -eq (Expand-CssText $Ctx.CssModules $sheet -Stylesheet).Text)
Check 'a comment naming a missing class drops nothing' ($r.Missing.Count -eq 0)

$r = & $fill ".{{a}},`n.{{gone}} .y{margin:0}"
Check 'a missing class drops only its selector' ($r.Dropped -eq 1 -and $r.Text -eq '.a_H1{margin:0}' -and
    $r.Missing -join ',' -eq '{{gone}}')

$r = & $fill ".{{gone}}{margin:0}`n.{{b}}{padding:0}"
Check 'a rule with no selector left goes, the next stays' ($r.Kept -eq 1 -and $r.Text -eq "`n.b_H1{padding:0}")

$r = & $fill "@media (x){:is(.{{a}}, .{{c}}) p, .{{gone}}{top:0}}"
Check 'inside @media, and :is( ) kept whole' ($r.Dropped -eq 1 -and $r.Text -eq '@media (x){:is(.a_H1, .c_H2) p{top:0}}')

$r = & $fill "@keyframes k{from{left:var(--{{gone}})}}.{{a}}{top:0}"
Check '@keyframes with a missing class goes whole' ($r.Dropped -eq 1 -and $r.Text -eq '.a_H1{top:0}')

# A comma, `;` or `{` inside a string or a comment is not the sheet's: the
# first reading split `[aria-label="Claude, thinking"]` there and wrote an
# unclosed string that swallowed the next rule (message-cards' cards.css).
$r = & $fill '[aria-label="Claude, thinking"] .{{gone}}, .{{a}}{top:0}.{{b}}{left:0}'
Check 'a comma in a string is not a selector break' ($r.Dropped -eq 1 -and $r.Text -eq ' .a_H1{top:0}.b_H1{left:0}')
$r = & $fill '[title="a;b{"] .{{gone}}, .{{a}}{top:0}'
Check 'a ; or { in a string ends nothing' ($r.Dropped -eq 1 -and $r.Text -eq ' .a_H1{top:0}')
$r = & $fill '.{{gone}} /* a, b; c{ */, .{{a}}{top:0}'
Check 'a comma, ; or { in a comment ends nothing' ($r.Dropped -eq 1 -and $r.Text -eq ' .a_H1{top:0}')
$r = & $fill '[data-x="{{a}}"], .{{b}}{top:0}'
Check 'a [ ] attribute keeps its own comma-free value' ($r.Dropped -eq 0 -and $r.Text -eq '[data-x="a_H1"], .b_H1{top:0}')

# An at-rule's condition is filled too, and a missing class there takes the block.
$r = & $fill '@supports selector(.{{a}}){.{{b}}{top:0}}'
Check '@supports condition filled' ($r.Dropped -eq 0 -and $r.Text -eq '@supports selector(.a_H1){.b_H1{top:0}}')
$r = & $fill '@supports selector(.{{gone}}){.{{b}}{top:0}}.{{a}}{left:0}'
Check '@supports naming a missing class goes whole' ($r.Dropped -eq 1 -and $r.Text -eq '.a_H1{left:0}' -and
    $r.Missing -join ',' -eq '{{gone}}')

if ($failed) { exit 1 }
