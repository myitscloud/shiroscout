#Requires -Version 7.0
<#
.SYNOPSIS
    ShiroScout telemetry collector (Layer 2 - primary, post-hoc).
    Pulls ONLY troubleshooting-relevant Windows events using the curated,
    symptom-grouped query config, applying severity + event-ID + time filtering
    at query time so noise never leaves the source.

.DESCRIPTION
    For each group in eventlog-queries.json this builds a Get-WinEvent
    FilterHashtable (ProviderName + Id + Level + StartTime) and projects every
    matching record into a single canonical schema. Missing channels/providers
    are skipped gracefully and recorded in the run metadata - the collector
    never aborts a run because one channel is disabled.

    Output is line-delimited JSON (NDJSON), one event per line, plus a sibling
    .meta.json describing the run. Feed the .ndjson to
    Optimize-SSDiagnosticBundle.ps1 (Layer 3) to produce the LLM-ready bundle.

.PARAMETER QueryConfigPath
    Path to eventlog-queries.json. Defaults to ../config relative to this script.

.PARAMETER LookbackHours
    Overrides defaultLookbackHours from the config.

.PARAMETER OutputPath
    Output path prefix (no extension). Produces <prefix>.ndjson and
    <prefix>.meta.json.

.PARAMETER ComputerName
    Remote machine to collect from (uses Get-WinEvent -ComputerName). Requires
    the Remote Event Log Management firewall rule + appropriate rights.

.PARAMETER AsBaseline
    Stamps the run as a baseline (role=baseline) and widens the default lookback.
    A baseline is simply a normal collection taken on a KNOWN-GOOD machine that
    you then pass to the optimizer via -BaselinePath. See README for the human
    judgement this implies.

.PARAMETER FocusTimeUtc
    Optional incident time (UTC). Recorded in metadata and used by the optimizer
    to score events near the incident higher.

.PARAMETER MaxMessageChars
    Truncate each rendered message to this length (default 2000).

.PARAMETER MaxEventsPerGroup
    Cap per group to bound runtime/output on chatty machines (default 2000).

.EXAMPLE
    pwsh ./Invoke-SSTelemetryCollection.ps1 -LookbackHours 72 -OutputPath ./out/host42

.EXAMPLE
    # Capture a baseline on a freshly-imaged reference machine
    pwsh ./Invoke-SSTelemetryCollection.ps1 -AsBaseline -OutputPath ./baselines/win11-23h2-dell7440
#>
[CmdletBinding()]
param(
    [string]   $QueryConfigPath = (Join-Path $PSScriptRoot '../config/eventlog-queries.json'),
    [int]      $LookbackHours,
    [string]   $OutputPath = './ss-telemetry',
    [string]   $ComputerName,
    [switch]   $AsBaseline,
    [datetime] $FocusTimeUtc,
    [int]      $MaxMessageChars = 2000,
    [int]      $MaxEventsPerGroup = 2000
)

$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------------------
# Load and validate config
# ---------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $QueryConfigPath)) {
    throw "Query config not found: $QueryConfigPath"
}
$config = Get-Content -LiteralPath $QueryConfigPath -Raw | ConvertFrom-Json

$lookback = if ($PSBoundParameters.ContainsKey('LookbackHours')) {
    $LookbackHours
} elseif ($AsBaseline) {
    # Baselines want a wide window so the "normal" signature set is rich.
    [Math]::Max($config.defaultLookbackHours, 720)
} else {
    $config.defaultLookbackHours
}

$startLocal = (Get-Date).AddHours(-1 * $lookback)
$role       = if ($AsBaseline) { 'baseline' } else { 'diagnostic' }

# severityFloor name -> level integer array
$floorMap = @{}
foreach ($p in $config.severityFloorLevels.PSObject.Properties) {
    $floorMap[$p.Name] = @($p.Value)
}

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
function Get-SSEventData {
    # Best-effort extraction of named EventData fields. Some providers emit
    # unnamed <Data> nodes; those are keyed positionally. Never throws.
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
                $val = $n.'#text'
                if ($null -ne $val) { $out[$name] = [string]$val }
                $i++
            }
        }
    } catch {
        # EventData not parseable for this provider; leave $out empty.
    }
    return $out
}

function ConvertTo-SSRecord {
    param($EventRecord, $Group)
    $msg = $EventRecord.Message
    if ($null -eq $msg) { $msg = '' }
    $msg = $msg.Trim()
    if ($msg.Length -gt $MaxMessageChars) {
        $msg = $msg.Substring(0, $MaxMessageChars) + ' ...[truncated]'
    }
    $levelName = $EventRecord.LevelDisplayName
    if ([string]::IsNullOrWhiteSpace($levelName)) {
        $levelName = switch ([int]$EventRecord.Level) {
            1 { 'Critical' } 2 { 'Error' } 3 { 'Warning' }
            4 { 'Information' } 5 { 'Verbose' } default { 'Unknown' }
        }
    }
    return [ordered]@{
        ts         = $EventRecord.TimeCreated.ToUniversalTime().ToString('o')
        provider   = $EventRecord.ProviderName
        channel    = $EventRecord.LogName
        id         = [int]$EventRecord.Id
        level      = $levelName
        levelValue = [int]$EventRecord.Level
        machine    = $EventRecord.MachineName
        category   = $Group.category
        alwaysKeep = [bool]$Group.alwaysKeep
        message    = $msg
        data       = (Get-SSEventData -EventRecord $EventRecord)
    }
}

