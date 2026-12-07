# Locates the installed Claude Code extension and builds the shared context object
# that every patch receives. The context carries the three file paths plus the
# minified identifiers a few webview patches need (nonce, composer class names,
# image-preview hash) - detected once here so each patch stays single-purpose.
# Which directories to look in is Editors.ps1' business.

# Newest wins, by version - not by name: sorted as text, "2.1.90" beats "2.1.227".
function Get-ExtensionVersion {
    param([string]$Name)

    if ($Name -match '^anthropic\.claude-code-(\d+(\.\d+)*)') { [version]$matches[1] } else { [version]'0.0' }
}

function Find-ClaudeExtension {
    param(
        [string]$ExtensionsDir = (Join-Path $env:USERPROFILE '.vscode\extensions'),
        [string]$Editor = (Get-EditorNameFromRoot $ExtensionsDir)
    )

    $latest = Get-ChildItem $ExtensionsDir -Directory -Filter "anthropic.claude-code-*" -ErrorAction SilentlyContinue |
        Sort-Object { Get-ExtensionVersion $_.Name } -Descending | Select-Object -First 1
    if (-not $latest) { throw "Claude Code extension not found under $ExtensionsDir" }

    $ctx = @{
        Editor             = $Editor
        Dir                = $latest.FullName
        Name               = $latest.Name
        Version            = Get-ExtensionVersion $latest.Name
        Js                 = Join-Path $latest.FullName "extension.js"
        WebJs              = Join-Path $latest.FullName "webview\index.js"
        Css                = Join-Path $latest.FullName "webview\index.css"
        # The patches' panel scripts, read from disk beside index.js for every
        # panel built (lib/PanelScripts.ps1). Written by apply.ps1, not shipped.
        Panel              = Join-Path $latest.FullName "webview\cc-panel.html"
        # Read off the original bundles once the run holds them
        # (Set-BundleContext): $null until then, and $null if not found.
        Nonce              = $null
        MessageInputClass  = $null
        MentionMirrorClass = $null
        PvHash             = $null
        MsgHash            = $null
        MsgActionBtnClass  = $null
        MdRootClass        = $null
        PillClass          = $null
        FooterHash         = $null
        AgentsPillClass    = $null
        CacheHostClass     = $null
        # Every CSS-module map in the webview bundle (lib/CssModules.ps1): what
        # {{key}} / {{key@within}} placeholders in injected CSS and JS resolve to.
        CssModules         = @()
        Sites              = @{}
    }
    return $ctx
}

# The minified names a few patches need, from the syntax tree of the original
# bundles (lib/sites/panel.mjs, lib/sites/css.mjs): the panel script's nonce,
# every CSS-module map, and the classes named through them. Every class comes
# from the same resolver as {{key}}: since 2.1.334 a key can be a new-look
# overlay's too (lib/CssOverlays.ps1). A key with a unique sibling is named
# through it ("root" alone is far too common; four modules define
# actionButton, three a pill). One not found stays $null and is reported.
function Set-BundleContext {
    param($Ctx)
    if ($s = Get-Site $Ctx 'lib-panel/nonce') { $Ctx.Nonce = $s.nonce }
    $site = Get-Site $Ctx 'lib-css/modules'
    if (-not $site) { return }
    $Ctx.CssModules = $mods = Get-CssModules $site (Read-Text $Ctx.Css)
    $want = [ordered]@{
        MessageInputClass  = { Resolve-CssClass $mods 'messageInput' 'mentionMirror' }
        MentionMirrorClass = { Resolve-CssClass $mods 'mentionMirror' 'messageInput' }
        PvHash             = { Get-CssHash $mods 'previewOverlay' }
        MsgHash            = { Get-CssHash $mods 'messagesContainer' }
        MsgActionBtnClass  = { Resolve-CssClass $mods 'actionButton' 'subtleVisible' }
        MdRootClass        = { Resolve-CssClass $mods 'root' 'codeBlockWrapper' }
        PillClass          = { Resolve-CssClass $mods 'pill' 'pillLink' }
        FooterHash         = { Get-CssHash $mods 'inputFooterV2' }
        AgentsPillClass    = { Resolve-CssClass $mods 'agentsPill' }
        # The prompt-cache clock: its module is {indicator, host, cold}.
        CacheHostClass     = { if (Resolve-CssClass $mods 'indicator' 'cold') { Resolve-CssClass $mods 'host' 'cold' } }
    }
    foreach ($k in $want.Keys) {
        $v = & $want[$k]
        if ($v) { $Ctx[$k] = $v } else { Write-Info "no single app class for $k" }
    }
}
# One $Ctx per VS Code build that has the extension installed (stable and
# Insiders side by side both get patched). An editor without it is reported and skipped, not fatal.
function Find-ClaudeExtensions {
    foreach ($e in Get-EditorExtensionRoots) {
        try { Find-ClaudeExtension -ExtensionsDir $e.Root -Editor $e.Editor }
        catch { Write-Info "$($e.Editor): no Claude Code extension under $($e.Root)" }
    }
}
