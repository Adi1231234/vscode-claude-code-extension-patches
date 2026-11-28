# A host part that can be replaced while the editor runs (lib/js/ccHostModules.js).
#
# Its code goes to <ext>/cc-host/<name>.js, held with the bundles so it reaches
# the disk only when they do (Set-HeldText, lib/Io.ps1), and what is prepended to
# extension.js is the loader and the one call that runs that file - at the moment
# the code itself used to run. patches/live-update then swaps the file in when it
# changes, without restarting the extension host.
#
# Returns the text to prepend in place of $Code. The part has to reach everything
# of its own through globalThis, and give a dispose() to each value that holds
# something open: see the loader for why.
function Get-HostModuleStub {
    param([Parameter(Mandatory)]$Ctx, [Parameter(Mandatory)][string]$Name, [Parameter(Mandatory)][string]$Code)
    Set-HeldText (Join-Path $Ctx.Dir "cc-host\$Name.js") $Code
    $loader = Read-Text (Get-LibJsPath 'ccHostModules.js')
    $call = Get-InjectedJs (Get-LibJsPath 'ccHostModuleLoad.js') @{ '__NAME__' = $Name }
    $loader.Trim() + "`n" + $call.Trim()
}
