# Which CSS-module maps are not the classes the panel draws today.
#
# 2.1.334 shipped a second design ("New Look", setting claudeCode.newLook) beside
# the first, and with it 75 more module maps that reuse the old keys under new
# hashes: messageGradient became messageGradient_07S1Yg AND _S9APUw. A key that
# two maps define is ambiguous to lib/CssModules.ps1, which refuses to guess, so
# every patch naming such a class wrote nothing (20 [miss] on 2.1.334, the panel
# background among them). The extra maps come in two kinds, told apart by the
# bundle's own structure, never by a hash or a name:
#
#   1. Overlays (found in the syntax tree, lib/sites/css.mjs). The bundle
#      appends their classes to an old map's values at start-up, whatever
#      the look (measured on a live panel: the element carries
#      "messageGradient_07S1Yg messageGradient_S9APUw" with the new look off),
#      through one helper:
#        function H(a,b){for(let[k,v]of Object.entries(b))if(k in a&&v!==void 0)a[k]+=` ${v}`}
#      Every map passed as its second argument is an overlay; the first argument
#      is the map the element is drawn from, and our rules name that one.
#   2. New-look components. Whole parts redrawn for the new look, each with its
#      own map and its CSS only in webview/newLook.css. index.css - the sheet the
#      panel loads in the current look, the one our patches style - never
#      styles them. On 2.1.332 every one of 125 maps was
#      styled there, so a map it does not style is not part of today's panel.

# Whether the panel's stylesheet styles any class of the module with this hash.
# Without the stylesheet nothing is ruled out.
function Test-CssStyled {
    param([string]$Css, [string]$Hash)
    if (-not $Css) { return $true }
    return [regex]::IsMatch($Css, '_' + [regex]::Escape($Hash) + '(?![\w-])')
}
