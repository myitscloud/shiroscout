<#
.SYNOPSIS
    ShiroScout Pre-Flight / Post-Flight Health Check
.DESCRIPTION
    Standalone verification script that checks the environment is in a
    known-good state for ShiroScout operation. Can be run manually in a
    PowerShell console or invoked by the app via run_ps.
    
    Outputs a single JSON object with all results — designed for the
    frontend to render as a color-coded report.
    
    Non-blocking: the app works even if this script fails. It's a
    diagnostic aid, not a gate.
.NOTES
    File:    src-tauri/scripts/health-check.ps1
    Version: 1.0.0
    Author:  ShiroScout Team
    Audit:   2026-05-29 — Created per roundtable Q10
#>

[CmdletBinding()]
param()

$ErrorActionPreference = "SilentlyContinue"

# ─── Result accumulator ─────────────────────────────────────────
$results = @()

function Add-Check {
    param(
        [string]$Category,
        [string]$Label,
        [bool]$Pass,
        [string]$Value,
        [string]$Detail
    )
    $results += [PSCustomObject]@{
        Category = $Category
        Label    = $Label
        Pass     = $Pass
        Value    = $Value
        Detail   = $Detail
    }
}

# ═══════════════════════════════════════════════════════════════
# 1. EXECUTION PREREQUISITES
# ═══════════════════════════════════════════════════════════════

# PS Version
$psVer = $PSVersionTable.PSVersion
Add-Check -Category "Prerequisites" -Label "PowerShell Version" `
    -Pass ($psVer.Major -ge 5) -Value "$($psVer.Major).$($psVer.Minor)" `
    -Detail "ShiroScout requires PowerShell 5.1 or higher."

# .NET Framework
try {
    $netVer = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" -Name Release -ErrorAction Stop).Release
    $netOK = $netVer -ge 378389   # .NET 4.5 minimum; 528040 = 4.8
    Add-Check -Category "Prerequisites" -Label ".NET Framework 4.x" `
        -Pass $netOK -Value "Release $netVer" `
        -Detail "Minimum .NET 4.5 required for Tauri runtime."
} catch {
    Add-Check -Category "Prerequisites" -Label ".NET Framework 4.x" `
        -Pass $false -Value "Not detected" -Detail "Could not read registry."
}

# Execution Policy (warn only — app overrides with Bypass)
$policy = Get-ExecutionPolicy -Scope LocalMachine 2>$null
if (-not $policy) { $policy = Get-ExecutionPolicy -Scope CurrentUser }
$policyWarn = $policy -in @("Restricted", "AllSigned", $null)
Add-Check -Category "Prerequisites" -Label "Execution Policy" `
    -Pass (-not $policyWarn) -Value "$policy" `
    -Detail "ShiroScout uses -ExecutionPolicy Bypass internally, but restricted policy may affect manual scripts."

# ═══════════════════════════════════════════════════════════════
# 2. NETWORK HEALTH
# ═══════════════════════════════════════════════════════════════

# DNS resolution
try {
    $dnsResult = Resolve-DnsName "google.com" -Type A -ErrorAction Stop | Select-Object -First 1
    Add-Check -Category "Network" -Label "DNS Resolution" `
        -Pass $true -Value ($dnsResult.IPAddress) `
        -Detail "Successfully resolved google.com."
} catch {
    Add-Check -Category "Network" -Label "DNS Resolution" `
        -Pass $false -Value "Failed" -Detail $_.Exception.Message
}

# Gateway reachability
$gw = (Get-NetRoute -DestinationPrefix "0.0.0.0/0" | Sort-Object RouteMetric | Select-Object -First 1).NextHop
if ($gw) {
    $pingResult = Test-Connection -ComputerName $gw -Count 1 -Quiet
    Add-Check -Category "Network" -Label "Gateway Reachable ($gw)" `
        -Pass $pingResult -Value $(if ($pingResult) { "Yes" } else { "No" }) `
        -Detail "Default gateway at $gw."
} else {
    Add-Check -Category "Network" -Label "Gateway Reachable" `
        -Pass $false -Value "No gateway" -Detail "No default route found."
}

# WinRM service
$winrm = Get-Service -Name WinRM -ErrorAction SilentlyContinue
if ($winrm) {
    Add-Check -Category "Network" -Label "WinRM Service" `
        -Pass ($winrm.Status -eq "Running") -Value $winrm.Status `
        -Detail "PSRemoting requires WinRM service on remote targets."
} else {
    Add-Check -Category "Network" -Label "WinRM Service" `
        -Pass $false -Value "Not installed" -Detail "WinRM not found."
}

# ═══════════════════════════════════════════════════════════════
# 3. PERMISSION GATES
# ═══════════════════════════════════════════════════════════════

