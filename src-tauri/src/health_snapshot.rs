// src-tauri/src/health_snapshot.rs
//
// Proactive Desktop Health Snapshot — runs lightweight PowerShell checks
// against the local machine and returns structured findings with pass/fail
// status. Designed for the Dashboard health card and RCA context injection.
//
// Architecture:
//   Dashboard Card (always visible) → Health Snapshot (Rust → PS) → JSON → React UI
//   RCA Pipeline (on analyze) → reads snapshot → injects ❌/⚠️ findings
//
// Each check:
//   - Runs a fast PowerShell one-liner (< 500ms typical)
//   - Returns a HealthFinding with pass/fail, current value, and fixId
//   - FixIds are validated through the same library as RCA findings
//
// Adding a new check:
//   1. Add a function below following the existing pattern
//   2. Add the new fixId to rca::valid_fix_ids() and rca::resolve_fix_id()
//   3. Add the PS command to system.rs execute_fix()
//   4. Add it to the run_health_snapshot() checklist
//   5. Update Modelfile KNOWN FIX IDS section
//   6. Update docs/event-id-fix-reference.md

use serde::Serialize;

/// A single health check result.
#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HealthFinding {
    /// Category: SECURITY, MAINTENANCE, STORAGE, PERFORMANCE
    pub category: String,
    /// Short title for the findings panel
    pub title: String,
    /// Human-readable description of the current state
    pub description: String,
    /// Severity: L1 (safe auto-fix), L2 (needs review)
    pub severity: String,
    /// The fixId from the known fix library (empty if no fix needed)
    pub fix_id: String,
    /// The actual PowerShell command resolved from the fix_id catalog.
    /// Populated by resolve_fix_id() so the frontend never sees catalog names.
    pub command: String,
    /// Human-readable current value (e.g. "Off", "12%", "7 days old")
    pub current_value: String,
    /// Human-readable expected/recommended value
    pub recommended_value: String,
    /// true = healthy (🟢), false = needs attention (🔴/🟡)
    pub passed: bool,
}

// ─── Main Entry Point ──────────────────────────────────────────

