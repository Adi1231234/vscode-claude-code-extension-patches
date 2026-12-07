# Sessions whose worktree was deleted while they were still inside it stay in
# the history list, and stay openable (see README.md for the proof).
#
# The extension finds sessions by asking git for the repo's worktrees and looking
# in their projects folders. Each place that does so for *finding sessions* gets
# git's answer passed through __ccGoneWorktrees, which adds the worktrees whose
# folders are still in ~/.claude/projects but which git no longer lists. The
# sites are found in the syntax tree (sites.mjs): every `await <lister>(<repo>)`
# whose answer is read as "the repo's other worktrees" - a loop over it that
# skips <repo> itself, or a check that it holds more than the main checkout.
# Three kinds, in each of the two bundled copies of that code:
#   history list  - held in a variable whose `.length<=1` is checked
#   lookup        - looped over straight from the call (load by id, resume precheck)
#   candidates    - held in a variable that is looped over
# Only calls of a function that runs `git worktree list --porcelain` are touched.
# The one other caller - the check that a path really is a registered worktree
# before trusting it - skips nothing of the sort and is deliberately left alone.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* WORKTREEGONEHISTORY */')) { Write-Skip 'already patched'; return }

    $s = Get-Site $Ctx 'worktree-gone-history/calls'
    if (-not $s) { return }
    $sites = @($s)
    $per = 'history list', 'lookup', 'candidates' | ForEach-Object { $n = $_; "$n x$(@($sites | Where-Object kind -eq $n).Count)" }
    if (@($sites | Where-Object kind -eq 'history list').Count -eq 0 -or @($sites | Where-Object kind -eq 'lookup').Count -eq 0) {
        Write-Miss "session lookup sites not found ($($per -join ', '))"; return
    }

    $wrap = (Read-Text (Join-Path $PSScriptRoot 'js/wrap.js')).Trim()
    $edits = foreach ($site in $sites) { @{ Edit = $site.at; New = (Expand-JsTokens $wrap @{ '__F__' = $site.f; '__A__' = $site.a }) } }
    $js = Set-SiteEdits $js @($edits)
    if ($null -eq $js) { Write-Miss 'a session lookup changed before this patch ran'; return }

    $runtime = (@((Get-LibJsPath 'ccProjects.js'), (Join-Path $PSScriptRoot 'host/gone.js')) |
        ForEach-Object { (Read-Text $_).Trim() }) -join "`n"
    Write-Text $Ctx.Js ("/* WORKTREEGONEHISTORY */`n" + $runtime + "`n" + $js)
    Write-Ok "sessions of deleted worktrees stay findable ($($per -join ', '))"
}
