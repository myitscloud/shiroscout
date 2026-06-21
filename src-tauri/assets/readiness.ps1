# ShiroScout Remote Readiness Check
# $TargetHost is set by the calling Rust code before this script.
# Tests all aspects of remote connectivity to a target machine.
# Returns structured results with pass/fail status and fix instructions.

$ErrorActionPreference = "Continue"

$checks = @()

# ── Localhost Detection ──────────────────────────────────────────
# Determine if target is the local machine
$IsLocal = $false
try {
    $localName = [System.Net.Dns]::GetHostName()
    if ($TargetHost -eq "." -or $TargetHost -eq "localhost" -or $TargetHost -eq "::1" -or $TargetHost -eq "127.0.0.1" -or $TargetHost -eq $localName) {
        $IsLocal = $true
    }
    # Also check if it resolves to a local IP
    $localIPs = [System.Net.Dns]::GetHostAddresses($localName) | ForEach-Object { $_.IPAddressToString }
    try {
        $targetIPs = [System.Net.Dns]::GetHostAddresses($TargetHost) | ForEach-Object { $_.IPAddressToString }
        foreach ($tip in $targetIPs) {
            if ($localIPs -contains $tip) { $IsLocal = $true; break }
        }
    } catch {}
} catch {}

# ── Helper Functions ─────────────────────────────────────────────

function Add-Check {
    param($Name, $Status, $Detail, $Fix)
    $script:checks += @{
        Name   = $Name
        Status = $Status   # "pass" | "warn" | "fail"
        Detail = $Detail
        Fix    = $Fix
    }
}

function Test-TcpPort {
    param($Hostname, $Port)
    $tcp = New-Object System.Net.Sockets.TcpClient
    try {
        $connect = $tcp.BeginConnect($Hostname, $Port, $null, $null)
        $wait = $connect.AsyncWaitHandle.WaitOne(1000, $false)
        if ($wait -and $tcp.Connected) { return $true }
    } catch {}
    $tcp.Dispose()
    return $false
}

# ═══════════════════════════════════════════════════════════════
# 1. DNS Resolution
# ═══════════════════════════════════════════════════════════════
try {
    $ips = [System.Net.Dns]::GetHostAddresses($TargetHost)
    $ipList = ($ips | ForEach-Object { $_.IPAddressToString }) -join ", "
    Add-Check -Name "DNS" -Status "pass" -Detail "Resolved to $ipList" -Fix ""
} catch {
    Add-Check -Name "DNS" -Status "fail" -Detail "Cannot resolve hostname" -Fix ""
}

# ═══════════════════════════════════════════════════════════════
# 2. ICMP Ping
# ═══════════════════════════════════════════════════════════════
try {
    $ping = Test-Connection -ComputerName $TargetHost -Count 1 -Quiet -ErrorAction SilentlyContinue
    if ($ping) {
        $pingMs = (Test-Connection -ComputerName $TargetHost -Count 1 -ErrorAction SilentlyContinue).ResponseTime
        Add-Check -Name "ICMP" -Status "pass" -Detail "${pingMs}ms response" -Fix ""
    } else {
        Add-Check -Name "ICMP" -Status "warn" -Detail "No ping response (may be blocked by firewall)" -Fix "netsh advfirewall firewall add rule name=ICMP protocol=icmpv4 dir=in action=allow"
    }
} catch {
    Add-Check -Name "ICMP" -Status "warn" -Detail "Ping failed" -Fix ""
}

# ═══════════════════════════════════════════════════════════════
# 3-7. Port Checks
# ═══════════════════════════════════════════════════════════════
$portChecks = @(
    @{Name="SMB";     Port=445;  Desc="File sharing";      Fix=""},
    @{Name="RDP";     Port=3389; Desc="Remote Desktop";    Fix="Set-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server' -Name fDenyTSConnections -Value 0 -Force"},
    @{Name="WinRM";   Port=5985; Desc="WinRM HTTP";        Fix="Enable-PSRemoting -Force -SkipNetworkProfileCheck"},
    # Port 5986 (WinRM HTTPS) intentionally omitted — requires certificates, almost never used
    @{Name="DCOM";    Port=135;  Desc="RPC Endpoint Mapper"; Fix="netsh advfirewall firewall add rule name=DCOM dir=in action=allow protocol=TCP localport=135"}
)

foreach ($p in $portChecks) {
    $open = Test-TcpPort -Hostname $TargetHost -Port $p.Port
    if ($open) {
        Add-Check -Name $p.Name -Status "pass" -Detail "Port $($p.Port) open ($($p.Desc))" -Fix ""
    } else {
        Add-Check -Name $p.Name -Status "fail" -Detail "Port $($p.Port) closed ($($p.Desc))" -Fix $p.Fix
    }
}

# ═══════════════════════════════════════════════════════════════
# 8. WinRM Service Check (Test-WSMan)
# ═══════════════════════════════════════════════════════════════
try {
    $wsman = Test-WSMan -ComputerName $TargetHost -ErrorAction Stop
    Add-Check -Name "WSMan" -Status "pass" -Detail "WinRM service responding" -Fix ""
} catch {
    Add-Check -Name "WSMan" -Status "fail" -Detail "WinRM not responding on port 5985" -Fix "Enable-PSRemoting -Force -SkipNetworkProfileCheck"
}

