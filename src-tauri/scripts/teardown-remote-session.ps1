#Requires -RunAsAdministrator
<#
.SYNOPSIS
    ShiroScout Remote Session Teardown & Resecure Script

.DESCRIPTION
    Closes all active PSRemoting sessions, kills lingering host processes,
    and restores the system to its pre-session security configuration.
    Must be called whenever ShiroScout disconnects from a remote target.

    Execution order:
      1. Graceful teardown (close sessions, restore snapshot config)
      2. Verification (confirm clean state)
      3. Force teardown (if verification fails and -Force is passed)
      4. Re-verification (confirm clean state after force)

.PARAMETER SnapshotPath
    Path to the JSON snapshot file written by Save-RemoteSessionSnapshot.
    If not provided, falls back to secure defaults (Restricted / empty TrustedHosts).

.PARAMETER Force
    If set, kills remaining processes and disables WinRM via sc.exe after
    graceful teardown fails verification. Use as last resort only.

.PARAMETER TargetHost
    The specific remote hostname to remove from TrustedHosts (if present).
    If not provided, all TrustedHosts modifications are reverted via snapshot.

.OUTPUTS
    PSCustomObject with fields: Success, Phase, Issues[], WinRMStopped,
    SessionsCleared, ExecutionPolicyRestored, TrustedHostsRestored
