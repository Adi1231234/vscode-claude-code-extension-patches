# Sites found in the syntax tree (lib/ast), for the patches to edit.
#
# Once per install, before any patch runs, every site query of the run is
# asked of the original bundles (the .pristine copies) in one Node process,
# each bundle parsed once, the two at the same time (lib/ast/locate.mjs).
# A patch then reads its answers from $Ctx.Sites: the minified names it needs,
# and each place to edit as a stretch of text that occurs once (`find`), where
# in it the edit goes (`at`), and how much it replaces (`remove`).
#
# A query that finds nothing, or more than one candidate, answers a miss with
# the reason; Get-Site reports it and the patch writes nothing (fail-safe).

function Get-SiteModules {
    param([string]$Root, [string[]]$Names)
    foreach ($f in Get-ChildItem (Join-Path $Root 'lib\sites') -Filter *.mjs -ErrorAction SilentlyContinue) {
        "lib-$($f.BaseName)=$($f.FullName)"
    }
    foreach ($n in $Names) {
        $f = Join-Path $Root "patches\$n\sites.mjs"
        if (Test-Path $f) { "$n=$f" }
    }
}

function Find-AstSites {
    param($Ctx, [string]$Root, [string[]]$Names)
    $Ctx.Sites = @{}
    $Ctx.SitesError = $null
    $mods = @(Get-SiteModules $Root $Names)
    if (-not $mods.Count) { return }
    $runtime = Find-NodeRuntime $Ctx.Editor
    if (-not $runtime) {
        $Ctx.SitesError = 'no JavaScript runtime: neither node nor the editor program was found'
        Write-Fail $Ctx.SitesError
        return
    }
    $locate = Join-Path $Root 'lib\ast\locate.mjs'
    $r = Invoke-NodeScript $runtime $locate (@("$($Ctx.Js).pristine", "$($Ctx.WebJs).pristine") + $mods)
    if ($r.Code -ne 0) {
        $Ctx.SitesError = "the site queries failed: $($r.Err.Trim())"
        Write-Fail $Ctx.SitesError
        return
    }
    $answer = $r.Out | ConvertFrom-Json
    foreach ($p in $answer.sites.PSObject.Properties) { $Ctx.Sites[$p.Name] = $p.Value }
    Write-Info "sites: $($Ctx.Sites.Count) found in the syntax tree ($($answer.ms.host) ms host, $($answer.ms.web) ms panel, via $([System.IO.Path]::GetFileName($runtime.Exe)))"
}

# The answer to one query, or $null after reporting why there is none.
function Get-Site {
    param($Ctx, [string]$Key)
    if ($Ctx.SitesError) { Write-Miss "$($Key): $($Ctx.SitesError)"; return $null }
    $s = $Ctx.Sites[$Key]
    if ($null -eq $s) { Write-Miss "$($Key): no such site query"; return $null }
    if ($s.PSObject.Properties['miss']) { Write-Miss "$($Key): $($s.miss)"; return $null }
    return $s
}

# Text with one edit made, or $null when its stretch is no longer there exactly
# once (a patch before this one rewrote it).
function Set-SiteEdit {
    param([string]$Text, $Edit, [string]$New)
    $i = $Text.IndexOf($Edit.find, [StringComparison]::Ordinal)
    if ($i -lt 0 -or $Text.IndexOf($Edit.find, $i + 1, [StringComparison]::Ordinal) -ge 0) { return $null }
    $p = $i + $Edit.at
    $Text.Substring(0, $p) + $New + $Text.Substring($p + $Edit.remove)
}

# Several edits, all or none: $null when any one of them cannot be made.
function Set-SiteEdits {
    param([string]$Text, [object[]]$Edits)
    foreach ($e in $Edits) {
        $Text = Set-SiteEdit $Text $e.Edit $e.New
        if ($null -eq $Text) { return $null }
    }
    $Text
}
