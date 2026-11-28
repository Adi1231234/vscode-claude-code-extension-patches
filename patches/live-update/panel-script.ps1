# live-update: this patch's own panel script (panel/*.js), the panel's half of a
# rebuild. It goes last among the panel scripts (lib/PanelScripts.ps1).
function Get-LiveUpdatePanelScript {
    $parts = @(Join-Path $PSScriptRoot 'panel\open.js')
    # The store and message-box finders, write-only-on-change, the one observer,
    # the session store as pushes: self-guarded, so copies after the first are no-ops.
    $parts += @('ccStore.js', 'ccDom.js', 'ccWatch.js', 'ccSession.js') | ForEach-Object { Get-LibJsPath $_ }
    $parts += @('shown.js', 'draft.js', 'reload.js') | ForEach-Object { Join-Path $PSScriptRoot "panel\$_" }
    ($parts | ForEach-Object { Read-Text $_ }) -join "`n"
}
