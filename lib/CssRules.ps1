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
# The one reading of a sheet every step shares: a comment or a string is one
# token, whatever it holds (a `,` in `[aria-label="Claude, thinking"]`, a `;` or
# a `{` in a comment), and so is each character that gives the sheet its shape.
# Found by the regex engine, once per sheet, not a PowerShell loop over every
# character (that cost 6 s a run over the patches' stylesheets).
$script:CssTokens = [regex]'/\*[\s\S]*?(\*/|$)|"(\\[\s\S]|[^"\\])*("|$)|''(\\[\s\S]|[^''\\])*(''|$)|[{}()\[\];,]'

# The shape tokens of $Text, in order: @{ Char; Index; Depth }, Depth counting
# the ( ) and [ ] around it. Comments and strings are left out.
function Get-CssShape {
    param([string]$Text)
    $depth = 0
    for ($m = $script:CssTokens.Match($Text); $m.Success; $m = $m.NextMatch()) {
        $c = $m.Value
        if ($c.Length -ne 1) { continue }
        if ($c -eq ')' -or $c -eq ']') { $depth-- }
        @{ Char = $c; Index = $m.Index; Depth = $depth }
        if ($c -eq '(' -or $c -eq '[') { $depth++ }
    }
}

# A selector list split at its own commas, not those inside :is( ), [ ], a
# string or a comment.
function Split-CssSelectors {
    param([string]$Prelude)
    $parts = @(); $from = 0
    foreach ($t in Get-CssShape $Prelude) {
        if ($t.Char -eq ',' -and $t.Depth -eq 0) { $parts += $Prelude.Substring($from, $t.Index - $from); $from = $t.Index + 1 }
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
    $shape = @(Get-CssShape $Text)
    $k = 0   # the first shape token at or after $i
    $i = 0
    while ($i -lt $Text.Length) {
        $m = $script:CssLeadingComments.Match($Text, $i)
        if ($m.Success) { [void]$out.Append($m.Value); $i += $m.Length; continue }
        while ($k -lt $shape.Count -and $shape[$k].Index -lt $i) { $k++ }
        # the statement's end: its block's `{` or its `;`
        $j = $k
        while ($j -lt $shape.Count -and -not ($shape[$j].Depth -eq 0 -and ($shape[$j].Char -eq '{' -or $shape[$j].Char -eq ';'))) { $j++ }
        if ($j -ge $shape.Count) { [void]$out.Append($Text.Substring($i)); break }
        $open = $shape[$j].Index
        if ($shape[$j].Char -eq ';') { [void]$out.Append($Text.Substring($i, $open + 1 - $i)); $i = $open + 1; continue }
        # the block's own `}`
        $braces = 0; $end = $Text.Length
        for ($e = $j; $e -lt $shape.Count; $e++) {
            if ($shape[$e].Char -eq '{') { $braces++ }
            elseif ($shape[$e].Char -eq '}') { $braces--; if ($braces -eq 0) { $end = $shape[$e].Index + 1; break } }
        }
        $prelude = $Text.Substring($i, $open - $i)
        $body = $Text.Substring($open + 1, $end - $open - 2)
        $i = $end
        if ($prelude.TrimStart().StartsWith('@')) {
            # Its condition can name a class too (`@supports selector(.{{x}})`):
            # one that is not there leaves the whole block out.
            $p = & $Fill $prelude
            if ($p.Missing.Count) { $missing.AddRange([string[]]@($p.Missing)); $dropped++; continue }
            $nested = $prelude -match '@(media|supports|container|layer)\b'
            $inner = if ($nested) { Expand-CssRules $body $Fill } else { & $Fill $body }
            $missing.AddRange([string[]]@($inner.Missing))
            # @keyframes / @font-face: one block, written whole or left out whole
            if (-not $nested -and $inner.Missing.Count) { $dropped++; continue }
            $dropped += [int]$inner.Dropped; $kept += $(if ($nested) { [int]$inner.Kept } else { 1 })
            [void]$out.Append($p.Text + '{' + $inner.Text + '}')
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
