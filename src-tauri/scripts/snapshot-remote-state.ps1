#Requires -RunAsAdministrator
<#
.SYNOPSIS
    Captures the pre-session security state of this machine before ShiroScout
    opens a PSRemoting connection.

.DESCRIPTION
    Must be called before any remote target is connected. The resulting JSON
    snapshot is passed to teardown-remote-session.ps1 so it can restore
    exactly the state that existed before ShiroScout touched anything.

.PARAMETER SnapshotPath
    Where to write the JSON snapshot file. Defaults to a temp path under
    the app's data directory.

.OUTPUTS
    Writes JSON to SnapshotPath. Returns the snapshot object.
#>
param(
    [string]$SnapshotPath = "$env:TEMP\shiroscout-session-snapshot.json"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$winrmSvc    = Get-Service -Name WinRM -ErrorAction SilentlyContinue
$winrmOn     = $winrmSvc -and $winrmSvc.Status -eq 'Running'

# WinRM must be running to query its config — start it temporarily if needed
$startedForQuery = $false
if (-not $winrmOn) {
    try {
        Start-Service WinRM -ErrorAction SilentlyContinue
        $startedForQuery = $true
        Start-Sleep -Milliseconds 500
    } catch {}
}

$trustedHosts  = ""
$psRemotingOn  = $false
$fwRulesOn     = $false

try {
    $trustedHosts = (Get-Item WSMan:\localhost\Client\TrustedHosts -ErrorAction SilentlyContinue).Value ?? ""
    $listeners    = Get-WSManInstance winrm/config/listener -Enumerate -ErrorAction SilentlyContinue
    $psRemotingOn = $listeners -and $listeners.Count -gt 0
} catch {}

try {
    $fwRules  = Get-NetFirewallRule -DisplayGroup "Windows Remote Management" -ErrorAction SilentlyContinue
    $fwRulesOn = ($fwRules | Where-Object { $_.Enabled -eq 'True' }).Count -gt 0
} catch {}

$execPolicy = (Get-ExecutionPolicy -Scope LocalMachine).ToString()

# Restore WinRM to stopped if we only started it for the query
if ($startedForQuery -and -not $winrmOn) {
    try { Stop-Service WinRM -Force -ErrorAction SilentlyContinue } catch {}
}

$snapshot = [PSCustomObject]@{
    Timestamp           = (Get-Date -Format 'o')
    ExecutionPolicy     = $execPolicy
    WinRMWasRunning     = $winrmOn
    PSRemotingWasOn     = $psRemotingOn
    TrustedHostsBefore  = $trustedHosts
    FirewallRulesWereOn = $fwRulesOn
}

$snapshot | ConvertTo-Json -Depth 3 | Set-Content -Path $SnapshotPath -Encoding UTF8 -Force
Write-Host "[ShiroScout Snapshot] Saved to $SnapshotPath"
Write-Host "  ExecutionPolicy:    $execPolicy"
Write-Host "  WinRM running:      $winrmOn"
Write-Host "  PSRemoting enabled: $psRemotingOn"
Write-Host "  TrustedHosts:       '$trustedHosts'"
Write-Host "  Firewall rules on:  $fwRulesOn"

return $snapshot
