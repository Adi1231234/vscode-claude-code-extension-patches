# agent-input - the message box talks to the agent on screen. While an agent's
# view is open (patches/agent-tree), Enter sends what is typed to that agent
# instead of the main conversation; the queue above the box is that agent's
# own lane (patches/prompt-queue).
#
#   webview/index.js  the chat's submit handler sends through
#                     __ccAgentInput.route(session) (webview/route.js), with the
#                     shared target and agent-store runtimes ahead of it
#   extension.js      a "cc_agent_send" request beside the app's own
#                     stop_subagent, answered by host/deliver.js, and the mods
#                     folder on the CLI's spawn (lib/Mods.ps1)
#   patches-mods/agent-input   the mod the host hands the message to while the
#                     CLI's own send_task_message answers "Unsupported"
#
# Every site is resolved before a byte is written, and each bundle carries
# its own guard: a webview half with no host half would send into nothing.
$MinVersion = [version]'2.1.287'

# Both sites are found in the syntax tree (sites.mjs):
#   send     the chat's submit, the one awaited session.send that passes a
#            `{kind:"human"}` origin and `inlinePastes` (and is not a fork's
#            first message, see sites.mjs); only `await <s>.send(` is rewritten,
#            so options it grows (2.1.334, 2.1.337) carry through
#   request  the host's request switch, at the app's own `case "stop_subagent"`

function Get-AgentInputRuntime {
    $parts = @((Get-LibJsPath 'ccStore.js'), (Get-LibJsPath 'ccTarget.js'), (Get-LibJsPath 'ccOutbox.js'), (Get-LibJsPath 'ccAgentStore.js'),
        (Join-Path $PSScriptRoot 'webview/route.js'))
    ($parts | ForEach-Object { (Read-Text $_).Trim() }) -join "`n"
}

function Invoke-Patch {
    param($Ctx)

    if ($Ctx.Version -lt $MinVersion) {
        Write-Info "needs Claude Code $MinVersion or later (mods); this install is $($Ctx.Version) - left alone"
        return
    }
    foreach ($f in @($Ctx.Js, $Ctx.WebJs)) { if (-not (Test-Path $f)) { Write-Miss "$f not found"; return } }
    $wc = Read-Text $Ctx.WebJs
    $js = Read-Text $Ctx.Js
    if ($wc.Contains('/* AGENTINPUT */') -and $js.Contains('/* AGENTINPUTHOST */')) { Write-Skip 'already patched'; return }
    if ($wc.Contains('/* AGENTINPUT */') -or $js.Contains('/* AGENTINPUTHOST */')) { Write-Miss 'only one half is in place - restore the pristine bundles and run again'; return }

    # Nothing is written until the end, so the spawn edit can come first and
    # the request switch is found in the text it gives back.
    $js = Add-ModsToSpawn $Ctx $js
    if (-not $js) { Write-Miss 'CLI spawn extraArgs site not found exactly once'; return }
    $send = Get-Site $Ctx 'agent-input/send'
    $case = Get-Site $Ctx 'agent-input/request'
    if (-not $send -or -not $case) { return }
    $runtime = Get-AgentInputRuntime

    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'webview/send-call.js') @{ '__STORE__' = $send.store }).Trim()
    $wc = Set-SiteEdit $wc $send.at $call
    $caseJs = (Get-InjectedJs (Join-Path $PSScriptRoot 'host/case.js') @{ '__MSG__' = $case.msg }).Trim()
    $js = Set-SiteEdit $js $case.at $caseJs
    if ($null -eq $wc -or $null -eq $js) { Write-Miss 'the chat submit send or the host request switch changed before this patch ran'; return }

    $modDir = Install-Mod $Ctx (Join-Path $PSScriptRoot 'mod') 'agent-input'
    $hostJs = (Read-Text (Join-Path $PSScriptRoot 'host/deliver.js')).Trim()
    Write-Text $Ctx.Js ("/* AGENTINPUTHOST */`n" + $hostJs + "`n" + $js)
    Write-Text $Ctx.WebJs ("/* AGENTINPUT */`n" + $runtime + "`n" + $wc)
    Write-Ok "the message box sends to the agent on screen (host + mod $modDir)"
}