#>
param(
    [string]$SnapshotPath,
    [switch]$Force,
    [string]$TargetHost
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Continue"

# ─── Result accumulator ───────────────────────────────────────────────────────
$result = [PSCustomObject]@{
    Success                  = $false
    Phase                    = "not_started"
    Issues                   = [System.Collections.Generic.List[string]]::new()
    WinRMStopped             = $false
    SessionsCleared          = $false
    ExecutionPolicyRestored  = $false
    TrustedHostsRestored     = $false
    ProcessesCleared         = $false
    FirewallReverted         = $false
}

function Add-Issue([string]$msg) {
    $result.Issues.Add($msg)
    Write-Warning "[ShiroScout TearDown] $msg"
}

# ─── Load snapshot ────────────────────────────────────────────────────────────
$snapshot = $null
if ($SnapshotPath -and (Test-Path $SnapshotPath)) {
    try {
        $snapshot = Get-Content $SnapshotPath -Raw | ConvertFrom-Json
        Write-Host "[TearDown] Loaded snapshot from $SnapshotPath"
    } catch {
        Add-Issue "Failed to parse snapshot: $_. Using secure defaults."
    }
}

# Secure defaults if no snapshot
if (-not $snapshot) {
    $snapshot = [PSCustomObject]@{
        ExecutionPolicy     = "Restricted"
        WinRMWasRunning     = $false
        PSRemotingWasOn     = $false
        TrustedHostsBefore  = ""
        FirewallRulesWereOn = $false
    }
    Write-Host "[TearDown] No snapshot — using secure defaults (Restricted policy, WinRM disabled)"
}

# ─── PHASE 1: Graceful teardown ───────────────────────────────────────────────
$result.Phase = "graceful"
Write-Host "`n[TearDown] Phase 1: Graceful teardown"

# 1a. Close all active PSSessions
try {
    $sessions = Get-PSSession -ErrorAction SilentlyContinue
    if ($sessions) {
        Write-Host "  Closing $($sessions.Count) active PS session(s)..."
        $sessions | Remove-PSSession -ErrorAction SilentlyContinue
    }
    $remaining = Get-PSSession -ErrorAction SilentlyContinue
    if (-not $remaining) {
        $result.SessionsCleared = $true
        Write-Host "  Sessions cleared."
    } else {
        Add-Issue "$($remaining.Count) session(s) still active after Remove-PSSession"
    }
} catch {
    Add-Issue "Error closing PSSessions: $_"
}

# 1b. Stop lingering remote PS host processes (wsmprovhost = server-side, winrshost = WinRS)
$remoteProcs = @("wsmprovhost", "winrshost")
foreach ($procName in $remoteProcs) {
    $procs = Get-Process -Name $procName -ErrorAction SilentlyContinue
    if ($procs) {
        Write-Host "  Stopping $($procs.Count) $procName process(es) gracefully..."
        $procs | Stop-Process -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 500
        $stillRunning = Get-Process -Name $procName -ErrorAction SilentlyContinue
        if ($stillRunning) {
            Add-Issue "$procName still running after graceful stop ($($stillRunning.Count) process(es))"
        }
    }
}
$result.ProcessesCleared = -not (Get-Process -Name wsmprovhost, winrshost -ErrorAction SilentlyContinue)

# 1c. Revert TrustedHosts
try {
    $currentHosts = (Get-Item WSMan:\localhost\Client\TrustedHosts -ErrorAction SilentlyContinue).Value

    if ($TargetHost -and $currentHosts -match [regex]::Escape($TargetHost)) {
        # Remove only our specific target, preserve others
        $newHosts = ($currentHosts -split ',' | Where-Object { $_.Trim() -ne $TargetHost }) -join ','
        Set-Item WSMan:\localhost\Client\TrustedHosts -Value $newHosts.TrimStart(',').TrimEnd(',') -Force
        Write-Host "  Removed '$TargetHost' from TrustedHosts."
    } else {
        # Full revert to snapshot value
        Set-Item WSMan:\localhost\Client\TrustedHosts -Value $snapshot.TrustedHostsBefore -Force
        Write-Host "  TrustedHosts reverted to: '$($snapshot.TrustedHostsBefore)'"
    }
    $result.TrustedHostsRestored = $true
} catch {
    Add-Issue "Failed to revert TrustedHosts: $_"
}

# 1d. Revert execution policy (LocalMachine scope — requires admin)
try {
    $targetPolicy = $snapshot.ExecutionPolicy
    if ($targetPolicy -notin @("Restricted","AllSigned","RemoteSigned","Unrestricted","Bypass","Undefined")) {
        $targetPolicy = "Restricted"
        Add-Issue "Snapshot execution policy was invalid — defaulting to Restricted"
    }
    Set-ExecutionPolicy -ExecutionPolicy $targetPolicy -Scope LocalMachine -Force -ErrorAction Stop
    Write-Host "  Execution policy set to: $targetPolicy (LocalMachine)"
    $result.ExecutionPolicyRestored = $true
} catch {
    Add-Issue "Failed to restore execution policy: $_"
}

# 1e. Disable PSRemoting if it wasn't enabled before the session
if (-not $snapshot.PSRemotingWasOn) {
    try {
        Disable-PSRemoting -Force -ErrorAction SilentlyContinue
        Write-Host "  PSRemoting disabled."
    } catch {
        Add-Issue "Failed to disable PSRemoting: $_"
    }
}

# 1f. Stop WinRM service if it wasn't running before the session
if (-not $snapshot.WinRMWasRunning) {
    try {
        Stop-Service -Name WinRM -Force -ErrorAction Stop
        Write-Host "  WinRM service stopped."
    } catch {
        Add-Issue "Failed to stop WinRM service: $_"
    }
}

# 1g. Revert WinRM firewall rules if they weren't active before
if (-not $snapshot.FirewallRulesWereOn) {
    try {
        Disable-NetFirewallRule -DisplayGroup "Windows Remote Management" -ErrorAction SilentlyContinue
        Write-Host "  WinRM firewall rules disabled."
        $result.FirewallReverted = $true
    } catch {
        Add-Issue "Failed to disable WinRM firewall rules: $_"
    }
}

# ─── PHASE 2: Verification ────────────────────────────────────────────────────
$result.Phase = "verification"
Write-Host "`n[TearDown] Phase 2: Verification"

$verifyIssues = @()

$winrmSvc = Get-Service -Name WinRM -ErrorAction SilentlyContinue
if ($snapshot.WinRMWasRunning) {
    # WinRM was running before — it should still be running
    if ($winrmSvc.Status -eq 'Running') {
        Write-Host "  [OK] WinRM service still running (was running before session)"
        $result.WinRMStopped = $false   # not stopped — intentionally left running
    }
} else {
    if ($winrmSvc.Status -ne 'Running') {
        Write-Host "  [OK] WinRM service stopped"
        $result.WinRMStopped = $true
    } else {
        $verifyIssues += "WinRM service still running after teardown"
    }
}

$remainingSessions = Get-PSSession -ErrorAction SilentlyContinue | Measure-Object
if ($remainingSessions.Count -eq 0) {
    Write-Host "  [OK] No active PSSessions"
} else {
    $verifyIssues += "$($remainingSessions.Count) PSSession(s) still active"
}

$lingering = Get-Process -Name wsmprovhost, winrshost -ErrorAction SilentlyContinue
if (-not $lingering) {
    Write-Host "  [OK] No lingering remote host processes"
} else {
    $verifyIssues += "$($lingering.Count) remote host process(es) still running: $($lingering.Name -join ', ')"
}

$currentPolicy = (Get-ExecutionPolicy -Scope LocalMachine).ToString()
if ($currentPolicy -eq $snapshot.ExecutionPolicy) {
    Write-Host "  [OK] Execution policy restored to '$currentPolicy'"
} else {
    $verifyIssues += "Execution policy is '$currentPolicy', expected '$($snapshot.ExecutionPolicy)'"
}

$currentHosts = (Get-Item WSMan:\localhost\Client\TrustedHosts -ErrorAction SilentlyContinue).Value
if ($TargetHost -and $currentHosts -match [regex]::Escape($TargetHost)) {
    $verifyIssues += "Target '$TargetHost' still present in TrustedHosts: '$currentHosts'"
} else {
    Write-Host "  [OK] TrustedHosts clean"
}

# If verification passed — done
if ($verifyIssues.Count -eq 0) {
    $result.Phase = "complete"
    $result.Success = $true
    Write-Host "`n[TearDown] CLEAN — system resecured successfully."
    return $result
}

foreach ($vi in $verifyIssues) { Add-Issue "VERIFY FAILED: $vi" }

# ─── PHASE 3: Force teardown (only if -Force passed) ─────────────────────────
if (-not $Force) {
    $result.Phase = "failed_no_force"
    Write-Error "[TearDown] Verification failed. Re-run with -Force to attempt hard teardown."
    return $result
}

$result.Phase = "force"
Write-Warning "`n[TearDown] Phase 3: FORCE teardown — graceful cleanup incomplete"

# Force-kill remote host processes
foreach ($procName in @("wsmprovhost", "winrshost")) {
    $procs = Get-Process -Name $procName -ErrorAction SilentlyContinue
    if ($procs) {
        Write-Warning "  Force-killing $($procs.Count) $procName process(es)..."
        $procs | Stop-Process -Force -ErrorAction SilentlyContinue
    }
}

# Force-stop WinRM via sc.exe (works even when PowerShell service cmdlets fail)
if (-not $snapshot.WinRMWasRunning) {
    Write-Warning "  Force-stopping WinRM via sc.exe..."
    & sc.exe stop WinRM | Out-Null
    Start-Sleep -Seconds 2

    # Disable WinRM firewall rules via netsh (fallback if Disable-NetFirewallRule failed)
    Write-Warning "  Disabling WinRM firewall rules via netsh..."
    & netsh advfirewall firewall set rule name="Windows Remote Management (HTTP-In)"  new enable=no 2>$null | Out-Null
    & netsh advfirewall firewall set rule name="Windows Remote Management (HTTP-In)"  profile=domain  new enable=no 2>$null | Out-Null
    & netsh advfirewall firewall set rule name="Windows Remote Management (HTTP-In)"  profile=private new enable=no 2>$null | Out-Null
    & netsh advfirewall firewall set rule name="Windows Remote Management (HTTPS-In)" new enable=no 2>$null | Out-Null
}

# Force clear TrustedHosts if target still present
$currentHosts = (Get-Item WSMan:\localhost\Client\TrustedHosts -ErrorAction SilentlyContinue).Value
if ($TargetHost -and $currentHosts -match [regex]::Escape($TargetHost)) {
    Write-Warning "  Force-clearing TrustedHosts..."
    Set-Item WSMan:\localhost\Client\TrustedHosts -Value "" -Force -ErrorAction SilentlyContinue
}

# Force set execution policy
if ((Get-ExecutionPolicy -Scope LocalMachine).ToString() -ne $snapshot.ExecutionPolicy) {
    Write-Warning "  Force-setting execution policy to '$($snapshot.ExecutionPolicy)'..."
    & powershell.exe -Command "Set-ExecutionPolicy $($snapshot.ExecutionPolicy) -Scope LocalMachine -Force" 2>$null
}

# ─── PHASE 4: Re-verification after force ─────────────────────────────────────
$result.Phase = "re-verification"
Write-Host "`n[TearDown] Phase 4: Re-verification after force teardown"

$finalIssues = @()

$winrmSvc = Get-Service -Name WinRM -ErrorAction SilentlyContinue
if (-not $snapshot.WinRMWasRunning -and $winrmSvc.Status -eq 'Running') {
    $finalIssues += "WinRM still running after force stop — manual intervention required"
} else {
    Write-Host "  [OK] WinRM service state confirmed"
}

$lingering = Get-Process -Name wsmprovhost, winrshost -ErrorAction SilentlyContinue
if ($lingering) {
    $finalIssues += "Lingering processes remain after force kill: $($lingering.Name -join ', ')"
} else {
    Write-Host "  [OK] Remote host processes cleared"
}

if ($finalIssues.Count -eq 0) {
    $result.Phase    = "complete_force"
    $result.Success  = $true
    $result.WinRMStopped = (-not $snapshot.WinRMWasRunning)
    Write-Host "`n[TearDown] CLEAN (via force) — system resecured."
} else {
    $result.Phase = "failed_after_force"
    foreach ($fi in $finalIssues) { Add-Issue "CRITICAL: $fi" }
    Write-Error "[TearDown] SYSTEM NOT FULLY RESECURED — manual intervention required. Issues: $($result.Issues -join ' | ')"
}

return $result
