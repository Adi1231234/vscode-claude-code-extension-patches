# Bidi marks printed as literal escape text in the middle of a message.
# The webview sanitises every rendered string through a Trojan-Source mitigation
# that turns each bidi control character into its own printable escape text, so a
# stray RLM inside an answer is shown rather than applied. Fix: drop the three
# implicit marks (ALM / LRM / RLM) before that pass, and leave the mitigation to
# escape the characters that can actually reorder a run (overrides, embeddings,
# isolates). Base direction stays a per-message decision - see patches/message-bidi.
# The marks' class (js/strip-marks.js) goes in before the app's class, and the
# call that drops them (js/strip-call.js) right before the app's .replace().
function Invoke-Patch {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* BIDIMARKS */')) { Write-Skip 'already patched'; return }

    # The sanitiser's .replace(), told by its callback printing escape text, and
    # the declaration of the class it replaces (sites.mjs).
    $s = Get-Site $Ctx 'bidi-mark-strip/sanitiser'
    if (-not $s) { return }
    $out = Set-SiteEdits $wc @(
        @{ Edit = $s.decl; New = (Get-InjectedJs (Join-Path $PSScriptRoot 'js\strip-marks.js')).Trim() + "`n" }
        @{ Edit = $s.recv; New = (Get-InjectedJs (Join-Path $PSScriptRoot 'js\strip-call.js')).Trim() }
    )
    if ($null -eq $out) { Write-Miss 'the bidi sanitiser changed before this patch ran'; return }
    Write-Text $Ctx.WebJs $out
    Write-Ok 'bidi marks dropped instead of rendered as escape text'
}