# ---------------------------------------------------------------------------
# Collect
# ---------------------------------------------------------------------------
$records    = [System.Collections.Generic.List[object]]::new()
$groupMeta  = [System.Collections.Generic.List[object]]::new()
$commonArgs = @{ ErrorAction = 'Stop' }
if ($ComputerName) { $commonArgs['ComputerName'] = $ComputerName }

Write-Host "ShiroScout collection :: role=$role lookback=${lookback}h start=$($startLocal.ToString('s'))" -ForegroundColor Cyan
if ($ComputerName) { Write-Host "  target: $ComputerName" -ForegroundColor Cyan }

foreach ($group in $config.groups) {
    $levels = if ($floorMap.ContainsKey($group.severityFloor)) {
        $floorMap[$group.severityFloor]
    } else {
        @(1, 2, 3)  # default to Warning floor if config is odd
    }

    $filter = @{
        ProviderName = @($group.providers)
        Id           = @($group.eventIds)
        Level        = $levels
        StartTime    = $startLocal
    }

    $matched = 0
    $err     = $null
    try {
        $events = Get-WinEvent -FilterHashtable $filter -MaxEvents $MaxEventsPerGroup @commonArgs
        foreach ($e in $events) {
            $records.Add((ConvertTo-SSRecord -EventRecord $e -Group $group))
            $matched++
        }
        Write-Host ("  [{0,4}] {1}" -f $matched, $group.id) -ForegroundColor Green
    } catch {
        $m = $_.Exception.Message
        # "No events were found..." is the expected empty case, not an error.
        if ($m -match 'No events were found' -or
            $m -match 'There is not an event provider' -or
            $m -match 'could not be found' -or
            $m -match 'is not subscribed') {
            Write-Host ("  [   0] {0}  (no matches / channel absent)" -f $group.id) -ForegroundColor DarkGray
        } else {
            $err = $m
            Write-Warning ("  [ERR ] {0}: {1}" -f $group.id, $m)
        }
    }

    $groupMeta.Add([ordered]@{
        id           = $group.id
        category     = $group.category
        channel      = $group.channel
        severityFloor = $group.severityFloor
        alwaysKeep   = [bool]$group.alwaysKeep
        matched      = $matched
        error        = $err
    })
}

# ---------------------------------------------------------------------------
# OS / host metadata
# ---------------------------------------------------------------------------
$os = $null
try {
    $cimArgs = @{ ClassName = 'Win32_OperatingSystem'; ErrorAction = 'Stop' }
    if ($ComputerName) { $cimArgs['ComputerName'] = $ComputerName }
    $osObj = Get-CimInstance @cimArgs
    $os = [ordered]@{
        caption     = $osObj.Caption
        version     = $osObj.Version
        buildNumber = $osObj.BuildNumber
        lastBootUtc = $osObj.LastBootUpTime.ToUniversalTime().ToString('o')
    }
} catch {
    $os = [ordered]@{ caption = $null; version = $null; buildNumber = $null; lastBootUtc = $null }
}

$machineName = if ($ComputerName) { $ComputerName } else { $env:COMPUTERNAME }

# ---------------------------------------------------------------------------
# Write outputs
# ---------------------------------------------------------------------------
$ndjsonPath = "$OutputPath.ndjson"
$metaPath   = "$OutputPath.meta.json"
$outDir     = Split-Path -Parent $ndjsonPath
if ($outDir -and -not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
$writer = [System.IO.StreamWriter]::new($ndjsonPath, $false, $utf8NoBom)
try {
    foreach ($r in $records) {
        $writer.WriteLine(($r | ConvertTo-Json -Depth 6 -Compress))
    }
} finally {
    $writer.Dispose()
}

$meta = [ordered]@{
    role          = $role
    generatedUtc  = (Get-Date).ToUniversalTime().ToString('o')
    machine       = $machineName
    os            = $os
    lookbackHours = $lookback
    windowFromUtc = $startLocal.ToUniversalTime().ToString('o')
    windowToUtc   = (Get-Date).ToUniversalTime().ToString('o')
    focusTimeUtc  = if ($PSBoundParameters.ContainsKey('FocusTimeUtc')) { $FocusTimeUtc.ToUniversalTime().ToString('o') } else { $null }
    totalRecords  = $records.Count
    groups        = $groupMeta
}
$meta | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $metaPath -Encoding utf8

Write-Host ""
Write-Host "Collected $($records.Count) records -> $ndjsonPath" -ForegroundColor Cyan
Write-Host "Run metadata             -> $metaPath" -ForegroundColor Cyan
