# One install at a time, across processes.
#
# Every install builds in the same staging folder (Swap.ps1: "<app>.new") and
# empties it first. On 2026-12-03 two installs started together at login (the
# extension task with -Scope all and the desktop task with -Scope desktop): each
# deleted files the other was writing, and both failed ("claude.exe ... being
# used by another process", "app.asar not found"). A named mutex makes the
# second one wait for the first; it then finds the copy up to date and stops.
#
# A holder that was killed leaves the mutex abandoned, which hands it to the
# next waiter as usual; the half-built staging folder is emptied anyway.

# True once the mutex is ours; -1 waits for as long as it takes.
function Request-Mutex([System.Threading.Mutex]$mutex, [int]$ms) {
    try { $mutex.WaitOne($ms) } catch [System.Threading.AbandonedMutexException] { $true }
}

function Invoke-WithInstallLock([scriptblock]$body) {
    $mutex = New-Object System.Threading.Mutex($false, 'Local\claude-code-patches-desktop-install')
    $held = $false
    try {
        $held = Request-Mutex $mutex 0
        if (-not $held) {
            Write-Host "  another install of the patched app is running - waiting for it..."
            $held = Request-Mutex $mutex -1
        }
        & $body
    } finally {
        if ($held) { $mutex.ReleaseMutex() }
        $mutex.Dispose()
    }
}
