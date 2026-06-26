# ShiroScout Hardware/Software Scan Script
# Uses $TargetHost and $credential set by the calling wrapper.
# Gathers manufacturer, model, CPU, RAM, disks, OS, and software inventory.

$ErrorActionPreference = "Stop"

$localNames = @("localhost", "127.0.0.1", "::1", ".", "", $env:COMPUTERNAME, [System.Net.Dns]::GetHostName())
$isLocal = ($localNames -contains $TargetHost -or $TargetHost -ieq "local")

$cimSession = $null
$cimParams = @{}

if (-not $isLocal) {
    $sessionParams = @{ ComputerName = $TargetHost }
    if ($Credential) { $sessionParams.Credential = $Credential }
    
    # Attempt CIM session with DCOM fallback
    try {
        $cimSession = New-CimSession @sessionParams -ErrorAction Stop
    } catch {
        try {
            $option = New-CimSessionOption -Protocol Dcom
            $cimSession = New-CimSession @sessionParams -SessionOption $option -ErrorAction Stop
        } catch {
            [Console]::Error.WriteLine("Failed to connect via CIM or DCOM. Ensure WinRM/DCOM is enabled and credentials are correct. Detail: $($_.Exception.Message)")
            exit 1
        }
    }
    $cimParams.CimSession = $cimSession
}

$result = @{}

try {
    # System info
    $cs = Get-CimInstance -ClassName Win32_ComputerSystem @cimParams
    $result["Manufacturer"] = $cs.Manufacturer
    $result["Model"] = $cs.Model
    $result["TotalRAM"] = [math]::Round($cs.TotalPhysicalMemory / 1GB, 2)

    # CPU
    $cpu = Get-CimInstance -ClassName Win32_Processor @cimParams | Select-Object -First 1
    $result["CPU"] = $cpu.Name.Trim()

    # Disks (logical drives with DriveType=3)
    $disks = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DriveType=3" @cimParams | ForEach-Object {
        @{
            Drive     = $_.DeviceID
            SizeGB    = [math]::Round($_.Size / 1GB, 1)
            FreeGB    = [math]::Round($_.FreeSpace / 1GB, 1)
            UsedGB    = [math]::Round(($_.Size - $_.FreeSpace) / 1GB, 1)
            FreePct   = [math]::Round(($_.FreeSpace / $_.Size) * 100, 0)
        }
    }
    $result["Disks"] = $disks

    # OS
    $os = Get-CimInstance -ClassName Win32_OperatingSystem @cimParams
    $result["OS"] = $os.Caption.Trim()
    $result["OSVersion"] = $os.Version
    $result["Architecture"] = $os.OSArchitecture
    $result["LastBoot"] = $os.LastBootUpTime.ToString("yyyy-MM-dd HH:mm:ss")

    # Network adapters (IP-enabled)
    $net = Get-CimInstance -ClassName Win32_NetworkAdapterConfiguration -Filter "IPEnabled=True" @cimParams | Select-Object -First 5
    $result["NetworkAdapters"] = $net | ForEach-Object {
        @{
            Description = $_.Description
            IP          = ($_.IPAddress -join ", ")
            MAC         = $_.MACAddress
        }
    }

    # Software inventory (only via WinRM/Invoke-Command — DCOM can't read registry remotely)
    if ($isLocal) {
        $software = Get-ItemProperty HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*, HKLM:\Software\Wow6432Node\Microsoft\Windows\CurrentVersion\Uninstall\* -ErrorAction SilentlyContinue |
            Where-Object { $_.DisplayName } |
            Select-Object DisplayName, DisplayVersion, Publisher |
            Sort-Object DisplayName -Unique
        
        $result["Software"] = $software | ForEach-Object { "$($_.DisplayName) $($_.DisplayVersion)" }
    } elseif ($Credential) {
        try {
            $software = Invoke-Command -ComputerName $TargetHost -Credential $Credential -ScriptBlock {
                Get-ItemProperty HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*,
                                 HKLM:\Software\Wow6432Node\Microsoft\Windows\CurrentVersion\Uninstall\* |
                Where-Object { $_.DisplayName } |
                Select-Object DisplayName, DisplayVersion, Publisher |
                Sort-Object DisplayName -Unique
            } -ErrorAction SilentlyContinue
            $result["Software"] = $software | ForEach-Object { "$($_.DisplayName) $($_.DisplayVersion)" }
        } catch {
            $result["Software"] = @()
            $result["SoftwareNote"] = "Software inventory requires WinRM (Invoke-Command). Not available via DCOM."
        }
    } else {
        $result["Software"] = @()
        $result["SoftwareNote"] = "Credentials required for software inventory."
    }

} catch {
    [Console]::Error.WriteLine("Hardware scan encountered an error: $($_.Exception.Message)")
    exit 1
} finally {
    if ($cimSession) { Remove-CimSession $cimSession }
}

$result | ConvertTo-Json -Compress -Depth 3