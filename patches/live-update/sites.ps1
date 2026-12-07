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
# init of a page that booted with no channel sweeps what the old page left -
# its channels, the requests it never answered, its own requests, voice input
# - and spares the started chat, and with these two edits the kept channel
# and its requests too; init_response answers it; launch_claude starts a
# process. The `this` of all of them is the panel's comms object.
function Edit-LiveUpdateHost {
    param([string]$Js)
    $sites = @(
        @{ Label = 'send'
           Rx = '(send\(([\w$]+)\)\{)(?=if\(this\.heldForStartedChat\(\2\)\)return;)'
           With = '${1}' + (Get-LiveUpdateEdit 'send' @{ '__ARG__' = '${2}' }) }
        @{ Label = 'the init channel sweep'
           Rx = '(\[\.\.\.this\.channels\.keys\(\),\.\.\.this\.pendingChannels\.keys\(\)\]\.filter\(\(([\w$]+)\)=>\2!==this\.startedChat\?\.channelId)(?=\))'
           With = '${1}' + (Get-LiveUpdateEdit 'sweep' @{ '__ID__' = '${2}' }) }
        @{ Label = 'the init request sweep'
           Rx = '(let ([\w$]+)=\[\.\.\.this\.outstandingRequests\.values\(\)\];)(this\.outstandingRequests\.clear\(\);)(?=for\(let ([\w$]+) of \2\)\4\.reject\(Error\("The client reloaded before this request was answered"\)\))'
           With = '${1}' + (Get-LiveUpdateEdit 'spare' @{ '__LIST__' = '${2}' }) + '${3}' }
        @{ Label = 'init_response'
           Rx = '(\{type:"init_response",)(?=startedChannelId:)'
           With = '${1}' + (Get-LiveUpdateEdit 'reply') }
        # Right before upstream takes its started chat: 2.1.337 put a resume
        # started ahead (`ahead`, which never starts on a channel still open, as
        # the kept one is) and its bookkeeping first in the case. Lazy, so it
        # stops at this case's own check.
        @{ Label = 'launch_claude'
           Rx = '(case"launch_claude":[\s\S]{0,1200}?)(?=if\(this\.tookStartedChat\(([\w$]+)\)\)break;)'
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
