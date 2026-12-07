# session-status - the header's "Learn Claude Code" button gives its place to a
# power button that shows whether this chat's Claude process is running (green),
# starting (amber), or stopped (red), and stops or starts it behind a confirm
# dialog. While the process is down, the red error banner it left stands down:
# the button and its dialog carry that error instead.
#
# One file, two sites, every anchor resolved before a byte is written:
#
#   the header   the Learn button's whole expression, replaced by a call into the
#                runtime with the app's own jsx factory, icon button, sessions and
#                context (js/button-call.js)
#   the banner   one line at the top of the error banner's body, after it has
#                worked out what the error offers (js/banner-guard.js)
#
# The runtime (runtime/*) reads the session store's own signals and calls its
# own methods; this checks they are in the bundle first.
function Invoke-Patch {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* SESSIONSTATUS */')) { Write-Skip 'already patched'; return }

    # What the runtime calls (store). A release that renamed any of these would
    # draw a button that cannot tell or do what it says. (readyChannelIdSignal
    # is read when it is there: 2.1.294 has a plain field instead -
    # runtime/state.js.) Then the header's Learn button, told by the onboarding
    # flag it reads (learn), and the error banner's return, told by its
    # errorBanner class, with the value that offers a new conversation (banner).
    # All in sites.mjs.
    $sites = @{}
    foreach ($name in 'store', 'learn', 'banner') {
        $sites[$name] = Get-Site $Ctx "session-status/$name"
        if (-not $sites[$name]) { return }
    }
    $learn = $sites.learn

    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'js/button-call.js') ([ordered]@{
        '__JSX__' = $learn.jsx; '__BUTTON__' = $learn.button; '__SESSIONS__' = $learn.sessions; '__CONTEXT__' = $learn.context
    })).Trim()
    $guard = (Get-InjectedJs (Join-Path $PSScriptRoot 'js/banner-guard.js') ([ordered]@{
        '__RESUME__' = $sites.banner.resume
    })).Trim()

    $runtime = (@((Get-LibJsPath 'ccModal.js')) +
        (@('state.js', 'glyph.js', 'dom.js', 'actions.js', 'view.js', 'error-block.js', 'dialog.js', 'banner.js', 'button.js') |
            ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" }) |
        ForEach-Object { Read-Text $_ }) -join "`n"

    $wc = Set-SiteEdits $wc @(
        @{ Edit = $sites.banner.at; New = "`n" + $guard + "`n" }
        @{ Edit = $learn.at; New = $call }
    )
    if ($null -eq $wc) { Write-Miss 'a session-status site changed before this patch ran'; return }

    Write-Text $Ctx.WebJs ("/* SESSIONSTATUS */`n" + $runtime + "`n" + $wc)
    Write-Ok 'Claude process status button in the header, in place of Learn'

    Add-SharedStyle $Ctx 'ccModal.css' '/* QMODAL */' 'shared dialog CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'session-status.css') '/* SESSIONSTATUSCSS */' 'session status CSS'
}
