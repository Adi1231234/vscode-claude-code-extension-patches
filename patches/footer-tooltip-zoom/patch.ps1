# The footer's tooltips (context ring, prompt-cache clock, usage) run off the
# left edge of the panel under the zoom patch. Upstream's tooltip measures its
# host with getBoundingClientRect (viewport pixels) and writes the result into
# its own style (the body's pixels), so at zoom 1.32 its "back on screen"
# correction moves it 1.32 times too far. Fix: turn the two rects it reads into
# the body's pixels as they are read (lib/js/ccPlace.js), so every value it
# compares and writes is in one unit. Proof and numbers: README.md.
function Invoke-Patch {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* FOOTERTIPZOOM */')) { Write-Skip 'already patched'; return }

    # The offsetParent's rect and its clipping bounds, the two reads the
    # placement compares (sites.mjs); both go through ccPlace.body.
    $s = Get-Site $Ctx 'footer-tooltip-zoom/rects'
    if (-not $s) { return }
    $js = (Read-Text (Join-Path $PSScriptRoot 'js\in-body.js')).Trim()
    $new = Set-SiteEdits $wc @(
        @{ Edit = $s.boundsAt; New = (Expand-JsTokens $js @{ '__RECT__' = $s.bounds }) }
        @{ Edit = $s.rectAt; New = (Expand-JsTokens $js @{ '__RECT__' = $s.rect }) }
    )
    if ($null -eq $new) { Write-Miss 'the footer tooltip placement changed before this patch ran'; return }
    # The tooltip is placed in the panel's zoom (lib/js/ccPlace.js, shared; the first copy in wins).
    Write-Text $Ctx.WebJs ((Read-Text (Get-LibJsPath 'ccPlace.js')) + "`n" + $new)
    Write-Ok 'footer tooltips placed in the panel''s own pixels (no longer off the edge under zoom)'
}
