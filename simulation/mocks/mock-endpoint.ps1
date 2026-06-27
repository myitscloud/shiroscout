<#
.SYNOPSIS
    Mock Endpoint Simulation Script
    Returns canned diagnostic data for simulation/testing purposes.
    No real Windows APIs are called — all data is synthetic.
.DESCRIPTION
    This script is called by the Agent Orchestrator when simulation mode is active.
    It responds to diagnostic commands with realistic fake data.
    Each command returns a JSON object that mimics a real endpoint response.
.PARAMETER Command
    The diagnostic command to simulate (e.g., "Get-Service", "Get-Process")
.PARAMETER TargetHost
    Optional hostname to simulate (default: "SHIRO-LAB-WK01")
#>

param(
    [Parameter(Mandatory = $true)]
    [string]$Command,
    [Parameter(Mandatory = $false)]
    [string]$TargetHost = "SHIRO-LAB-WK01"
)

# Simulated response database
$responses = @{
    "Get-SystemInfo" = @{
        osName = "Windows 11 Pro"
        osVersion = "10.0.22631"
        manufacturer = "Dell Inc."
        model = "Latitude 5540"
        totalRamGB = 32
        cpuName = "Intel Core i7-1365U"
        cpuCores = 10
        biosVersion = "1.14.0"
        serialNumber = "ABC123XYZ"
    }
    "Get-Service" = @(
        @{ name = "Spooler"; displayName = "Print Spooler"; status = "Running"; startType = "Automatic" }
        @{ name = "WlanSvc"; displayName = "WLAN AutoConfig"; status = "Running"; startType = "Automatic" }
        @{ name = "Dnscache"; displayName = "DNS Client"; status = "Running"; startType = "Automatic" }
        @{ name = "DHCP"; displayName = "DHCP Client"; status = "Running"; startType = "Automatic" }
        @{ name = "EventLog"; displayName = "Windows Event Log"; status = "Running"; startType = "Automatic" }
        @{ name = "PlugPlay"; displayName = "Plug and Play"; status = "Running"; startType = "Automatic" }
        @{ name = "RpcSs"; displayName = "Remote Procedure Call (RPC)"; status = "Running"; startType = "Automatic" }
        @{ name = "AudioSrv"; displayName = "Windows Audio"; status = "Running"; startType = "Automatic" }
        @{ name = "wuauserv"; displayName = "Windows Update"; status = "Stopped"; startType = "Manual" }
        @{ name = "BITS"; displayName = "Background Intelligent Transfer"; status = "Running"; startType = "Automatic" }
    )
    "Get-Process" = @(
        @{ name = "explorer"; pid = 4520; cpuPct = 2.1; memMB = 180 }
        @{ name = "chrome"; pid = 6724; cpuPct = 8.5; memMB = 420 }
        @{ name = "Teams"; pid = 8942; cpuPct = 3.2; memMB = 310 }
        @{ name = "Outlook"; pid = 3210; cpuPct = 1.8; memMB = 250 }
        @{ name = "Code"; pid = 11560; cpuPct = 4.5; memMB = 520 }
        @{ name = "shiroscout"; pid = 2204; cpuPct = 1.2; memMB = 95 }
    )
    "Get-EventLog-System" = @(
      @{ timeCreated = "2026-06-27 10:30:00"; id = 41; level = "Information"; message = "The system has rebooted without cleanly shutting down first." }
        @{ timeCreated = "2026-06-27 10:29:00"; id = 1001; level = "Error"; message = "Name resolution for 'dc01.shiroscout.com' timed out." }
        @{ timeCreated = "2026-06-27 10:28:00"; id = 7036; level = "Information"; message = "The Print Spooler service entered the running state." }
    )
    "Get-DiskInfo" = @(
        @{ drive = "C:"; label = "OS"; fileSystem = "NTFS"; totalGB = 476; freeGB = 234; freePct = 49 }
        @{ drive = "D:"; label = "Data"; fileSystem = "NTFS"; totalGB = 953; freeGB = 612; freePct = 64 }
    )
    "Get-NetworkAdapter" = @(
        @{ name = "Ethernet0"; ipAddress = "192.168.1.100"; mac = "00-1A-2B-3C-4D-5E"; speedMbps = 1000; dhcp = $true; gateway = "192.168.1.1"; dnsServers = @("8.8.8.8", "8.8.4.4") }
    )
    "Test-Connection" = @{
        target = $TargetHost
        reachable = $true
        pingMs = 4
        packetsSent = 4
        packetsReceived = 4
    }
}

# Simulate processing delay (random 50-300ms)
$delay = Get-Random -Minimum 50 -Maximum 300
Start-Sleep -Milliseconds $delay

# Look up the response for the requested command
if ($responses.ContainsKey($Command)) {
    $data = $responses[$Command]
    $result = @{
        success = $true
        command = $Command
        target = $TargetHost
        timestamp = (Get-Date -Format "o")
        data = $data
    }
    $result | ConvertTo-Json -Depth 10 -Compress
} else {
    $result = @{
        success = $false
        command = $Command
        target = $TargetHost
        timestamp = (Get-Date -Format "o")
        error = "Unknown command: $Command. Supported commands: $($responses.Keys -join ', ')"
    }
    $result | ConvertTo-Json -Depth 10 -Compress
}