# Subagent stream flags. The extension builds the SDK query options without
# `forwardSubagentText`, and with `agentProgressSummaries` explicitly undefined, so
# the CLI forwards only a subagent's tool calls and results (never its text or
# thinking) and never sends a rolling summary in `task_progress`. Both are plain
# init-config options; turning them on is display-only - they feed the SDK progress
# sink, not the parent's context and not the transcript.
# The replacement expression lives in js/flags.js; this file only finds the site and writes.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js -match '/\* SUBAGENTFLAGS \*/') { Write-Skip 'already patched'; return }

    # The key itself, in the options the panel launches every chat with, found in
    # the syntax tree (sites.mjs) - never by its neighbours: spelling the pair
    # out broke when promptSuggestions went from void 0 to !0 (2.1.325).
    $s = Get-Site $Ctx 'subagent-stream-flags/flags'
    if (-not $s) { return }
    $flags = (Get-InjectedJs (Join-Path $PSScriptRoot 'js/flags.js')).Trim()
    $js = Set-SiteEdit $js $s.at $flags
    if ($null -eq $js) { Write-Miss 'the SDK query options changed before this patch ran'; return }
    Write-Text $Ctx.Js ("/* SUBAGENTFLAGS */`n" + $js)
    Write-Ok 'subagent text + progress summaries forwarded'
}
