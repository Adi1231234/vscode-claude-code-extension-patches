# Footer fit - the input footer row fits the panel at every width.
#
# The footer already fits itself: a ladder of stages (data-fit-stage 0..2) it
# climbs while its row does not fit. It stops at 2, where upstream's own buttons
# always fit and ours do not. This patch extends that same ladder: its own narrow
# form first, then our buttons folded one by one into an overflow menu, then a
# wrapped row. Every anchor is resolved before a byte is written.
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
    if (-not $Ctx.FooterHash) { Write-Miss 'input-footer CSS module not found'; return }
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

    # The app's status items that fold last. One whose module was not found gets
    # a class nothing carries: it then never folds, and the row wraps for it as
    # before - where an empty name would be the selector "." and throw.
    $app = @{
        '__CACHE__'  = $(if ($Ctx.CacheHostClass) { $Ctx.CacheHostClass } else { 'cc-none' })
        '__AGENTS__' = $(if ($Ctx.AgentsPillClass) { $Ctx.AgentsPillClass } else { 'cc-none' })
        '__PILL__'   = $(if ($Ctx.PillClass) { $Ctx.PillClass } else { 'cc-none' })
        '__SLASH__'  = "menuButton_$($Ctx.FooterHash)"
    }
    # The menu is placed in the panel's zoom (lib/js/ccPlace.js, shared; the first copy in wins).
    # The three-dots glyph is shared with header-fit (lib/js/ccDots.js).
    $files = @((Get-LibJsPath 'ccPlace.js'), (Get-LibJsPath 'ccDots.js')) +
        (@('cut.js', 'fold.js', 'menu-items.js', 'menu.js', 'more.js') | ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" })
    $runtime = ($files | ForEach-Object { Read-Text $_ }) -join "`n"
    Write-Text $Ctx.WebJs ("/* FOOTERFIT */`n" + (Expand-JsTokens $runtime $app) + "`n" + $wc)
    Write-Ok "footer fit ladder + overflow menu (stage: $($f.state).stage, menu css: $($s.menu.css))"

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'fit.css') '/* FOOTERFITCSS */' 'footer fit CSS' ($app + @{
        '__BTN__'     = "footerButton_$($Ctx.FooterHash)"
        '__PRIMARY__' = "footerButtonPrimary_$($Ctx.FooterHash)"
        '__SPACER__'  = "spacer_$($Ctx.FooterHash)"
        '__CHIP__'    = "selectionChip_$($Ctx.FooterHash)"
    })
}
