# ShiroScout Hardware/Software Scan Script
# Uses $TargetHost and $credential set by the calling wrapper.
# Gathers manufacturer, model, CPU, RAM, disks, OS, and software inventory.

$ErrorActionPreference = "Stop"

$sessionParams = @{ ComputerName = $TargetHost }
if ($Credential) { $sessionParams.Credential = $Credential }

# Attempt CIM session with DCOM fallback
$cimSession = $null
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

$result = @{}

try {
    # System info
    $cs = Get-CimInstance -ClassName Win32_ComputerSystem -CimSession $cimSession
    $result["Manufacturer"] = $cs.Manufacturer
    $result["Model"] = $cs.Model
    $result["TotalRAM"] = [math]::Round($cs.TotalPhysicalMemory / 1GB, 2)
    $result["LoggedInUser"] = $cs.UserName
    $result["Domain"] = $cs.Domain
    $result["PartOfDomain"] = $cs.PartOfDomain

    # BIOS
    $bios = Get-CimInstance -ClassName Win32_BIOS -CimSession $cimSession
    $result["Serial"] = $bios.SerialNumber
    $result["BIOSVersion"] = $bios.SMBIOSBIOSVersion
    if ($bios.ReleaseDate) { $result["BIOSDate"] = $bios.ReleaseDate.ToString("yyyy-MM-dd") }

    # CPU
    $cpu = Get-CimInstance -ClassName Win32_Processor -CimSession $cimSession | Select-Object -First 1
    $result["CPU"] = $cpu.Name.Trim()
    $result["CPUCores"] = $cpu.NumberOfCores
    $result["CPUThreads"] = $cpu.NumberOfLogicalProcessors
    $result["CPUBaseSpeed"] = $cpu.MaxClockSpeed
    $result["CPUUsage"] = $cpu.LoadPercentage

    # Memory details
    $mem = Get-CimInstance -ClassName Win32_OperatingSystem -CimSession $cimSession
    $result["FreeRAM"] = [math]::Round($mem.FreePhysicalMemory / 1MB, 2)
    $result["UsedRAM"] = [math]::Round(($cs.TotalPhysicalMemory / 1GB) - ($mem.FreePhysicalMemory / 1MB), 2)
    
    $physMem = Get-CimInstance -ClassName Win32_PhysicalMemory -CimSession $cimSession
    $result["RAMSlots"] = @($physMem).Count
    if ($physMem -and $physMem.Count -gt 0) {
        $result["RAMSpeed"] = $physMem[0].Speed
    }

    # GPU
    $gpu = Get-CimInstance -ClassName Win32_VideoController -CimSession $cimSession | Select-Object -First 1
    if ($gpu) {
        $result["GPUName"] = $gpu.Name
        $result["GPUDriver"] = $gpu.DriverVersion
        $result["GPUVramMB"] = [math]::Round($gpu.AdapterRAM / 1MB, 0)
    }

    # Disks (logical drives with DriveType=3)
    $disks = Get-CimInstance -ClassName Win32_LogicalDisk -Filter "DriveType=3" -CimSession $cimSession | ForEach-Object {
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
    $result["OS"] = $mem.Caption.Trim()
    $result["OSVersion"] = $mem.Version
    $result["Architecture"] = $mem.OSArchitecture
    if ($mem.InstallDate) { $result["InstallDate"] = $mem.InstallDate.ToString("yyyy-MM-dd HH:mm:ss") }
    if ($mem.LastBootUpTime) {
        $result["LastBoot"] = $mem.LastBootUpTime.ToString("yyyy-MM-dd HH:mm:ss")
        $uptime = (Get-Date) - $mem.LastBootUpTime
        $result["Uptime"] = "$($uptime.Days)d $($uptime.Hours)h"
    }

    # Network adapters (IP-enabled)
    $net = Get-CimInstance -ClassName Win32_NetworkAdapterConfiguration -Filter "IPEnabled=True" -CimSession $cimSession | Select-Object -First 5
    $result["NetworkAdapters"] = $net | ForEach-Object {
        @{
            Description = $_.Description
            IP          = ($_.IPAddress -join ", ")
            MAC         = $_.MACAddress
        }
    }

    # Software inventory (only via WinRM/Invoke-Command — DCOM can't read registry remotely)
    if ($Credential) {
        try {
            $software = Invoke-Command -ComputerName $TargetHost -Credential $Credential -ScriptBlock {
                $ProgressPreference = 'SilentlyContinue'
                Get-ItemProperty HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*,
                                 HKLM:\Software\Wow6432Node\Microsoft\Windows\CurrentVersion\Uninstall\* |
                Where-Object { $_.DisplayName } |
                Select-Object DisplayName, DisplayVersion, Publisher |
                Sort-Object DisplayName -Unique
            } -ErrorAction SilentlyContinue
            $result["Software"] = $software | ForEach-Object {
                "$($_.DisplayName) $($_.DisplayVersion)"
            }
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