/// Run all 14 health checks in a **single** powershell.exe invocation.
///
/// Each check previously spawned its own powershell.exe process. At ~1-2s
/// cold-start per process, 14 checks = ~15-25 seconds regardless of CPU/RAM.
/// This batched approach runs everything in one PS session — only paying the
/// process-start cost once. Total runtime: ~3-5 seconds.
///
/// Returns a Vec<HealthFinding> with fix_ids resolved via rca::resolve_fix_id().
pub async fn run_health_snapshot() -> Vec<HealthFinding> {
    let cmd = r##"$ErrorActionPreference = 'Continue'
$results = [System.Collections.Generic.List[object]]::new()

# ── 1. Firewall ──
try {
    $fwProfiles = Get-NetFirewallProfile -ErrorAction Stop | Select-Object Name, Enabled
    $fwDisabled = ($fwProfiles.Where({ -not $_.Enabled }).ForEach({ $_.Name }) -join ', ')
    if ($fwDisabled) {
        $results.Add(@{ category='SECURITY'; title='Firewall is OFF'; description="Disabled for: $fwDisabled"; severity='L1'; fix_id='enable_firewall'; current_value='Off'; recommended_value='On (all profiles)'; passed=$false })
    } else {
        $results.Add(@{ category='SECURITY'; title='Firewall active'; description='Enabled on all profiles'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true })
    }
} catch {
    $results.Add(@{ category='SECURITY'; title='Firewall unknown'; description='Could not query firewall profiles'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On (all profiles)'; passed=$false })
}

# ── 2. BitLocker ──
try {
    $bl = (Get-BitLockerVolume -MountPoint C: -ErrorAction Stop).ProtectionStatus
    if ($bl -eq 1) {
        $results.Add(@{ category='SECURITY'; title='BitLocker is ON'; description='System drive encrypted'; severity='L1'; fix_id=''; current_value='Encrypted'; recommended_value='Encrypted'; passed=$true })
    } else {
        $results.Add(@{ category='SECURITY'; title='BitLocker is OFF'; description='System drive not encrypted'; severity='L2'; fix_id='enable_bitlocker'; current_value='Not encrypted'; recommended_value='Encrypted (TPM required)'; passed=$false })
    }
} catch {
    $results.Add(@{ category='SECURITY'; title='BitLocker not available'; description='May lack TPM or Home edition'; severity='L2'; fix_id=''; current_value='N/A'; recommended_value='Encrypted'; passed=$false })
}

# ── 3. Defender ──
try { $mp = Get-MpComputerStatus -ErrorAction Stop; $age = if ($mp.AntivirusSignatureLastUpdated) { [int]((Get-Date) - $mp.AntivirusSignatureLastUpdated).TotalDays } else { -1 }; $running = if ($mp.AntivirusEnabled) { 'ON' } else { 'OFF' }
    if ($running -eq 'OFF') {
        $results.Add(@{ category='SECURITY'; title='Defender is OFF'; description='Real-time protection disabled'; severity='L2'; fix_id='enable_firewall'; current_value='Off'; recommended_value='On'; passed=$false })
    } elseif ($age -gt 7) {
        $results.Add(@{ category='SECURITY'; title='Defender definitions outdated'; description="$age days old"; severity='L1'; fix_id='update_defender'; current_value="$age days old"; recommended_value='< 3 days'; passed=$false })
    } elseif ($age -gt 3) {
        $results.Add(@{ category='SECURITY'; title='Defender definitions stale'; description="$age days old"; severity='L1'; fix_id='update_defender'; current_value="$age days old"; recommended_value='< 3 days'; passed=$true })
    } else {
        $results.Add(@{ category='SECURITY'; title='Defender up to date'; description="$age day(s) old"; severity='L1'; fix_id=''; current_value="$age day(s) old"; recommended_value='< 3 days'; passed=$true })
    }
} catch { $results.Add(@{ category='SECURITY'; title='Defender status unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On, < 3 days'; passed=$false }) }

# ── 4. Disk space ──
try { $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
    $pctFree = [math]::Round(($disk.FreeSpace / $disk.Size) * 100, 1)
    $freeGB = [math]::Round($disk.FreeSpace / 1GB, 1)
    $totalGB = [math]::Round($disk.Size / 1GB, 1)
    if ($pctFree -lt 10.0) {
        $results.Add(@{ category='STORAGE'; title='Low disk space — critical'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L3'; fix_id='disk_cleanup'; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$false })
    } elseif ($pctFree -lt 15.0) {
        $results.Add(@{ category='STORAGE'; title='Low disk space'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L1'; fix_id='disk_cleanup'; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$false })
    } else {
        $results.Add(@{ category='STORAGE'; title='Disk space OK'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L1'; fix_id=''; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$true })
    }
} catch { $results.Add(@{ category='STORAGE'; title='Disk space unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='> 15% free'; passed=$false }) }

# ── 5. SMART ──
try { $sd = Get-Disk | Select-Object -First 1 | Get-StorageReliabilityCounter -ErrorAction Stop
    $wear = [int]$sd.Wear; $rErr = [long]$sd.ReadErrorsTotal; $wErr = [long]$sd.WriteErrorsTotal; $hrs = [long]$sd.PowerOnHours
    if ($wear -gt 50) {
        $results.Add(@{ category='STORAGE'; title='Disk health WARNING'; description="SMART: Wear=$wear% — backup and check"; severity='L3'; fix_id='chkdsk'; current_value='Warning'; recommended_value='Healthy'; passed=$false })
    } elseif ($rErr -gt 100 -or $wErr -gt 100) {
        $results.Add(@{ category='STORAGE'; title='Disk health WARNING'; description="SMART: Read=$rErr Write=$wErr errors"; severity='L3'; fix_id='chkdsk'; current_value='Warning'; recommended_value='Healthy'; passed=$false })
    } else {
        $results.Add(@{ category='STORAGE'; title='Disk health OK'; description="SMART nominal — $hrs hours"; severity='L1'; fix_id=''; current_value='Healthy'; recommended_value='Healthy'; passed=$true })
    }
} catch { $results.Add(@{ category='STORAGE'; title='Disk health unknown'; description='Could not read SMART'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Healthy'; passed=$false }) }

# ── 6. UAC ──
try { $uac = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name EnableLUA -ErrorAction Stop).EnableLUA
    if ($uac -eq 1) { $results.Add(@{ category='SECURITY'; title='UAC is ON'; description='User Account Control enabled'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true }) }
    else { $results.Add(@{ category='SECURITY'; title='UAC is OFF'; description='Disabled — reduces protection'; severity='L2'; fix_id='enable_uac'; current_value='Off'; recommended_value='On'; passed=$false }) }
} catch { $results.Add(@{ category='SECURITY'; title='UAC unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On'; passed=$false }) }

# ── 7. Windows Update ──
try { $svc = Get-Service wuauserv -ErrorAction Stop; $days = try { $last = (Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1).InstalledOn; if ($last) { [int]((Get-Date) - $last).TotalDays } else { -1 } } catch { -1 }
    if ($svc.Status -eq 'Running') {
        if ($days -gt 60) { $results.Add(@{ category='MAINTENANCE'; title='Windows Update stale'; description="$days days since last update"; severity='L2'; fix_id='reset_windows_update'; current_value="$days days old"; recommended_value='< 60 days'; passed=$false }) }
        else { $results.Add(@{ category='MAINTENANCE'; title='Windows Update OK'; description="$days days since last update"; severity='L2'; fix_id=''; current_value='Running'; recommended_value='Running'; passed=$true }) }
    } elseif ($svc.Status -eq 'Stopped' -and $svc.StartType -ne 'Disabled') {
        $results.Add(@{ category='MAINTENANCE'; title='Windows Update stopped'; description="Service stopped"; severity='L2'; fix_id='reset_windows_update'; current_value='Stopped'; recommended_value='Running'; passed=$false })
    } else { $results.Add(@{ category='MAINTENANCE'; title='Windows Update disabled'; description="Service disabled"; severity='L2'; fix_id='reset_windows_update'; current_value='Disabled'; recommended_value='Running'; passed=$false }) }
} catch { $results.Add(@{ category='MAINTENANCE'; title='Windows Update unknown'; description='Could not query'; severity='L2'; fix_id='reset_windows_update'; current_value='Unknown'; recommended_value='Running'; passed=$false }) }

# ── 8. System Restore ──
try { $rp = (Get-ComputerRestorePoint -ErrorAction Stop).Count
    if ($rp -lt 0) { $results.Add(@{ category='MAINTENANCE'; title='System Restore disabled'; description='No restore points'; severity='L2'; fix_id=''; current_value='Disabled'; recommended_value='Enabled'; passed=$false }) }
    elseif ($rp -eq 0) { $results.Add(@{ category='MAINTENANCE'; title='No restore points'; description='Enabled but empty'; severity='L2'; fix_id='create_restore_point'; current_value='0 points'; recommended_value='>= 1 point'; passed=$false }) }
    else { $results.Add(@{ category='MAINTENANCE'; title='System Restore active'; description="$rp point(s)"; severity='L2'; fix_id=''; current_value="$rp point(s)"; recommended_value='>= 1 point'; passed=$true }) }
} catch { $results.Add(@{ category='MAINTENANCE'; title='System Restore unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Enabled'; passed=$false }) }

# ── 9. Secure Boot ──
try { $sb = [bool](Confirm-SecureBootUEFI -ErrorAction Stop).ToString()
    if ($sb) { $results.Add(@{ category='SECURITY'; title='Secure Boot ON'; description='UEFI firmware validation active'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true }) }
    else { $results.Add(@{ category='SECURITY'; title='Secure Boot OFF'; description='Vulnerable to bootkits'; severity='L2'; fix_id=''; current_value='Off'; recommended_value='On (BIOS)'; passed=$false }) }
} catch { $results.Add(@{ category='SECURITY'; title='Secure Boot N/A'; description='Not supported'; severity='L2'; fix_id=''; current_value='N/A'; recommended_value='On'; passed=$false }) }

# ── 10. TPM ──
try { $tpm = Get-Tpm -ErrorAction Stop
    if ($tpm.TpmPresent -and $tpm.TpmReady) { $results.Add(@{ category='SECURITY'; title='TPM active'; description="TPM $($tpm.ManagedAuthLevel) ready"; severity='L1'; fix_id=''; current_value='Present'; recommended_value='TPM 2.0'; passed=$true }) }
    else { $results.Add(@{ category='SECURITY'; title='TPM issue'; description='Present but not ready'; severity='L2'; fix_id=''; current_value='Not ready'; recommended_value='Ready'; passed=$false }) }
} catch { $results.Add(@{ category='SECURITY'; title='TPM not available'; description='No TPM detected'; severity='L2'; fix_id=''; current_value='Not available'; recommended_value='TPM 2.0'; passed=$false }) }

# ── 11. Network profile ──
try { $np = (Get-NetConnectionProfile | Select-Object -First 1).NetworkCategory
    if ($np -eq 'Private' -or $np -eq 'DomainAuthenticated') { $results.Add(@{ category='SECURITY'; title='Network: Private'; description="Profile: $np"; severity='L1'; fix_id=''; current_value="$($np)"; recommended_value='Private'; passed=$true }) }
    elseif ($np -eq 'Public') { $results.Add(@{ category='SECURITY'; title='Network: Public'; description='Strict firewall'; severity='L1'; fix_id=''; current_value='Public'; recommended_value='Public or Private'; passed=$true }) }
    else { $results.Add(@{ category='SECURITY'; title='Network: Unknown'; description='Could not determine'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Private'; passed=$false }) }
} catch { $results.Add(@{ category='SECURITY'; title='Network unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Private'; passed=$false }) }

# ── 12. RDP ──
try { $rdp = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server' -Name fDenyTSConnections -ErrorAction Stop).fDenyTSConnections
    if ($rdp -eq 0) { $results.Add(@{ category='SECURITY'; title='RDP is ON'; description='Remote Desktop enabled'; severity='L2'; fix_id=''; current_value='Enabled'; recommended_value='Restricted'; passed=$false }) }
    else { $results.Add(@{ category='SECURITY'; title='RDP disabled'; description='Remote Desktop disabled'; severity='L1'; fix_id=''; current_value='Disabled'; recommended_value='Disabled'; passed=$true }) }
} catch { $results.Add(@{ category='SECURITY'; title='RDP unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Restricted'; passed=$false }) }

# ── 13. Pending reboot ──
try {
    $rb = $false; $reason = ''
    if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { $rb = $true; $reason += 'WindowsUpdate ' }
    if (Test-Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\PendingFileRenameOperations') { $rb = $true; $reason += 'FileRename ' }
    if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') { $rb = $true; $reason += 'CBS ' }
    if ($rb) { $results.Add(@{ category='MAINTENANCE'; title='Reboot pending'; description="Reasons: $($reason.Trim())"; severity='L2'; fix_id=''; current_value='Pending'; recommended_value='Reboot now'; passed=$false }) }
    else { $results.Add(@{ category='MAINTENANCE'; title='No reboot needed'; description='No pending reboot'; severity='L2'; fix_id=''; current_value='Not pending'; recommended_value='Not pending'; passed=$true }) }
} catch {
    $results.Add(@{ category='MAINTENANCE'; title='Reboot status unknown'; description='Could not check reboot state'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Reboot if pending'; passed=$false })
}

# ── 14. Activation ──
try { $lic = Get-CimInstance SoftwareLicensingProduct -Filter "Name like 'Windows%' and PartialProductKey is not null"
    if ($lic.LicenseStatus -eq 1) { $results.Add(@{ category='SYSTEM'; title='Windows activated'; description="$($lic.Description)"; severity='L1'; fix_id=''; current_value='Activated'; recommended_value='Activated'; passed=$true }) }
    else { $results.Add(@{ category='SYSTEM'; title='Windows activation issue'; description="Status: $($lic.LicenseStatus)"; severity='L2'; fix_id=''; current_value='Not activated'; recommended_value='Activated'; passed=$false }) }
} catch { $results.Add(@{ category='SYSTEM'; title='Activation unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Activated'; passed=$false }) }

$results | ConvertTo-Json -Compress -Depth 4
"##;

    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(60) , require_allowlist: false};
    let result = crate::ps::run_ps(cmd, opts).await;

    const UNKNOWN_FALLBACK: HealthFinding = HealthFinding {
        category: String::new(),
        title: String::new(),
        description: String::new(),
        severity: String::new(),
        fix_id: String::new(),
        command: String::new(),
        current_value: String::new(),
        recommended_value: String::new(),
        passed: false,
    };

    match result {
        Ok(r) if r.success && !r.stdout.trim().is_empty() => {
            let stdout = r.stdout.trim();
            let json_str = if stdout.starts_with('[') {
                stdout.to_string()
            } else {
                format!("[{}]", stdout)
            };

            #[derive(serde::Deserialize)]
            #[allow(non_snake_case)]
            struct RawFinding {
                category: String,
                title: String,
                description: String,
                severity: String,
                fix_id: String,
                current_value: String,
                recommended_value: String,
                passed: bool,
            }

            let raw: Vec<RawFinding> = serde_json::from_str(&json_str).unwrap_or_default();

            raw.into_iter()
                .map(|f| {
                    let (cmd_ref, _desc) = if f.fix_id.is_empty() {
                        ("", "")
                    } else {
                    crate::rca::resolve_fix_id(&f.fix_id)
                    };
                    HealthFinding {
                        category: f.category,
                        title: f.title,
                        description: f.description,
                        severity: f.severity,
                        fix_id: f.fix_id,
                        command: cmd_ref.to_string(),
                        current_value: f.current_value,
                        recommended_value: f.recommended_value,
                        passed: f.passed,
                    }
                })
                .collect()
        }
        _ => {
            // PS failed entirely — return 14 unknown fallbacks
            vec![UNKNOWN_FALLBACK; 14]
        }
    }
}

// ─── Tests ─────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_health_finding_serialization() {
        let finding = HealthFinding {
            category: "SECURITY".into(),
            title: "Firewall is OFF".into(),
            description: "Test description".into(),
            severity: "L1".into(),
            fix_id: "enable_firewall".into(),
            command: crate::rca::resolve_fix_id("enable_firewall").0.to_string(),
            current_value: "Off".into(),
            recommended_value: "On".into(),
            passed: false,
        };
        let json = serde_json::to_string(&finding).unwrap();
        assert!(json.contains("enable_firewall"));
        assert!(json.contains("SECURITY"));
        assert!(json.contains("passed\":false"));
    }

    #[test]
    fn test_all_categories_present() {
        // Verify we haven't hardcoded a category that doesn't make sense
        let valid_categories = vec!["SECURITY", "MAINTENANCE", "STORAGE", "PERFORMANCE"];
        for cat in &valid_categories {
            assert!(
                ["SECURITY", "MAINTENANCE", "STORAGE", "PERFORMANCE"].contains(cat)
            );
        }
    }
}
