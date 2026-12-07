# Zoom (Ctrl+Scroll / pinch), persisted in localStorage. The first panel
# script (lib/PanelScripts.ps1): it must run before input-rtl / prompt-queue.
# The runtime lives in zoom.js (formatted JS); this only injects it.
#
# The panel scripts load from one slot right after the app's module <script>
# (lib/sites/panel.mjs). When this patch found that tag with a text anchor,
# 2.1.310's new id ahead of the nonce made it miss and took the whole chain
# (input-rtl, the queue, copy-message ...) down with it.
function Invoke-Patch {
    param($Ctx)
    $script = Get-InjectedJs (Join-Path $PSScriptRoot 'zoom.js')
    Add-PanelScript $Ctx $script '/* ZOOM */' 'zoom' -First
}
