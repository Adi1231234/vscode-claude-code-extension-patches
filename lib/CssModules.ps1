# The app's own class names, exactly - for injected CSS and JS.
#
# Every class the webview draws comes from a CSS-module map in its bundle:
# {root:"root_ZUQaOA",toolSummary:"toolSummary_ZUQaOA",...} - each key plus one
# hash shared by the whole module, a new hash every release. Patches used to
# reach them by substring ([class*="toolSummary_"]), which Blink cannot file
# under any class: such a rule is tried on every element on every style pass,
# and every class change anywhere re-checks every element that has a class
# (tools/perf measured both). So a patch names the class, and this fills it in.
#
#   {{toolSummary}}             the one module that defines toolSummary
#   {{root@toolSummary}}        root, from the module that also defines
#                               toolSummary (five modules define a root)
#
# A key that no module defines, or that more than one does and nothing narrows
# it to one, is a miss: the caller writes nothing (fail-safe), never a guess.

$script:CssPlaceholder = '\{\{(?<key>[A-Za-z][A-Za-z0-9_]*)(?:@(?<within>[A-Za-z][A-Za-z0-9_]*))?\}\}'

# Every module map the panel draws from, as hashtables of key -> class, out of
# the syntax-tree answer (lib/sites/css.mjs). Read once per install, in
# Set-BundleContext.
#
# A key is a bare name or a quoted one: a class with a hyphen in it is quoted
# ("katex-display":"katex-display_-a7MRw"). 2.1.301 put KaTeX's classes into the
# markdown module, and a reader that took bare keys only dropped that whole map -
# codeBlockWrapper with it - so rtl and message-bidi wrote nothing.
#
# Only the maps of what the panel draws today are kept: an overlay merged into
# another map, or a map index.css ($Css) never styles (a new-look part), would
# make the old key ambiguous (lib/sites/css.mjs has the 2.1.334 story).
#
# Names and keys are compared as written: a PowerShell @{} ignores case, and
# overlay `Kt` once threw out the real map `kt` (2.1.336 lost 75 keys that way).
function Get-CssModules {
    param($Site, [string]$Css)
    $overlays = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($o in @($Site.overlays)) { if ($o) { [void]$overlays.Add($o) } }
    $mods = @()
    foreach ($m in @($Site.maps)) {
        if ($m.name -and $overlays.Contains($m.name)) { continue }
        if (-not (Test-CssStyled $Css $m.hash)) { continue }
        $keys = [System.Collections.Generic.Dictionary[string, string]]::new([StringComparer]::Ordinal)
        foreach ($p in @($m.keys)) { $keys[$p[0]] = $p[1] }
        $mods += , $keys
    }
    return , $mods
}
# Whether the panel's stylesheet styles any class of the module with this hash.
# On 2.1.332 every one of 125 maps was styled there. Without the stylesheet
# nothing is ruled out.
function Test-CssStyled {
    param([string]$Css, [string]$Hash)
    if (-not $Css) { return $true }
    return [regex]::IsMatch($Css, '_' + [regex]::Escape($Hash) + '(?![\w-])')
}

function Resolve-CssClass {
    param($Modules, [string]$Key, [string]$Within)
    $hits = @($Modules | Where-Object { $_.ContainsKey($Key) -and (-not $Within -or $_.ContainsKey($Within)) })
    if ($hits.Count -ne 1) { return $null }
    return $hits[0][$Key]
}

# Fill in every {{key}} / {{key@within}}. Returns the text and the placeholders
# that resolved to no class or to more than one. -Stylesheet leaves /* comments */
# alone (a comment that explains the syntax is not a class), and fills the sheet
# rule by rule (lib/CssRules.ps1): a selector whose class is not there is left
# out, the rest of the sheet stands, and .Dropped counts what went.
#
# The evaluators are plain script blocks, never .GetNewClosure(): a closure runs
# in a module of its own that sees global functions only. `-File apply.ps1`
# happens to make lib/ global, but install.ps1 runs `& $apply`, where lib/ is
# script-scoped - and there Resolve-CssClass was "not recognized" and every patch
# that names an app class threw. Both blocks are called synchronously from inside
# these functions, so $Modules and $missing are in reach without capturing them.
function Expand-CssText {
    param($Modules, [string]$Text, [switch]$Stylesheet)
    $rx = if ($Stylesheet) { '/\*[\s\S]*?\*/|' + $script:CssPlaceholder } else { $script:CssPlaceholder }
    $missing = New-Object System.Collections.Generic.List[string]
    $out = [regex]::Replace($Text, $rx, {
        param($m)
        if (-not $m.Groups['key'].Success) { return $m.Value }   # a comment
        $c = Resolve-CssClass $Modules $m.Groups['key'].Value $m.Groups['within'].Value
        if ($c) { return $c }
        $missing.Add($m.Value)
        $m.Value
    })
    return @{ Text = $out; Missing = @($missing | Sort-Object -Unique) }
}

function Expand-CssClasses {
    param($Ctx, [string]$Text, [switch]$Stylesheet)
    $modules = $Ctx.CssModules
    if (-not $Stylesheet) { return Expand-CssText $modules $Text }
    # A placeholder's braces are not CSS: the rule reader gets the sheet with
    # each one swapped for a brace-free token, and every piece it fills, and the
    # comments it copies, get the placeholder back.
    $held = New-Object System.Collections.Generic.List[string]
    $hidden = [regex]::Replace($Text, $script:CssPlaceholder, {
        param($m)
        $held.Add($m.Value)
        "$([char]1)$($held.Count - 1)$([char]2)"
    })
    $r = Expand-CssRules $hidden {
        param($piece)
        if ($piece.IndexOf([char]1) -lt 0) { return @{ Text = $piece; Missing = @() } }   # no class in it
        Expand-CssText $modules (Show-CssPlaceholders $piece $held) -Stylesheet
    }
    $r.Text = Show-CssPlaceholders $r.Text $held
    $r
}

function Show-CssPlaceholders {
    param([string]$Text, $Held)
    [regex]::Replace($Text, "$([char]1)(\d+)$([char]2)", { param($m) $Held[[int]$m.Groups[1].Value] })
}