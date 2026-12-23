# Claude Code VS Code extension patcher - orchestrator.
#
# Discovers every install of the extension - VS Code, Insiders, VSCodium
# (see lib/Editors.ps1) - and runs each patch in `patches/<name>/` against each.
# Every patch is a self-contained folder that defines a single `Invoke-Patch`
# function taking the shared $Ctx (see lib/Extension.ps1). Patches are dot-sourced
# and invoked one at a time, so each is independent, reusable, and testable.
#
# Order matters only where a patch builds on another's output: the panel scripts
# (zoom -> input-rtl -> prompt-queue, lib/PanelScripts.ps1) chain, so they run in
# that order, and live-update runs last: its panel script goes after every other.
# The rest is independent.
#
# Re-run after each extension update. Each run starts from the original bundles
# and finds every site in their syntax tree (lib/ast/README.md); a site that is
# not found is a [miss] and that patch writes nothing.

# -ExtensionsDir patches one specific dir instead of auto-discovering (an editor
# started with a custom --extensions-dir). -Skip leaves the named patches out of
# $order, for measuring what one patch costs (tools/perf: `--skip`).
param([string]$ExtensionsDir, [string[]]$Skip = @())

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
# `-File apply.ps1 -Skip a,b` arrives as one string; a list from PowerShell does not.
$Skip = @($Skip | ForEach-Object { $_ -split ',' } | Where-Object { $_ })

Get-ChildItem (Join-Path $here 'lib') -Filter *.ps1 | ForEach-Object { . $_.FullName }

$installs = if ($ExtensionsDir) { @(Find-ClaudeExtension -ExtensionsDir $ExtensionsDir) }
            else                { @(Find-ClaudeExtensions) }
if (-not $installs) { throw "Claude Code extension not found in any editor under $env:USERPROFILE (.vscode / .vscode-insiders / .vscode-oss)" }

# Explicit run order (see note above about the webview-script chain).
$order = @(
    'rtl'
    'worktree-banner'
    'zoom'
    'input-rtl'
    'prompt-queue'
    'subagent-stream-flags'
    'subagent-rows-hidden'
    'copy-message'
    'message-bidi'
    'bidi-mark-strip'
    'inline-code-copy'
    'bypass-permissions'
    'electron-run-as-node'
    'worktree-history'
    'cwd-drive-case'
    'launch-args'
    'worktree-resume-origin'
    'worktree-gone-history'
    'worktree-list-fallback'
    'phone-sessions-history'
    'session-name-sync'
    'reload-restore'
    'restore-breaker-frames'
    'at-rest-metadata'
    'remote-control-pill-icon'
    'panel-settings'
    'footer-fit'
    'history-dialog-clip'
    'starred-sessions'
    'footer-tooltip-zoom'
    'context-ring-tokens'
    'panel-restart-button'
    'session-status'
    'phone-queue'
    'input-usage'
    'message-time'
    'message-cards'
    'panel-background'
    'mcp-reconnect-all'
    'mcp-self-control'
    'created-files'
    'question-threads'
    'header-fit'
    'agent-tree'
    'agent-input'
    'patch-report'
    'live-update'
)

# The oldest release the site queries were checked on: every patch applied on
# each of 2.1.294-2.1.337 on 2026-12-07, and tools/upstream-check runs the ten
# newest every day. An install left far behind (easy to miss on a second editor)
# still patches whatever is found, but say so up front - a wall of [miss]
# otherwise reads like a broken patcher. tools/perf pins 2.1.294.
$minTested = [version]'2.1.294'

$script:failures = @()
# Patches with a site not found. Collected so the run ends by naming them:
# see the comment in lib/Ui.ps1 for what a miss that scrolled past cost once.
$script:missed = @()
# Patches that landed with a piece left out ([part], lib/CssRules.ps1).
$script:parted = @()
$guardMap = Get-PatchGuardMap (Join-Path $here 'patches') @($order | Where-Object { $Skip -notcontains $_ })

foreach ($Ctx in $installs) {
    Write-Head "Patching $($Ctx.Editor): $($Ctx.Name)"
    if ($Ctx.Version -lt $minTested) {
        Write-Miss "extension $($Ctx.Version) is older than $minTested, the oldest checked - expect [miss] lines; update it in $($Ctx.Editor) and re-run"
    }

    # The bundles are held in memory from here and written once, at the end, only
    # if no patch installed now is lost (lib/Io.ps1, lib/Regression.ps1).
    Open-TextBatch @($Ctx.Js, $Ctx.WebJs, $Ctx.Css)
    $installed = Get-InstalledGuards $Ctx $guardMap

    # Restore the original before applying anything. Without this every patch
    # sees its own guard from the last run and skips, so an install patched
    # yesterday never gets today version of a patch - and the run says [skip] on
    # every line and exits 0, which reads exactly like success. See lib/Pristine.ps1.
    if (-not (Restore-Pristine -Ctx $Ctx -PatchesDir (Join-Path $here "patches"))) {
        Close-TextBatch
        $script:failures += "$($Ctx.Editor) : no unpatched copy of the bundle to apply to"
        continue
    }
    # Every site a patch edits, found once in the original's syntax tree
    # (lib/Ast.ps1, lib/ast/README.md).
    Find-AstSites $Ctx $here @($order | Where-Object { $Skip -notcontains $_ })
    # No answers at all is not a patch missing its site: without the app's class
    # names even the stylesheets would land half empty. Write nothing, fail the run.
    if ($Ctx.SitesError) {
        Close-TextBatch
        $script:failures += "$($Ctx.Editor) : $($Ctx.SitesError)"
        continue
    }
    Set-BundleContext $Ctx
    Write-Info "nonce=$($Ctx.Nonce)  css modules=$(@($Ctx.CssModules).Count)"
    $ctxMissed = @()
    foreach ($name in $order) {
        if ($Skip -contains $name) { Write-Skip "$name left out (-Skip)"; continue }
        $patchFile = Join-Path $here "patches\$name\patch.ps1"
        if (-not (Test-Path $patchFile)) { Write-Miss "patch '$name' not found"; continue }
        Write-Head $name
        # $ErrorActionPreference is Stop, so without this one patch throwing ends the
        # whole run and the patches after it are never attempted. That reads as "my
        # patch does nothing" rather than as a broken patch, and tools/lab would go on
        # to measure a half-patched bundle. Catch it, report it, carry on - and make
        # the run itself fail at the end so nothing downstream mistakes it for success.
        $missesBefore = Get-MissCount
        $partsBefore = Get-PartCount
        try {
            . $patchFile      # (re)defines Invoke-Patch for this folder
            Invoke-Patch $Ctx # $PSScriptRoot inside resolves to patches/<name>/
        } catch {
            # The editor is part of the entry: discovery patches every install it
            # finds, so the same patch name can fail on one and be fine on another.
            $script:failures += "$($Ctx.Editor) / $name : $($_.Exception.Message)"
            Write-Fail "$name threw: $($_.Exception.Message)"
            $ctxMissed += $name
        }
        if ((Get-MissCount) -gt $missesBefore) { $script:missed += "$($Ctx.Editor) / $name"; $ctxMissed += $name }
        if ((Get-PartCount) -gt $partsBefore) { $script:parted += "$($Ctx.Editor) / $name" }
    }
    # The editor names what did not apply (patches/patch-report).
    Write-PatchReport $Ctx $ctxMissed
    foreach ($f in Save-UnlessRegressed $Ctx $guardMap $installed) {
        $script:failures += "$($Ctx.Editor) : $f"
        Write-Fail $f
    }
}

exit (Write-RunSummary $installs $script:missed $script:failures $script:parted)
