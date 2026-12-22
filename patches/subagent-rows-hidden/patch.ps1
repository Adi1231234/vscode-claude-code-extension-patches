# Sub-agent rows stay out of the main chat. The panel matches a row to its agent
# by the id of the call that started it. After a compaction and a reload that
# call is not loaded, and an agent resumed by SendMessage is known only by the
# resuming call, so its rows matched nothing and were drawn as the main chat's
# own actions. The decision is js/agentRow.js; the site is in sites.mjs.
function Invoke-Patch {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* AGENTROWS */')) { Write-Skip 'already patched'; return }

    $s = Get-Site $Ctx 'subagent-rows-hidden/decision'
    if (-not $s) { return }
    $ask = (Get-InjectedJs (Join-Path $PSScriptRoot 'js/ask.js') ([ordered]@{ '__ASK__' = $s.ask; '__ARGS__' = $s.args })).Trim()
    $out = Set-SiteEdit $wc $s.at $ask
    if ($null -eq $out) { Write-Miss 'the check that a row belongs to an agent changed before this patch ran'; return }

    $runtime = Read-Text (Join-Path $PSScriptRoot 'js/agentRow.js')
    Write-Text $Ctx.WebJs ("/* AGENTROWS */`n" + $runtime + "`n" + $out)
    Write-Ok "a sub-agent's rows stay out of the main chat"
}
