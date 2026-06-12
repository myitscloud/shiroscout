<#
.SYNOPSIS
    Detects if running on a virtual machine and identifies VM type/generation.
    Outputs JSON for consumption by ShiroScout AI LLM pre-processing pipeline.

.DESCRIPTION
    Checks 5+ indicators: Win32_ComputerSystem model/manufacturer, BIOS serial,
    running VM process, VM-specific registry keys, and Hyper-V generation.
    Designed to be called from Rust via powershell.exe -File detect-vm.ps1

.OUTPUTS
    JSON object: { is_vm, vm_type, vm_generation, os_version, windows_version }

.EXAMPLE
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File detect-vm.ps1
#>

$ErrorActionPreference = 'Continue'

# ─── VM Detection ──────────────────────────────────────────────
$isVm  = $false
$vmType = $null
$vmGen  = $null

try {
    $cs   = Get-CimInstance -ClassName Win32_ComputerSystem -ErrorAction Stop
    $bios = Get-CimInstance -ClassName Win32_BIOS -ErrorAction SilentlyContinue

    # Check manufacturer + model patterns
    $vmManufacturers = @('Microsoft Corporation', 'VMware, Inc.', 'innotek GmbH', 'QEMU', 'KVM')
    $vmModels        = @('Virtual Machine', 'VMware Virtual Platform', 'VMware7,1', 'VirtualBox', 'KVM', 'Standard PC (Q35 + ICH9, 2009)')

    if ($cs.Manufacturer -in $vmManufacturers -or $cs.Model -in $vmModels -or $cs.Model -match 'Hyper-V') {
        $isVm = $true
    }

    # BIOS serial check (fallback for KVM / QEMU)
    if (-not $isVm -and $bios -and $bios.SerialNumber -match 'vmware|virtual|hyper-v|qemu|kvm') {
        $isVm = $true
    }

    # Check for VM service/process presence
    $vmProcs = @('vmtoolsd', 'VBoxService', 'vmsrvc', 'VMwareUser')
    foreach ($proc in $vmProcs) {
        if (Get-Process -Name $proc -ErrorAction SilentlyContinue) { $isVm = $true; break }
    }

    # Check VM-specific registry keys
    $vmRegPaths = @(
        'HKLM:\SOFTWARE\Microsoft\Hyper-V',
        'HKLM:\SOFTWARE\VMware, Inc.\VMware Tools',
        'HKLM:\SOFTWARE\Oracle\VirtualBox Guest Additions'
    )
    foreach ($path in $vmRegPaths) {
        if (Test-Path $path) { $isVm = $true; break }
    }
}
catch {
    # VM detection failed — assume physical (safer to NOT filter than to filter real hardware)
}

# ─── Identify VM Type ──────────────────────────────────────────
if ($isVm) {
    try {
        # Hyper-V
        if ($cs.Model -match 'Hyper-V' -or (Get-Service -Name vmms -ErrorAction SilentlyContinue) -or (Test-Path 'HKLM:\SOFTWARE\Microsoft\Hyper-V')) {
            $vmType = 'Hyper-V'

            # Detect Generation
            $genReg = Get-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Virtual Machine\Guest\Parameters' -Name 'VirtualMachineType' -ErrorAction SilentlyContinue
            if ($genReg -and $genReg.VirtualMachineType -match 'Generation 2') {
                $vmGen = 2
            }
            else {
                # Check for UEFI (Gen2) vs BIOS (Gen1)
                $firmware = Get-CimInstance -ClassName Win32_BIOS -ErrorAction SilentlyContinue
                if ($firmware -and $firmware.BIOSCharacteristics -contains 11) {
                    $vmGen = 2  # UEFI indicates Gen2
                }
                else {
                    $vmGen = 1
                }
            }
        }
        # VMware
        elseif ($cs.Model -match 'VMware' -or $cs.Manufacturer -match 'VMware') {
            $vmType = 'VMware'
        }
        # VirtualBox
        elseif ($cs.Model -match 'VirtualBox' -or $cs.Manufacturer -match 'innotek') {
            $vmType = 'VirtualBox'
        }
        # KVM/QEMU
        elseif ($bios -and $bios.SerialNumber -match 'KVM') {
            $vmType = 'KVM'
        }
        else {
            $vmType = 'Unknown-VM'
        }
    }
    catch {
        $vmType = 'Unknown-VM'
    }
}

# ─── OS Version ─────────────────────────────────────────────────
$osCaption     = 'Unknown'
$windowsVersion = 'Unknown'
try {
    $os = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
    $osCaption = $os.Caption
    if ($osCaption -match 'Windows 11')      { $windowsVersion = 'Windows 11' }
    elseif ($osCaption -match 'Windows 10')  { $windowsVersion = 'Windows 10' }
    elseif ($osCaption -match 'Server 2025') { $windowsVersion = 'Windows Server 2025' }
    elseif ($osCaption -match 'Server 2022') { $windowsVersion = 'Windows Server 2022' }
    elseif ($osCaption -match 'Server 2019') { $windowsVersion = 'Windows Server 2019' }
    elseif ($osCaption -match 'Server 2016') { $windowsVersion = 'Windows Server 2016' }
    else                                     { $windowsVersion = 'Windows' }
}
catch { }

# ─── Output JSON ────────────────────────────────────────────────
@{
    is_vm           = $isVm
    vm_type         = $vmType
    vm_generation   = $vmGen
    os_version      = $osCaption
    windows_version = $windowsVersion
} | ConvertTo-Json -Compress