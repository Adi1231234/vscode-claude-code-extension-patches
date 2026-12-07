# Other sessions see a conversation under the title it was given in the panel
# (ListAgents, SendMessage), not under a name made from its folder (see
# README.md for the proof).
#
# Two sites in extension.js, both host methods every channel passes through:
#   channelInitialized - its CLI has started; a resumed session is known here
#   sessionIdArrived   - its CLI said which session it runs (first turn, fork)
# Each body opens with a call to __ccSessionName, which reads the session's
# newest title from its transcript and sends it to that CLI as a rename, once
# per channel and session. The host runtime lives in host/name.js and is
# prepended; the calls are js/*.js. The methods are found in the syntax tree by
# name, their parameters by what the body does with them (sites.mjs). Both or
# neither: either one alone leaves one of the two cases unnamed.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* SESSIONNAMESYNC */')) { Write-Skip 'already patched'; return }

    $init = Get-Site $Ctx 'session-name-sync/initialized'
    $arrived = Get-Site $Ctx 'session-name-sync/arrived'
    if (-not $init -or -not $arrived) { return }
    $js = Set-SiteEdits $js @(
        @{ Edit = $init.at; New = (Get-InjectedJs (Join-Path $PSScriptRoot 'js/initialized.js') @{ '__CH_ID__' = $init.chId }).Trim() },
        @{ Edit = $arrived.at; New = (Get-InjectedJs (Join-Path $PSScriptRoot 'js/arrived.js') ([ordered]@{
            '__CH__' = $arrived.ch; '__SID__' = $arrived.sid })).Trim() }
    )
    if ($null -eq $js) { Write-Miss 'channelInitialized / sessionIdArrived changed before this patch ran'; return }

    $parts = @((Get-LibJsPath 'ccProjects.js'), (Get-LibJsPath 'ccTranscript.js'),
               (Join-Path $PSScriptRoot 'host/name.js'))
    $runtime = ($parts | ForEach-Object { (Read-Text $_).Trim() }) -join "`n"
    Write-Text $Ctx.Js ("/* SESSIONNAMESYNC */`n" + $runtime + "`n" + $js)
    Write-Ok 'a session takes its panel title as the name other sessions see'
}
