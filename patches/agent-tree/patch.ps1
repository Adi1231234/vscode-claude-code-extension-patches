# agent-tree - the app's Agent map dialog becomes a collapsible sidebar tree of
# the conversation's agents and their background tasks; picking one swaps the
# conversation view for that agent's transcript while the chat keeps running.
#
# Three edits to webview/index.js, every site found before a byte is written:
#   1. the dialog's render site (`open && <AgentMap/>`) is removed from the chat
#      column ...
#   2. ... and rendered always, with its open flag, as the first child of the
#      chat view's root row - so the sidebar sits beside the chat, not over it;
#   3. the dialog's own component hands its props to ours, with the app's own
#      pieces (status dot, tree builder, transcript view, ...) in a kit.
# The sites are found in the syntax tree (sites.mjs, sites/*.mjs), by the props
# each component takes and the keys of what it builds.
$script:AgentTreeSites = @('mapCall', 'layout', 'mapBody', 'withParents', 'mainRow', 'agentRow', 'transcript',
    'agentMeta', 'taskRow', 'taskOut', 'owner', 'labels')

function Invoke-Patch {
    param($Ctx)

    if (-not (Test-Path $Ctx.WebJs)) { Write-Miss 'webview/index.js not found'; return }
    $wc = Read-Text $Ctx.WebJs
    if ($wc.Contains('/* AGENTTREE */')) { Write-Skip 'already patched'; return }

    $s = @{}
    foreach ($name in $script:AgentTreeSites) {
        $s[$name] = Get-Site $Ctx "agent-tree/$name"
        if (-not $s[$name]) { return }
    }

    $layoutCall = Get-InjectedJs (Join-Path $PSScriptRoot 'runtime/layout-call.js') ([ordered]@{
        '__SETOPEN__' = $s.mapCall.setOpen; '__OPEN__' = $s.mapCall.open; '__JSX__' = $s.mapCall.jsx
        '__MAP__' = $s.mapCall.map; '__SESSION__' = $s.mapCall.session; '__CONTEXT__' = $s.mapCall.context
        '__ROW__' = $s.mapCall.row
    })
    $kitCall = Get-InjectedJs (Join-Path $PSScriptRoot 'runtime/kit-call.js') ([ordered]@{
        '__JSX__' = $s.mainRow.jsx; '__TRACK__' = $s.mapBody.track; '__USESTATE__' = $s.mapBody.useState
        '__WAITING__' = $s.mapBody.waiting; '__USEMEMO__' = $s.mapBody.useMemo; '__BUILDTREE__' = $s.mapBody.buildTree
        '__WITHPARENTS__' = $s.withParents.fn
        '__STATUS__' = $s.agentRow.status; '__LIST__' = $s.agentRow.list; '__DOTSTATE__' = $s.agentRow.dotState
        '__DOT__' = $s.agentRow.dot; '__LABELS__' = $s.labels.table; '__TRANSCRIPT__' = $s.transcript.view
        '__AGENTTIME__' = $s.agentMeta.fn; '__TASKLABEL__' = $s.taskRow.label; '__TASKTIME__' = $s.taskRow.time
        '__TASKOUTPUT__' = $s.taskOut.view; '__OWNER__' = $s.owner.fn
    })

    # The render site goes, the sidebar goes in as the root row's first child,
    # and the kit right after the dialog component's opening brace.
    $out = Set-SiteEdits $wc @(
        @{ Edit = $s.mapCall.at; New = '' }
        @{ Edit = $s.layout.at; New = $layoutCall.Trim() }
        @{ Edit = $s.mapBody.at; New = $kitCall.Trim() }
    )
    if ($null -eq $out) { Write-Miss 'an agent-tree site changed before this patch ran'; return }

    # Who the message box talks to (lib/js/ccTarget.js) is shared with
    # agent-input and prompt-queue, and placing in the panel's zoom
    # (lib/js/ccPlace.js) with every patch that floats a box; the first copy in wins.
    $files = @((Get-LibJsPath 'ccTarget.js'), (Get-LibJsPath 'ccPlace.js')) +
        (@('model.js', 'arrange.js', 'prefs.js', 'status.js', 'app-classes.js', 'follow.js', 'inset.js', 'target.js', 'to-agent.js', 'typed-rows.js', 'transcript-session.js', 'held-rows.js','glyphs.js', 'tip.js', 'tip-content.js', 'rows.js', 'rail.js', 'filter.js', 'sidebar.js', 'pane.js', 'root.js') |
            ForEach-Object { Join-Path $PSScriptRoot "runtime/$_" })
    $runtime = ($files | ForEach-Object { Read-Text $_ }) -join "`n"
    # The app's conversation-list classes (runtime/app-classes.js). One that no
    # longer resolves leaves the agent view on its own surface - said, not hidden.
    $classes = Expand-CssClasses $Ctx $runtime
    $runtime = $classes.Text
    foreach ($m in $classes.Missing) {
        $runtime = $runtime.Replace($m, '')
        Write-Miss "app class $m not found - the agent view keeps its own surface"
    }
    Write-Text $Ctx.WebJs ("/* AGENTTREE */`n" + $runtime + "`n" + $out)
    Write-Ok 'agent tree sidebar in place of the Agent map dialog'

    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'agent-tree.css') '/* AGENTTREECSS */' 'agent-tree CSS'
    Add-StyleBlock $Ctx (Join-Path $PSScriptRoot 'agent-tree-tip.css') '/* AGENTTREETIPCSS */' 'agent-tree tooltip CSS'
}