# ═══════════════════════════════════════════════════════════════
# 9. CIM/WMI Test (Get-CimInstance via WinRM)
# ═══════════════════════════════════════════════════════════════
if ($IsLocal) {
    # Local machine — use direct CIM (no WinRM needed)
    try {
        $cs = Get-CimInstance -ClassName Win32_ComputerSystem -ErrorAction Stop
        Add-Check -Name "CIM-WinRM" -Status "pass" -Detail "WMI accessible (local)" -Fix ""
    } catch {
        Add-Check -Name "CIM-WinRM" -Status "fail" -Detail "WMI query failed: $($_.Exception.Message)" -Fix ""
    }
} else {
    try {
        $cs = Get-CimInstance -ClassName Win32_ComputerSystem -ComputerName $TargetHost -ErrorAction Stop
        Add-Check -Name "CIM-WinRM" -Status "pass" -Detail "WMI accessible over WinRM" -Fix ""
    } catch {
        $errMsg = $_.Exception.Message
        if ($errMsg -match "Access is denied|0x80070005") {
            Add-Check -Name "CIM-WinRM" -Status "fail" -Detail "WinRM connected but access denied (UAC token filtering)" -Fix "Set-ItemProperty WSMan:\localhost\Service\Auth\Basic -Value `$true`nSet-Item WSMan:\localhost\Service\AllowUnencrypted -Value `$true`nNew-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name LocalAccountTokenFilterPolicy -Value 1 -PropertyType DWord -Force`nRestart-Computer -Force"
        } elseif ($errMsg -match "cannot find|0x800706ba") {
            Add-Check -Name "CIM-WinRM" -Status "fail" -Detail "WinRM not reachable" -Fix "Enable-PSRemoting -Force -SkipNetworkProfileCheck"
        } else {
            Add-Check -Name "CIM-WinRM" -Status "fail" -Detail $errMsg -Fix "Enable-PSRemoting -Force -SkipNetworkProfileCheck"
        }
    }
}

# ═══════════════════════════════════════════════════════════════
# 10. DCOM Fallback Test
# ═══════════════════════════════════════════════════════════════
if (-not (Test-TcpPort -Hostname $TargetHost -Port 135)) {
    Add-Check -Name "CIM-DCOM" -Status "fail" -Detail "DCOM port 135 closed" -Fix "netsh advfirewall firewall add rule name=DCOM dir=in action=allow protocol=TCP localport=135"
} else {
    if ($IsLocal) {
        # Local machine — test DCOM protocol explicitly (NOT the same as CIM-WinRM test)
        try {
            $option = New-CimSessionOption -Protocol Dcom
            $session = New-CimSession -ComputerName $TargetHost -SessionOption $option -ErrorAction Stop
            $cs = Get-CimInstance -ClassName Win32_ComputerSystem -CimSession $session -ErrorAction Stop
            Remove-CimSession $session
            Add-Check -Name "CIM-DCOM" -Status "pass" -Detail "WMI accessible over DCOM (local)" -Fix ""
        } catch {
            Add-Check -Name "CIM-DCOM" -Status "fail" -Detail "DCOM session failed: $($_.Exception.Message)" -Fix ""
        }
    } else {
        try {
            $option = New-CimSessionOption -Protocol Dcom
            $session = New-CimSession -ComputerName $TargetHost -SessionOption $option -ErrorAction Stop
            $cs = Get-CimInstance -ClassName Win32_ComputerSystem -CimSession $session -ErrorAction Stop
            Remove-CimSession $session
            Add-Check -Name "CIM-DCOM" -Status "pass" -Detail "WMI accessible over DCOM" -Fix ""
        } catch {
            $errMsg = $_.Exception.Message
            if ($errMsg -match "Access is denied|0x80070005") {
                Add-Check -Name "CIM-DCOM" -Status "fail" -Detail "DCOM connected but access denied" -Fix "New-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name LocalAccountTokenFilterPolicy -Value 1 -PropertyType DWord -Force"
            } else {
                Add-Check -Name "CIM-DCOM" -Status "fail" -Detail "DCOM connection failed: $errMsg" -Fix "Enable-PSRemoting -Force -SkipNetworkProfileCheck"
            }
        }
    }
}

# ── Summary ────────────────────────────────────────────────────
$passed  = ($checks | Where-Object { $_.Status -eq "pass" }).Count
$warnings = ($checks | Where-Object { $_.Status -eq "warn" }).Count
$failed  = ($checks | Where-Object { $_.Status -eq "fail" }).Count

$summary = @{}
$summary["Hostname"] = $TargetHost
$summary["Checks"] = $checks
$summary["Passed"] = $passed
$summary["Warnings"] = $warnings
$summary["Failed"] = $failed
$summary["Total"] = $checks.Count
$summary["AllPassed"] = ($failed -eq 0)

$summary | ConvertTo-Json -Compress -Depth 4