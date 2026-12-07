# Sessions started from the phone (Remote Control) show in the history list
# (see README.md for the proof).
#
# The history list drops every session whose transcript says it was started by
# the SDK (entrypoint sdk-cli / sdk-ts / sdk-py), unless the list is asked to
# include them. The base comms class asks for them; the editor's comms class
# says no, and a phone session is always stamped sdk-cli, so it never shows.
# The editor's answer becomes the base class's. The sites are found in the
# syntax tree (sites.mjs): every class member includeProgrammaticSessions that
# does not answer a plain yes - a getter (2.1.3xx) or a field (2.1.294), however
# its answer is worked out.
# Opening a session by id never filters, so the list is the only place.
function Invoke-Patch {
    param($Ctx)
    $js = Read-Text $Ctx.Js
    if ($js.Contains('/* PHONESESSIONSHISTORY */')) { Write-Skip 'already patched'; return }

    $s = Get-Site $Ctx 'phone-sessions-history/overrides'
    if (-not $s) { return }
    $sites = @($s)
    $edits = foreach ($o in $sites) {
        @{ Edit = $o.at; New = (Get-InjectedJs (Join-Path $PSScriptRoot "js/$($o.form).js")).Trim() }
    }
    $js = Set-SiteEdits $js @($edits)
    if ($null -eq $js) { Write-Miss "the editor's includeProgrammaticSessions override changed before this patch ran"; return }
    Write-Text $Ctx.Js $js
    Write-Ok "phone sessions listed in history ($($sites.Count) site(s))"
}
