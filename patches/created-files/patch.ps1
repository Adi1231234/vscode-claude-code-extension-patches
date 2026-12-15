# created-files - a header icon with a live count of the files THIS chat created
# that still exist, and a dialog listing them with reveal / delete / copy-all.
#
# The files themselves are recorded by the Adi Tools helper (adi-tools,
# resources/createdFiles) into a per-chat state file; this patch only reads
# that file and draws the panel. Two coupled edits, every site resolved
# before a byte is written:
#
#   webview/index.js  the runtime (shared lib/js + runtime/*) prepended, and the
#                     header button inserted beside Session history
#   extension.js      the loader of cc-host/created-files.js prepended (it starts
#                     the reader on a thread of its own), plus a routing
#                     guard at every chat surface's onDidReceiveMessage
#
# Reveal and delete use the editor's own APIs (revealFileInOS, trash delete), so
# nothing is shelled out and neither editor is branched on.
function Read-CfPart {
    param([string]$Folder)
    $dir = Join-Path $PSScriptRoot $Folder
    $order = Read-Text (Join-Path $dir 'load-order.json') | ConvertFrom-Json
    ($order | ForEach-Object { Read-Text (Join-Path $dir $_) }) -join "`n"
}

function Invoke-Patch {
    param($Ctx)

    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    if (-not (Test-Path $Ctx.Js)) { Write-Miss 'extension.js not found'; return }

    $wc = Read-Text $Ctx.WebJs
    $js = Read-Text $Ctx.Js
    if ($wc.Contains('/* CREATEDFILES */') -and $js.Contains('/* CREATEDFILESHOST */')) {
        Write-Skip 'already patched'; return
    }

    # (1) The header's Session history button, shared with panel-restart-button
    # (lib/sites/header.mjs): the app's jsx factory and its icon-button
    # component, and the place before it, where our button goes.
    $btn = Get-Site $Ctx 'lib-header/history'
    if (-not $btn) { return }

    # (2) The host listener - resolved now, written only once (1) is good.
    $hooked = Add-WebviewMessageHook $Ctx $js (Join-Path $PSScriptRoot 'host/main/hook.js')
    if (-not $hooked) { Write-Miss 'webview message listener not found'; return }

    # Shared webview runtimes (self-guarded, so re-including is a no-op), then our
    # own, in dependency order: ccStore before ccSession, dom/watch before state,
    # the modal before the dialog.
    $libs = @('ccStore.js', 'ccDom.js', 'ccWatch.js', 'ccSession.js', 'ccModal.js', 'ccPlace.js', 'ccMenu.js', 'ccCopyText.js', 'ccHostLink.js') |
        ForEach-Object { Get-LibJsPath $_ }
    $mine = @('icon.js', 'link.js', 'size.js', 'state.js', 'glyphs.js', 'parts.js', 'feedback.js', 'rowMenu.js', 'dirRow.js', 'agents.js', 'rows.js', 'dialog.js') |
        ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" }
    $runtime = (($libs + $mine) | ForEach-Object { Read-Text $_ }) -join "`n"

    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'runtime/button-call.js') ([ordered]@{
        '__JSX__' = $btn.factory; '__BUTTON__' = $btn.button
    })).Trim()
    $header = Set-SiteEdit $wc $btn.at $call
    if ($null -eq $header) { Write-Miss 'the header changed before this patch ran'; return }

    # The host half is two parts: host/ runs on a thread of its own and host/main/ on
    # the editor's, starting that thread with host/ as its code (host/main/worker.js).
    # Each part's files take what the ones before them define, so they go in the
    # order its load-order.json gives (the tests build them the same way). They
    # run from a file of their own, so a change to them is swapped in while the
    # editor runs (lib/HostModule.ps1, patches/live-update).
    $thread = (Read-CfPart 'host').Trim()
    $encoded = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($thread))
    $hostJs = Expand-JsTokens (Read-CfPart 'host/main') @{ '__CF_WORKER_SOURCE__' = $encoded }
    $stub = Get-HostModuleStub $Ctx 'created-files' $hostJs.Trim()

    Write-Text $Ctx.WebJs ("/* CREATEDFILES */`n" + $runtime + "`n" + $header)
    Write-Text $Ctx.Js ("/* CREATEDFILESHOST */`n" + $stub + "`n" + $hooked)
    Write-Ok 'created-files icon + dialog in the panel header'

    # The dialog chrome, which otherwise arrives only with prompt-queue.
    Add-SharedStyle $Ctx 'ccModal.css' '/* QMODAL */' 'shared dialog CSS'
    Add-SharedStyle $Ctx 'ccMenu.css' '/* CCMENUCSS */' 'shared menu CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'created-files.css') '/* CREATEDFILESCSS */' 'created-files CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'created-files-tree.css') '/* CREATEDFILESTREECSS */' 'created-files tree CSS'
}
