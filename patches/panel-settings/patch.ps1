# Panel settings - a gear in the input footer row that opens a small settings
# dialog, and the first setting to live in it: raise a Windows notification when
# a run finishes.
#
# Three coupled edits, and every anchor is resolved before a single byte is
# written. A gear with no host behind it is worse than no gear - it is a control
# that does nothing and says nothing about why.
#
#   (1) webview/index.js - the runtime prepended, and __ccSettingsGear(...)
#       rendered in the input footer right after the flex spacer
#   (2) extension.js     - the toast raiser prepended, plus a __ccnotify guard at
#       the top of every chat surface's onDidReceiveMessage
#   (3) webview/index.css - the gear, dialog and switch stylesheets
#
# The PowerShell that actually raises the toast stays a real .ps1 in host/ and
# travels as -EncodedCommand, so the injected JS carries one opaque constant
# rather than a script inside a string.
function Invoke-Patch {
    param($Ctx)

    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    if (-not (Test-Path $Ctx.Js)) { Write-Miss 'extension.js not found'; return }

    $wc = Read-Text $Ctx.WebJs
    $js = Read-Text $Ctx.Js
    if ($wc.Contains('/* PANELSETTINGS */')) { Write-Skip 'already patched'; return }

    # (1) The input footer, found in the syntax tree by its props (sites.mjs),
    # and the flex spacer it draws: the session variable, the minified jsx
    # factory and the CSS-module map come with it, so none is hardcoded. A text
    # anchor for it broke three times (2.1.330 a prop, 2.1.334 a longer body,
    # 2.1.336 the component wrapped in a call).
    $site = Get-Site $Ctx 'panel-settings/footer'
    if (-not $site) { return }

    # (2) The host listener - resolved now, written only once (1) is known good.
    $hooked = Add-WebviewMessageHook $Ctx $js (Join-Path $PSScriptRoot 'host/hook.js')
    if (-not $hooked) { Write-Miss 'webview message listener not found'; return }

    $ps1 = Read-Text (Join-Path $PSScriptRoot 'host/toast.ps1')
    $b64 = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($ps1))
    # show.js raises the toast, notify.js decides whether to; the base64'd
    # PowerShell only belongs to the first.
    $hostJs = (Get-InjectedJs (Join-Path $PSScriptRoot 'host/show.js') @{ '__TOAST_B64__' = $b64 }) +
              "`n" + (Read-Text (Join-Path $PSScriptRoot 'host/notify.js'))

    # The dialog chrome is the shared one (prompt-queue's three dialogs use the
    # same file); it guards itself, so whichever of the two lands first wins and
    # the other is a no-op.
    $parts = @((Get-LibJsPath 'ccModal.js'), (Get-LibJsPath 'ccReply.js')) +
             (@('store.js', 'icon.js', 'trace.js', 'label.js', 'hostlink.js', 'queue-gate.js',
                'watch.js', 'row.js', 'dialog.js', 'gear.js') |
                ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" })
    $runtime = ($parts | ForEach-Object { Read-Text $_ }) -join "`n"

    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'runtime/gear-call.js') ([ordered]@{
        '__JSX__' = $site.jsx; '__SESSION__' = $site.session; '__CSS__' = $site.css
    })).Trim()

    $wc = Set-SiteEdit $wc $site.at $call
    if ($null -eq $wc) { Write-Miss 'the input footer changed before this patch ran'; return }
    Write-Text $Ctx.WebJs ("/* PANELSETTINGS */`n" + $runtime + "`n" + $wc)
    Write-Text $Ctx.Js ("/* NOTIFYHOST */`n" + $hostJs.Trim() + "`n" + $hooked)
    Write-Ok "settings gear + notify-on-finish (session: $($site.session), css: $($site.css))"

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'gear.css') '/* PANELSETTINGSGEAR */' 'settings gear CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'settings-dialog.css') '/* PANELSETTINGSDIALOG */' 'settings dialog CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'settings-switch.css') '/* PANELSETTINGSSWITCH */' 'settings switch CSS'
}