$currentPrincipal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
$isAdmin = $currentPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Add-Check -Category "Permissions" -Label "Administrator Privileges" `
    -Pass $isAdmin -Value $(if ($isAdmin) { "Yes" } else { "No" }) `
    -Detail "Admin-required features (user management, service control) will fail without elevation."

$currentUser = [Environment]::UserName
Add-Check -Category "Permissions" -Label "Current User" `
    -Pass $true -Value $currentUser -Detail "Running as: $currentUser"

# Domain membership
try {
    $domain = (Get-CimInstance Win32_ComputerSystem).Domain
    $isDomainJoined = (Get-CimInstance Win32_ComputerSystem).PartOfDomain
    Add-Check -Category "Permissions" -Label "Domain Joined" `
        -Pass $isDomainJoined -Value $(if ($isDomainJoined) { $domain } else { "Workgroup" }) `
        -Detail $(if ($isDomainJoined) { "Domain tools available." } else { "Domain tools locked." })
} catch {
    Add-Check -Category "Permissions" -Label "Domain Joined" `
        -Pass $false -Value "Error" -Detail "Could not query domain status."
}

# ═══════════════════════════════════════════════════════════════
# 4. SECURITY POSTURE
# ═══════════════════════════════════════════════════════════════

# Script Block Logging (Event ID 4104)
try {
    $sbl = Get-ItemProperty "HKLM:\Software\Policies\Microsoft\Windows\PowerShell\ScriptBlockLogging" -Name EnableScriptBlockLogging -ErrorAction Stop
    Add-Check -Category "Security" -Label "Script Block Logging" `
        -Pass ($sbl.EnableScriptBlockLogging -eq 1) -Value $(if ($sbl.EnableScriptBlockLogging -eq 1) { "Enabled" } else { "Disabled" }) `
        -Detail "Event ID 4104 records every PS command. Recommended for compliance."
} catch {
    Add-Check -Category "Security" -Label "Script Block Logging" `
        -Pass $false -Value "Not configured" -Detail "GPO policy not set. Event ID 4104 logging unavailable."
}

# Windows Defender status
try {
    $defenderStatus = Get-MpComputerStatus -ErrorAction Stop
    Add-Check -Category "Security" -Label "Windows Defender" `
        -Pass ($defenderStatus.AntivirusEnabled -and $defenderStatus.RealTimeProtectionEnabled) `
        -Value $(if ($defenderStatus.RealTimeProtectionEnabled) { "Active" } else { "Inactive" }) `
        -Detail "Real-time: $($defenderStatus.RealTimeProtectionEnabled). AV: $($defenderStatus.AntivirusEnabled)."
} catch {
    Add-Check -Category "Security" -Label "Windows Defender" `
        -Pass $false -Value "Not available" -Detail "Could not query Defender status."
}

# Firewall profile
try {
    $fwProfiles = Get-NetFirewallProfile | Where-Object { $_.Enabled -eq "True" }
    $fwNames = ($fwProfiles | ForEach-Object { $_.Name }) -join ", "
    Add-Check -Category "Security" -Label "Firewall" `
        -Pass ($fwProfiles.Count -gt 0) -Value $(if ($fwNames) { $fwNames } else { "All disabled" }) `
        -Detail "Active firewall profiles."
} catch {
    Add-Check -Category "Security" -Label "Firewall" `
        -Pass $false -Value "Error" -Detail "Could not query firewall status."
}

# ═══════════════════════════════════════════════════════════════
# 5. SESSION ARTIFACTS
# ═══════════════════════════════════════════════════════════════

# Pending reboot
$pendingReboot = $false
$rebootSources = @()
$rb1 = Get-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager" -Name PendingFileRenameOperations -ErrorAction SilentlyContinue
$rb2 = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update" -Name RebootRequired -ErrorAction SilentlyContinue
$rb3 = Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\ServerManager" -Name CurrentRebootAttempts -ErrorAction SilentlyContinue
if ($rb1 -and $rb1.PendingFileRenameOperations) { $pendingReboot = $true; $rebootSources += "FileRename" }
if ($rb2 -and $rb2.RebootRequired -eq 1) { $pendingReboot = $true; $rebootSources += "WindowsUpdate" }
if ($rb3) { $pendingReboot = $true; $rebootSources += "ServerManager" }
Add-Check -Category "Session" -Label "Pending Reboot" `
    -Pass (-not $pendingReboot) -Value $(if ($pendingReboot) { "Yes" } else { "No" }) `
    -Detail $(if ($pendingReboot) { "Sources: $($rebootSources -join ', ')" } else { "No pending reboots detected." })

# ═══════════════════════════════════════════════════════════════
# OUTPUT
# ═══════════════════════════════════════════════════════════════

# Emit as compact JSON for machine consumption
$results | ConvertTo-Json -Compress