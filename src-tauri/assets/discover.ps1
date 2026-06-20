param([string]$TargetHost)

# ShiroScout Discovery Script
# Determines if a target is Local, Domain, Workgroup, or Offline with DCOM fallback + port probing.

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

# 1. Local machine check (including IPv6 loopback)
$localNames = @(
    "localhost", "127.0.0.1", "::1", ".", "",
    $env:COMPUTERNAME,
    [System.Net.Dns]::GetHostName()
)
if ($localNames -contains $TargetHost -or $TargetHost -eq $env:COMPUTERNAME -or $TargetHost -ieq "local") {
    Write-Result -TargetType "Local" -Status "Ready" -RequiresCreds $false `
        -Message "Target is the local machine." -DomainName $env:USERDOMAIN -OpenPorts @()
}

# 2. Online check — ping first, fallback to TCP port 445 (SMB)
$online = Test-Connection -ComputerName $TargetHost -Count 1 -Quiet -ErrorAction SilentlyContinue
if (-not $online) {
    # Fast TCP connect test
    $tcp = New-Object System.Net.Sockets.TcpClient
    try {
        $connect = $tcp.BeginConnect($TargetHost, 445, $null, $null)
        $wait = $connect.AsyncWaitHandle.WaitOne(300, $false)
        if ($wait -and $tcp.Connected) { $online = $true }
    } catch {}
    $tcp.Dispose()
}
if (-not $online) {
    Write-Result -TargetType "Unknown" -Status "Offline" -RequiresCreds $false `
        -Message "Cannot reach target machine (ping + port 445 failed)." -DomainName $null -OpenPorts @()
}

# 3. Port probing — test common management ports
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

# 4. Environment detection — try WinRM (CIM) first, then DCOM fallback
$computerInfo = $null
$usedDcom = $false
$errorMsg = $null

try {
    $computerInfo = Get-CimInstance -ClassName Win32_ComputerSystem -ComputerName $TargetHost -ErrorAction Stop
} catch {
    # WinRM failed. Try DCOM fallback.
    try {
        $option = New-CimSessionOption -Protocol Dcom
        $session = New-CimSession -ComputerName $TargetHost -SessionOption $option -ErrorAction Stop
        $computerInfo = Get-CimInstance -ClassName Win32_ComputerSystem -CimSession $session -ErrorAction Stop
        Remove-CimSession $session
        $usedDcom = $true
    } catch {
        $errorMsg = $_.Exception.Message
    }
}

if (-not $computerInfo) {
    # Neither WinRM nor DCOM worked
    $msg = if ($openPorts -contains 445) {
        "Authentication failed. Machine is online (SMB open) but remote management not accessible. "
    } else {
        "Cannot connect via WinRM or DCOM. "
    }
    $msg += "Try providing local admin credentials or run setup script on target."
    Write-Result -TargetType "Workgroup" -Status "AccessDenied" -RequiresCreds $true `
        -Message $msg -DomainName $null -OpenPorts $openPorts
}

if ($computerInfo) {
    if ($computerInfo.PartOfDomain) {
        $domain = if ($computerInfo.Domain) { $computerInfo.Domain } else { $env:USERDOMAIN }
        Write-Result -TargetType "Domain" -Status "Ready" -RequiresCreds $false `
            -Message "Target is domain-joined ($domain). Use current Kerberos token or provide domain admin credentials." `
            -DomainName $domain -OpenPorts $openPorts
    } else {
        $workgroup = if ($computerInfo.Workgroup) { $computerInfo.Workgroup } else { "WORKGROUP" }
        Write-Result -TargetType "Workgroup" -Status "Ready" -RequiresCreds $true `
            -Message "Target is in workgroup '$workgroup'. Local admin credentials required." `
            -DomainName $workgroup -OpenPorts $openPorts
    }
}