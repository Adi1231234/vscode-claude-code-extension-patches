# A session that entered a worktree itself is resumed from the folder it entered
# it from, not from inside the worktree - otherwise the CLI anchors it there and
# ExitWorktree silently stops working (see README.md for the proof).
#
# One site in extension.js, found in the syntax tree (sites.mjs): the cwd the
# panel asked for, where the host's launch_claude case hands it to launchClaude.
# It goes through __ccResumeOrigin first (js/launch-call.js), which reads the
# session's own transcript and returns either the same folder or the one the
# session came from. The host runtime lives in host/*.js and is prepended.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* WORKTREERESUMEORIGIN */')) { Write-Skip 'already patched'; return }

    $s = Get-Site $Ctx 'worktree-resume-origin/cwd'
    if (-not $s) { return }
    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'js/launch-call.js') @{ '__M__' = $s.m }).Trim()
    $js = Set-SiteEdit $js $s.cwd $call
    if ($null -eq $js) { Write-Miss 'the launch cwd changed before this patch ran'; return }

    $parts = @((Get-LibJsPath 'ccProjects.js'), (Get-LibJsPath 'ccTranscript.js')) +
             (@('host/worktree-record.js', 'host/origin.js') | ForEach-Object { Join-Path $PSScriptRoot $_ })
    $runtime = ($parts | ForEach-Object { (Read-Text $_).Trim() }) -join "`n"
    Write-Text $Ctx.Js ("/* WORKTREERESUMEORIGIN */`n" + $runtime + "`n" + $js)
    Write-Ok 'resumed worktree sessions launch from the folder they entered the worktree from'
}
