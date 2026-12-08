# live-update - a change to the patches reaches every open window by itself,
# with no Developer: Reload Window and without stopping a Claude that works:
#   - panel code: each panel is rebuilt and takes back the Claude it had;
#   - a host module (lib/HostModule.ps1): swapped in place, then the panels;
#   - any other host code: the extension host restarts once no Claude in the
#     window works, or at once from the notification.
# README.md has the why and what was measured.
#
#   extension.js      the host runtime (host/*.js in load-order.json)
#                     prepended; four edits in upstream's comms class
#                     (sites.ps1); a hook at every chat surface's listener
#                     (host/hook.js)
#   webview/index.js  a rebuilt page launches on the kept channel (sites.ps1)
#   cc-panel.html     this patch's panel script (panel/*.js), last among the
#                     panel scripts (lib/PanelScripts.ps1)
#
# Every site is resolved before a byte is written.
. (Join-Path $PSScriptRoot 'sites.ps1')
. (Join-Path $PSScriptRoot 'panel-script.ps1')

# 2.1.331 added the started-chat handover this reuses (heldForStartedChat,
# takeStartedChannelId).
$MinVersion = [version]'2.1.331'

function Invoke-Patch {
    param($Ctx)

    if ($Ctx.Version -lt $MinVersion) {
        Write-Info "needs Claude Code $MinVersion or later (a started chat handed to a new page); this install is $($Ctx.Version) - left alone"
        return
    }
    foreach ($f in @($Ctx.Js, $Ctx.WebJs)) { if (-not (Test-Path $f)) { Write-Miss "$f not found"; return } }
    # The panel script needs the slot the panel scripts load through; put in
    # first, so the host edits below are made to the text that carries it.
    if (-not (Install-PanelSlot $Ctx)) { Write-Miss 'the app''s module <script> tag is not in extension.js exactly once - no panel scripts slot'; return }
    $js = Read-Text $Ctx.Js
    $wc = Read-Text $Ctx.WebJs
    if ($js.Contains('/* LIVEUPDATEHOST */') -and $wc.Contains('/* LIVEUPDATEWEB */')) { Write-Skip 'already patched'; return }
    # A panel is rebuilt the way it was built by panel-restart-button's
    # __ccReloadWebview, from the shape it records per webview.
    if (-not $js.Contains('__ccHtmlShape')) { Write-Miss 'panel-restart-button is not in extension.js'; return }

    $hostEdit = Edit-LiveUpdateHost $Ctx $js
    if ($hostEdit.Miss) { Write-Miss $hostEdit.Miss; return }
    $hooked = Add-WebviewMessageHook $Ctx $hostEdit.Text (Join-Path $PSScriptRoot 'host\hook.js')
    if (-not $hooked) { Write-Miss 'webview message listener not found'; return }
    $webEdit = Edit-LiveUpdateWeb $Ctx $wc
    if ($webEdit.Miss) { Write-Miss $webEdit.Miss; return }

    $hostOrder = Read-Text (Join-Path $PSScriptRoot 'host\load-order.json') | ConvertFrom-Json
    $runtime = ($hostOrder | ForEach-Object { Read-Text (Join-Path $PSScriptRoot "host\$_") }) -join "`n"
    Write-Text $Ctx.Js ("/* LIVEUPDATEHOST */`n" + $runtime + "`n" + $hooked)
    Write-Text $Ctx.WebJs $webEdit.Text
    Add-PanelScript $Ctx (Get-LiveUpdatePanelScript) '/* LIVEUPDATE */' 'live-update panel script'
    Write-Ok 'open panels take up changes by themselves; new host code waits for a quiet moment'
}
