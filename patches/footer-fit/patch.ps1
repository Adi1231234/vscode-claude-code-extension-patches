# Footer fit - the input footer row fits the panel at every width.
#
# The footer already fits itself: a ladder of stages (data-fit-stage 0..2) it
# climbs while its row does not fit. It stops at 2, where upstream's own buttons
# always fit and ours do not. This patch extends that same ladder: its own narrow
# form first, then our buttons folded one by one into an overflow menu, then a
# wrapped row. Every site is resolved before a byte is written.
#
#   (1) the ladder itself (`case 2: return 2`) hands every stage past 2 to
#       __ccFold.next
#   (2) the footer component: the stage the app renders from is capped at 2,
#       the rungs reach the row as data-cc-fit, and the overflow button is
#       rendered right before the send button
#   (3) the "+" menu's class map, which the overflow menu wears
#   (4) webview/index.css - the rules for each rung
function Invoke-Patch {
    param($Ctx)

    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* FOOTERFIT */')) { Write-Skip 'already patched'; return }

    # (1) the ladder, by its own three cases; (2) the footer component, by the
    # state hook that holds its stage, with the stage it renders from, its
    # data-fit-stage and its submit button; (3) the "+" menu's CSS-module map,
    # by its keys, not its hash (sites.mjs).
    $s = @{}
    foreach ($name in 'ladder', 'footer', 'menu') {
        $s[$name] = Get-Site $Ctx "footer-fit/$name"
        if (-not $s[$name]) { return }
    }

    $site = { param($name, $subs) (Get-InjectedJs (Join-Path $PSScriptRoot "sites/$name.js") $subs).Trim() }
    $f = $s.footer
    $state = @{ '__STATE__' = $f.state }
    $wc = Set-SiteEdits $wc @(
        @{ Edit = $f.stage; New = (& $site 'stage' $state) }
        @{ Edit = $f.attr; New = (& $site 'attr' $state) }
        @{ Edit = $f.more; New = (& $site 'more' @{ '__JSX__' = $f.jsx; '__MENU__' = $s.menu.css }) }
        @{ Edit = $s.ladder.at; New = (& $site 'ladder' @{ '__STAGE__' = $s.ladder.stage }) }
    )
    if ($null -eq $wc) { Write-Miss 'a footer-fit site changed before this patch ran'; return }

    # The app's status items that fold last, each optional: one whose module is
    # not there gets a class nothing carries, so it never folds and the row wraps
    # for it as before. The footer's own classes are {{key@inputFooterV2}} in the
    # runtime and the stylesheet, and must be there.
    $app = @{
        '__CACHE__'  = Resolve-CssClass $Ctx.CssModules 'host' 'cold'      # the prompt-cache clock {indicator, host, cold}
        '__AGENTS__' = Resolve-CssClass $Ctx.CssModules 'agentsPill'
        '__PILL__'   = Resolve-CssClass $Ctx.CssModules 'pill' 'pillLink'  # Remote Control
    }
    foreach ($k in @($app.Keys)) { if (-not $app[$k]) { $app[$k] = 'cc-none' } }
    # The menu is placed in the panel's zoom (lib/js/ccPlace.js, shared; the first copy in wins).
    # The three-dots glyph is shared with header-fit (lib/js/ccDots.js).
    $files = @((Get-LibJsPath 'ccPlace.js'), (Get-LibJsPath 'ccDots.js')) +
        (@('cut.js', 'fold.js', 'menu-items.js', 'menu.js', 'more.js') | ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" })
    $runtime = Expand-ScriptClasses $Ctx (Expand-JsTokens (($files | ForEach-Object { Read-Text $_ }) -join "`n") $app) 'footer fit runtime'
    if ($null -eq $runtime) { return }
    Write-Text $Ctx.WebJs ("/* FOOTERFIT */`n" + $runtime + "`n" + $wc)
    Write-Ok "footer fit ladder + overflow menu (stage: $($f.state).stage, menu css: $($s.menu.css))"

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'fit.css') '/* FOOTERFITCSS */' 'footer fit CSS' $app
}
