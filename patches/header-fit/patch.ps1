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

    # (1) <jsx>(<icon button>,{ariaLabel:"New session",iconSize:20,onClick:()=>{
    #       if(!<ctx>.startNewConversationTab())<store>.createSession()}
    # Zero-width: it only finds the header's last button and captures the jsx
    # factory and the icon-button component; nothing is consumed or retyped.
    $rx = '(?=([\w$]+)\(([\w$]+),\{ariaLabel:"New session",iconSize:20,onClick:\(\)=>\{' +
          'if\(!([\w$]+)\.startNewConversationTab\(\)\)([\w$]+)\.createSession\(\)\})'
    $at = Find-NearLiteral $wc 'ariaLabel:"New session",iconSize:20,' $rx -Before 60 -After 200
    if ($at.Count -ne 1) { Write-Miss "New session button anchor not found ($($at.Count) matches)"; return }

    # The app's classes the runtime and the stylesheet name, filled in now so a
    # miss writes nothing at all (lib/CssModules.ps1).
    $libs = @('ccDom.js', 'ccWatch.js', 'ccPlace.js', 'ccMenu.js', 'ccDots.js') | ForEach-Object { Get-LibJsPath $_ }
    $mine = @('units.js', 'rung.js', 'measure.js', 'fit.js', 'more.js') | ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" }
    $runtime = Expand-CssClasses $Ctx ((($libs + $mine) | ForEach-Object { Read-Text $_ }) -join "`n")
    $css = Expand-CssClasses $Ctx (Read-Text (Join-Path $PSScriptRoot 'fit.css')) -Stylesheet
    $missing = @($runtime.Missing) + @($css.Missing) | Where-Object { $_ }
    if ($missing) { Write-Miss "no single app class for $($missing -join ', ')"; return }

    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'sites/more.js') ([ordered]@{
        '__JSX__' = '${1}'; '__BTN__' = '${2}'
    })).Trim()
    Write-Text $Ctx.WebJs ("/* HEADERFIT */`n" + $runtime.Text + "`n" + (Set-MatchText $wc $at[0] $at[0].Result($call)))
    Write-Ok 'header items fold into a More actions button before New session'

    # (2) The shared menu's stylesheet, which otherwise arrives only with created-files.
    Add-SharedStyle $Ctx 'ccMenu.css' '/* CCMENUCSS */' 'shared menu CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'fit.css') '/* HEADERFITCSS */' 'header fit CSS'
}
