#Requires -Version 7.0
<#
.SYNOPSIS
    ShiroScout diagnostic optimizer (Layer 3 - AI preprocessing).
    Turns a raw-but-filtered collection (.ndjson from the collector) into a
    compact, ranked, LLM-ready bundle. This is where the real noise reduction
    happens before anything reaches a token budget.

.DESCRIPTION
    Pipeline (each stage documented inline below):
      1. NORMALIZE  - mask volatile tokens (GUIDs, hex, paths, numbers) so that
                      "Service Foo failed (pid 1234)" and "...(pid 5678)" collapse
                      to one template.
      2. SIGNATURE  - provider | id | masked-template -> stable SHA1 signature.
      3. BASELINE   - diff signatures against a known-good baseline; drop
                      non-critical events that also occur on a healthy machine.
                      alwaysKeep events bypass this (a bugcheck is never noise).
      4. FOLD       - collapse identical signatures into one finding with a
                      count + first/last seen, killing repeat-spam.
      5. SCORE      - severity x category x novelty x recency x focus-proximity.
      6. BUDGET     - greedily include top findings until a token budget is hit;
                      everything dropped is COUNTED, never silently lost.

    The "semantic" reduction here is template/signature based - dependency-free
    and responsible for the bulk of the real-world token savings. True
    embedding-based semantic clustering is an optional further layer; see the
    README for exactly where it slots in. This script does not pretend regex
    masking is an embedding model.

.PARAMETER InputPath
    Path to the collector's .ndjson output.

.PARAMETER BaselinePath
    Optional path to a baseline .ndjson (a collection from a known-good machine).
    Without it, every event is treated as novel (no baseline subtraction).

.PARAMETER OutputPath
    Path for the LLM-ready bundle JSON. Defaults to <input>.bundle.json.

.PARAMETER TokenBudget
    Approximate token ceiling for the findings section (default 8000).
    Token estimate is chars/4 - good enough for budgeting, not exact.

.PARAMETER MaxFindings
    Hard cap on number of findings regardless of budget (default 60).

.PARAMETER ScoreThreshold
    Findings scoring below this are dropped unless alwaysKeep (default 0.30).

