# live-update: the edits inside upstream's own code. Each site is found in the
# syntax tree (sites.mjs), with every minified name it needs; here each one is
# filled in and made. Every function returns @{ Text } or @{ Miss }.

function Get-LiveUpdateEdit {
    param([string]$Name, $Tokens = @{})
    (Get-InjectedJs (Join-Path $PSScriptRoot "edits\$Name.js") $Tokens).Trim()
}

# Makes each edit of $Plan (site, edit file, the tokens filled from the answer)
# or none of them.
function Invoke-LiveUpdatePlan {
    param($Ctx, [string]$Text, [object[]]$Plan)
    $edits = @()
    foreach ($p in $Plan) {
        $s = Get-Site $Ctx "live-update/$($p.Site)"
        if (-not $s) { return @{ Miss = "$($p.Site) not found" } }
        $tokens = @{}
        foreach ($k in $p.Tokens.Keys) { $tokens[$k] = $s.($p.Tokens[$k]) }
        $edits += @{ Edit = $s.at; New = (Get-LiveUpdateEdit $p.Edit $tokens) }
    }
    $out = Set-SiteEdits $Text $edits
    if ($null -eq $out) { return @{ Miss = 'a live-update site changed before this patch ran' } }
    @{ Text = $out }
}

# The comms class in extension.js: every frame to the panel passes send(); the
# init of a page that booted with no channel sweeps what the old page left -
# its channels, the requests it never answered, its own requests, voice input
# - and spares the started chat, and with these two edits the kept channel
# and its requests too; init_response answers it; launch_claude starts a
# process. The `this` of all of them is the panel's comms object.
function Edit-LiveUpdateHost {
    param($Ctx, [string]$Js)
    Invoke-LiveUpdatePlan $Ctx $Js @(
        @{ Site = 'send';         Edit = 'send';   Tokens = @{ '__ARG__' = 'arg' } }
        @{ Site = 'channelSweep'; Edit = 'sweep';  Tokens = @{ '__ID__' = 'id' } }
        @{ Site = 'requestSweep'; Edit = 'spare';  Tokens = @{ '__LIST__' = 'list' } }
        @{ Site = 'initResponse'; Edit = 'reply';  Tokens = @{} }
        @{ Site = 'launch';       Edit = 'launch'; Tokens = @{ '__ARG__' = 'arg' } }
    )
}

# The webview's connection: it takes the started channel's id from
# init_response, and a launch with no session yet takes that id. A page
# rebuilt by live-update has a session, so it takes the kept channel's id too.
function Edit-LiveUpdateWeb {
    param($Ctx, [string]$Wc)
    Invoke-LiveUpdatePlan $Ctx $Wc @(
        @{ Site = 'started'; Edit = 'started'; Tokens = @{ '__RES__' = 'res' } }
        @{ Site = 'adopt';   Edit = 'adopt';   Tokens = @{} }
    )
}
