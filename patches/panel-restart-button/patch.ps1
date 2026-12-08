# "Restart Claude" in the panel header, next to Session history: reloads the one
# panel it was clicked in - webview and CLI process both - instead of the whole
# window.
#
# Three sites, two files, one feature, so they are written as a unit: every
# site is resolved first and nothing is written unless all of them were found. A
# button with no host handler behind it is worse than no button.
#
#   webview/index.js  the header button itself (js/restart-button.js), put in
#                     before the Session history button with the app's own
#                     icon-button component and the context/store it is
#                     rendered with (lib/sites/header.mjs)
#   extension.js      __ccReloadWebview + the per-webview shape record on
#                     getHtmlForWebview (js/host-reload.js), and js/host-hook.js
#                     at every chat surface's message listener, installed by the
#                     shared Add-WebviewMessageHook
function Invoke-Patch {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    $xc = Read-Text $Ctx.Js
    if ($wc.Contains('/* PANELRESTARTBTN */') -and $xc.Contains('/* PANELRESTART */')) {
        Write-Skip 'already patched'; return
    }

    # The header's Session history button (lib/sites/header.mjs), with the
    # element factory, icon button, context and store it is drawn with; and
    # getHtmlForWebview's definition, its signature and the names of its first
    # six parameters (sites.mjs). The button goes in before Session history,
    # the shape record right after the method's `{`.
    $btn = Get-Site $Ctx 'lib-header/history'
    $html = Get-Site $Ctx 'panel-restart-button/render'
    if (-not $btn -or -not $html) { return }

    $hooked = Add-WebviewMessageHook $Ctx $xc (Join-Path $PSScriptRoot 'js\host-hook.js')
    if (-not $hooked) { Write-Miss 'webview message-listener site not found'; return }

    $button = Get-InjectedJs (Join-Path $PSScriptRoot 'js\restart-button.js') ([ordered]@{
            '__FACTORY__' = $btn.factory
            '__BUTTON__'  = $btn.button
            '__CONTEXT__' = $btn.context
            '__STORE__'   = $btn.store
        })
    $reload = Get-InjectedJs (Join-Path $PSScriptRoot 'js\host-reload.js') ([ordered]@{
            '__SIGNATURE__'   = $html.signature
            '__WEBVIEW__'     = $html.webview
            '__RENDER_WITH__' = $html.renderWith
            '__SIDEBAR__'     = $html.sidebar
            '__FULL_EDITOR__' = $html.fullEditor
            '__LIST_ONLY__'   = $html.listOnly
        })

    $newWc = Set-SiteEdit $wc $btn.at $button
    $newXc = Set-SiteEdit $hooked $html.at $reload
    if ($null -eq $newWc -or $null -eq $newXc) { Write-Miss 'a header or getHtmlForWebview site changed before this patch ran'; return }
    Write-Text $Ctx.WebJs $newWc
    Write-Text $Ctx.Js $newXc
    Write-Ok 'restart button in the header, reloading one panel'
}
