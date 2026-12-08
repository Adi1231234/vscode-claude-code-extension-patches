# Reusable patch operations shared by the patches/ folders. Keeping these here
# means each patch stays a few lines of intent, and the read/guard/inject/write
# boilerplate lives in exactly one place.

# Append a CSS resource to the webview stylesheet, once (guarded by a marker the
# resource itself contains).
#
# An app class is named as {{key}} / {{key@within}} and filled in from the
# bundle's own CSS-module maps (lib/CssModules.ps1), so a hash is never written
# down in a file that outlives the release that minted it - and never matched
# by substring, which Blink cannot index. A selector whose class resolves to no
# class, or to more than one, is left out and reported as [part]; the rest of the
# sheet is written (lib/CssRules.ps1). $Tokens expands __TOKEN__ placeholders too.
function Add-StyleBlock {
    param($Ctx, [string]$CssPath, [string]$Guard, [string]$Label, $Tokens = @{})
    $css = Read-Text $Ctx.Css
    if ($css.Contains($Guard)) { Write-Skip "$Label already present"; return }
    $x = Expand-CssClasses $Ctx (Expand-JsTokens (Read-Text $CssPath) $Tokens) -Stylesheet
    if ($x.Dropped -and -not $x.Kept) { Write-Miss "$($Label): no single app class for $($x.Missing -join ', ')"; return }
    Add-Text $Ctx.Css ("`r`n`r`n" + $x.Text)
    if ($x.Dropped) { Write-Part "$($Label) appended without $($x.Dropped) selector(s): no single app class for $($x.Missing -join ', ')"; return }
    Write-Ok "$Label appended"
}

# Injected JS with its {{key}} / {{key@within}} app classes filled in, or $null
# after a [miss] naming each that resolves to no class or to several. Unlike a
# stylesheet, a script has no piece it can leave out: one missing class and the
# patch writes nothing.
function Expand-ScriptClasses {
    param($Ctx, [string]$Script, [string]$Label)
    $x = Expand-CssClasses $Ctx $Script
    if ($x.Missing.Count) { Write-Miss "$($Label): no single app class for $($x.Missing -join ', ')"; return $null }
    $x.Text
}

# The panel scripts (Add-PanelScript) are in lib/PanelScripts.ps1.

# Every chat surface in extension.js (editor tab / sidebar / session list)
# installs the same webview message listener: log the message, hand it to the
# comms object. A patch that answers messages of its own drops a returning guard
# at the very top of each of them, ahead of the app's protocol switch - which
# would otherwise log ours as unknown.
#
# The listeners are found in the syntax tree (lib/sites/webview-hook.mjs): a
# listener whose body hands the message to a comms object, its arrow wrapped in
# a helper call or not (2.1.327 wrapped it). The guard goes right after the
# arrow's `{`, and everything already there is carried through untouched, so
# several patches can hook the same listener and neither the order they run in
# nor the ones already installed matter. $HookPath is a .js resource with three
# placeholders: __WV__ (the view), __MSG__ (the message) and __COMMS__ (the
# comms object).
#
# Returns the new text, or $null when the listeners are not found - callers
# are expected to Write-Miss and leave the bundle alone.
function Add-WebviewMessageHook {
    param($Ctx, [string]$Js, [string]$HookPath)
    $site = Get-Site $Ctx 'lib-webview-hook/listeners'
    if (-not $site) { return $null }
    $hook = Read-Text $HookPath
    $edits = foreach ($l in @($site)) {
        @{ Edit = $l.at; New = (Expand-JsTokens $hook ([ordered]@{
                    '__WV__' = $l.wv; '__MSG__' = $l.msg; '__COMMS__' = $l.comms
                })).Trim() }
    }
    Set-SiteEdits $Js @($edits)
}

# Substitute __TOKEN__ placeholders in an injected-JS string. Literal .Replace
# (not -replace) so substitution values are never treated as regex. Keeps every
# injected script as real, formatted JS in its own .js file - never a PS string.
function Expand-JsTokens {
    param([string]$Js, $Subs)
    foreach ($k in $Subs.Keys) { $Js = $Js.Replace($k, [string]$Subs[$k]) }
    $Js
}

# Read a .js resource and expand its __TOKEN__ placeholders. The one way patches
# pull in JS: no JS ever lives inside a PowerShell string literal.
function Get-InjectedJs {
    param([string]$Path, $Subs = @{})
    Expand-JsTokens (Read-Text $Path) $Subs
}

# The shared lib/js and lib/css resources (Get-LibJsPath, Add-SharedStyle) are
# in lib/Shared.ps1.

# There was a third loader here, Add-CcWtResolveHelper, which prepended a
# resolver that found a <sid>.jsonl across the worktree project dirs. Its only
# two callers were retired once the app grew resolveSessionFile() of its own
# (see "Retired patches" in the root README), so it went with them rather than
# sitting in lib/ looking like plumbing something depends on. `git log` has it if
# a patch ever needs that walk again.
