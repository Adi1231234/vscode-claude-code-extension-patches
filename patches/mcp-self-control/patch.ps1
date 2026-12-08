# MCP self control - two tools on each chat's own "claude-vscode" MCP server, so
# Claude can read its MCP servers' status and reconnect one (or every one that
# is not connected) itself instead of asking the user to open /mcp. README.md.
#
#   (1) the chat launch, where the extension builds that chat's claude-vscode
#       server and hands it to registerVSCodeMcpServerTools: the chat's channel
#       id and the server's parameter name are captured there
#   (2) the getDiagnostics schema, where the app calls its own z.string: that
#       call also leaves a reference to it (host/zod.js). It is read there, in
#       its own scope, because at the launch a short minified name (`n`, `d` -
#       2.1.301 / 2.1.306) can be one of the launch's own locals
#   (3) host/tools.js prepended; the hand-over becomes "register the app's tools,
#       then ours" (host/call.js)
# (1) and (2) are found in the syntax tree (sites.mjs): the hand-over by the
# method it calls, the channel id as the one name launchClaude asks
# this.channels.get for (a log line's wording named it until 2.1.334 moved the
# send that used to), the schema by the "getDiagnostics" tool name.
function Invoke-Patch {
    param($Ctx)

    if (-not (Test-Path $Ctx.Js)) { Write-Miss 'extension.js not found'; return }
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* MCPSELFCONTROL */')) { Write-Skip 'already patched'; return }

    $launch = Get-Site $Ctx 'mcp-self-control/launch'
    $zod = Get-Site $Ctx 'mcp-self-control/zod'
    if (-not $launch -or -not $zod) { return }
    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'host/call.js') ([ordered]@{
        '__ARG__' = $launch.arg; '__CHANNEL__' = $launch.channel
    })).Trim()
    $keep = (Get-InjectedJs (Join-Path $PSScriptRoot 'host/zod.js') @{ '__ZOD__' = $zod.zod }).Trim()
    $js = Set-SiteEdits $js @(@{ Edit = $launch.at; New = $call }, @{ Edit = $zod.at; New = $keep })
    if ($null -eq $js) { Write-Miss 'the claude-vscode hand-over or the getDiagnostics schema changed before this patch ran'; return }

    $tools = (Read-Text (Join-Path $PSScriptRoot 'host/tools.js')).Trim()
    Write-Text $Ctx.Js ("/* MCPSELFCONTROL */`n" + $tools + "`n" + $js)
    Write-Ok "mcp_server_status + reconnect_mcp_server on claude-vscode (channel: $($launch.channel), zod: $($zod.zod))"
}
