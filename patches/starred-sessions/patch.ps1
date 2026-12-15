# starred-sessions - a star in each session's hover actions (beside rename and
# archive), and a Starred tab beside Local and Cloud that lists the starred
# sessions the way Local lists them all. Stars stay until they are taken off.
#
# Every site is resolved before a byte is written (sites.mjs):
#   webview/index.js  the runtime (runtime/*) prepended; in the session list the
#                     tab, the sessions shown, the empty text and the hooks
#                     (sites/list.mjs); in a row the star (sites/row.mjs)
#   webview/index.css the tab row's icon-only form when the labels do not fit
#                     (tabs.css), and a starred row's star kept in view
#                     (star.css)
#   extension.js      the loader of cc-host/starred-sessions.js, which keeps the
#                     list in a file and sends it to every panel, plus a guard
#                     at every chat surface's onDidReceiveMessage

# A site's edits, each with its text: edits/<kind>.js filled with the names the
# site found, and __TEXT__ with the code it replaces (when it wraps that code).
function Get-StarEdits {
    param($Site, $Names)
    foreach ($e in @($Site.edits)) {
        $tokens = [ordered]@{ '__TEXT__' = [string]$e.text }
        foreach ($k in $Names.Keys) { $tokens[$k] = $Names[$k] }
        $new = (Get-InjectedJs (Join-Path $PSScriptRoot "edits/$($e.kind).js") $tokens).Trim()
        [pscustomobject]@{ Pos = [long]$e.pos; Edit = $e.at; New = $new }
    }
}

function Invoke-Patch {
    param($Ctx)

    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    if (-not (Test-Path $Ctx.Js)) { Write-Miss 'extension.js not found'; return }

    $wc = Read-Text $Ctx.WebJs
    $js = Read-Text $Ctx.Js
    if ($wc.Contains('/* STARREDSESSIONS */') -and $js.Contains('/* STARREDSESSIONSHOST */')) {
        Write-Skip 'already patched'; return
    }

    $list = Get-Site $Ctx 'starred-sessions/list'
    if (-not $list) { return }
    $row = Get-Site $Ctx 'starred-sessions/row'
    if (-not $row) { return }

    $hooked = Add-WebviewMessageHook $Ctx $js (Join-Path $PSScriptRoot 'host/hook.js')
    if (-not $hooked) { Write-Miss 'webview message listener not found'; return }

    $edits = @(
        Get-StarEdits $list ([ordered]@{
            '__USESTATE__' = $list.useState; '__USEEFFECT__' = $list.useEffect; '__SESSIONS__' = $list.sessions
            '__TAB__' = $list.tab; '__SETTAB__' = $list.setTab; '__FLAG__' = $list.flag
            '__JSX__' = $list.jsx; '__CSS__' = $list.css
        })
        Get-StarEdits $row ([ordered]@{
            '__JSX__' = $row.jsx; '__CSS__' = $row.css; '__SESSION__' = $row.session; '__DESCRIBEDBY__' = $row.describedBy
            '__READY__' = $row.ready; '__HOVERED__' = $row.hovered
        })
    )
    # From the end of the bundle back, so no edit moves the text another is found by.
    $out = Set-SiteEdits $wc @($edits | Sort-Object -Property Pos -Descending)
    if ($null -eq $out) { Write-Miss 'the session list changed before this patch ran'; return }

    $runtime = (@('store.js', 'view.js', 'ui.js') |
        ForEach-Object { Read-Text (Join-Path $PSScriptRoot "runtime/$_") }) -join "`n"
    $hostJs = (@('file.js', 'star.js') | ForEach-Object { Read-Text (Join-Path $PSScriptRoot "host/$_") }) -join "`n"
    $stub = Get-HostModuleStub $Ctx 'starred-sessions' $hostJs.Trim()

    Write-Text $Ctx.WebJs ("/* STARREDSESSIONS */`n" + $runtime + "`n" + $out)
    Write-Text $Ctx.Js ("/* STARREDSESSIONSHOST */`n" + $stub + "`n" + $hooked)
    Write-Ok "star in each session's hover actions + a Starred tab ($($edits.Count) edits)"
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'tabs.css') '/* STARREDSESSIONSCSS */' 'starred-sessions tab row CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'star.css') '/* STARREDSESSIONSSTARCSS */' 'starred-sessions row star CSS'
}
