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
        # Every CSS-module map in the webview bundle (lib/CssModules.ps1): what
        # {{key}} / {{key@within}} placeholders in injected CSS and JS resolve to.
        CssModules         = @()
        Sites              = @{}
    }
    return $ctx
}

# What several patches need from the original bundles, read once (lib/sites/panel.mjs,
# lib/sites/css.mjs): the panel script's nonce and every CSS-module map. A patch
# names the app classes it needs as {{key}} / {{key@within}} in its own files
# (lib/CssModules.ps1), so one that is not found is that patch's [miss].
function Set-BundleContext {
    param($Ctx)
    if ($s = Get-Site $Ctx 'lib-panel/nonce') { $Ctx.Nonce = $s.nonce }
    if ($site = Get-Site $Ctx 'lib-css/modules') { $Ctx.CssModules = Get-CssModules $site (Read-Text $Ctx.Css) }
}

# One $Ctx per VS Code build that has the extension installed (stable and
# Insiders side by side both get patched). An editor without it is reported and skipped, not fatal.
function Find-ClaudeExtensions {
    foreach ($e in Get-EditorExtensionRoots) {
        try { Find-ClaudeExtension -ExtensionsDir $e.Root -Editor $e.Editor }
        catch { Write-Info "$($e.Editor): no Claude Code extension under $($e.Root)" }
    }
}
