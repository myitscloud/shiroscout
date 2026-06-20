# ShiroScout Remote Readiness Check
# $TargetHost is set by the calling Rust code before this script.
# Tests all aspects of remote connectivity to a target machine.
# Returns structured results with pass/fail status and fix instructions.

$ErrorActionPreference = "Continue"

$checks = @()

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
    Add-Check -Name "DNS" -Status "fail" -Detail "Cannot resolve hostname" -Fix "Check hostname spelling or use IP address directly"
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
        Add-Check -Name "ICMP" -Status "warn" -Detail "No ping response (may be blocked by firewall)" -Fix "Check firewall: netsh advfirewall firewall add rule name=ICMP protocol=icmpv4 dir=in action=allow on target"
    }
} catch {
    Add-Check -Name "ICMP" -Status "warn" -Detail "Ping failed" -Fix "Ping may be blocked; other checks may still work"
}

# ═══════════════════════════════════════════════════════════════
# 3-7. Port Checks
# ═══════════════════════════════════════════════════════════════
$portChecks = @(
    @{Name="SMB";     Port=445;  Desc="File sharing";      Fix="Ensure target is powered on and network reachable"},
    @{Name="RDP";     Port=3389; Desc="Remote Desktop";    Fix="Enable Remote Desktop on target: System Properties > Remote > Allow remote connections"},
    @{Name="WinRM";   Port=5985; Desc="WinRM HTTP";        Fix="Run on target as Admin: Enable-PSRemoting -Force"},
    @{Name="WinRM-S"; Port=5986; Desc="WinRM HTTPS";      Fix="Configure WinRM HTTPS listener on target"},
    @{Name="DCOM";    Port=135;  Desc="RPC Endpoint Mapper"; Fix="Allow DCOM through firewall on target: netsh advfirewall firewall add rule name=DCOM dir=in action=allow protocol=TCP localport=135"}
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
    Add-Check -Name "WSMan" -Status "fail" -Detail "WinRM not responding on port 5985" -Fix "Run on target as Admin: Enable-PSRemoting -Force -SkipNetworkProfileCheck"
}

# ═══════════════════════════════════════════════════════════════
# 9. CIM/WMI Test (Get-CimInstance via WinRM)
# ═══════════════════════════════════════════════════════════════
try {
    $cs = Get-CimInstance -ClassName Win32_ComputerSystem -ComputerName $TargetHost -ErrorAction Stop
    Add-Check -Name "CIM-WinRM" -Status "pass" -Detail "WMI accessible over WinRM" -Fix ""
} catch {
    $errMsg = $_.Exception.Message
    if ($errMsg -match "Access is denied|0x80070005") {
        Add-Check -Name "CIM-WinRM" -Status "fail" -Detail "WinRM connected but access denied" -Fix "Run on target as Admin: New-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name LocalAccountTokenFilterPolicy -Value 1 -PropertyType DWord -Force"
    } elseif ($errMsg -match "cannot find|0x800706ba") {
        Add-Check -Name "CIM-WinRM" -Status "fail" -Detail "WinRM not reachable" -Fix "Check WinRM service on target and firewall rules"
    } else {
        Add-Check -Name "CIM-WinRM" -Status "fail" -Detail $errMsg -Fix "Enable WinRM on target and verify connectivity"
    }
}

# ═══════════════════════════════════════════════════════════════
# 10. DCOM Fallback Test
# ═══════════════════════════════════════════════════════════════
if (-not (Test-TcpPort -Hostname $TargetHost -Port 135)) {
    Add-Check -Name "CIM-DCOM" -Status "fail" -Detail "DCOM port 135 closed" -Fix "Allow DCOM through firewall on target: netsh advfirewall firewall add rule name=DCOM dir=in action=allow protocol=TCP localport=135"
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
            Add-Check -Name "CIM-DCOM" -Status "fail" -Detail "DCOM connected but access denied" -Fix "Run on target as Admin: New-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name LocalAccountTokenFilterPolicy -Value 1 -PropertyType DWord -Force"
        } else {
            Add-Check -Name "CIM-DCOM" -Status "fail" -Detail "DCOM connection failed: $errMsg" -Fix "Verify target has DCOM enabled and firewall allows port 135"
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