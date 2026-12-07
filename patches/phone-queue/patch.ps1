# Phone queue: /queue in the Claude app (Remote Control) sees and steers the
# panel's prompt queue. Four pieces, every site resolved before a byte is
# written - a /queue command with no host behind it answers nothing:
#
#   <ext>/patches-mods/phone-queue   the Claude Code mod (mod/), loaded with
#                    every other patch's mod from that folder (lib/Mods.ps1)
#   extension.js     the host runtime (host/listen.js + panels.js + server.js)
#                    prepended, a __ccphone hook on every chat webview, and two
#                    edits to the CLI spawn: the mods folder (lib/Mods.ps1,
#                    shared) and the server's address (env, last, so it wins
#                    over one inherited from whatever started the editor)
#   cc-panel.html    the panel script (webview/link.js), after the queue's,
#                    because it drives window.__qRemote, which that one defines
#
# Mods need Claude Code 2.1.287 or later; on an older CLI the flag is accepted
# and the mod simply does not load.
# Mods ship in 2.1.287. Below it there is nothing for the mod to run in, and the
# spawn code is shaped differently anyway (2.1.280 has no env site of this
# shape) - so an older install is left alone with the reason, not a [miss] that
# reads like drift.
$MinVersion = [version]'2.1.287'

function Invoke-Patch {
    param($Ctx)

    if ($Ctx.Version -lt $MinVersion) {
        Write-Info "needs Claude Code $MinVersion or later for /queue (mods); this install is $($Ctx.Version) - left alone, update it in the editor"
        return
    }
    if (-not (Test-Path $Ctx.Js)) { Write-Miss 'extension.js not found'; return }
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* PHONEQUEUEHOST */')) { Write-Skip 'host already patched'; return }
    # The panel half drives the queue's own surface; without the queue's script
    # there is nothing to drive, and a host with no panel half would answer
    # every /queue with a timeout.
    if (-not (Read-Text $Ctx.Panel).Contains('/* QUEUE */')) { Write-Miss 'the prompt-queue panel script is not there - nothing for /queue to drive'; return }

    # The env of the SDK options spawnClaude builds, found in the syntax tree
    # (sites.mjs): the object given its pathToClaudeCodeExecutable, and that
    # object's env assignment in the same method, inside arrows only - so `this`
    # is the panel's comms object, and host/env.js hands its `webview` to the
    # server, which is how a /queue finds the panel that spawned its CLI. Ours
    # goes at the env object's end. A text anchor for it broke over the env
    # moving into the launch closure (2.1.301) and nested spreads (2.1.318, 2.1.334).
    $js = Add-ModsToSpawn $Ctx $js
    if (-not $js) { Write-Miss 'CLI spawn extraArgs site not found exactly once'; return }
    $s = Get-Site $Ctx 'phone-queue/env'
    if (-not $s) { return }
    $js = Set-SiteEdit $js $s.at (Get-InjectedJs (Join-Path $PSScriptRoot 'host/env.js') @{ '__SEP__' = $s.sep }).Trim()
    if (-not $js) { Write-Miss 'CLI spawn env site not found exactly once'; return }
    $js = Add-WebviewMessageHook $Ctx $js (Join-Path $PSScriptRoot 'host/hook.js')
    if (-not $js) { Write-Miss 'webview message listener not found'; return }

    $modDir = Install-Mod $Ctx (Join-Path $PSScriptRoot 'mod') 'phone-queue'
    $hostJs = (Read-Text (Join-Path $PSScriptRoot 'host/listen.js')).Trim() + "`n" +
              (Read-Text (Join-Path $PSScriptRoot 'host/panels.js')).Trim() + "`n" +
              (Read-Text (Join-Path $PSScriptRoot 'host/server.js')).Trim()
    Write-Text $Ctx.Js ("/* PHONEQUEUEHOST */`n" + $hostJs + "`n" + $js)
    Write-Ok "/queue host + mod ($modDir)"

    $link = Get-InjectedJs (Join-Path $PSScriptRoot 'webview/link.js')
    Add-PanelScript $Ctx $link.Trim() '/* PHONEQUEUE */' '/queue panel link' -After @('/* QUEUE */')
}
