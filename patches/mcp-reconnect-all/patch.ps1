# MCP reconnect all - one button in the MCP servers dialog that reconnects every
# server in it, the way its own per-server Reconnect does: the same session call,
# the same busy state, the same success/error line, and the list read again after.
# README.md.
#
# The sites are found in the syntax tree (sites.mjs):
#   (1) the dialog's own Reconnect handler, which names everything the button
#       needs: the call that clears the message line, the busy setter, the
#       session operations, the success and error setters and what the catch
#       does after the error, the list refresh and what the finally does after it
#   (2) the filter field's place in the dialog body: the button goes right
#       before it, under the same condition (servers loaded, none selected)
#   (3) the busy state's own name, from the hook that declares its setter
#   (4) webview/index.css - the gap under the button, its own guard
# A text anchor for (1) spelled the handler's whole body out and broke twice
# (2.1.334 a step on each side, 2.1.336 the server's display name).
function Invoke-Patch {
    param($Ctx)

    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* MCPRECONNECTALL */')) { Write-Skip 'already patched'; return }

    $s = Get-Site $Ctx 'mcp-reconnect-all/dialog'
    if (-not $s) { return }
    $button = Get-InjectedJs (Join-Path $PSScriptRoot 'sites/button.js') ([ordered]@{
        '__COND__'     = $s.cond
        '__JSX__'      = $s.jsx
        '__CSS__'      = $s.css
        '__SERVERS__'  = $s.servers
        '__BUSY__'     = $s.busy
        '__SETBUSY__'  = $s.setBusy
        '__CLEAR__'    = $s.clear
        '__OPS__'      = $s.ops
        '__SETDONE__'  = $s.setDone
        '__SETERROR__' = $s.setError
        '__ONERROR__'  = $s.onError
        '__REFRESH__'  = $s.refresh
        '__ONREAD__'   = $s.onRead
    })
    $wc = Set-SiteEdit $wc $s.at $button.Trim()
    if ($null -eq $wc) { Write-Miss 'the MCP dialog changed before this patch ran'; return }
    Write-Text $Ctx.WebJs $wc
    Write-Ok 'Reconnect all button in the MCP servers dialog'

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'button.css') '/* MCPRECONNECTALLCSS */' 'Reconnect all CSS'
}
