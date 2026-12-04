# A file is replaced whole or not at all: the new bytes go to a file beside it,
# which then takes its place in one step.
#
# A run can be killed part way: Adi Tools stops a task's run as soon as a newer
# one starts (2026-12-03), and its folder watch starts one 5 s after a change
# to the extensions folder. Killed inside a plain write, a 5 MB bundle was left
# cut off. Every run rebuilds the bundles from their .pristine, so that one is
# repaired by the next run; a cut-off .pristine was not, and every later run
# restored from it. A ".cc-new" left by such a kill is overwritten by the next
# write of that file.
#
# Loaded by lib/Io.ps1, which the scripts beside the patches load on its own.

function Write-WholeText {
    param([Parameter(Mandatory)][string]$Path, [Parameter(Mandatory)][AllowEmptyString()][string]$Text)
    $new = "$Path.cc-new"
    Invoke-FileIo { [System.IO.File]::WriteAllText($new, $Text, $script:Utf8NoBom) }
    Move-NewFile $new $Path
}

function Copy-WholeFile {
    param([Parameter(Mandatory)][string]$From, [Parameter(Mandatory)][string]$To)
    $new = "$To.cc-new"
    Invoke-FileIo { [System.IO.File]::Copy($From, $new, $true) }
    Move-NewFile $new $To
}

# Puts a finished "<path>.cc-new" in the place of <path>; when it cannot, <path>
# keeps what it had and the new file is let go.
function Move-NewFile([string]$New, [string]$Path) {
    try {
        Invoke-FileIo {
            # [NullString]: a $null passed to a string parameter arrives as "", which Replace refuses.
            if ([System.IO.File]::Exists($Path)) { [System.IO.File]::Replace($New, $Path, [NullString]::Value) }
            else { [System.IO.File]::Move($New, $Path) }
        }
    } catch {
        Remove-Item -LiteralPath $New -Force -ErrorAction SilentlyContinue
        throw
    }
}
