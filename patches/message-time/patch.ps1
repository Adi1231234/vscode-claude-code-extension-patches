# Message time - the app's own message time on every row, under it, on the
# left (the way a chat app shows it), in the format the timeFormat setting
# gives ("%H:%M:%S" for 24-hour with seconds; a setting, not a patch).
#
#   (1) webview/index.js: the app renders its stamp component on every assistant
#       row and then asks one predicate whether the row is a message (a prompt,
#       or a reply holding text). That predicate gains one early answer: a reply
#       row holding any other block (tool_use, thinking) is stamped too.
#   (2) webview/index.js: since 2.1.292 a run of Read calls is folded into one
#       synthetic row ("Read N files") built with no createdAt; it gets the time
#       of the first read it folds. A bundle that folds nothing has nothing to fix.
#   (3) webview/index.css: the stamp moves from above the row to under it, left.
# The stamp, its hover, its switch and its format stay the app's own.
function Invoke-Patch {
    param($Ctx)

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'message-time.css') '/* MESSAGETIMECSS */' 'message-time CSS'

    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* MESSAGETIME */')) { Write-Skip 'already patched'; return }

    # The time getter names the predicate: it refuses a row the predicate
    # refuses, then a row still streaming. The folded reads row, if this
    # version folds reads, is told by the input it is built with (sites.mjs).
    $pred = Get-Site $Ctx 'message-time/predicate'
    $fold = Get-Site $Ctx 'message-time/fold'
    if (-not $pred -or -not $fold) { return }

    $edits = @(@{ Edit = $pred.at
                  New = (Get-InjectedJs (Join-Path $PSScriptRoot 'every-row.js') @{ '__MSG__' = $pred.msg }).Trim() + "`n" })
    if ($fold.folds) {
        $edits += @{ Edit = $fold.at
                     New = (Get-InjectedJs (Join-Path $PSScriptRoot 'merged-reads.js') @{ '__ROWS__' = $fold.rows }).Trim() }
    }
    $wc = Set-SiteEdits $wc $edits
    if ($null -eq $wc) { Write-Miss 'a message-time site changed before this patch ran'; return }
    Write-Text $Ctx.WebJs $wc
    Write-Ok "every reply row stamped (predicate: $($pred.pred))"
    if ($fold.folds) { Write-Ok 'folded reads row carries its first read''s time' }
    else { Write-Info 'this version folds no reads' }
}
