# Worktree sessions in history - the history-list handler hardcodes
# includeWorktrees:!1 (off). Flip it to !0 so /resume and the history panel list
# sessions from every worktree of the repo. Found in the syntax tree by key
# (sites.mjs): the options whose `dir` is `this.cwd` and that set includeWorktrees,
# whatever else they carry; fail-safe if absent. The replacement value lives in
# include-worktrees-on.js (no JS inline in this script).
function Invoke-Patch {
    param($Ctx)
    $s = Get-Site $Ctx 'worktree-history/include'
    if (-not $s) { return }
    if ($s.already) { Write-Skip 'already patched'; return }
    $new = Get-InjectedJs (Join-Path $PSScriptRoot 'include-worktrees-on.js')
    $edits = foreach ($e in @($s.at)) { @{ Edit = $e; New = $new } }
    $js = Set-SiteEdits (Read-Text $Ctx.Js) @($edits)
    if ($null -eq $js) { Write-Miss 'includeWorktrees changed before this patch ran'; return }
    Write-Text $Ctx.Js $js
    Write-Ok 'includeWorktrees flipped on'
}
