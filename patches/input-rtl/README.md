# Input RTL

**Type:** feature
**Touches:** `webview/cc-panel.html`
**Guard marker:** `/* INPUTRTL */`

Sets `dir=auto` on the composer + mention mirror so mixed-direction input renders correctly. Injected right after the ZOOM script.

The injected script is `open.js` (the `<script>` opener and guard) + the shared `lib/js/ccDom.js` and `lib/js/ccWatch.js` + `dir.js` (the composer and mention-mirror classes, `{{messageInput@mentionMirror}}` / `{{mentionMirror@messageInput}}`, filled in from the module maps). `patch.ps1` only joins and injects them - no JS lives in the PowerShell.

`dir.js` looks only at the nodes each mutation *added*, through the shared observer (`__ccWatch`), instead of re-querying the whole document on every mutation anywhere in the panel - a streaming reply is a mutation a frame. The attribute is written once per element, only while it is missing, so the patch never wakes the other observers or the footer fitter (see "The webview runtime" in `../../CLAUDE.md`).

Exposes a single `Invoke-Patch $Ctx` (dot-sourced and called by `../../apply.ps1`). Idempotent and fail-safe: if the panel-script slot cannot be placed it skips instead of corrupting anything.
