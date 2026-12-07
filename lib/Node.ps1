# A JavaScript runtime for the site queries (lib/ast).
#
# `node` when it is installed. Otherwise the editor itself: Electron runs as
# plain Node when ELECTRON_RUN_AS_NODE=1 is in its environment, which is how the
# editor's own `code` command starts its CLI. Measured 2026-12-07 with VS Code
# 1.13x (Electron 43, Node 24): both bundles parsed in about a second.
#
# The editor is a windowed program, so PowerShell's `&` would not wait for it:
# it is started as a process with its output read to the end.
#
# The queries need Node 18 or later (top-level await, Array.prototype.at,
# worker threads): an older `node` on the PATH (an old nvm one) is passed over
# for the editor's own, read off the program's version, with no process started.
$script:NodeMinMajor = 18

function Find-NodeRuntime {
    param([string]$Editor)
    $node = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($node -and (Get-Item $node.Source).VersionInfo.FileMajorPart -ge $script:NodeMinMajor) {
        return @{ Exe = $node.Source; AsNode = $false }
    }
    $exe = Get-EditorExecutables -Prefer $Editor | Select-Object -First 1
    if ($exe) { return @{ Exe = $exe; AsNode = $true } }
    return $null
}

# Runs a script, returns @{ Code; Out; Err }. Arguments are quoted for the
# Windows command line (a path may hold spaces; none of ours holds a quote).
# One that has not ended after $TimeoutSec is stopped and answers Code -1: the
# site queries take seconds, and install.ps1 must never wait for ever.
function Invoke-NodeScript {
    param($Runtime, [string]$Script, [string[]]$Arguments = @(), [int]$TimeoutSec = 180)
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $Runtime.Exe
    $psi.Arguments = (@($Script) + $Arguments | ForEach-Object { '"' + $_ + '"' }) -join ' '
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = [System.Text.UTF8Encoding]::new($false)
    $psi.StandardErrorEncoding = [System.Text.UTF8Encoding]::new($false)
    if ($Runtime.AsNode) { $psi.EnvironmentVariables['ELECTRON_RUN_AS_NODE'] = '1' }
    $p = [System.Diagnostics.Process]::Start($psi)
    # Both streams at once: one left unread fills its pipe and stops the child.
    $err = $p.StandardError.ReadToEndAsync()
    $out = $p.StandardOutput.ReadToEndAsync()
    if (-not $p.WaitForExit($TimeoutSec * 1000)) {
        try { $p.Kill() } catch { }
        return @{ Code = -1; Out = ''; Err = "stopped after $TimeoutSec s without an answer" }
    }
    return @{ Code = $p.ExitCode; Out = $out.Result; Err = $err.Result }
}
