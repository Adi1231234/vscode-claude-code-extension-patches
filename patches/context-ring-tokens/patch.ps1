# Context ring tokens - "243k / 267k" beside the footer's context ring, and the
# exact numbers in its tooltip.
#
# The ring is two components side by side in the bundle: a gate that gets the
# token count and the gauge's full mark, works out the percentage and hands only
# that on, and the button that draws it. Both are found in the syntax tree by
# their props (sites.mjs), and four edits are made in them:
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

    # The gate and the button, by their props; in them the percentage the gate
    # passes, the button's percentage prop, the child that draws the ring
    # (taken whole: since 2.1.334 it chooses the ring by look) and the tooltip
    # text built from Math.round of what is left (sites.mjs).
    $g = Get-Site $Ctx 'context-ring-tokens/ring'
    if (-not $g) { return }

    $site = { param($name, $subs) (Get-InjectedJs (Join-Path $PSScriptRoot "sites/$name.js") $subs).Trim() }
    $wc = Set-SiteEdits $wc @(
        @{ Edit = $g.tip; New = (& $site 'tip' @{ '__LEFT__' = $g.left }) }
        @{ Edit = $g.child; New = (& $site 'children' @{ '__RING__' = $g.ring; '__JSX__' = $g.jsx }) }
        @{ Edit = $g.param; New = (& $site 'param' @{}) }
        @{ Edit = $g.pass; New = (& $site 'pass' @{ '__USED__' = $g.used; '__FULL__' = $g.full }) }
    )
    if ($null -eq $wc) { Write-Miss 'the context ring changed before this patch ran'; return }

    Write-Text $Ctx.WebJs ((Read-Text (Join-Path $PSScriptRoot 'runtime/ctx.js')) + "`n" + $wc)
    Write-Ok "context ring token count (button: $($g.button))"

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'ring.css') '/* CTXTOKENSCSS */' 'context ring label CSS'
}
