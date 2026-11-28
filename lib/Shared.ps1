# The shared resources in lib/js and lib/css: where they are, and the shared
# stylesheets added once for every patch that needs them.

# Path to a shared runtime JS resource in lib/js (e.g. 'ccCopyText.js'). For the
# patches that build their injected <script> from an ordered fragment list: drop
# this in at the right position instead of copying the runtime into the patch.
function Get-LibJsPath { param([string]$Name) Join-Path $PSScriptRoot "js/$Name" }

# Path to a shared stylesheet in lib/css (e.g. 'ccMenu.css').
function Get-LibCssPath { param([string]$Name) Join-Path $PSScriptRoot "css/$Name" }

# A shared stylesheet, for every patch whose UI uses it: the first one to run
# appends it, the rest find it in place. Finding it is not a skip - the patch
# asking has what it needs - so it says nothing, and a run from the original
# bundle reports no skip at all (tools/lab/selftest checks exactly that; three
# "already present" lines from two stylesheets had made it fail).
function Add-SharedStyle {
    param($Ctx, [string]$Name, [string]$Guard, [string]$Label)
    if ((Read-Text $Ctx.Css).Contains($Guard)) { return }
    Add-StyleBlock $Ctx (Get-LibCssPath $Name) $Guard $Label
}
