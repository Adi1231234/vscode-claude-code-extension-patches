# When `git worktree list` fails, the lister answers from git's own files
# instead of answering "no worktrees" (see README.md for the proof).
#
# The extension's lister (one in each of the two bundled copies of that code),
# found in the syntax tree (sites.mjs): a named function that runs git with
# "worktree","list","--porcelain", maps each path through `<map>(<x>.slice(9))`
# and answers `[]` from its catch; the cwd is what the git call is given as cwd.
# That `catch{return[]}` becomes a call to __ccWorktreesOnDisk(<cwd>, <map>, err)
# (js/catch.js), prepended once as host/on-disk.js. The path mapper is captured
# and passed in, so a path read from disk is spelled exactly like one git printed.
# Every caller of the lister in the bundle finds sessions with it (history list,
# lookup by id, resume precheck, candidate folders), so all of them get the
# fallback and nothing else changes. A lister that is reshaped is a [miss].
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* WORKTREELISTFALLBACK */')) { Write-Skip 'already patched'; return }

    $s = Get-Site $Ctx 'worktree-list-fallback/listers'
    if (-not $s) { return }
    $sites = @($s)
    $catch = (Read-Text (Join-Path $PSScriptRoot 'js/catch.js')).Trim()
    $edits = foreach ($l in $sites) { @{ Edit = $l.at; New = (Expand-JsTokens $catch @{ '__CWD__' = $l.cwd; '__MAP__' = $l.map }) } }
    $js = Set-SiteEdits $js @($edits)
    if ($null -eq $js) { Write-Miss 'a git worktree list helper changed before this patch ran'; return }

    $runtime = (Read-Text (Join-Path $PSScriptRoot 'host/on-disk.js')).Trim()
    Write-Text $Ctx.Js ("/* WORKTREELISTFALLBACK */`n" + $runtime + "`n" + $js)
    Write-Ok "a failed git worktree list is read from git's own files ($($sites.Count) lister(s))"
}
