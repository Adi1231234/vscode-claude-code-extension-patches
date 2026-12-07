# Session-history dialog clipped on the left (text cut mid-word, no ellipsis).
# The dropdown is position:fixed, sized with min(400px,100vw - 32px) and placed
# with `right: documentElement.clientWidth - anchorRect.right`. Under the CSS zoom
# this repo's zoom patch applies to <body>, viewport units and clientWidth keep
# reporting the UNZOOMED viewport while every getBoundingClientRect is 1/zoom of
# it - so that subtraction mixes two coordinate systems and both the offset and
# the width come out inflated, pushing the box off the left edge of the panel.
# Fix: read the viewport in the same units as the anchor rect and clamp the box
# into the panel (which also fixes the 6px overhang upstream has at zoom 1).
# The replacement lives in js/dropdown-box.js; its __TOKEN__ placeholders are
# filled with the names the site query captured, so it keeps its minified names.
function Invoke-Patch {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* HISTDLGFIX */')) { Write-Skip 'already patched'; return }

    # The `let` of the anchor's rect, the viewport width and the box style built
    # from them (sites.mjs), replaced whole.
    $s = Get-Site $Ctx 'history-dialog-clip/placement'
    if (-not $s) { return }
    $new = Get-InjectedJs (Join-Path $PSScriptRoot 'js\dropdown-box.js') ([ordered]@{
            '__RECT__'  = $s.rect
            '__REF__'   = $s.ref
            '__VIEW__'  = $s.view
            '__STYLE__' = $s.style
        })
    $out = Set-SiteEdit $wc $s.at $new
    if ($null -eq $out) { Write-Miss 'the history dialog placement changed before this patch ran'; return }
    # The box is placed in the panel's zoom (lib/js/ccPlace.js, shared; the first copy in wins).
    Write-Text $Ctx.WebJs ((Read-Text (Get-LibJsPath 'ccPlace.js')) + "`n" + $out)
    Write-Ok 'history dialog placed in panel coordinates (no longer clipped under zoom)'
}