.EXAMPLE
    pwsh ./Optimize-SSDiagnosticBundle.ps1 -InputPath ./out/host42.ndjson `
        -BaselinePath ./baselines/win11-23h2-dell7440.ndjson
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string] $InputPath,
    [string] $BaselinePath,
    [string] $OutputPath,
    [int]    $TokenBudget = 8000,
    [int]    $MaxFindings = 60,
    [double] $ScoreThreshold = 0.30
)

$ErrorActionPreference = 'Stop'

if (-not $OutputPath) {
    $OutputPath = [System.IO.Path]::ChangeExtension($InputPath, $null).TrimEnd('.') + '.bundle.json'
}

# ---------------------------------------------------------------------------
# Tunable weight tables. These are sane defaults, not universal truth - tune
# them to your environment (see README "Tuning knobs").
# ---------------------------------------------------------------------------
$SeverityWeight = @{
    'Critical' = 1.00; 'Error' = 0.80; 'Warning' = 0.50
    'Information' = 0.20; 'Verbose' = 0.05; 'Unknown' = 0.30
}
$CategoryWeight = @{
    'bugcheck' = 1.00; 'hardware' = 1.00; 'disk' = 0.95
    'power'    = 0.85; 'driver'   = 0.85; 'service' = 0.80
    'memory'   = 0.75; 'profile'  = 0.70; 'application' = 0.70
    'performance' = 0.60; 'update' = 0.60; 'network' = 0.60
    'policy'   = 0.55; 'context'  = 0.10
}
# Component weights (must sum to 1.0)
$W = @{ severity = 0.35; category = 0.30; novelty = 0.15; recency = 0.10; focus = 0.10 }

# ---------------------------------------------------------------------------
# Normalization: mask volatile tokens. ORDER MATTERS - GUID before HEX before
# NUM, paths before the generic number pass.
# ---------------------------------------------------------------------------
$reGuid = [regex]'[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}'
$reWinPath = [regex]'[A-Za-z]:\\[^\s,;""'')(]+'
$reUnc = [regex]'\\\\[^\s,;""'')(]+'
$reHex = [regex]'0x[0-9a-fA-F]+'
$reLongHex = [regex]'\b[0-9a-fA-F]{12,}\b'   # bare long hex blobs
$reNum = [regex]'\b\d+\b'
$reWs  = [regex]'\s+'

function Get-SSTemplate {
    param([string]$Message)
    if ([string]::IsNullOrEmpty($Message)) { return '' }
    $t = $Message
    $t = $reGuid.Replace($t, '<GUID>')
    $t = $reWinPath.Replace($t, '<PATH>')
    $t = $reUnc.Replace($t, '<PATH>')
    $t = $reHex.Replace($t, '<HEX>')
    $t = $reLongHex.Replace($t, '<HEX>')
    $t = $reNum.Replace($t, '<NUM>')
    $t = $reWs.Replace($t, ' ').Trim()
    return $t
}

$sha1 = [System.Security.Cryptography.SHA1]::Create()
function Get-SSSignature {
    param([string]$Provider, [int]$Id, [string]$Template)
    $raw = "$Provider|$Id|$Template"
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($raw)
    $hash = $sha1.ComputeHash($bytes)
    return ([System.BitConverter]::ToString($hash) -replace '-', '').Substring(0, 16).ToLower()
}

function Read-NdjsonRecords {
    param([string]$Path)
    $list = [System.Collections.Generic.List[object]]::new()
    foreach ($line in [System.IO.File]::ReadLines($Path)) {
        if ([string]::IsNullOrWhiteSpace($line)) { continue }
        try { $list.Add(($line | ConvertFrom-Json)) } catch { }
    }
    return $list
}

function Estimate-Tokens {
    param([string]$Text)
    if (-not $Text) { return 0 }
    return [int][Math]::Ceiling($Text.Length / 4.0)
}

# ---------------------------------------------------------------------------
# Load current events + baseline signatures
# ---------------------------------------------------------------------------
if (-not (Test-Path -LiteralPath $InputPath)) { throw "Input not found: $InputPath" }
$events = Read-NdjsonRecords -Path $InputPath
Write-Host "Loaded $($events.Count) events from $InputPath" -ForegroundColor Cyan

$baselineSet = [System.Collections.Generic.HashSet[string]]::new()
if ($BaselinePath) {
    if (-not (Test-Path -LiteralPath $BaselinePath)) { throw "Baseline not found: $BaselinePath" }
    $baseEvents = Read-NdjsonRecords -Path $BaselinePath
    foreach ($b in $baseEvents) {
        $sig = Get-SSSignature -Provider $b.provider -Id ([int]$b.id) -Template (Get-SSTemplate $b.message)
        [void]$baselineSet.Add($sig)
    }
    Write-Host "Baseline: $($baseEvents.Count) events -> $($baselineSet.Count) signatures" -ForegroundColor Cyan
} else {
    Write-Host "No baseline supplied - all events treated as novel." -ForegroundColor Yellow
}

# Time window + focus time from metadata if present
$nowUtc = (Get-Date).ToUniversalTime()
$windowFromUtc = $null; $windowToUtc = $null; $focusUtc = $null; $host = $null
$metaPath = [System.IO.Path]::ChangeExtension($InputPath, $null).TrimEnd('.') + '.meta.json'
if (Test-Path -LiteralPath $metaPath) {
    try {
        $meta = Get-Content -LiteralPath $metaPath -Raw | ConvertFrom-Json
        $windowFromUtc = $meta.windowFromUtc
        $windowToUtc   = $meta.windowToUtc
        if ($meta.focusTimeUtc) { $focusUtc = [datetime]::Parse($meta.focusTimeUtc).ToUniversalTime() }
        $host = [ordered]@{
            machine = $meta.machine
            os      = if ($meta.os) { $meta.os.caption } else { $null }
            build   = if ($meta.os) { $meta.os.buildNumber } else { $null }
        }
    } catch { }
}
$lookbackHours = if ($windowFromUtc) {
    [Math]::Max(1, ($nowUtc - [datetime]::Parse($windowFromUtc).ToUniversalTime()).TotalHours)
} else { 168 }

# ---------------------------------------------------------------------------
# FOLD: collapse identical signatures
# ---------------------------------------------------------------------------
$folded = @{}   # signature -> accumulator
foreach ($e in $events) {
    $template = Get-SSTemplate $e.message
    $sig = Get-SSSignature -Provider $e.provider -Id ([int]$e.id) -Template $template
    $tsUtc = try { [datetime]::Parse($e.ts).ToUniversalTime() } catch { $nowUtc }

    if (-not $folded.ContainsKey($sig)) {
        $folded[$sig] = [ordered]@{
            signature  = $sig
            provider   = $e.provider
            channel    = $e.channel
            eventId    = [int]$e.id
            category   = $e.category
            severity   = $e.level
            sevValue   = [int]$e.levelValue
            alwaysKeep = [bool]$e.alwaysKeep
            count      = 0
            firstUtc   = $tsUtc
            lastUtc    = $tsUtc
            repMessage = $e.message
            keyFields  = $e.data
            template   = $template
        }
    }
    $acc = $folded[$sig]
    $acc.count++
    if ($tsUtc -lt $acc.firstUtc) { $acc.firstUtc = $tsUtc }
    if ($tsUtc -gt $acc.lastUtc)  { $acc.lastUtc = $tsUtc; $acc.repMessage = $e.message; $acc.keyFields = $e.data }
    # Keep the most severe representative if a worse one shows up
    if ([int]$e.levelValue -lt $acc.sevValue) {
        $acc.severity = $e.level; $acc.sevValue = [int]$e.levelValue
    }
}
Write-Host "Folded $($events.Count) events -> $($folded.Count) distinct signatures" -ForegroundColor Cyan

# ---------------------------------------------------------------------------
# SCORE + BASELINE DIFF
# ---------------------------------------------------------------------------
function Get-RecencyScore {
    param([datetime]$LastUtc)
    $ageH = ($nowUtc - $LastUtc).TotalHours
    $r = 1.0 - ($ageH / $lookbackHours)
    return [Math]::Max(0.0, [Math]::Min(1.0, $r))
}
function Get-FocusScore {
    param([datetime]$LastUtc)
    if ($null -eq $focusUtc) { return 0.5 }   # neutral if no incident time
    $deltaMin = [Math]::Abs(($LastUtc - $focusUtc).TotalMinutes)
    $window = 30.0
    return [Math]::Exp(-1.0 * [Math]::Pow($deltaMin / $window, 2))
}

$kept       = [System.Collections.Generic.List[object]]::new()
$droppedByBaseline = 0
$droppedBaselineByCat = @{}

foreach ($acc in $folded.Values) {
    $novel = -not $baselineSet.Contains($acc.signature)

    # Baseline subtraction: a non-novel, non-critical signature that also
    # appears on a healthy machine is background noise -> drop (but count it).
    if (-not $novel -and -not $acc.alwaysKeep -and $acc.severity -in @('Information','Verbose','Warning')) {
        $droppedByBaseline++
        $c = $acc.category
        if (-not $droppedBaselineByCat.ContainsKey($c)) { $droppedBaselineByCat[$c] = 0 }
        $droppedBaselineByCat[$c]++
        continue
    }

    $sevW = if ($SeverityWeight.ContainsKey($acc.severity)) { $SeverityWeight[$acc.severity] } else { 0.30 }
    $catW = if ($CategoryWeight.ContainsKey($acc.category)) { $CategoryWeight[$acc.category] } else { 0.40 }
    $novW = if ($novel) { 1.0 } else { 0.3 }
    $recW = Get-RecencyScore -LastUtc $acc.lastUtc
    $focW = Get-FocusScore -LastUtc $acc.lastUtc

    $score = ($W.severity * $sevW) + ($W.category * $catW) + ($W.novelty * $novW) +
             ($W.recency * $recW) + ($W.focus * $focW)

    # alwaysKeep signals get floored high so the budget can never evict them.
    if ($acc.alwaysKeep) { $score = [Math]::Max($score, 0.90) }

    $acc['novelVsBaseline'] = $novel
    $acc['score'] = [Math]::Round($score, 4)
    $kept.Add($acc)
}

# Drop sub-threshold (unless alwaysKeep already floored them above threshold)
$aboveThreshold = $kept | Where-Object { $_.score -ge $ScoreThreshold -or $_.alwaysKeep }
$droppedByThreshold = $kept.Count - @($aboveThreshold).Count

# ---------------------------------------------------------------------------
# BUDGET: greedy include by score until token budget / MaxFindings
# ---------------------------------------------------------------------------
$ranked = @($aboveThreshold | Sort-Object -Property @{Expression='alwaysKeep';Descending=$true}, @{Expression='score';Descending=$true}, @{Expression='count';Descending=$true})

$findings = [System.Collections.Generic.List[object]]::new()
$tokensUsed = 0
$rank = 0
$droppedByBudget = 0
$droppedBudgetByCat = @{}
$notableTrimmed = [System.Collections.Generic.List[object]]::new()

foreach ($acc in $ranked) {
    # Trim representative message + key fields for the budget estimate
    $repMsg = if ($acc.repMessage.Length -gt 600) { $acc.repMessage.Substring(0,600) + ' ...' } else { $acc.repMessage }

    $finding = [ordered]@{
        rank                 = ($rank + 1)
        signature            = $acc.signature
        category             = $acc.category
        severity             = $acc.severity
        provider             = $acc.provider
        channel              = $acc.channel
        eventId              = $acc.eventId
        count                = $acc.count
        firstUtc             = $acc.firstUtc.ToString('o')
        lastUtc              = $acc.lastUtc.ToString('o')
        score                = $acc.score
        novelVsBaseline      = $acc.novelVsBaseline
        representativeMessage = $repMsg
        keyFields            = $acc.keyFields
    }

    $cost = Estimate-Tokens (($finding | ConvertTo-Json -Depth 6 -Compress))
    $overBudget = ($tokensUsed + $cost) -gt $TokenBudget -and -not $acc.alwaysKeep
    $overCount  = $findings.Count -ge $MaxFindings -and -not $acc.alwaysKeep

    if ($overBudget -or $overCount) {
        $droppedByBudget++
        $c = $acc.category
        if (-not $droppedBudgetByCat.ContainsKey($c)) { $droppedBudgetByCat[$c] = 0 }
        $droppedBudgetByCat[$c]++
        # Keep the next ~10 as one-line breadcrumbs so the LLM knows what's lurking
        if ($notableTrimmed.Count -lt 10) {
            $notableTrimmed.Add([ordered]@{
                category = $acc.category; severity = $acc.severity
                provider = $acc.provider; eventId = $acc.eventId
                count = $acc.count; score = $acc.score
            })
        }
        continue
    }

    $tokensUsed += $cost
    $rank++
    $findings.Add($finding)
}

# ---------------------------------------------------------------------------
# Emit bundle
# ---------------------------------------------------------------------------
$bundle = [ordered]@{
    schemaVersion = '1.0'
    generatedUtc  = $nowUtc.ToString('o')
    host          = $host
    collectionWindow = [ordered]@{ fromUtc = $windowFromUtc; toUtc = $windowToUtc }
    focusTimeUtc  = if ($focusUtc) { $focusUtc.ToString('o') } else { $null }
    summary = [ordered]@{
        eventsConsidered        = $events.Count
        distinctSignatures      = $folded.Count
        findingsReturned        = $findings.Count
        droppedByBaseline       = $droppedByBaseline
        droppedByThreshold      = $droppedByThreshold
        droppedByBudget         = $droppedByBudget
        tokenBudget             = $TokenBudget
        estTokensUsed           = $tokensUsed
        baselineUsed            = [bool]$BaselinePath
    }
    findings        = $findings
    notableTrimmed  = $notableTrimmed
    droppedSummary  = [ordered]@{
        byBaselineCategory = $droppedBaselineByCat
        byBudgetCategory   = $droppedBudgetByCat
        note = 'Counts are preserved here so nothing is silently lost. Re-run with a higher -TokenBudget or -MaxFindings to surface trimmed findings.'
    }
}

$bundle | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $OutputPath -Encoding utf8

Write-Host ""
Write-Host "Findings: $($findings.Count)  |  baseline-dropped: $droppedByBaseline  |  budget-dropped: $droppedByBudget  |  ~$tokensUsed tokens" -ForegroundColor Green
Write-Host "LLM-ready bundle -> $OutputPath" -ForegroundColor Cyan
