# Header fit - the panel header fits the panel at every width.
#
# The header is a plain flex row: its icon buttons never shrink, so in a narrow
# panel the title is squeezed to nothing and then "+" runs out past the frame.
# This patch folds the header's secondary buttons, one at a time, into a
# "More actions" button right before "+", so the title, the power button and
# "+" always stay. Every anchor is resolved before a byte is written.
#
#   (1) webview/index.js - the runtime (shared lib/js + runtime/*) prepended,
#       and the overflow button rendered right before New session
#   (2) webview/index.css - the folded state, the overflow button, measure mode
function Invoke-Patch {
    param($Ctx)

    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* HEADERFIT */')) { Write-Skip 'already patched'; return }

    # (1) The header's last button, New session (lib/sites/header.mjs): the jsx
    # factory and the icon-button component it is drawn with, and the place
    # before it; nothing is consumed or retyped.
    $at = Get-Site $Ctx 'lib-header/newSession'
    if (-not $at) { return }

    # The app's classes the runtime and the stylesheet name, filled in now so a
    # miss writes nothing at all (lib/CssModules.ps1).
    $libs = @('ccDom.js', 'ccWatch.js', 'ccPlace.js', 'ccMenu.js', 'ccDots.js') | ForEach-Object { Get-LibJsPath $_ }
    $mine = @('units.js', 'rung.js', 'measure.js', 'fit.js', 'more.js') | ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" }
    $runtime = Expand-CssClasses $Ctx ((($libs + $mine) | ForEach-Object { Read-Text $_ }) -join "`n")
    $css = Expand-CssClasses $Ctx (Read-Text (Join-Path $PSScriptRoot 'fit.css')) -Stylesheet
    $missing = @($runtime.Missing) + @($css.Missing) | Where-Object { $_ }
    if ($missing) { Write-Miss "no single app class for $($missing -join ', ')"; return }

    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'sites/more.js') ([ordered]@{
        '__JSX__' = $at.jsx; '__BTN__' = $at.button
    })).Trim()
    $header = Set-SiteEdit $wc $at.at $call
    if ($null -eq $header) { Write-Miss 'the header changed before this patch ran'; return }
    Write-Text $Ctx.WebJs ("/* HEADERFIT */`n" + $runtime.Text + "`n" + $header)
    Write-Ok 'header items fold into a More actions button before New session'

    # (2) The shared menu's stylesheet, which otherwise arrives only with created-files.
    Add-SharedStyle $Ctx 'ccMenu.css' '/* CCMENUCSS */' 'shared menu CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'fit.css') '/* HEADERFITCSS */' 'header fit CSS'
}
