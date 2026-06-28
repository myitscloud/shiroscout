#Requires -Version 7.0
#Requires -RunAsAdministrator
<#
.SYNOPSIS
    ShiroScout live ETW trace (Layer 1 - lowest level, OPTIONAL).
    Starts a real-time ETW session against curated providers, filtering at the
    PROVIDER (keyword + level) so noisy events are dropped before they ever
    enter the trace. Use this only for ACTIVE reproduction of a fault that the
    historical Event Log can't fully explain (live I/O latency, a driver bind
    that happens during repro, a Wi-Fi drop you can trigger on demand).

.DESCRIPTION
    Most desktop diagnosis is post-hoc and belongs to Invoke-SSTelemetryCollection.ps1.
    Reach for THIS script when you need sub-second, low-level visibility while a
    problem is happening. It uses logman (present on every Windows install) to
    create the session, captures to an .etl, then parses the .etl with
    Get-WinEvent and projects to the same canonical NDJSON schema as the Layer 2
    collector - so the Layer 3 optimizer consumes it identically.

    Provider GUIDs are resolved by NAME at runtime (authoritative on the target).
    A provider that doesn't exist on this build is skipped with a warning; the
    session still starts with whatever resolved.

.PARAMETER ConfigPath
    Path to etw-providers.json.

.PARAMETER DurationSeconds
    How long to capture (default 60). Trigger the repro during this window.

.PARAMETER OutputPath
    Output prefix (no extension). Produces <prefix>.etl and <prefix>.ndjson.

.PARAMETER SessionName
    ETW session name (default ShiroScoutTrace). Reused names are stopped first.

.PARAMETER ProviderFilter
    Optional subset of provider names to include (default: all in config).

.PARAMETER KeepEtl
    Keep the raw .etl after conversion (default: removed).

