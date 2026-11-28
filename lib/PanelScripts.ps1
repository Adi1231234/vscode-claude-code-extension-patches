# The patches' panel scripts: one file beside webview/index.js
# (webview/cc-panel.html, $Ctx.Panel), never the HTML template in extension.js.
#
# extension.js is loaded once, when a window's extension host starts, and
# index.js is read from disk whenever a panel opens. Scripts written into the
# template therefore reached a new panel from the run the host started with,
# beside an index.js from the latest run. Measured 2026-11-29: the old scripts
# carried a lib/js/ccPlace.js without body(), the new index.js called it, and
# the panel stopped rendering. The template now holds one slot
# (lib/js/ccPanelSlot.js) that reads this file from disk for every panel built
# (lib/js/ccPanelFile.js), so a panel gets its scripts and index.js from one run.
#
# Each script is a <script nonce="__NONCE__"> block; the host fills in the
# panel's nonce. The file starts empty on every run (lib/Pristine.ps1).

# Put a panel script in the file, once (guarded by a marker the script carries).
#   -After  the markers of scripts to go after: right after the first of them
#           found; none found is a miss
#   -First  at the start (zoom, which every other script follows)
#   neither at the end
function Add-PanelScript {
    param($Ctx, [string]$Script, [string]$Guard, [string]$Label, [string[]]$After = @(), [switch]$First)
    $panel = Read-Text $Ctx.Panel
    if ($panel.Contains($Guard)) { Write-Skip "$Label already patched"; return }
    # The file has to be <script> elements only. A patch that concatenates
    # something ahead of the fragment which opens the tag drops that text outside
    # it, and the browser renders the source on the page for the user to read -
    # which is how a shared lib file, prepended instead of inserted after the
    # opening fragment, ended up printed across a live panel.
    if (-not $Script.TrimStart().StartsWith('<script')) {
        Write-Miss "$Label does not open with <script> - something is concatenated before the fragment that opens it, and it would render as page text"
        return
    }
    $at = if ($First) { 0 } elseif (-not $After.Count) { $panel.Length } else { Get-PanelScriptEnd $panel $After }
    if ($at -lt 0) { Write-Miss "$Label anchor not found ($($After -join ' / '))"; return }
    if (-not (Install-PanelSlot $Ctx)) { Write-Miss "$Label has nowhere to load from: the app's module <script> tag is not in extension.js exactly once"; return }
    Write-Text $Ctx.Panel ($panel.Substring(0, $at) + $Script.Trim() + "`n" + $panel.Substring($at))
    Write-Ok "$Label injected"
}

# Where the script carrying the first of $Markers found ends, or -1. Ordinal:
# .NET Framework's IndexOf(string) compares by culture, which is far slower and
# buys nothing for ASCII markers.
function Get-PanelScriptEnd {
    param([string]$Panel, [string[]]$Markers)
    foreach ($m in $Markers) {
        $at = $Panel.IndexOf($m, [StringComparison]::Ordinal)
        if ($at -lt 0) { continue }
        $end = $Panel.IndexOf('</script>', $at, [StringComparison]::Ordinal)
        if ($end -ge 0) { return $end + '</script>'.Length + 1 }
    }
    -1
}

# The slot in the template that reads the file, and the host runtime behind it,
# once per run: right after the app's own module <script>, where the panel
# scripts always went, so they run when they always ran (the template is
# appended to the page on load, the inline scripts before the module).
function Install-PanelSlot {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* CCPANELFILE */')) { return $true }
    $tag = 'type="module"></script>'
    $at = $js.IndexOf($tag, [StringComparison]::Ordinal)
    if ($at -lt 0 -or $js.IndexOf($tag, $at + 1, [StringComparison]::Ordinal) -ge 0) { return $false }
    $at += $tag.Length
    $slot = (Get-InjectedJs (Get-LibJsPath 'ccPanelSlot.js') @{ '__NONCE__' = $Ctx.Nonce }).Trim()
    $runtime = (Read-Text (Get-LibJsPath 'ccPanelFile.js')).Trim()
    Write-Text $Ctx.Js ($runtime + "`n" + $js.Substring(0, $at) + $slot + $js.Substring($at))
    $true
}
