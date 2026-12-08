# Bypass permission mode - make "bypassPermissions" the mode every session starts in.
# Two independent sites, each with its own guard, so an install patched before the
# second site existed still picks it up on the next run (see CLAUDE.md). Both are
# found in the syntax tree (sites.mjs).

# webview/index.js - seed the permissionMode signal. Up to 2.1.221 it was seeded with
# "default"; from 2.1.222 it starts as `void 0` and renders as "default" via
# `?? "default"`. The site is the session store's `permissionMode` field, whatever
# its seed; the minified signal-fn name is captured rather than assumed.
function Set-BypassSignalSeed {
    param($Ctx)
    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss "webview/index.js not found"; return }
    $s = Get-Site $Ctx 'bypass-permissions/seed'
    if (-not $s) { return }
    if ($s.already) { Write-Skip 'signal seed already patched'; return }
    $new = Get-InjectedJs (Join-Path $PSScriptRoot 'bypass-mode.js') @{ '__FN__' = $s.fn }
    $wc = Set-SiteEdit (Read-Text $Ctx.WebJs) $s.at $new
    if ($null -eq $wc) { Write-Miss 'permissionMode initialiser changed before this patch ran'; return }
    Write-Text $Ctx.WebJs $wc
    Write-Ok "signal seed (signal fn: $($s.fn))"
}

# extension.js - the host's initial-mode resolution. The webview overwrites the seeded
# signal with config.initialPermissionMode on every session it builds, so seeding alone
# stops working the moment that resolution returns something else - which is what the
# auto-mode rollout did by leaving "auto" in the persisted globalState default.
# The site is getInitialPermissionMode, by name: its head up to the `{` of its body.
function Set-BypassInitialMode {
    param($Ctx)
    if (-not (Test-Path $Ctx.Js)) { Write-Miss "extension.js not found"; return }
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* BYPASS-INITIAL-MODE */')) { Write-Skip 'initial mode already patched'; return }
    $s = Get-Site $Ctx 'bypass-permissions/initial'
    if (-not $s) { return }
    $js = Set-SiteEdit $js $s.at (Get-InjectedJs (Join-Path $PSScriptRoot 'initial-mode.js'))
    if ($null -eq $js) { Write-Miss 'getInitialPermissionMode() changed before this patch ran'; return }
    Write-Text $Ctx.Js $js
    Write-Ok 'initial permission mode'
}

function Invoke-Patch {
    param($Ctx)
    Set-BypassSignalSeed $Ctx
    Set-BypassInitialMode $Ctx
}
