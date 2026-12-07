# A stylesheet of ours, filled in rule by rule.
#
# One {{key}} that no longer resolves (the class is gone, or two modules now
# define it) used to refuse the whole stylesheet: on 2.1.336 the dialog module
# behind two AskUserQuestion padding rules went away, and with it every RTL
# rule the panel had. A selector naming a class that is not there cannot match
# anything, so leaving out just that selector - or the rule, once it has none
# left - writes nothing that could be wrong, and the rest of the sheet stands.
# What was left out is reported (Add-StyleBlock: [part]) so it still gets fixed.

$script:CssLeadingComments = [regex]'\G(\s*/\*[\s\S]*?\*/)+'

# The index after the block whose `{` is at $Open: comments and strings skipped.
function Find-CssBlockEnd {
    param([string]$Text, [int]$Open)
    $depth = 0
    for ($i = $Open; $i -lt $Text.Length; $i++) {
        $c = $Text[$i]
        if ($c -eq '/' -and $i + 1 -lt $Text.Length -and $Text[$i + 1] -eq '*') {
            $e = $Text.IndexOf('*/', $i + 2, [StringComparison]::Ordinal)
            $i = if ($e -lt 0) { $Text.Length } else { $e + 1 }
        } elseif ($c -eq '"' -or $c -eq "'") {
            $e = $Text.IndexOf($c, $i + 1)
            $i = if ($e -lt 0) { $Text.Length } else { $e }
        } elseif ($c -eq '{') { $depth++ }
        elseif ($c -eq '}') { $depth--; if ($depth -eq 0) { return $i + 1 } }
    }
    return $Text.Length
}

# A selector list split at its own commas, not those inside :is( ) / :has( ).
function Split-CssSelectors {
    param([string]$Prelude)
    $parts = @(); $depth = 0; $from = 0
    for ($i = 0; $i -lt $Prelude.Length; $i++) {
        $c = $Prelude[$i]
        if ($c -eq '(') { $depth++ } elseif ($c -eq ')') { $depth-- }
        elseif ($c -eq ',' -and $depth -eq 0) { $parts += $Prelude.Substring($from, $i - $from); $from = $i + 1 }
    }
    $parts + $Prelude.Substring($from)
}

# $Fill: a script block that fills one piece of text and returns @{ Text; Missing }.
# Returns @{ Text; Missing; Dropped; Kept } - Kept counts the rules written.
function Expand-CssRules {
    param([string]$Text, [scriptblock]$Fill)
    $out = New-Object System.Text.StringBuilder
    $missing = New-Object System.Collections.Generic.List[string]
    $dropped = 0; $kept = 0
    $i = 0
    while ($i -lt $Text.Length) {
        $m = $script:CssLeadingComments.Match($Text, $i)
        if ($m.Success) { [void]$out.Append($m.Value); $i += $m.Length; continue }
        $open = $Text.IndexOfAny([char[]]'{;', $i)
        if ($open -lt 0) { [void]$out.Append($Text.Substring($i)); break }
        if ($Text[$open] -eq ';') { [void]$out.Append($Text.Substring($i, $open + 1 - $i)); $i = $open + 1; continue }
        $end = Find-CssBlockEnd $Text $open
        $prelude = $Text.Substring($i, $open - $i)
        $body = $Text.Substring($open + 1, $end - $open - 2)
        $i = $end
        if ($prelude.TrimStart().StartsWith('@')) {
            $nested = $prelude -match '@(media|supports|container|layer)\b'
            $inner = if ($nested) { Expand-CssRules $body $Fill } else { & $Fill $body }
            $missing.AddRange([string[]]@($inner.Missing))
            # @keyframes / @font-face: one block, written whole or left out whole
            if (-not $nested -and $inner.Missing.Count) { $dropped++; continue }
            $dropped += [int]$inner.Dropped; $kept += $(if ($nested) { [int]$inner.Kept } else { 1 })
            [void]$out.Append($prelude + '{' + $inner.Text + '}')
            continue
        }
        $b = & $Fill $body
        $sels = @(); $gone = 0
        foreach ($sel in Split-CssSelectors $prelude) {
            $s = & $Fill $sel
            if ($s.Missing.Count -or $b.Missing.Count) { $missing.AddRange([string[]]@($s.Missing + $b.Missing)); $gone++ }
            else { $sels += $s.Text }
        }
        $dropped += $gone
        if ($sels.Count) { $kept++; [void]$out.Append(($sels -join ',') + '{' + $b.Text + '}') }
    }
    @{ Text = $out.ToString(); Missing = @($missing | Sort-Object -Unique); Dropped = $dropped; Kept = $kept }
}