.EXAMPLE
    # Capture 90s of power + disk activity while reproducing a hang
    sudo pwsh ./Start-SSEtwTrace.ps1 -DurationSeconds 90 -OutputPath ./out/hang `
        -ProviderFilter 'Microsoft-Windows-Kernel-Power','Microsoft-Windows-Kernel-Disk'
#>
[CmdletBinding()]
param(
    [string]   $ConfigPath = (Join-Path $PSScriptRoot '../config/etw-providers.json'),
    [int]      $DurationSeconds = 60,
    [string]   $OutputPath = './ss-etw',
    [string]   $SessionName = 'ShiroScoutTrace',
    [string[]] $ProviderFilter,
    [switch]   $KeepEtl
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $ConfigPath)) { throw "ETW config not found: $ConfigPath" }
$config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json

$levelMap = @{}
foreach ($p in $config.levels.PSObject.Properties) { $levelMap[$p.Name] = [int]$p.Value }

$etlPath    = "$OutputPath.etl"
$ndjsonPath = "$OutputPath.ndjson"
$outDir = Split-Path -Parent $etlPath
if ($outDir -and -not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}
if (Test-Path -LiteralPath $etlPath) { Remove-Item -LiteralPath $etlPath -Force }

# ---------------------------------------------------------------------------
# Resolve provider names -> GUIDs (runtime is authoritative)
# ---------------------------------------------------------------------------
function Resolve-ProviderGuid {
    param([string]$Name, [string]$Hint)
    try {
        $prov = Get-WinEvent -ListProvider $Name -ErrorAction Stop
        return "{$($prov.Id)}"
    } catch {
        if ($Hint) {
            Write-Warning "Could not resolve '$Name' by name; using guidHint $Hint"
            return $Hint
        }
        Write-Warning "Could not resolve provider '$Name' and no guidHint - skipping."
        return $null
    }
}

$selected = $config.providers
if ($ProviderFilter) {
    $selected = $config.providers | Where-Object { $_.name -in $ProviderFilter }
}

$resolved = [System.Collections.Generic.List[object]]::new()
foreach ($p in $selected) {
    $guid = Resolve-ProviderGuid -Name $p.name -Hint $p.guidHint
    if ($guid) {
        $resolved.Add([ordered]@{
            name    = $p.name
            guid    = $guid
            level   = if ($levelMap.ContainsKey($p.captureLevel)) { $levelMap[$p.captureLevel] } else { 3 }
            keyword = $p.keywordsAnyHex
        })
    }
}
if ($resolved.Count -eq 0) { throw "No providers resolved - nothing to trace." }

# ---------------------------------------------------------------------------
# Start session via logman, add each provider with keyword + level filter
# logman syntax: logman create trace <name> -ets -p {GUID} <matchAnyKeyword> <level> -o <etl>
# ---------------------------------------------------------------------------
# Stop any stale session with this name first.
& logman stop $SessionName -ets *> $null
& logman delete $SessionName -ets *> $null

$first = $resolved[0]
Write-Host "Starting ETW session '$SessionName' ($($resolved.Count) providers, ${DurationSeconds}s)..." -ForegroundColor Cyan
& logman create trace $SessionName -ets -p $first.guid $first.keyword $first.level -o $etlPath -ow *> $null
if ($LASTEXITCODE -ne 0) { throw "logman create failed for $($first.name) ($($first.guid))." }
Write-Host "  + $($first.name)  level=$($first.level)" -ForegroundColor Green

for ($i = 1; $i -lt $resolved.Count; $i++) {
    $p = $resolved[$i]
    & logman update trace $SessionName -ets -p $p.guid $p.keyword $p.level *> $null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "  + $($p.name)  level=$($p.level)" -ForegroundColor Green
    } else {
        Write-Warning "  ! failed to add $($p.name) ($($p.guid)) - continuing"
    }
}

# ---------------------------------------------------------------------------
# Capture window
# ---------------------------------------------------------------------------
try {
    Write-Host "Capturing... reproduce the issue now." -ForegroundColor Yellow
    Start-Sleep -Seconds $DurationSeconds
} finally {
    & logman stop $SessionName -ets *> $null
    & logman delete $SessionName -ets *> $null
    Write-Host "Session stopped." -ForegroundColor Cyan
}

if (-not (Test-Path -LiteralPath $etlPath)) { throw "No .etl produced at $etlPath" }

# ---------------------------------------------------------------------------
# Convert .etl -> canonical NDJSON (same schema as Layer 2)
# ---------------------------------------------------------------------------
function Get-SSEventData {
    param($EventRecord)
    $out = [ordered]@{}
    try {
        $xml = [xml]$EventRecord.ToXml()
        $nodes = $xml.Event.EventData.Data
        if ($null -ne $nodes) {
            $i = 0
            foreach ($n in $nodes) {
                $name = $n.Name
                if ([string]::IsNullOrWhiteSpace($name)) { $name = "Data$i" }
                if ($null -ne $n.'#text') { $out[$name] = [string]$n.'#text' }
                $i++
            }
        }
    } catch { }
    return $out
}

$nameByGuid = @{}
foreach ($p in $resolved) { $nameByGuid[$p.guid.Trim('{}').ToLower()] = $p.name }

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$writer = [System.IO.StreamWriter]::new($ndjsonPath, $false, $utf8NoBom)
$count = 0
try {
    Get-WinEvent -Path $etlPath -Oldest -ErrorAction Stop | ForEach-Object {
        $e = $_
        $levelName = $e.LevelDisplayName
        if ([string]::IsNullOrWhiteSpace($levelName)) {
            $levelName = switch ([int]$e.Level) {
                1 {'Critical'} 2 {'Error'} 3 {'Warning'} 4 {'Information'} 5 {'Verbose'} default {'Unknown'}
            }
        }
        $msg = if ($e.Message) { $e.Message.Trim() } else { '' }
        $rec = [ordered]@{
            ts         = $e.TimeCreated.ToUniversalTime().ToString('o')
            provider   = $e.ProviderName
            channel    = 'ETW-live'
            id         = [int]$e.Id
            level      = $levelName
            levelValue = [int]$e.Level
            machine    = $e.MachineName
            category   = 'etw'
            alwaysKeep = $false
            message    = $msg
            data       = (Get-SSEventData -EventRecord $e)
        }
        $writer.WriteLine(($rec | ConvertTo-Json -Depth 6 -Compress))
        $count++
    }
} finally {
    $writer.Dispose()
}

if (-not $KeepEtl) { Remove-Item -LiteralPath $etlPath -Force -ErrorAction SilentlyContinue }

Write-Host ""
Write-Host "Captured $count events -> $ndjsonPath" -ForegroundColor Cyan
Write-Host "Feed it to Optimize-SSDiagnosticBundle.ps1 like any other collection." -ForegroundColor Cyan
