# live-update: the edits inside upstream's own code. Each site is found by the
# shape that identifies it, has to match exactly once, and captures every
# minified name it needs. Every function returns @{ Text } or @{ Miss }.

function Get-LiveUpdateEdit {
    param([string]$Name, $Tokens = @{})
    (Get-InjectedJs (Join-Path $PSScriptRoot "edits\$Name.js") $Tokens).Trim()
}

function Set-LiveUpdateSite {
    param([string]$Text, [string]$Rx, [string]$With, [string]$Label)
    $n = [regex]::Matches($Text, $Rx).Count
    if ($n -ne 1) { return @{ Miss = "$Label not found ($n matches)" } }
    @{ Text = [regex]::Replace($Text, $Rx, $With) }
}

# The comms class in extension.js: every frame to the panel passes send(); the
# init of a page that booted with no channel closes them all; init_response
# answers it; launch_claude starts a process. The `this` of all four is the
# panel's comms object.
function Edit-LiveUpdateHost {
    param([string]$Js)
    $sites = @(
        @{ Label = 'send'
           Rx = '(send\(([\w$]+)\)\{)(?=if\(this\.heldForStartedChat\(\2\)\)return;)'
           With = '${1}' + (Get-LiveUpdateEdit 'send' @{ '__ARG__' = '${2}' }) }
        @{ Label = 'the init channel sweep'
           Rx = '(if\(this\.clientInitImpliesFreshClient&&![\w$]+\.channelId)(?=\)\{)'
           With = '${1}' + (Get-LiveUpdateEdit 'sweep') }
        @{ Label = 'init_response'
           Rx = '(\{type:"init_response",)(?=startedChannelId:)'
           With = '${1}' + (Get-LiveUpdateEdit 'reply') }
        @{ Label = 'launch_claude'
           Rx = '(case"launch_claude":)(?=if\(this\.tookStartedChat\(([\w$]+)\)\)break;)'
           With = '${1}' + (Get-LiveUpdateEdit 'launch' @{ '__ARG__' = '${2}' }) }
    )
    foreach ($s in $sites) {
        $r = Set-LiveUpdateSite $Js $s.Rx $s.With $s.Label
        if ($r.Miss) { return $r }
        $Js = $r.Text
    }
    @{ Text = $Js }
}

# The webview's connection: it takes the started channel's id from
# init_response, and a launch with no session yet takes that id. A page
# rebuilt by live-update has a session, so it takes the kept channel's id too.
function Edit-LiveUpdateWeb {
    param([string]$Wc)
    $r = Set-LiveUpdateSite $Wc 'this\.startedChannelId=([\w$]+)\.startedChannelId,' `
        (Get-LiveUpdateEdit 'started' @{ '__RES__' = '${1}' }) 'the init_response reader'
    if ($r.Miss) { return $r }
    Set-LiveUpdateSite $r.Text '(this\.sessionId\.peek\(\)===void 0)(?=\?this\.connection\.peek\(\)\?\.takeStartedChannelId\?\.\(\))' `
        ('${1}' + (Get-LiveUpdateEdit 'adopt')) 'the launch channel id'
}
