# "Restart Claude" in the panel header, next to Session history: reloads the one
# panel it was clicked in - webview and CLI process both - instead of the whole
# window.
#
# Three sites, two files, one feature, so they are written as a unit: every
# anchor is resolved first and nothing is written unless all of them matched. A
# button with no host handler behind it is worse than no button.
#
#   webview/index.js  the header button itself (js/restart-button.js) - a
#                     zero-width insert before the Session history button that
#                     captures the app's own icon-button component and the
#                     context/store it is rendered with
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

    # The header's Session history + New session pair (lib/HeaderAnchor.ps1): a
    # zero-width match that captures the element factory, icon button, context
    # and store - nothing is consumed or retyped.
    # getHtmlForWebview(<webview>,<session>,<prompt>,<sidebar>,<fullEditor>,<listOnly>[,...]){
    # - the definition; every call site carries a `this.` prefix and real arguments.
    # 2.1.294 added a seventh, `<reopenedAfterRestart>=!1`, so anything after the
    # sixth is allowed and left out of the replay: a reload by hand is not a
    # reopen after a restart, and its default is what a fresh render passes.
    $rxHtml = '(getHtmlForWebview\(([\w$]+),([\w$]+),([\w$]+),([\w$]+),([\w$]+),([\w$]+)(?:,[\w$]+(?:=[\w$!.]+)?)*\)\{)'

    $btn = Find-HeaderIconGroup $wc
    $nBtn = $btn.Count
    $nHtml = [regex]::Matches($xc, $rxHtml).Count
    if ($nBtn -ne 1) { Write-Miss "header button anchor not found ($nBtn matches)"; return }
    if ($nHtml -ne 1) { Write-Miss "getHtmlForWebview anchor not found ($nHtml matches)"; return }

    $hooked = Add-WebviewMessageHook $Ctx $xc (Join-Path $PSScriptRoot 'js\host-hook.js')
    if (-not $hooked) { Write-Miss 'webview message-listener anchor not found'; return }

    $button = Get-InjectedJs (Join-Path $PSScriptRoot 'js\restart-button.js') ([ordered]@{
            '__FACTORY__' = '${1}'
            '__BUTTON__'  = '${2}'
            '__CONTEXT__' = '${3}'
            '__STORE__'   = '${4}'
        })
    $reload = Get-InjectedJs (Join-Path $PSScriptRoot 'js\host-reload.js') ([ordered]@{
            '__SIGNATURE__'   = '${1}'
            '__WEBVIEW__'     = '${2}'
            '__SIDEBAR__'     = '${5}'
            '__FULL_EDITOR__' = '${6}'
            '__LIST_ONLY__'   = '${7}'
        })

    Write-Text $Ctx.WebJs (Set-MatchText $wc $btn[0] $btn[0].Result($button))
    Write-Text $Ctx.Js ([regex]::Replace($hooked, $rxHtml, $reload))
    Write-Ok 'restart button in the header, reloading one panel'
}
