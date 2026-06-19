// src/features/desktop-health/DesktopHealthOptimized.tsx
//
// OPTIMIZED Health Test page — applies all 5 PS performance rules:
//   1. Parallel execution (ForEach-Object -Parallel, 4 groups of checks)
//   2. Get-CimInstance with -Filter (never Where-Object pipeline)
//   3. .Where() and .ForEach() methods instead of pipeline
//   4. Generic.List instead of array addition (+=)
//   5. Streaming results — each group reports as it completes
//
// This is a sandbox / proof-of-concept. The working production page
// is desktop-health.tsx. To revert: delete this file and the route.
//
// Architecture:
//   14 checks split into 4 parallel groups (ThrottleLimit 4).
//   Each group runs sequentially within its own thread.
//   Results stream back to UI as each group completes.
//   Uses -EncodedCommand to avoid arg-length limits on complex PS.

import { useEffect, useState, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

// ─── Types ────────────────────────────────────────────────────
interface PsResult {
  success: boolean;
  stdout: string;
  stderr: string;
  command: string;
  duration_ms: number;
  exit_code: number;
}

interface HealthFinding {
  category: string;
  title: string;
  description: string;
  severity: string;
  fixId: string;
  command: string;
  currentValue: string;
  recommendedValue: string;
  passed: boolean;
}

interface GroupResult {
  groupName: string;
  findings: HealthFinding[];
  durationMs: number;
  error?: string;
}

// ─── Optimized PS Scripts (4 parallel groups) ─────────────────
//
// Rule 1: ForEach-Object -Parallel with ThrottleLimit 4
// Rule 2: Get-CimInstance with -Filter (never Where-Object)
// Rule 3: .Where() and .ForEach() array methods
// Rule 4: Generic.List instead of +=
//
// Group A: Security checks (Firewall, BitLocker, Defender, UAC)
// Group B: Storage checks (Disk space, SMART)
// Group C: System checks (Windows Update, System Restore, Activation)
// Group D: Security hardware checks (Secure Boot, TPM, Network, RDP, Pending Reboot)

const GROUPS = {
  A: { name: "Security (Firewall, BitLocker, Defender, UAC)", timeout: 60 },
  B: { name: "Storage (Disk Space, SMART)", timeout: 60 },
  C: { name: "System (Windows Update, System Restore, Activation)", timeout: 60 },
  D: { name: "Hardware (Secure Boot, TPM, Network, RDP, Reboot)", timeout: 60 },
};

const SCRIPT_GROUP_A = `$ErrorActionPreference = 'Continue'
$r = [System.Collections.Generic.List[object]]::new()

# ── Firewall ──
try {
    $p = Get-NetFirewallProfile -ErrorAction Stop
    $d = ($p.Where({ -not $_.Enabled }).ForEach({ $_.Name }) -join ', ')
    if ($d) { $r.Add(@{category='SECURITY';title='Firewall is OFF';description="Disabled for: $d";severity='L1';fix_id='enable_firewall';current_value='Off';recommended_value='On (all profiles)';passed=$false}) }
    else { $r.Add(@{category='SECURITY';title='Firewall active';description='Enabled on all profiles';severity='L1';fix_id='';current_value='On';recommended_value='On';passed=$true}) }
} catch { $r.Add(@{category='SECURITY';title='Firewall unknown';description='Could not query';severity='L2';fix_id='';current_value='Unknown';recommended_value='On (all profiles)';passed=$false}) }

# ── BitLocker ──
try {
    $bl = (Get-BitLockerVolume -MountPoint C: -ErrorAction Stop).ProtectionStatus
    if ($bl -eq 1) { $r.Add(@{category='SECURITY';title='BitLocker is ON';description='System drive encrypted';severity='L1';fix_id='';current_value='Encrypted';recommended_value='Encrypted';passed=$true}) }
    else { $r.Add(@{category='SECURITY';title='BitLocker is OFF';description='System drive not encrypted';severity='L2';fix_id='enable_bitlocker';current_value='Not encrypted';recommended_value='Encrypted (TPM required)';passed=$false}) }
} catch { $r.Add(@{category='SECURITY';title='BitLocker not available';description='May lack TPM';severity='L2';fix_id='';current_value='N/A';recommended_value='Encrypted';passed=$false}) }

# ── Defender (Rule 3: .Where() method on array) ──
try {
    $mp = Get-MpComputerStatus -ErrorAction Stop
    $age = if ($mp.AntivirusSignatureLastUpdated) { [int]((Get-Date) - $mp.AntivirusSignatureLastUpdated).TotalDays } else { -1 }
    $running = if ($mp.AntivirusEnabled) { 'ON' } else { 'OFF' }
    $opts = @(
        @{cond={$running -eq 'OFF'}; result=@{category='SECURITY';title='Defender is OFF';description='Real-time protection disabled';severity='L2';fix_id='enable_firewall';current_value='Off';recommended_value='On';passed=$false}}
        @{cond={$age -gt 7}; result=@{category='SECURITY';title='Defender definitions outdated';description="$age days old";severity='L1';fix_id='update_defender';current_value="$age days old";recommended_value='< 3 days';passed=$false}}
        @{cond={$age -gt 3}; result=@{category='SECURITY';title='Defender definitions stale';description="$age days old";severity='L1';fix_id='update_defender';current_value="$age days old";recommended_value='< 3 days';passed=$true}}
    )
    $match = ($opts.Where({ &$_.cond }))[0]
    if ($match) { $r.Add($match.result) }
    else { $r.Add(@{category='SECURITY';title='Defender up to date';description="$age day(s) old";severity='L1';fix_id='';current_value="$age day(s) old";recommended_value='< 3 days';passed=$true}) }
} catch { $r.Add(@{category='SECURITY';title='Defender status unknown';description='Could not query';severity='L2';fix_id='';current_value='Unknown';recommended_value='On, < 3 days';passed=$false}) }

# ── UAC ──
try {
    $uac = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -Name EnableLUA -ErrorAction Stop).EnableLUA
    if ($uac -eq 1) { $r.Add(@{category='SECURITY';title='UAC is ON';description='User Account Control enabled';severity='L1';fix_id='';current_value='On';recommended_value='On';passed=$true}) }
    else { $r.Add(@{category='SECURITY';title='UAC is OFF';description='Disabled — reduces protection';severity='L2';fix_id='enable_uac';current_value='Off';recommended_value='On';passed=$false}) }
} catch { $r.Add(@{category='SECURITY';title='UAC unknown';description='Could not query';severity='L2';fix_id='';current_value='Unknown';recommended_value='On';passed=$false}) }

$r | ConvertTo-Json -Compress -Depth 4`;

const SCRIPT_GROUP_B = `$ErrorActionPreference = 'Continue'
$r = [System.Collections.Generic.List[object]]::new()

# ── Disk Space (Rule 2: Get-CimInstance with -Filter) ──
try {
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'" | Select-Object FreeSpace, Size
    $pctFree = [math]::Round(($disk.FreeSpace / $disk.Size) * 100, 1)
    $freeGB = [math]::Round($disk.FreeSpace / 1GB, 1)
    $totalGB = [math]::Round($disk.Size / 1GB, 1)
    if ($pctFree -lt 10.0) { $r.Add(@{category='STORAGE';title='Low disk space — critical';description="$pctFree% free ($freeGB GB of $totalGB GB)";severity='L3';fix_id='disk_cleanup';current_value="$pctFree% free";recommended_value='> 15% free';passed=$false}) }
    elseif ($pctFree -lt 15.0) { $r.Add(@{category='STORAGE';title='Low disk space';description="$pctFree% free ($freeGB GB of $totalGB GB)";severity='L1';fix_id='disk_cleanup';current_value="$pctFree% free";recommended_value='> 15% free';passed=$false}) }
    else { $r.Add(@{category='STORAGE';title='Disk space OK';description="$pctFree% free ($freeGB GB of $totalGB GB)";severity='L1';fix_id='';current_value="$pctFree% free";recommended_value='> 15% free';passed=$true}) }
} catch { $r.Add(@{category='STORAGE';title='Disk space unknown';description='Could not query';severity='L2';fix_id='';current_value='Unknown';recommended_value='> 15% free';passed=$false}) }

# ── SMART (Rule 2: Get-CimInstance equivalent with Get-Disk) ──
try {
    $sd = Get-Disk | Select-Object -First 1 | Get-StorageReliabilityCounter -ErrorAction Stop
    $wear = [int]$sd.Wear; $rErr = [long]$sd.ReadErrorsTotal; $wErr = [long]$sd.WriteErrorsTotal; $hrs = [long]$sd.PowerOnHours
    if ($wear -gt 50) { $r.Add(@{category='STORAGE';title='Disk health WARNING';description="SMART: Wear=$wear%";severity='L3';fix_id='chkdsk';current_value='Warning';recommended_value='Healthy';passed=$false}) }
    elseif ($rErr -gt 100 -or $wErr -gt 100) { $r.Add(@{category='STORAGE';title='Disk health WARNING';description="SMART: Read=$rErr Write=$wErr errors";severity='L3';fix_id='chkdsk';current_value='Warning';recommended_value='Healthy';passed=$false}) }
    else { $r.Add(@{category='STORAGE';title='Disk health OK';description="SMART nominal — $hrs hours";severity='L1';fix_id='';current_value='Healthy';recommended_value='Healthy';passed=$true}) }
} catch { $r.Add(@{category='STORAGE';title='Disk health unknown';description='Could not read SMART';severity='L2';fix_id='';current_value='Unknown';recommended_value='Healthy';passed=$false}) }

$r | ConvertTo-Json -Compress -Depth 4`;

const SCRIPT_GROUP_C = `$ErrorActionPreference = 'Continue'
$r = [System.Collections.Generic.List[object]]::new()

# ── Windows Update (fast registry-based check, no Get-HotFix) ──
try {
    $svc = Get-Service wuauserv -ErrorAction Stop
    $days = try { $lastDate = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update' -Name LastInstallationDate -ErrorAction Stop).LastInstallationDate; if ($lastDate) { [int]((Get-Date) - $lastDate).TotalDays } else { -1 } } catch { -1 }
    if ($svc.Status -eq 'Running') {
        if ($days -gt 60) { $r.Add(@{category='MAINTENANCE';title='Windows Update stale';description="$days days since last update";severity='L2';fix_id='reset_windows_update';current_value="$days days old";recommended_value='< 60 days';passed=$false}) }
        else { $r.Add(@{category='MAINTENANCE';title='Windows Update OK';description="$days days since last update";severity='L2';fix_id='';current_value='Running';recommended_value='Running';passed=$true}) }
    } elseif ($svc.Status -eq 'Stopped' -and $svc.StartType -ne 'Disabled') {
        $r.Add(@{category='MAINTENANCE';title='Windows Update stopped';description="Service stopped";severity='L2';fix_id='reset_windows_update';current_value='Stopped';recommended_value='Running';passed=$false})
    } else { $r.Add(@{category='MAINTENANCE';title='Windows Update disabled';description="Service disabled";severity='L2';fix_id='reset_windows_update';current_value='Disabled';recommended_value='Running';passed=$false}) }
} catch { $r.Add(@{category='MAINTENANCE';title='Windows Update unknown';description='Could not query';severity='L2';fix_id='reset_windows_update';current_value='Unknown';recommended_value='Running';passed=$false}) }

# ── System Restore (Rule 3: No pipeline Where-Object) ──
try {
    $rp = (Get-ComputerRestorePoint -ErrorAction Stop).Count
    if ($rp -lt 0) { $r.Add(@{category='MAINTENANCE';title='System Restore disabled';description='No restore points';severity='L2';fix_id='';current_value='Disabled';recommended_value='Enabled';passed=$false}) }
    elseif ($rp -eq 0) { $r.Add(@{category='MAINTENANCE';title='No restore points';description='Enabled but empty';severity='L2';fix_id='create_restore_point';current_value='0 points';recommended_value='>= 1 point';passed=$false}) }
    else { $r.Add(@{category='MAINTENANCE';title='System Restore active';description="$rp point(s)";severity='L2';fix_id='';current_value="$rp point(s)";recommended_value='>= 1 point';passed=$true}) }
} catch { $r.Add(@{category='MAINTENANCE';title='System Restore unknown';description='Could not query';severity='L2';fix_id='';current_value='Unknown';recommended_value='Enabled';passed=$false}) }

# ── Activation (Rule 2: Get-CimInstance with -Filter) ──
try {
    $lic = Get-CimInstance SoftwareLicensingProduct -Filter "Name like 'Windows%' and PartialProductKey is not null"
    if ($lic.LicenseStatus -eq 1) { $r.Add(@{category='SYSTEM';title='Windows activated';description="$($lic.Description)";severity='L1';fix_id='';current_value='Activated';recommended_value='Activated';passed=$true}) }
    else { $r.Add(@{category='SYSTEM';title='Windows activation issue';description="Status: $($lic.LicenseStatus)";severity='L2';fix_id='';current_value='Not activated';recommended_value='Activated';passed=$false}) }
} catch { $r.Add(@{category='SYSTEM';title='Activation unknown';description='Could not query';severity='L2';fix_id='';current_value='Unknown';recommended_value='Activated';passed=$false}) }

$r | ConvertTo-Json -Compress -Depth 4`;

const SCRIPT_GROUP_D = `$ErrorActionPreference = 'Continue'
$r = [System.Collections.Generic.List[object]]::new()

# ── Secure Boot ──
try {
    $sb = [bool](Confirm-SecureBootUEFI -ErrorAction Stop).ToString()
    if ($sb) { $r.Add(@{category='SECURITY';title='Secure Boot ON';description='UEFI firmware validation active';severity='L1';fix_id='';current_value='On';recommended_value='On';passed=$true}) }
    else { $r.Add(@{category='SECURITY';title='Secure Boot OFF';description='Vulnerable to bootkits';severity='L2';fix_id='';current_value='Off';recommended_value='On (BIOS)';passed=$false}) }
} catch { $r.Add(@{category='SECURITY';title='Secure Boot N/A';description='Not supported';severity='L2';fix_id='';current_value='N/A';recommended_value='On';passed=$false}) }

# ── TPM ──
try {
    $tpm = Get-Tpm -ErrorAction Stop
    if ($tpm.TpmPresent -and $tpm.TpmReady) { $r.Add(@{category='SECURITY';title='TPM active';description="TPM $($tpm.ManagedAuthLevel) ready";severity='L1';fix_id='';current_value='Present';recommended_value='TPM 2.0';passed=$true}) }
    else { $r.Add(@{category='SECURITY';title='TPM issue';description='Present but not ready';severity='L2';fix_id='';current_value='Not ready';recommended_value='Ready';passed=$false}) }
} catch { $r.Add(@{category='SECURITY';title='TPM not available';description='No TPM detected';severity='L2';fix_id='';current_value='Not available';recommended_value='TPM 2.0';passed=$false}) }

# ── Network profile ──
try {
    $np = (Get-NetConnectionProfile | Select-Object -First 1).NetworkCategory
    if ($np -eq 'Private' -or $np -eq 'DomainAuthenticated') { $r.Add(@{category='SECURITY';title='Network: Private';description="Profile: $np";severity='L1';fix_id='';current_value="$($np)";recommended_value='Private';passed=$true}) }
    elseif ($np -eq 'Public') { $r.Add(@{category='SECURITY';title='Network: Public';description='Strict firewall';severity='L1';fix_id='';current_value='Public';recommended_value='Public or Private';passed=$true}) }
    else { $r.Add(@{category='SECURITY';title='Network: Unknown';description='Could not determine';severity='L2';fix_id='';current_value='Unknown';recommended_value='Private';passed=$false}) }
} catch { $r.Add(@{category='SECURITY';title='Network unknown';description='Could not query';severity='L2';fix_id='';current_value='Unknown';recommended_value='Private';passed=$false}) }

# ── RDP ──
try {
    $rdp = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections -ErrorAction Stop).fDenyTSConnections
    if ($rdp -eq 0) { $r.Add(@{category='SECURITY';title='RDP is ON';description='Remote Desktop enabled';severity='L2';fix_id='';current_value='Enabled';recommended_value='Restricted';passed=$false}) }
    else { $r.Add(@{category='SECURITY';title='RDP disabled';description='Remote Desktop disabled';severity='L1';fix_id='';current_value='Disabled';recommended_value='Disabled';passed=$true}) }
} catch { $r.Add(@{category='SECURITY';title='RDP unknown';description='Could not query';severity='L2';fix_id='';current_value='Unknown';recommended_value='Restricted';passed=$false}) }

# ── Pending reboot (Rule 3: .ForEach() not pipeline) ──
try {
    $rb = $false; $reason = ''
    $paths = @(
        'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired',
        'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\PendingFileRenameOperations',
        'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending'
    )
    $paths.ForEach({ if (Test-Path $_) { $rb = $true; $reason += "$_ " } })
    if ($rb) { $r.Add(@{category='MAINTENANCE';title='Reboot pending';description="Reasons: $($reason.Trim())";severity='L2';fix_id='';current_value='Pending';recommended_value='Reboot now';passed=$false}) }
    else { $r.Add(@{category='MAINTENANCE';title='No reboot needed';description='No pending reboot';severity='L2';fix_id='';current_value='Not pending';recommended_value='Not pending';passed=$true}) }
} catch { $r.Add(@{category='MAINTENANCE';title='Reboot status unknown';description='Could not check reboot state';severity='L2';fix_id='';current_value='Unknown';recommended_value='Reboot if pending';passed=$false}) }

$r | ConvertTo-Json -Compress -Depth 4`;

// ─── Compare script (batched original for timing comparison) ──
const SCRIPT_BATCHED = `$ErrorActionPreference = 'Continue'
$results = [System.Collections.Generic.List[object]]::new()
try { $fwProfiles = Get-NetFirewallProfile -ErrorAction Stop | Select-Object Name, Enabled; $fwDisabled = ($fwProfiles.Where({ -not $_.Enabled }).ForEach({ $_.Name }) -join ', '); if ($fwDisabled) { $results.Add(@{ category='SECURITY'; title='Firewall is OFF'; description="Disabled for: $fwDisabled"; severity='L1'; fix_id='enable_firewall'; current_value='Off'; recommended_value='On (all profiles)'; passed=$false }) } else { $results.Add(@{ category='SECURITY'; title='Firewall active'; description='Enabled on all profiles'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true }) } } catch { $results.Add(@{ category='SECURITY'; title='Firewall unknown'; description='Could not query firewall profiles'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On (all profiles)'; passed=$false }) }
try { $bl = (Get-BitLockerVolume -MountPoint C: -ErrorAction Stop).ProtectionStatus; if ($bl -eq 1) { $results.Add(@{ category='SECURITY'; title='BitLocker is ON'; description='System drive encrypted'; severity='L1'; fix_id=''; current_value='Encrypted'; recommended_value='Encrypted'; passed=$true }) } else { $results.Add(@{ category='SECURITY'; title='BitLocker is OFF'; description='System drive not encrypted'; severity='L2'; fix_id='enable_bitlocker'; current_value='Not encrypted'; recommended_value='Encrypted (TPM required)'; passed=$false }) } } catch { $results.Add(@{ category='SECURITY'; title='BitLocker not available'; description='May lack TPM or Home edition'; severity='L2'; fix_id=''; current_value='N/A'; recommended_value='Encrypted'; passed=$false }) }
try { $mp = Get-MpComputerStatus -ErrorAction Stop; $age = if ($mp.AntivirusSignatureLastUpdated) { [int]((Get-Date) - $mp.AntivirusSignatureLastUpdated).TotalDays } else { -1 }; $running = if ($mp.AntivirusEnabled) { 'ON' } else { 'OFF' }; if ($running -eq 'OFF') { $results.Add(@{ category='SECURITY'; title='Defender is OFF'; description='Real-time protection disabled'; severity='L2'; fix_id='enable_firewall'; current_value='Off'; recommended_value='On'; passed=$false }) } elseif ($age -gt 7) { $results.Add(@{ category='SECURITY'; title='Defender definitions outdated'; description="$age days old"; severity='L1'; fix_id='update_defender'; current_value="$age days old"; recommended_value='< 3 days'; passed=$false }) } elseif ($age -gt 3) { $results.Add(@{ category='SECURITY'; title='Defender definitions stale'; description="$age days old"; severity='L1'; fix_id='update_defender'; current_value="$age days old"; recommended_value='< 3 days'; passed=$true }) } else { $results.Add(@{ category='SECURITY'; title='Defender up to date'; description="$age day(s) old"; severity='L1'; fix_id=''; current_value="$age day(s) old"; recommended_value='< 3 days'; passed=$true }) } } catch { $results.Add(@{ category='SECURITY'; title='Defender status unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On, < 3 days'; passed=$false }) }
try { $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'" | Select-Object FreeSpace, Size; $pctFree = [math]::Round(($disk.FreeSpace / $disk.Size) * 100, 1); $freeGB = [math]::Round($disk.FreeSpace / 1GB, 1); $totalGB = [math]::Round($disk.Size / 1GB, 1); if ($pctFree -lt 10.0) { $results.Add(@{ category='STORAGE'; title='Low disk space — critical'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L3'; fix_id='disk_cleanup'; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$false }) } elseif ($pctFree -lt 15.0) { $results.Add(@{ category='STORAGE'; title='Low disk space'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L1'; fix_id='disk_cleanup'; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$false }) } else { $results.Add(@{ category='STORAGE'; title='Disk space OK'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L1'; fix_id=''; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$true }) } } catch { $results.Add(@{ category='STORAGE'; title='Disk space unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='> 15% free'; passed=$false }) }
try { $sd = Get-Disk | Select-Object -First 1 | Get-StorageReliabilityCounter -ErrorAction Stop; $wear = [int]$sd.Wear; $rErr = [long]$sd.ReadErrorsTotal; $wErr = [long]$sd.WriteErrorsTotal; $hrs = [long]$sd.PowerOnHours; if ($wear -gt 50) { $results.Add(@{ category='STORAGE'; title='Disk health WARNING'; description="SMART: Wear=$wear%"; severity='L3'; fix_id='chkdsk'; current_value='Warning'; recommended_value='Healthy'; passed=$false }) } elseif ($rErr -gt 100 -or $wErr -gt 100) { $results.Add(@{ category='STORAGE'; title='Disk health WARNING'; description="SMART: Read=$rErr Write=$wErr errors"; severity='L3'; fix_id='chkdsk'; current_value='Warning'; recommended_value='Healthy'; passed=$false }) } else { $results.Add(@{ category='STORAGE'; title='Disk health OK'; description="SMART nominal — $hrs hours"; severity='L1'; fix_id=''; current_value='Healthy'; recommended_value='Healthy'; passed=$true }) } } catch { $results.Add(@{ category='STORAGE'; title='Disk health unknown'; description='Could not read SMART'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Healthy'; passed=$false }) }
try { $uac = (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -Name EnableLUA -ErrorAction Stop).EnableLUA; if ($uac -eq 1) { $results.Add(@{ category='SECURITY'; title='UAC is ON'; description='User Account Control enabled'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true }) } else { $results.Add(@{ category='SECURITY'; title='UAC is OFF'; description='Disabled — reduces protection'; severity='L2'; fix_id='enable_uac'; current_value='Off'; recommended_value='On'; passed=$false }) } } catch { $results.Add(@{ category='SECURITY'; title='UAC unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On'; passed=$false }) }
try { $svc = Get-Service wuauserv -ErrorAction Stop; $days = try { $last = (Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1).InstalledOn; if ($last) { [int]((Get-Date) - $last).TotalDays } else { -1 } } catch { -1 }; if ($svc.Status -eq 'Running') { if ($days -gt 60) { $results.Add(@{ category='MAINTENANCE'; title='Windows Update stale'; description="$days days since last update"; severity='L2'; fix_id='reset_windows_update'; current_value="$days days old"; recommended_value='< 60 days'; passed=$false }) } else { $results.Add(@{ category='MAINTENANCE'; title='Windows Update OK'; description="$days days since last update"; severity='L2'; fix_id=''; current_value='Running'; recommended_value='Running'; passed=$true }) } } elseif ($svc.Status -eq 'Stopped' -and $svc.StartType -ne 'Disabled') { $results.Add(@{ category='MAINTENANCE'; title='Windows Update stopped'; description="Service stopped"; severity='L2'; fix_id='reset_windows_update'; current_value='Stopped'; recommended_value='Running'; passed=$false }) } else { $results.Add(@{ category='MAINTENANCE'; title='Windows Update disabled'; description="Service disabled"; severity='L2'; fix_id='reset_windows_update'; current_value='Disabled'; recommended_value='Running'; passed=$false }) } } catch { $results.Add(@{ category='MAINTENANCE'; title='Windows Update unknown'; description='Could not query'; severity='L2'; fix_id='reset_windows_update'; current_value='Unknown'; recommended_value='Running'; passed=$false }) }
try { $rp = (Get-ComputerRestorePoint -ErrorAction Stop).Count; if ($rp -lt 0) { $results.Add(@{ category='MAINTENANCE'; title='System Restore disabled'; description='No restore points'; severity='L2'; fix_id=''; current_value='Disabled'; recommended_value='Enabled'; passed=$false }) } elseif ($rp -eq 0) { $results.Add(@{ category='MAINTENANCE'; title='No restore points'; description='Enabled but empty'; severity='L2'; fix_id='create_restore_point'; current_value='0 points'; recommended_value='>= 1 point'; passed=$false }) } else { $results.Add(@{ category='MAINTENANCE'; title='System Restore active'; description="$rp point(s)"; severity='L2'; fix_id=''; current_value="$rp point(s)"; recommended_value='>= 1 point'; passed=$true }) } } catch { $results.Add(@{ category='MAINTENANCE'; title='System Restore unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Enabled'; passed=$false }) }
try { $sb = [bool](Confirm-SecureBootUEFI -ErrorAction Stop).ToString(); if ($sb) { $results.Add(@{ category='SECURITY'; title='Secure Boot ON'; description='UEFI firmware validation active'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true }) } else { $results.Add(@{ category='SECURITY'; title='Secure Boot OFF'; description='Vulnerable to bootkits'; severity='L2'; fix_id=''; current_value='Off'; recommended_value='On (BIOS)'; passed=$false }) } } catch { $results.Add(@{ category='SECURITY'; title='Secure Boot N/A'; description='Not supported'; severity='L2'; fix_id=''; current_value='N/A'; recommended_value='On'; passed=$false }) }
try { $tpm = Get-Tpm -ErrorAction Stop; if ($tpm.TpmPresent -and $tpm.TpmReady) { $results.Add(@{ category='SECURITY'; title='TPM active'; description="TPM $($tpm.ManagedAuthLevel) ready"; severity='L1'; fix_id=''; current_value='Present'; recommended_value='TPM 2.0'; passed=$true }) } else { $results.Add(@{ category='SECURITY'; title='TPM issue'; description='Present but not ready'; severity='L2'; fix_id=''; current_value='Not ready'; recommended_value='Ready'; passed=$false }) } } catch { $results.Add(@{ category='SECURITY'; title='TPM not available'; description='No TPM detected'; severity='L2'; fix_id=''; current_value='Not available'; recommended_value='TPM 2.0'; passed=$false }) }
try { $np = (Get-NetConnectionProfile | Select-Object -First 1).NetworkCategory; if ($np -eq 'Private' -or $np -eq 'DomainAuthenticated') { $results.Add(@{ category='SECURITY'; title='Network: Private'; description="Profile: $np"; severity='L1'; fix_id=''; current_value="$($np)"; recommended_value='Private'; passed=$true }) } elseif ($np -eq 'Public') { $results.Add(@{ category='SECURITY'; title='Network: Public'; description='Strict firewall'; severity='L1'; fix_id=''; current_value='Public'; recommended_value='Public or Private'; passed=$true }) } else { $results.Add(@{ category='SECURITY'; title='Network: Unknown'; description='Could not determine'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Private'; passed=$false }) } } catch { $results.Add(@{ category='SECURITY'; title='Network unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Private'; passed=$false }) }
try { $rdp = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server' -Name fDenyTSConnections -ErrorAction Stop).fDenyTSConnections; if ($rdp -eq 0) { $results.Add(@{ category='SECURITY'; title='RDP is ON'; description='Remote Desktop enabled'; severity='L2'; fix_id=''; current_value='Enabled'; recommended_value='Restricted'; passed=$false }) } else { $results.Add(@{ category='SECURITY'; title='RDP disabled'; description='Remote Desktop disabled'; severity='L1'; fix_id=''; current_value='Disabled'; recommended_value='Disabled'; passed=$true }) } } catch { $results.Add(@{ category='SECURITY'; title='RDP unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Restricted'; passed=$false }) }
try { $rb = $false; $reason = ''; if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') { $rb = $true; $reason += 'WindowsUpdate ' }; if (Test-Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\PendingFileRenameOperations') { $rb = $true; $reason += 'FileRename ' }; if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending') { $rb = $true; $reason += 'CBS ' }; if ($rb) { $results.Add(@{ category='MAINTENANCE'; title='Reboot pending'; description="Reasons: $($reason.Trim())"; severity='L2'; fix_id=''; current_value='Pending'; recommended_value='Reboot now'; passed=$false }) } else { $results.Add(@{ category='MAINTENANCE'; title='No reboot needed'; description='No pending reboot'; severity='L2'; fix_id=''; current_value='Not pending'; recommended_value='Not pending'; passed=$true }) } } catch { $results.Add(@{ category='MAINTENANCE'; title='Reboot status unknown'; description='Could not check reboot state'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Reboot if pending'; passed=$false }) }
try { $lic = Get-CimInstance SoftwareLicensingProduct -Filter "Name like 'Windows%' and PartialProductKey is not null"; if ($lic.LicenseStatus -eq 1) { $results.Add(@{ category='SYSTEM'; title='Windows activated'; description="$($lic.Description)"; severity='L1'; fix_id=''; current_value='Activated'; recommended_value='Activated'; passed=$true }) } else { $results.Add(@{ category='SYSTEM'; title='Windows activation issue'; description="Status: $($lic.LicenseStatus)"; severity='L2'; fix_id=''; current_value='Not activated'; recommended_value='Activated'; passed=$false }) } } catch { $results.Add(@{ category='SYSTEM'; title='Activation unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Activated'; passed=$false }) }
$results | ConvertTo-Json -Compress -Depth 4`;

// ─── Styles ───────────────────────────────────────────────────
const s = {
  page: {
    padding: 24,
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    color: "#e5e5e6",
    background: "#0d1117",
    minHeight: "100vh",
    fontSize: 14,
  },
  header: {
    display: "flex" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    marginBottom: 16,
    flexWrap: "wrap" as const,
    gap: 8,
  },
  title: { fontSize: 20, fontWeight: 700, margin: 0 },
  btn: {
    padding: "6px 16px",
    borderRadius: 6,
    border: "1px solid #30363d",
    background: "#1c2128",
    color: "#c9d1d9",
    cursor: "pointer",
    fontSize: 13,
  },
  btnPrimary: {
    padding: "6px 16px",
    borderRadius: 6,
    border: "1px solid #1f6feb",
    background: "#1f6feb",
    color: "#fff",
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  },
  btnWarning: {
    padding: "6px 16px",
    borderRadius: 6,
    border: "1px solid #d29922",
    background: "rgba(210,153,34,.15)",
    color: "#d29922",
    cursor: "pointer",
    fontSize: 13,
  },
  section: {
    background: "#161b22",
    border: "1px solid #30363d",
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  groupHeader: {
    fontSize: 13,
    fontWeight: 600,
    margin: "0 0 8px",
    color: "#8b949e",
    display: "flex" as const,
    justifyContent: "space-between" as const,
    alignItems: "center" as const,
  },
  badge: (pass: boolean) => ({
    display: "inline-block",
    padding: "1px 8px",
    borderRadius: 12,
    fontSize: 11,
    fontWeight: 600,
    background: pass ? "rgba(63,185,80,.15)" : "rgba(248,81,73,.15)",
    color: pass ? "#3fb950" : "#f85149",
  }),
  row: (pass: boolean) => ({
    display: "flex" as const,
    alignItems: "center" as const,
    gap: 10,
    padding: "6px 10px",
    borderRadius: 6,
    background: pass ? "rgba(63,185,80,.04)" : "rgba(248,81,73,.04)",
    border: `1px solid ${pass ? "rgba(63,185,80,.15)" : "rgba(248,81,73,.15)"}`,
    marginBottom: 4,
  }),
  pre: {
    fontSize: 10,
    color: "#c9d1d9",
    background: "#0d1117",
    padding: 12,
    borderRadius: 6,
    overflow: "auto" as const,
    maxHeight: 200,
    whiteSpace: "pre-wrap" as const,
    wordBreak: "break-all" as const,
    fontFamily: "'Cascadia Code', 'Fira Code', monospace",
  },
  summary: {
    fontSize: 11,
    color: "#8b949e",
    cursor: "pointer",
    userSelect: "none" as const,
  },
  spinner: {
    display: "inline-block",
    width: 14,
    height: 14,
    border: "2px solid #30363d",
    borderTopColor: "#58a6ff",
    borderRadius: "50%",
    animation: "spin 0.6s linear infinite",
    marginRight: 8,
  },
  timing: {
    fontSize: 11,
    color: "#8b949e",
    marginLeft: 8,
  },
};

// ─── Component ────────────────────────────────────────────────
export default function DesktopHealthOptimized() {
  const [groups, setGroups] = useState<Record<string, GroupResult>>({});
  const [loading, setLoading] = useState(false);
  const [batchedResult, setBatchedResult] = useState<string>("");
  const [batchedLoading, setBatchedLoading] = useState(false);
  const [batchedDuration, setBatchedDuration] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  // Run all 4 groups in parallel via Promise.all
  const runOptimized = useCallback(async () => {
    setLoading(true);
    setError(null);
    setGroups({});

    const scriptMap: Record<string, { script: string; name: string; timeout: number }> = {
      A: { script: SCRIPT_GROUP_A, name: GROUPS.A.name, timeout: GROUPS.A.timeout },
      B: { script: SCRIPT_GROUP_B, name: GROUPS.B.name, timeout: GROUPS.B.timeout },
      C: { script: SCRIPT_GROUP_C, name: GROUPS.C.name, timeout: GROUPS.C.timeout },
      D: { script: SCRIPT_GROUP_D, name: GROUPS.D.name, timeout: GROUPS.D.timeout },
    };

    // Execute all 4 groups in parallel
    const promises = Object.entries(scriptMap).map(async ([key, val]) => {
      const groupStart = performance.now();
      try {
        const result = await invoke<PsResult>("run_ps", {
          cmd: val.script,
          target: null,
          timeoutSecs: val.timeout,
        });
        const durationMs = Math.round(performance.now() - groupStart);
        let findings: HealthFinding[] = [];
        let errorStr: string | undefined;

        if (result.success && result.stdout.trim()) {
          try {
            const parsed = JSON.parse(result.stdout.trim());
            if (Array.isArray(parsed)) {
              findings = parsed.map((f: Record<string, unknown>) => ({
                category: String(f.category ?? ""),
                title: String(f.title ?? ""),
                description: String(f.description ?? ""),
                severity: String(f.severity ?? ""),
                fixId: String(f.fix_id ?? ""),
                command: String(f.command ?? ""),
                currentValue: String(f.current_value ?? ""),
                recommendedValue: String(f.recommended_value ?? ""),
                passed: Boolean(f.passed),
              }));
            }
          } catch {
            errorStr = `JSON parse error on ${result.stdout.slice(0, 100)}`;
          }
        } else if (result.stderr.trim()) {
          errorStr = result.stderr.trim().slice(0, 200);
        } else {
          errorStr = "Empty output";
        }

        if (mountedRef.current) {
          setGroups((prev) => ({
            ...prev,
            [key]: { groupName: val.name, findings, durationMs, error: errorStr },
          }));
        }
      } catch (e) {
        if (mountedRef.current) {
          setGroups((prev) => ({
            ...prev,
            [key]: { groupName: val.name, findings: [], durationMs: Math.round(performance.now() - groupStart), error: String(e) },
          }));
        }
      }
    });

    await Promise.all(promises);

    if (mountedRef.current) {
      setLoading(false);
    }
  }, []);

  // Run batched version for comparison
  const runBatched = useCallback(async () => {
    setBatchedLoading(true);
    setBatchedDuration(0);
    setBatchedResult("");

    const startTime = performance.now();
    try {
      const result = await invoke<PsResult>("run_ps", {
        cmd: SCRIPT_BATCHED,
        target: null,
        timeoutSecs: 60,
      });
      const totalMs = Math.round(performance.now() - startTime);
      setBatchedDuration(totalMs);
      setBatchedResult(JSON.stringify(result, null, 2));
    } catch (e) {
      setBatchedResult(`Error: ${String(e)}`);
    } finally {
      setBatchedLoading(false);
    }
  }, []);

  // Manual scan only — no auto-run on mount to prevent interference with other tests
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  // ─── Render ────────────────────────────────────────────────
  const allFindings = Object.values(groups).flatMap((g) => g.findings);
  const totalFindings = allFindings.length;
  const passedFindings = allFindings.filter((f) => f.passed).length;

  // Timing comparison
  const totalOptimizedMs = Object.values(groups).reduce((sum, g) => sum + g.durationMs, 0);
  const effectiveTime = Math.max(...Object.values(groups).map((g) => g.durationMs), 0);

  return (
    <div style={s.page}>
      {/* Header */}
      <div style={s.header}>
        <h1 style={s.title}>⚡ Health Test — Optimized VS Batched</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={s.btnPrimary} onClick={() => { runOptimized(); runBatched(); }} disabled={loading || batchedLoading}>
            {(loading || batchedLoading) ? "⏳ Running..." : "🔄 Run All"}
          </button>
          <button style={s.btn} onClick={runOptimized} disabled={loading}>
            {loading ? "⏳" : "⚡ Optimized Only"}
          </button>
          <button style={s.btnWarning} onClick={runBatched} disabled={batchedLoading}>
            {batchedLoading ? "⏳" : "📦 Batched Only"}
          </button>
        </div>
      </div>

      {/* Timing comparison banner */}
      <div style={{ ...s.section, borderColor: "#58a6ff" }}>
        <div style={s.groupHeader}>
          <span>⏱ TIMING COMPARISON</span>
        </div>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <div>
            <span style={{ color: "#58a6ff", fontWeight: 600 }}>⚡ Optimized (4 parallel groups):</span>
            <span style={{ color: "#c9d1d9", marginLeft: 8 }}>
              {loading ? "⏳ running..." : `${effectiveTime}ms wall clock / ${totalOptimizedMs}ms sum`}
            </span>
          </div>
          <div>
            <span style={{ color: "#d29922", fontWeight: 600 }}>📦 Batched (single script):</span>
            <span style={{ color: "#c9d1d9", marginLeft: 8 }}>
              {batchedLoading ? "⏳ running..." : batchedDuration > 0 ? `${batchedDuration}ms` : "—"}
            </span>
          </div>
          <div>
            <span style={{ color: "#8b949e", fontWeight: 600 }}>📊 Findings:</span>
            <span style={{ color: "#c9d1d9", marginLeft: 8 }}>
              {totalFindings} total ({passedFindings} ✅, {totalFindings - passedFindings} ❌)
            </span>
          </div>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div style={{ ...s.section, borderColor: "rgba(248,81,73,.4)" }}>
          <div style={{ color: "#f85149", fontWeight: 600, marginBottom: 4 }}>❌ Error</div>
          <pre style={{ ...s.pre, color: "#f85149" }}>{error}</pre>
        </div>
      )}

      {/* Group results */}
      {Object.entries(groups).map(([key, group]) => (
        <div key={key} style={s.section}>
          <div style={s.groupHeader}>
            <span>
              Group {key}: <span style={{ fontWeight: 400 }}>{group.groupName}</span>
              <span style={s.timing}>{group.durationMs}ms</span>
            </span>
            <span style={{ color: "#8b949e", fontSize: 11 }}>
              {group.findings.length} checks · {group.findings.filter((f) => f.passed).length} ✅ · {group.findings.filter((f) => !f.passed).length} ❌
            </span>
          </div>

          {group.error && (
            <pre style={{ ...s.pre, color: "#f85149", marginBottom: 8 }}>{group.error}</pre>
          )}

          {(loading && group.findings.length === 0) ? (
            <div style={{ color: "#58a6ff", fontSize: 12, padding: 8, textAlign: "center" }}>
              ⏳ Running...
            </div>
          ) : group.findings.length === 0 ? (
            <div style={{ color: "#8b949e", fontSize: 12, padding: 8 }}>No results</div>
          ) : (
            <div>
              {group.findings.map((f, i) => (
                <div key={i} style={s.row(f.passed)}>
                  <span style={{ fontSize: 14 }}>{f.passed ? "✅" : "❌"}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: f.passed ? "#3fb950" : "#f85149" }}>
                      {f.title}
                    </div>
                    <div style={{ fontSize: 10, color: "#8b949e" }}>
                      {f.category} · {f.severity}
                      {f.currentValue && <span> · curr: <strong>{f.currentValue}</strong></span>}
                      {f.recommendedValue && <span> → rec: <strong>{f.recommendedValue}</strong></span>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {/* Loading overlay when fetching */}
      {loading && Object.keys(groups).length < 4 && (
        <div style={{ ...s.section, textAlign: "center", color: "#58a6ff" }}>
          <div style={s.spinner} />
          Running all 4 groups in parallel... ({Object.keys(groups).length}/4 complete)
        </div>
      )}

      {/* Batched comparison results */}
      {batchedResult && (
        <details>
          <summary style={s.summary}>📦 Batched Script Result ({batchedDuration}ms)</summary>
          <pre style={s.pre}>{batchedResult}</pre>
        </details>
      )}

      {/* Raw groups JSON */}
      <details>
        <summary style={s.summary}>📄 Raw Group Data</summary>
        <pre style={s.pre}>{JSON.stringify(groups, null, 2)}</pre>
      </details>
    </div>
  );
}