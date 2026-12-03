# lib/WholeFile.ps1: a write that is killed part way leaves the file as it was.
# Run:
#   powershell -NoProfile -ExecutionPolicy Bypass -File lib/tests/whole-file.test.ps1
# Exits 1 when a check failed.
#
#   1. a process killed while it writes a file leaves that file whole, as before
#   2. the next write goes through, over what the killed one left beside it
#   3. a copy and a write to a new file land whole, with nothing left beside them
#   4. a file that cannot be replaced keeps its text, and nothing is left beside it
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\Io.ps1')

$dir = Join-Path ([IO.Path]::GetTempPath()) ("cc-whole-test-" + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $dir | Out-Null
$failed = 0
function Check([string]$Name, [bool]$Ok) {
    if ($Ok) { Write-Host "PASS  $Name" } else { Write-Host "FAIL  $Name"; $script:failed++ }
}

try {
    $file = Join-Path $dir 'extension.js'
    [IO.File]::WriteAllText($file, 'original')

    # A child writes 200 MB through Write-WholeText; it is killed as soon as the new file appears.
    $io = Join-Path $PSScriptRoot '..\Io.ps1'
    $child = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList @(
        '-NoProfile', '-Command', ". '$io'; Write-WholeText '$file' ('x' * 200MB)")
    $watch = New-Object IO.FileSystemWatcher $dir, 'extension.js.cc-new'
    $seen = $watch.WaitForChanged([IO.WatcherChangeTypes]::Created, 60000)
    Stop-Process -Id $child.Id -Force
    $child.WaitForExit()
    $watch.Dispose()
    Check 'a write killed part way leaves the file as it was' (
        -not $seen.TimedOut -and [IO.File]::ReadAllText($file) -eq 'original')

    Write-WholeText $file 'patched'
    Check 'the next write goes through over what was left' (
        [IO.File]::ReadAllText($file) -eq 'patched' -and -not (Test-Path "$file.cc-new"))

    Copy-WholeFile $file "$file.pristine"
    Write-NewText (Join-Path $dir 'cc-host\m.js') 'module'
    Check 'a copy and a new file land whole, nothing beside them' (
        [IO.File]::ReadAllText("$file.pristine") -eq 'patched' -and
        [IO.File]::ReadAllText((Join-Path $dir 'cc-host\m.js')) -eq 'module' -and
        @(Get-ChildItem $dir -Recurse -Filter '*.cc-new').Count -eq 0)

    Set-ItemProperty $file IsReadOnly $true
    $threw = $false
    try { Write-WholeText $file 'lost' } catch { $threw = $true }
    Set-ItemProperty $file IsReadOnly $false
    Check 'a file that cannot be replaced keeps its text, nothing beside it' (
        $threw -and [IO.File]::ReadAllText($file) -eq 'patched' -and -not (Test-Path "$file.cc-new"))
}
finally {
    Remove-Item -Recurse -Force $dir -ErrorAction SilentlyContinue
}
if ($failed) { exit 1 }
