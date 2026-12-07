# Zoom

**Type:** feature
**Touches:** `webview/cc-panel.html`
**Guard marker:** `/* ZOOM */`

`Ctrl`+Scroll / pinch to zoom the webview, persisted in `localStorage`. The first panel script (`Add-PanelScript -First`). Run before `input-rtl` and `prompt-queue` (their scripts go after it).

The injected runtime is `zoom.js` (formatted JS, `__NONCE__` placeholder, filled by the host for each panel). `patch.ps1` only loads it via `Get-InjectedJs` and injects - no JS lives in the PowerShell.

Exposes a single `Invoke-Patch $Ctx` (dot-sourced and called by `../../apply.ps1`). Idempotent and fail-safe: if the panel-script slot cannot be placed it skips instead of corrupting anything.
