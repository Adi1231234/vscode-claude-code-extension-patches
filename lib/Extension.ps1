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
        # sensible fallbacks; overwritten by detection below
        Nonce              = 'B'
        MessageInputClass  = 'messageInput_cKsPxg'
        MentionMirrorClass = 'mentionMirror_cKsPxg'
        PvHash             = 'vRjSkQ'
        MsgHash            = '07S1Yg'
        MsgActionBtnClass  = 'actionButton_v2CdxQ'
        MdRootClass        = 'root_-a7MRw'
        PillClass          = 'pill_jamplw'
        # No fallback: footer-fit writes rules against it, and refuses without it.
        FooterHash         = $null
        AgentsPillClass    = $null
        CacheHostClass     = $null
        # Every CSS-module map in the webview bundle (lib/CssModules.ps1): what
        # {{key}} / {{key@within}} placeholders in injected CSS and JS resolve to.
        CssModules         = @()
    }

    if (Test-Path $ctx.Js) {
        $js = [System.IO.File]::ReadAllText($ctx.Js)
        if ($js -match 'nonce="\$\{([A-Za-z0-9_]+)\}"[^>]*src="\$\{[A-Za-z0-9_]+\}"[^>]*type="module"') { $ctx.Nonce = $matches[1] }
        if ($js -match 'messageInput:"(messageInput_[a-zA-Z0-9]+)"') { $ctx.MessageInputClass = $matches[1] }
        if ($js -match 'mentionMirror:"(mentionMirror_[a-zA-Z0-9]+)"') { $ctx.MentionMirrorClass = $matches[1] }
    }
    if (Test-Path $ctx.WebJs) {
        $wc = [System.IO.File]::ReadAllText($ctx.WebJs)
        $css = if (Test-Path $ctx.Css) { [System.IO.File]::ReadAllText($ctx.Css) } else { '' }
        $ctx.CssModules = $mods = Get-CssModules $wc $css
        # Every class below comes from the same resolver as {{key}}: since
        # 2.1.334 the first `key:"key_<h>"` in the bundle can be a new-look
        # overlay's, so a plain search is no longer exact (lib/CssOverlays.ps1).
        # A key with a unique sibling is named through it ("root" alone is far
        # too common; four modules define actionButton, three a pill).
        if ($h = Get-CssHash $mods 'previewOverlay') { $ctx.PvHash = $h }
        if ($h = Get-CssHash $mods 'messagesContainer') { $ctx.MsgHash = $h }
        if ($c = Resolve-CssClass $mods 'actionButton' 'subtleVisible') { $ctx.MsgActionBtnClass = $c }
        if ($c = Resolve-CssClass $mods 'root' 'codeBlockWrapper') { $ctx.MdRootClass = $c }
        if ($c = Resolve-CssClass $mods 'pill' 'pillLink') { $ctx.PillClass = $c }
        if ($h = Get-CssHash $mods 'inputFooterV2') { $ctx.FooterHash = $h }
        if ($c = Resolve-CssClass $mods 'agentsPill') { $ctx.AgentsPillClass = $c }
        # The prompt-cache clock: its module is {indicator, host, cold}.
        if (($c = Resolve-CssClass $mods 'host' 'cold') -and (Resolve-CssClass $mods 'indicator' 'cold')) { $ctx.CacheHostClass = $c }
    }

    return $ctx
}

# One $Ctx per VS Code build that has the extension installed (stable and
# Insiders side by side both get patched). An editor without it is reported and skipped, not fatal.
function Find-ClaudeExtensions {
    foreach ($e in Get-EditorExtensionRoots) {
        try { Find-ClaudeExtension -ExtensionsDir $e.Root -Editor $e.Editor }
        catch { Write-Info "$($e.Editor): no Claude Code extension under $($e.Root)" }
    }
}
