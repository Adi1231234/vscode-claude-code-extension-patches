# live-update: the patches' panel scripts in the HTML template of extension.js,
# wrapped so a running host can hand a panel the copy on disk (host/parts.js,
# host/panel.js).
#
# The run starts right after the app's own module <script> (the one
# `type="module"></script>` in the file) and ends at the template's
# </template> or </body>. host/panel.js evaluates it with only the nonce in
# scope, so it may hold nothing but <script nonce="${<nonce>}"> blocks and
# white space, and no interpolation but the nonce.
function Get-LiveUpdateRegion {
    param([string]$Js, [string]$Nonce)
    $tag = 'type="module"></script>'
    $at = $Js.IndexOf($tag, [StringComparison]::Ordinal)
    if ($at -lt 0 -or $Js.IndexOf($tag, $at + 1, [StringComparison]::Ordinal) -ge 0) {
        return @{ Miss = 'the app''s module script tag is not there exactly once' }
    }
    $start = $at + $tag.Length
    $ends = @(@('</template>', '</body>') | ForEach-Object { $Js.IndexOf($_, $start, [StringComparison]::Ordinal) } | Where-Object { $_ -ge 0 })
    if (-not $ends.Count) { return @{ Miss = 'no end to the panel scripts' } }
    $end = ($ends | Measure-Object -Minimum).Minimum
    $run = $Js.Substring($start, $end - $start)
    $open = [regex]::Escape('<script nonce="${' + $Nonce + '}">')
    if ([regex]::Replace($run, $open + '[\s\S]*?</script>', '').Trim()) {
        return @{ Miss = 'something other than a patch script among the panel scripts' }
    }
    if ($run.Contains('`')) { return @{ Miss = 'a backtick among the panel scripts' } }
    foreach ($m in [regex]::Matches($run, '\$\{([^}]*)\}')) {
        if ($m.Groups[1].Value -ne $Nonce) { return @{ Miss = "an interpolation other than the nonce among the panel scripts: $($m.Value)" } }
    }
    @{ Start = $start; End = $end; Run = $run }
}

# This patch's own panel script goes last in the run, and the run into the wrap.
function Set-LiveUpdateWrap {
    param([string]$Js, $Region, [string]$Script, [string]$Nonce)
    $run = $Region.Run
    $last = $run.LastIndexOf('</script>', [StringComparison]::Ordinal)
    $cut = if ($last -ge 0) { $last + '</script>'.Length } else { 0 }
    $run = $run.Substring(0, $cut) + "`n        " + $Script + $run.Substring($cut)
    # The run goes in last, so nothing inside it is taken for a placeholder.
    $wrap = Get-InjectedJs (Join-Path $PSScriptRoot 'edits\template.js') ([ordered]@{ '__NONCE__' = $Nonce; '__REGION__' = $run })
    $Js.Substring(0, $Region.Start) + $wrap.Trim() + $Js.Substring($Region.End)
}

function Get-LiveUpdatePanelScript {
    param([string]$Nonce)
    $parts = @(Join-Path $PSScriptRoot 'panel\open.js')
    # The store and message-box finders, write-only-on-change, the one observer,
    # the session store as pushes: self-guarded, so copies after the first are no-ops.
    $parts += @('ccStore.js', 'ccDom.js', 'ccWatch.js', 'ccSession.js') | ForEach-Object { Get-LibJsPath $_ }
    $parts += @('shown.js', 'draft.js', 'reload.js') | ForEach-Object { Join-Path $PSScriptRoot "panel\$_" }
    $script = ($parts | ForEach-Object { Read-Text $_ }) -join "`n"
    Expand-JsTokens $script @{ '__NONCE__' = $Nonce }
}
