# Context ring tokens - "243k / 267k" beside the footer's context ring, and the
# exact numbers in its tooltip.
#
# The ring is two components side by side in the bundle: a gate that gets the
# token count and the gauge's full mark, works out the percentage and hands only
# that on, and the button that draws it. One anchor spans both, from the gate's
# signature to the tooltip's sentence, the middle carried through verbatim:
#   (1) the gate also hands the button __ccTokens = { used, full }
#   (2) the button takes __ccTokens
#   (3) the button's child, the ring, gets the label beside it
#   (4) the tooltip's sentence carries the numbers
# Whether the ring shows at all stays upstream's: claudeCode.contextUsageThreshold
# (0 = from the first reply). See README.md.
function Invoke-Patch {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* CTXTOKENS */')) { Write-Skip 'already patched'; return }

    # The gate's third prop changed (onCompact up to 2.1.294, threshold later),
    # so the signature ends at the second. Since 2.1.334 the ring is chosen by
    # look - `<newLook>&&<gate>()?<newLook>.contextRing(<pct>):<jsx>(<ring>,...)` -
    # so the child is taken whole, from `children:` to the old ring's call, and
    # the label goes beside whichever ring it draws.
    $rx = 'function [\w$]+\(\{usedTokens:(?<used>[\w$]+),contextWindow:(?<full>[\w$]+),' +
          '.{0,300}?return (?<jsx>[\w$]+)\((?<button>[\w$]+),\{(?<pass>)percentageUsed:' +
          '.{0,300}?\}function \k<button>\(\{(?<param>)percentageUsed:(?<pct>[\w$]+),' +
          '.{0,2500}?children:(?<ring>[^,{}]{0,120}?[\w$]+\([\w$]+,\{percentage:\k<pct>,className:[\w$]+\.pie\}\))' +
          '.{0,600}?text:(?<tip>`\$\{Math\.round\((?<left>[\w$]+)\)\}% of context remaining until auto-compact\.`)'
    $hits = Find-NearLiteral -Text $wc -Literal '% of context remaining until auto-compact.' -Pattern $rx -Before 3000 -After 60
    if ($hits.Count -ne 1) { Write-Miss "context ring anchor not found ($($hits.Count) matches)"; return }
    $g = $hits[0].Groups

    $site = { param($name, $subs) (Get-InjectedJs (Join-Path $PSScriptRoot "sites/$name.js") $subs).Trim() }
    # Last span first, so every earlier span's position still holds.
    $edits = @(
        @($g['tip'], (& $site 'tip' @{ '__LEFT__' = $g['left'].Value })),
        @($g['ring'], (& $site 'children' @{ '__RING__' = $g['ring'].Value; '__JSX__' = $g['jsx'].Value })),
        @($g['param'], (& $site 'param' @{})),
        @($g['pass'], (& $site 'pass' @{ '__USED__' = $g['used'].Value; '__FULL__' = $g['full'].Value }))
    )
    foreach ($e in $edits) { $wc = Set-MatchText $wc $e[0] $e[1] }

    Write-Text $Ctx.WebJs ((Read-Text (Join-Path $PSScriptRoot 'runtime/ctx.js')) + "`n" + $wc)
    Write-Ok "context ring token count (button: $($g['button'].Value))"

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'ring.css') '/* CTXTOKENSCSS */' 'context ring label CSS'
}
