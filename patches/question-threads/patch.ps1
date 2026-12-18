# question-threads - the open questions between Claude and the person, one
# thread each, in a Questions view that a header button opens over the whole
# panel (the chat goes on under it). See README.md.
#
#   webview/index.js  the runtime (shared lib/js + runtime/*) prepended, the
#                     header button inserted before Session history
#                     (lib/sites/header.mjs), and a getter for the app's own
#                     markdown after its component (sites.mjs, app/expose.js)
#   extension.js      the loader of cc-host/question-threads.js (the files, a
#                     folder watch, the panels' line), a guard at every chat
#                     surface's onDidReceiveMessage, and the mods folder on the
#                     CLI's spawn (lib/Mods.ps1)
#   patches-mods/question-threads   the mod that gives Claude its three tools
#
# Every site is resolved before a byte is written, and each bundle carries its
# own guard: a view with no host or no mod behind it would only mislead. The
# markdown is the one exception: without it the view still works and shows
# Claude's messages as written, so its miss is reported and the rest lands.
$MinVersion = [version]'2.1.287'

# The one file of rules all three halves share (it sets a global, exports
# nothing): the mod imports it, the panel and the host get its text.
$script:QtDerive = Join-Path $PSScriptRoot 'mod/hooks/derive.js'

function Read-QtFiles {
    param([string[]]$Paths)
    ($Paths | ForEach-Object { (Read-Text $_).Trim() }) -join "`n"
}

function Get-QtRuntime {
    $libs = @('ccStore.js', 'ccDom.js', 'ccWatch.js', 'ccSession.js', 'ccHostLink.js', 'ccPlace.js', 'ccBidi.js') | ForEach-Object { Get-LibJsPath $_ }
    $mine = @('icon.js', 'glyphs.js', 'state.js', 'owed.js', 'deliver.js', 'parts.js', 'app-markdown.js', 'composer.js', 'list.js', 'filter.js', 'nav.js', 'bubble.js', 'chat-head.js', 'chat.js', 'ask.js', 'nudge.js', 'head.js', 'selection.js', 'list-width.js', 'sash.js', 'side.js', 'view.js') |
        ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" }
    Read-QtFiles (@($libs) + @($script:QtDerive) + @($mine))
}

function Get-QtHost {
    $order = Read-Text (Join-Path $PSScriptRoot 'host/load-order.json') | ConvertFrom-Json
    Read-QtFiles (@($script:QtDerive) + @($order | ForEach-Object { Join-Path $PSScriptRoot "host/$_" }))
}

# The getter for the app's markdown (app/expose.js), or the text unchanged
# after a [miss]: the view then shows Claude's messages as written.
function Add-QtAppMarkdown {
    param($Ctx, [string]$Text)
    $md = Get-Site $Ctx 'question-threads/markdown'
    if (-not $md) { return $Text }
    $getter = Get-InjectedJs (Join-Path $PSScriptRoot 'app/expose.js') ([ordered]@{
        '__MARKDOWN__' = $md.markdown; '__COMPONENT__' = $md.component; '__ROOTS__' = $md.roots; '__JSX__' = $md.jsx
    })
    $out = Set-SiteEdit $Text $md.at ("`n" + $getter.Trim() + "`n")
    if ($null -eq $out) { Write-Miss "question-threads/markdown: its place changed before this patch ran"; return $Text }
    $out
}

function Invoke-Patch {
    param($Ctx)

    if ($Ctx.Version -lt $MinVersion) {
        Write-Info "needs Claude Code $MinVersion or later (mods); this install is $($Ctx.Version) - left alone"
        return
    }
    foreach ($f in @($Ctx.Js, $Ctx.WebJs)) { if (-not (Test-Path $f)) { Write-Miss "$f not found"; return } }
    $wc = Read-Text $Ctx.WebJs
    $js = Read-Text $Ctx.Js
    if ($wc.Contains('/* QUESTIONS */') -and $js.Contains('/* QUESTIONSHOST */')) { Write-Skip 'already patched'; return }
    if ($wc.Contains('/* QUESTIONS */') -or $js.Contains('/* QUESTIONSHOST */')) { Write-Miss 'only one half is in place - restore the pristine bundles and run again'; return }

    $btn = Get-Site $Ctx 'lib-header/history'
    if (-not $btn) { return }
    $js = Add-ModsToSpawn $Ctx $js
    if (-not $js) { Write-Miss 'CLI spawn extraArgs site not found exactly once'; return }
    $js = Add-WebviewMessageHook $Ctx $js (Join-Path $PSScriptRoot 'host/hook.js')
    if (-not $js) { Write-Miss 'webview message listener not found'; return }

    $call = (Get-InjectedJs (Join-Path $PSScriptRoot 'runtime/button-call.js') ([ordered]@{
        '__JSX__' = $btn.factory; '__BUTTON__' = $btn.button; '__CONTEXT__' = $btn.context
    })).Trim()
    $wc = Set-SiteEdit $wc $btn.at $call
    if ($null -eq $wc) { Write-Miss 'the header changed before this patch ran'; return }
    $wc = Add-QtAppMarkdown $Ctx $wc

    $modDir = Install-Mod $Ctx (Join-Path $PSScriptRoot 'mod') 'question-threads'
    $stub = Get-HostModuleStub $Ctx 'question-threads' (Get-QtHost)
    Write-Text $Ctx.WebJs ("/* QUESTIONS */`n" + (Get-QtRuntime) + "`n" + $wc)
    Write-Text $Ctx.Js ("/* QUESTIONSHOST */`n" + $stub + "`n" + $js)
    Write-Ok "Questions view in the panel header (host + mod $modDir)"

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads-palette.css') '/* QUESTIONSPALETTECSS */' 'question-threads palette CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads.css') '/* QUESTIONSCSS */' 'question-threads CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads-buttons.css') '/* QUESTIONSBUTTONSCSS */' 'question-threads buttons CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads-chat.css') '/* QUESTIONSCHATCSS */' 'question-threads chat CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads-text.css') '/* QUESTIONSTEXTCSS */' 'question-threads text CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads-list.css') '/* QUESTIONSLISTCSS */' 'question-threads list CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads-side.css') '/* QUESTIONSSIDECSS */' 'question-threads side CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads-compose.css') '/* QUESTIONSCOMPOSECSS */' 'question-threads compose CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'question-threads-narrow.css') '/* QUESTIONSNARROWCSS */' 'question-threads narrow CSS'
}
