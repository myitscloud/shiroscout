# ShiroScout Discovery Script
# Determines if a target is Local, Domain, Workgroup, or Offline.
# Uses reachability tests before attempting authenticated CIM queries.

$ErrorActionPreference = "Stop"

function Write-Result {
    param($TargetType, $Status, $RequiresCreds, $Message, $DomainName, $OpenPorts)
    [PSCustomObject]@{
        TargetType    = $TargetType
        Status        = $Status
        RequiresCreds = $RequiresCreds
        Message       = $Message
        DomainName    = $DomainName
        OpenPorts     = $OpenPorts
    } | ConvertTo-Json -Compress
    exit
}

$local = @($env:COMPUTERNAME, 'localhost', '127.0.0.1', '.', '::1')
$isLocal = ($TargetHost -in $local)

if ($isLocal) {
    # 1. Local Check
    $elevated = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole('Administrator')
    if (-not $elevated) {
        Write-Result -TargetType "Local" -Status "AccessDenied" -RequiresCreds $false -Message "Local system. Not elevated. Run ShiroScout as Administrator." -DomainName $null -OpenPorts @()
    }

    try {
        $computerInfo = Get-CimInstance -ClassName Win32_ComputerSystem -ErrorAction Stop
        if ($computerInfo.PartOfDomain) {
            $domain = if ($computerInfo.Domain) { $computerInfo.Domain } else { $env:USERDOMAIN }
            Write-Result -TargetType "Local" -Status "Ready" -RequiresCreds $false -Message "Local system (Domain). Elevated." -DomainName $domain -OpenPorts @()
        } else {
            $workgroup = if ($computerInfo.Workgroup) { $computerInfo.Workgroup } else { "WORKGROUP" }
            Write-Result -TargetType "Local" -Status "Ready" -RequiresCreds $false -Message "Local system (Workgroup). Elevated." -DomainName $workgroup -OpenPorts @()
        }
    } catch {
        Write-Result -TargetType "Local" -Status "Error" -RequiresCreds $false -Message "Failed to read WMI properties locally: $($_.Exception.Message)" -DomainName $null -OpenPorts @()
    }
}

# 2. Remote Reachability Check
$online = Test-Connection -ComputerName $TargetHost -Count 1 -Quiet -ErrorAction SilentlyContinue
if (-not $online) {
    # Fast TCP connect test on 445 or 5985
    foreach ($p in @(445, 5985)) {
        $tcp = New-Object System.Net.Sockets.TcpClient
        try {
            $connect = $tcp.BeginConnect($TargetHost, $p, $null, $null)
            $wait = $connect.AsyncWaitHandle.WaitOne(300, $false)
            if ($wait -and $tcp.Connected) { $online = $true; break }
        } catch {}
        $tcp.Dispose()
    }
}
if (-not $online) {
    Write-Result -TargetType "Unknown" -Status "Offline" -RequiresCreds $false -Message "Cannot reach target machine (ping and standard ports failed)." -DomainName $null -OpenPorts @()
}

# Port probing — test common management ports
$portsToTest = @(135, 445, 5985, 5986, 3389)
$openPorts = @()
foreach ($port in $portsToTest) {
    $tcp = New-Object System.Net.Sockets.TcpClient
    try {
        $connect = $tcp.BeginConnect($TargetHost, $port, $null, $null)
        $wait = $connect.AsyncWaitHandle.WaitOne(200, $false)
        if ($wait -and $tcp.Connected) { $openPorts += $port }
    } catch {}
    $tcp.Dispose()
}

# 3. WSMan reachability check (unauthenticated listener check)
$wsmanListener = $false
try {
    $null = Test-WSMan -ComputerName $TargetHost -ErrorAction Stop
    $wsmanListener = $true
} catch {}

if (-not $wsmanListener -and -not ($openPorts -contains 135)) {
    # Port 5985 is closed or WinRM not configured, and DCOM is closed
    Write-Result -TargetType "Unknown" -Status "AccessDenied" -RequiresCreds $false -Message "Remote Management (WinRM/DCOM) listeners are not responding. Run setup script on target." -DomainName $null -OpenPorts $openPorts
}

# 4. Authenticated CIM Session Check
$computerInfo = $null
$p = @{ ComputerName=$TargetHost; ErrorAction='Stop' }
if ($Credential) { $p.Credential = $Credential }

# Try WinRM (WSMan) first
try {
    $session = New-CimSession @p
    $computerInfo = Get-CimInstance -ClassName Win32_ComputerSystem -CimSession $session -ErrorAction Stop
    Remove-CimSession $session
} catch {
    # If WSMan fails, optionally try DCOM
    try {
        $p.SessionOption = New-CimSessionOption -Protocol Dcom
        $session = New-CimSession @p
        $computerInfo = Get-CimInstance -ClassName Win32_ComputerSystem -CimSession $session -ErrorAction Stop
        Remove-CimSession $session
    } catch {
        # Both WinRM and DCOM failed authentication
        $msg = "Authentication failed. Target reachable but access denied. "
        $msg += "Try providing explicit credentials, or verify LocalAccountTokenFilterPolicy is set to 1 on target."
        Write-Result -TargetType "Unknown" -Status "AccessDenied" -RequiresCreds $true -Message $msg -DomainName $null -OpenPorts $openPorts
    }
}

# 5. Output Result
if ($computerInfo.PartOfDomain) {
    $domain = if ($computerInfo.Domain) { $computerInfo.Domain } else { $env:USERDOMAIN }
    # Domain targets typically don't require creds if you are already domain admin, but let's assume if it worked, it's Ready
    Write-Result -TargetType "Domain" -Status "Ready" -RequiresCreds $false `
        -Message "Target is domain-joined ($domain). Connected successfully." `
        -DomainName $domain -OpenPorts $openPorts
} else {
    $workgroup = if ($computerInfo.Workgroup) { $computerInfo.Workgroup } else { "WORKGROUP" }
    # Workgroup targets always require explicit credentials conceptually
    Write-Result -TargetType "Workgroup" -Status "Ready" -RequiresCreds $true `
        -Message "Target is in workgroup '$workgroup'. Connected successfully." `
        -DomainName $workgroup -OpenPorts $openPorts
}
