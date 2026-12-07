# Where each supported VS Code build keeps its user extensions.
#
# The patches are for VS Code. Its builds (stable, Insiders, VSCodium) get the
# same bundles, so a patch never cares which one it is running against - only the
# *location* of the install differs. That knowledge lives here alone;
# Extension.ps1 builds the $Ctx for one install and apply.ps1 runs the patches
# over each.

#
# Cli / Exe / Install say where the build's own program is: lib/Node.ps1 runs
# the site queries (lib/ast) with it when no Node is installed - every machine
# that has the extension has the editor, and the editor carries a Node.
$script:EditorRoots = @(
    @{ Editor = 'VS Code';          Dir = '.vscode';          Cli = 'code';          Exe = 'Code.exe';            Install = 'Microsoft VS Code' }
    @{ Editor = 'VS Code Insiders'; Dir = '.vscode-insiders'; Cli = 'code-insiders'; Exe = 'Code - Insiders.exe'; Install = 'Microsoft VS Code Insiders' }
    @{ Editor = 'VSCodium';         Dir = '.vscode-oss';      Cli = 'codium';        Exe = 'VSCodium.exe';        Install = 'VSCodium' }
)

# Every editor program on this machine, the given build's first: from its
# command on the PATH (<install>\bin\<cli>.cmd), then the per-user and the
# machine-wide install folders.
function Get-EditorExecutables {
    param([string]$Prefer)
    $rows = @($script:EditorRoots | Sort-Object { $_.Editor -ne $Prefer })
    foreach ($e in $rows) {
        $cmd = Get-Command $e.Cli -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        $dirs = @()
        if ($cmd) { $dirs += Split-Path (Split-Path $cmd.Source -Parent) -Parent }
        foreach ($base in @("$env:LOCALAPPDATA\Programs", $env:ProgramFiles, ${env:ProgramFiles(x86)})) {
            if ($base) { $dirs += Join-Path $base $e.Install }
        }
        foreach ($d in $dirs) {
            $exe = Join-Path $d $e.Exe
            if (Test-Path $exe) { $exe }
        }
    }
}

# Every extensions dir that actually exists, in the order declared above.
function Get-EditorExtensionRoots {
    param([string]$UserProfile = $env:USERPROFILE)

    foreach ($e in $script:EditorRoots) {
        $root = Join-Path $UserProfile (Join-Path $e.Dir 'extensions')
        if (Test-Path $root) { [pscustomobject]@{ Editor = $e.Editor; Root = $root } }
    }
}

# Label for an extensions dir - used for a dir passed in explicitly (a custom
# --extensions-dir), where the editor is only recognisable from the path.
function Get-EditorNameFromRoot {
    param([string]$Root)

    $parent = Split-Path (Split-Path $Root -Parent) -Leaf
    $match = $script:EditorRoots | Where-Object { $_.Dir -eq $parent } | Select-Object -First 1
    if ($match) { $match.Editor } else { 'custom dir' }
}
