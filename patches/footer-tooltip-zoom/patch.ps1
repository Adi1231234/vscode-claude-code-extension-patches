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

    # <r>=<o>?.offsetParent;if(!<o>||!<r>)return;let <i>=<r>.getBoundingClientRect();
    #   ...the left correction, carried through...
    # <a>=<bounds>(<r>);if(<i>.top-<gap>-<h><<a>.top&&<i>.bottom+<gap>+<h><=<a>.bottom)
    $rx = '(?<r>[\w$]+)=(?<o>[\w$]+)\?\.offsetParent;if\(!\k<o>\|\|!\k<r>\)return;' +
          'let (?<i>[\w$]+)=(?<rect>\k<r>\.getBoundingClientRect\(\));' +
          '.{0,300}?(?<a>[\w$]+)=(?<bounds>[\w$]+\(\k<r>\));' +
          'if\(\k<i>\.top-(?<gap>[\w$]+)-(?<h>[\w$]+)<\k<a>\.top&&\k<i>\.bottom\+\k<gap>\+\k<h><=\k<a>\.bottom\)'
    $hits = Find-NearLiteral -Text $wc -Literal '?.offsetParent;if(!' -Pattern $rx -Before 60 -After 600
    if ($hits.Count -ne 1) { Write-Miss "footer tooltip placement anchor not found ($($hits.Count) matches)"; return }
    $m = $hits[0]

    # Both rects go through ccPlace.body; the later span is replaced first so the
    # earlier one's position still holds.
    $js = Read-Text (Join-Path $PSScriptRoot 'js\in-body.js')
    $new = $wc
    foreach ($g in @($m.Groups['bounds'], $m.Groups['rect'])) {
        $new = Set-MatchText $new $g (Expand-JsTokens $js.Trim() @{ '__RECT__' = $g.Value })
    }
    # The tooltip is placed in the panel's zoom (lib/js/ccPlace.js, shared; the first copy in wins).
    Write-Text $Ctx.WebJs ((Read-Text (Get-LibJsPath 'ccPlace.js')) + "`n" + $new)
    Write-Ok 'footer tooltips placed in the panel''s own pixels (no longer off the edge under zoom)'
}
