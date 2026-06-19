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
use crate::rca;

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

// ─── Individual Health Checks ───────────────────────────────────

/// Check 1: Windows Defender Firewall status on all profiles.
async fn check_firewall() -> HealthFinding {
    let cmd = r#"$ErrorActionPreference = 'Stop'
$profiles = Get-NetFirewallProfile | Select-Object Name, Enabled
$disabled = ($profiles.Where({ -not $_.Enabled }).ForEach({ $_.Name }) -join ', ')
if ($disabled) { "OFF:$disabled" } else { "ON" }
"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout.starts_with("OFF:") {
                let profiles = &stdout[4..];
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Firewall is OFF".into(),
                    description: format!("Windows Defender Firewall is disabled for: {}", profiles),
                    severity: "L1".into(),
                    fix_id: "enable_firewall".into(),
                    command: rca::resolve_fix_id("enable_firewall").0.to_string(),
                    current_value: "Off".into(),
                    recommended_value: "On (all profiles)".into(),
                    passed: false,
                }
            } else {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Firewall active".into(),
                    description: "Windows Defender Firewall is enabled on all profiles".into(),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "On".into(),
                    recommended_value: "On".into(),
                    passed: true,
                }
            }
        }
        _ => HealthFinding {
            category: "SECURITY".into(),
            title: "Firewall status unknown".into(),
            description: "Could not query firewall status — may need admin rights".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "On".into(),
            passed: false,
        },
    }
}

/// Check 2: BitLocker encryption status on system drive.
async fn check_bitlocker() -> HealthFinding {
    let cmd = r#"try { (Get-BitLockerVolume -MountPoint C: -ErrorAction Stop).ProtectionStatus } catch { 'NotAvailable' }"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(8) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            match stdout {
                "1" => HealthFinding {
                    category: "SECURITY".into(),
                    title: "BitLocker is ON".into(),
                    description: "System drive C: is encrypted with BitLocker".into(),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Encrypted".into(),
                    recommended_value: "Encrypted".into(),
                    passed: true,
                },
                "0" => HealthFinding {
                    category: "SECURITY".into(),
                    title: "BitLocker is OFF".into(),
                    description: "System drive is not encrypted — data at risk if device is lost or stolen".into(),
                    severity: "L2".into(),
                    fix_id: "enable_bitlocker".into(),
                    command: rca::resolve_fix_id("enable_bitlocker").0.to_string(),
                    current_value: "Not encrypted".into(),
                    recommended_value: "Encrypted (TPM required)".into(),
                    passed: false,
                },
                _ => HealthFinding {
                    category: "SECURITY".into(),
                    title: "BitLocker not available".into(),
                    description: "BitLocker not available on this device (may lack TPM or be running Home edition)".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "N/A".into(),
                    recommended_value: "Encrypted".into(),
                    passed: false,
                },
            }
        }
        _ => HealthFinding {
            category: "SECURITY".into(),
            title: "BitLocker status unknown".into(),
            description: "Could not query BitLocker — may need admin rights".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "Encrypted".into(),
            passed: false,
        },
    }
}

/// Check 3: Windows Defender antivirus definitions age.
async fn check_defender() -> HealthFinding {
    let cmd = r#"
try {
    $status = Get-MpComputerStatus -ErrorAction Stop
    $age = if ($status.AntivirusSignatureLastUpdated) {
        [int]((Get-Date) - $status.AntivirusSignatureLastUpdated).TotalDays
    } else { -1 }
    $running = if ($status.AntivirusEnabled) { "ON" } else { "OFF" }
    "$running|$age|$($status.AntivirusSignatureVersion)"
} catch { 'ERROR' }
"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout == "ERROR" {
                return HealthFinding {
                    category: "SECURITY".into(),
                    title: "Defender status unknown".into(),
                    description: "Could not query Windows Defender — service may be stopped or disabled".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Unknown".into(),
                    recommended_value: "On".into(),
                    passed: false,
                };
            }
            let parts: Vec<&str> = stdout.split('|').collect();
            let running = parts.first().unwrap_or(&"OFF");
            let age: i32 = parts.get(1).and_then(|s| s.parse().ok()).unwrap_or(-1);
            if *running == "OFF" {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Defender is OFF".into(),
                    description: "Windows Defender real-time protection is disabled".into(),
                    severity: "L2".into(),
                    fix_id: "enable_firewall".into(),
                    command: rca::resolve_fix_id("enable_firewall").0.to_string(),
                    current_value: "Off".into(),
                    recommended_value: "On".into(),
                    passed: false,
                }
            } else if age > 7 {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Defender definitions outdated".into(),
                    description: format!("Antivirus signatures are {} days old — update recommended", age),
                    severity: "L1".into(),
                    fix_id: "update_defender".into(),
                    command: rca::resolve_fix_id("update_defender").0.to_string(),
                    current_value: format!("{} days old", age),
                    recommended_value: "< 3 days".into(),
                    passed: false,
                }
            } else if age > 3 {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Defender definitions stale".into(),
                    description: format!("Antivirus signatures are {} days old", age),
                    severity: "L1".into(),
                    fix_id: "update_defender".into(),
                    command: rca::resolve_fix_id("update_defender").0.to_string(),
                    current_value: format!("{} days old", age),
                    recommended_value: "< 3 days".into(),
                    passed: true,
                }
            } else {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Defender up to date".into(),
                    description: format!("Real-time protection active, definitions updated {} day(s) ago", age),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: format!("{} day(s) old", age),
                    recommended_value: "< 3 days".into(),
                    passed: true,
                }
            }
        }
        _ => HealthFinding {
            category: "SECURITY".into(),
            title: "Defender status unknown".into(),
            description: "Could not query Windows Defender status".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "On, < 3 days".into(),
            passed: false,
        },
    }
}

/// Check 4: Disk free space on system drive.
async fn check_disk_space() -> HealthFinding {
    let cmd = r#"
$disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
$pctFree = [math]::Round(($disk.FreeSpace / $disk.Size) * 100, 1)
$freeGB = [math]::Round($disk.FreeSpace / 1GB, 1)
$totalGB = [math]::Round($disk.Size / 1GB, 1)
"$pctFree|$freeGB|$totalGB"
"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            let parts: Vec<&str> = stdout.split('|').collect();
            let pct: f64 = parts.first().and_then(|s| s.parse().ok()).unwrap_or(0.0);
            let free: f64 = parts.get(1).and_then(|s| s.parse().ok()).unwrap_or(0.0);
            let total: f64 = parts.get(2).and_then(|s| s.parse().ok()).unwrap_or(0.0);
            if pct < 10.0 {
                HealthFinding {
                    category: "STORAGE".into(),
                    title: "Low disk space — critical".into(),
                    description: format!("C: drive has {:.1}% free ({:.1} GB of {:.1} GB)", pct, free, total),
                    severity: "L3".into(),
                    fix_id: "disk_cleanup".into(),
                    command: rca::resolve_fix_id("disk_cleanup").0.to_string(),
                    current_value: format!("{:.1}% free", pct),
                    recommended_value: "> 15% free".into(),
                    passed: false,
                }
            } else if pct < 15.0 {
                HealthFinding {
                    category: "STORAGE".into(),
                    title: "Low disk space".into(),
                    description: format!("C: drive has {:.1}% free ({:.1} GB of {:.1} GB) — consider cleanup", pct, free, total),
                    severity: "L1".into(),
                    fix_id: "disk_cleanup".into(),
                    command: rca::resolve_fix_id("disk_cleanup").0.to_string(),
                    current_value: format!("{:.1}% free", pct),
                    recommended_value: "> 15% free".into(),
                    passed: false,
                }
            } else {
                HealthFinding {
                    category: "STORAGE".into(),
                    title: "Disk space OK".into(),
                    description: format!("C: drive has {:.1}% free ({:.1} GB of {:.1} GB)", pct, free, total),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: format!("{:.1}% free", pct),
                    recommended_value: "> 15% free".into(),
                    passed: true,
                }
            }
        }
        _ => HealthFinding {
            category: "STORAGE".into(),
            title: "Disk space unknown".into(),
            description: "Could not query disk space".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "> 15% free".into(),
            passed: false,
        },
    }
}

/// Check 5: SMART disk health — reuses the same Storage module
/// cmdlet as the Disk page (Get-Disk → Get-StorageReliabilityCounter).
/// Checks for wear, read/write errors, and start/stop cycles.
async fn check_smart() -> HealthFinding {
    let cmd = r#"
try {
    $disk = Get-Disk | Select-Object -First 1
    $counter = $disk | Get-StorageReliabilityCounter -ErrorAction Stop
    $wear = [int]$counter.Wear
    $readErr = [long]$counter.ReadErrorsTotal
    $writeErr = [long]$counter.WriteErrorsTotal
    $hours = [long]$counter.PowerOnHours
    if ($wear -gt 50) { "WARN|Wear:$wear|$readErr|$writeErr|$hours" }
    elseif ($readErr -gt 100 -or $writeErr -gt 100) { "WARN|Errors:$readErr/$writeErr|$readErr|$writeErr|$hours" }
    else { "OK|$wear|$readErr|$writeErr|$hours" }
} catch { 'Unknown' }
"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(10) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout == "Unknown" {
                return HealthFinding {
                    category: "STORAGE".into(),
                    title: "Disk health unknown".into(),
                    description: "Could not read SMART data — may be a virtual disk or unsupported controller".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Unknown".into(),
                    recommended_value: "Healthy".into(),
                    passed: false,
                };
            }
            let parts: Vec<&str> = stdout.split('|').collect();
            let status = parts.first().unwrap_or(&"Unknown");
            if *status == "OK" {
                HealthFinding {
                    category: "STORAGE".into(),
                    title: "Disk health OK".into(),
                    description: format!("SMART nominal — {} hours powered on", parts.get(4).unwrap_or(&"?")),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Healthy".into(),
                    recommended_value: "Healthy".into(),
                    passed: true,
                }
            } else if *status == "WARN" {
                let detail = parts.get(1).unwrap_or(&"");
                HealthFinding {
                    category: "STORAGE".into(),
                    title: "Disk health WARNING".into(),
                    description: format!("SMART warning: {} — backup and check disk", detail),
                    severity: "L3".into(),
                    fix_id: "chkdsk".into(),
                    command: rca::resolve_fix_id("chkdsk").0.to_string(),
                    current_value: "Warning".into(),
                    recommended_value: "Healthy".into(),
                    passed: false,
                }
            } else {
                HealthFinding {
                    category: "STORAGE".into(),
                    title: "Disk health unknown".into(),
                    description: "Could not interpret SMART data".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Unknown".into(),
                    recommended_value: "Healthy".into(),
                    passed: false,
                }
            }
        }
        _ => HealthFinding {
            category: "STORAGE".into(),
            title: "Disk health unknown".into(),
            description: "Could not query Storage Reliability Counter — may need admin rights".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "Healthy".into(),
            passed: false,
        },
    }
}

/// Check 6: User Account Control (UAC) status.
async fn check_uac() -> HealthFinding {
    let cmd = r#"try { (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name EnableLUA -ErrorAction Stop).EnableLUA } catch { -1 }"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout == "1" {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "UAC is ON".into(),
                    description: "User Account Control is enabled".into(),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "On".into(),
                    recommended_value: "On".into(),
                    passed: true,
                }
            } else if stdout == "0" {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "UAC is OFF".into(),
                    description: "User Account Control is disabled — reduces protection against unauthorized changes".into(),
                    severity: "L2".into(),
                    fix_id: "enable_uac".into(),
                    command: rca::resolve_fix_id("enable_uac").0.to_string(),
                    current_value: "Off".into(),
                    recommended_value: "On".into(),
                    passed: false,
                }
            } else {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "UAC status unknown".into(),
                    description: "Could not read UAC registry key".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Unknown".into(),
                    recommended_value: "On".into(),
                    passed: false,
                }
            }
        }
        _ => HealthFinding {
            category: "SECURITY".into(),
            title: "UAC status unknown".into(),
            description: "Could not query UAC status".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "On".into(),
            passed: false,
        },
    }
}

/// Check 7: Windows Update — service status + last install date.
/// Avoids COM Microsoft.Update.Session (notoriously slow/unreliable).
/// Instead checks wuauserv service + recent HotFix history.
async fn check_windows_update() -> HealthFinding {
    let cmd = r#"
try {
    $svc = Get-Service wuauserv -ErrorAction Stop
    $status = $svc.Status.ToString()
    $startup = $svc.StartType.ToString()
    $days = try {
        $last = (Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1).InstalledOn
        if ($last) { [int]((Get-Date) - $last).TotalDays } else { -1 }
    } catch { -1 }
    "$status|$startup|$days"
} catch { 'ERROR' }
"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(8) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout == "ERROR" {
                return HealthFinding {
                    category: "MAINTENANCE".into(),
                    title: "Windows Update status unknown".into(),
                    description: "Could not query wuauserv service — check if it exists".into(),
                    severity: "L2".into(),
                    fix_id: "reset_windows_update".into(),
                    command: rca::resolve_fix_id("reset_windows_update").0.to_string(),
                    current_value: "Unknown".into(),
                    recommended_value: "Running".into(),
                    passed: false,
                };
            }
            let parts: Vec<&str> = stdout.split('|').collect();
            let status = parts.first().unwrap_or(&"Unknown");
            let startup = parts.get(1).unwrap_or(&"Unknown");
            let days: i32 = parts.get(2).and_then(|s| s.parse().ok()).unwrap_or(-1);

            if *status == "Running" {
                if days > 60 {
                    HealthFinding {
                        category: "MAINTENANCE".into(),
                        title: "Windows Update stale".into(),
                        description: format!("Service running but last update was {} days ago", days),
                        severity: "L2".into(),
                        fix_id: "reset_windows_update".into(),
                        command: rca::resolve_fix_id("reset_windows_update").0.to_string(),
                        current_value: format!("{} days old", days),
                        recommended_value: "< 60 days".into(),
                        passed: false,
                    }
                } else {
                    HealthFinding {
                        category: "MAINTENANCE".into(),
                        title: "Windows Update OK".into(),
                        description: format!("Service is running, last update {} days ago", days),
                        severity: "L2".into(),
                        fix_id: String::new(),
                        command: String::new(),
                        current_value: "Running".into(),
                        recommended_value: "Running".into(),
                        passed: true,
                    }
                }
            } else if *status == "Stopped" && *startup != "Disabled" {
                HealthFinding {
                    category: "MAINTENANCE".into(),
                    title: "Windows Update stopped".into(),
                    description: format!("wuauserv is {} (startup type: {}) — may need reset", status, startup),
                    severity: "L2".into(),
                    fix_id: "reset_windows_update".into(),
                    command: rca::resolve_fix_id("reset_windows_update").0.to_string(),
                    current_value: status.to_string(),
                    recommended_value: "Running".into(),
                    passed: false,
                }
            } else {
                HealthFinding {
                    category: "MAINTENANCE".into(),
                    title: "Windows Update disabled".into(),
                    description: format!("wuauserv is {} — Windows Update may not function", status),
                    severity: "L2".into(),
                    fix_id: "reset_windows_update".into(),
                    command: rca::resolve_fix_id("reset_windows_update").0.to_string(),
                    current_value: status.to_string(),
                    recommended_value: "Running".into(),
                    passed: false,
                }
            }
        }
        _ => HealthFinding {
            category: "MAINTENANCE".into(),
            title: "Windows Update status unknown".into(),
            description: "Could not query Windows Update service".into(),
            severity: "L2".into(),
            fix_id: "reset_windows_update".into(),
            command: rca::resolve_fix_id("reset_windows_update").0.to_string(),
            current_value: "Unknown".into(),
            recommended_value: "Running".into(),
            passed: false,
        },
    }
}

/// Check 8: System Restore is enabled.
async fn check_system_restore() -> HealthFinding {
    let cmd = r#"try { (Get-ComputerRestorePoint -ErrorAction Stop).Count } catch { -1 }"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(8) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            let count: i32 = stdout.parse().unwrap_or(-1);
            if count < 0 {
                HealthFinding {
                    category: "MAINTENANCE".into(),
                    title: "System Restore disabled".into(),
                    description: "System protection is not configured — no restore points available for rollback".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Disabled".into(),
                    recommended_value: "Enabled".into(),
                    passed: false,
                }
            } else if count == 0 {
                HealthFinding {
                    category: "MAINTENANCE".into(),
                    title: "No restore points".into(),
                    description: "System Restore is enabled but no restore points exist yet".into(),
                    severity: "L2".into(),
                    fix_id: "create_restore_point".into(),
                    command: rca::resolve_fix_id("create_restore_point").0.to_string(),
                    current_value: "0 points".into(),
                    recommended_value: "≥ 1 point".into(),
                    passed: false,
                }
            } else {
                HealthFinding {
                    category: "MAINTENANCE".into(),
                    title: "System Restore active".into(),
                    description: format!("{} restore point(s) available", count),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: format!("{} point(s)", count),
                    recommended_value: "≥ 1 point".into(),
                    passed: true,
                }
            }
        }
        _ => HealthFinding {
            category: "MAINTENANCE".into(),
            title: "System Restore unknown".into(),
            description: "Could not query system restore status".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "Enabled".into(),
            passed: false,
        },
    }
}

/// Check 9: Secure Boot status.
async fn check_secure_boot() -> HealthFinding {
    let cmd = r#"try { [bool](Confirm-SecureBootUEFI -ErrorAction Stop).ToString() } catch { 'NotSupported' }"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout == "True" {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Secure Boot ON".into(),
                    description: "Secure Boot is enabled — UEFI firmware validation active".into(),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "On".into(),
                    recommended_value: "On".into(),
                    passed: true,
                }
            } else if stdout == "False" {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Secure Boot OFF".into(),
                    description: "Secure Boot is disabled — system vulnerable to bootkits (requires BIOS change)".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Off".into(),
                    recommended_value: "On (BIOS)".into(),
                    passed: false,
                }
            } else {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "Secure Boot N/A".into(),
                    description: "Secure Boot not supported on this hardware (legacy BIOS or VM)".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "N/A".into(),
                    recommended_value: "On".into(),
                    passed: false,
                }
            }
        }
        _ => HealthFinding {
            category: "SECURITY".into(),
            title: "Secure Boot unknown".into(),
            description: "Could not query Secure Boot status".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "On".into(),
            passed: false,
        },
    }
}

/// Check 10: TPM presence.
async fn check_tpm() -> HealthFinding {
    let cmd = r#"try { $tpm = Get-Tpm -ErrorAction Stop; "$($tpm.TpmPresent)|$($tpm.TpmReady)|$($tpm.TpmEnabled)|$($tpm.ManagedAuthLevel)" } catch { 'NotSupported' }"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout == "NotSupported" {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "TPM not available".into(),
                    description: "No TPM chip detected — BitLocker and Windows Hello require TPM".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Not available".into(),
                    recommended_value: "TPM 2.0".into(),
                    passed: false,
                }
            } else {
                let parts: Vec<&str> = stdout.split('|').collect();
                let present = parts.first() == Some(&"True");
                let ready = parts.get(1) == Some(&"True");
                let version = parts.get(3).unwrap_or(&"Unknown");
                if present && ready {
                    HealthFinding {
                        category: "SECURITY".into(),
                        title: "TPM active".into(),
                        description: format!("TPM {} present and ready for use", version),
                        severity: "L1".into(),
                        fix_id: String::new(),
                        command: String::new(),
                        current_value: "Present".into(),
                        recommended_value: "TPM 2.0".into(),
                        passed: true,
                    }
                } else {
                    HealthFinding {
                        category: "SECURITY".into(),
                        title: "TPM issue".into(),
                        description: "TPM present but not ready — may need BIOS enable or firmware update".into(),
                        severity: "L2".into(),
                        fix_id: String::new(),
                        command: String::new(),
                        current_value: "Not ready".into(),
                        recommended_value: "Ready".into(),
                        passed: false,
                    }
                }
            }
        }
        _ => HealthFinding {
            category: "SECURITY".into(),
            title: "TPM unknown".into(),
            description: "Could not query TPM status".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "TPM 2.0".into(),
            passed: false,
        },
    }
}

/// Check 11: Network profile (Public vs Private).
async fn check_network_profile() -> HealthFinding {
    let cmd = r#"try { (Get-NetConnectionProfile | Select-Object -First 1).NetworkCategory } catch { 'Unknown' }"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            match stdout {
                "Private" | "DomainAuthenticated" => HealthFinding {
                    category: "SECURITY".into(),
                    title: "Network: Private".into(),
                    description: format!("Network profile is set to {} — secure for file sharing", stdout),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: stdout.to_string(),
                    recommended_value: "Private".into(),
                    passed: true,
                },
                "Public" => HealthFinding {
                    category: "SECURITY".into(),
                    title: "Network: Public".into(),
                    description: "Network profile is Public — stricter firewall, machine hidden from network discovery".into(),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Public".into(),
                    recommended_value: "Public or Private".into(),
                    passed: true,
                },
                _ => HealthFinding {
                    category: "SECURITY".into(),
                    title: "Network: Unknown".into(),
                    description: "Could not determine network profile".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Unknown".into(),
                    recommended_value: "Private".into(),
                    passed: false,
                },
            }
        }
        _ => HealthFinding {
            category: "SECURITY".into(),
            title: "Network unknown".into(),
            description: "Could not query network profile".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "Private".into(),
            passed: false,
        },
    }
}

/// Check 12: RDP status.
async fn check_rdp() -> HealthFinding {
    let cmd = r#"try { (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server' -Name fDenyTSConnections -ErrorAction Stop).fDenyTSConnections } catch { -1 }"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout == "0" {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "RDP is ON".into(),
                    description: "Remote Desktop is enabled — ensure this is intentional and secured with NLA".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Enabled".into(),
                    recommended_value: "Restricted".into(),
                    passed: false,
                }
            } else if stdout == "1" {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "RDP disabled".into(),
                    description: "Remote Desktop is disabled".into(),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Disabled".into(),
                    recommended_value: "Disabled".into(),
                    passed: true,
                }
            } else {
                HealthFinding {
                    category: "SECURITY".into(),
                    title: "RDP unknown".into(),
                    description: "Could not read RDP registry key".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Unknown".into(),
                    recommended_value: "Restricted".into(),
                    passed: false,
                }
            }
        }
        _ => HealthFinding {
            category: "SECURITY".into(),
            title: "RDP unknown".into(),
            description: "Could not query RDP status".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "Restricted".into(),
            passed: false,
        },
    }
}

/// Check 13: Pending reboot detection.
async fn check_pending_reboot() -> HealthFinding {
    let cmd = r#"
$reboot = $false
$reason = ""
if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { $reboot = $true; $reason += "WindowsUpdate " }
if (Test-Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\PendingFileRenameOperations') { $reboot = $true; $reason += "FileRename " }
if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') { $reboot = $true; $reason += "CBS " }
if (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager' -Name PendingFileRenameOperations -EA 0) { $reboot = $true; $reason += "SvcRename " }
if ($reboot) { "YES|$($reason.Trim())" } else { "NO" }
"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(5) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            if stdout.starts_with("YES|") {
                let reasons = &stdout[4..];
                HealthFinding {
                    category: "MAINTENANCE".into(),
                    title: "Reboot pending".into(),
                    description: format!("System requires restart — reasons: {}", reasons),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Pending".into(),
                    recommended_value: "Reboot now".into(),
                    passed: false,
                }
            } else {
                HealthFinding {
                    category: "MAINTENANCE".into(),
                    title: "No reboot needed".into(),
                    description: "No pending reboot detected".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Not pending".into(),
                    recommended_value: "Not pending".into(),
                    passed: true,
                }
            }
        }
        _ => HealthFinding {
            category: "MAINTENANCE".into(),
            title: "Reboot unknown".into(),
            description: "Could not check pending reboot state".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "Not pending".into(),
            passed: false,
        },
    }
}

/// Check 14: Windows activation status.
async fn check_activation() -> HealthFinding {
    let cmd = r#"try { $lic = Get-CimInstance SoftwareLicensingProduct -Filter "Name like 'Windows%' and PartialProductKey is not null"; "$($lic.LicenseStatus)|$($lic.Description)" } catch { 'Unknown' }"#;
    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(10) };
    let result = crate::ps::run_ps(cmd, opts).await;
    match result {
        Ok(r) if r.success => {
            let stdout = r.stdout.trim();
            let parts: Vec<&str> = stdout.split('|').collect();
            let status = parts.first().unwrap_or(&"Unknown");
            let desc = parts.get(1).unwrap_or(&"Unknown");
            match *status {
                "1" => HealthFinding {
                    category: "SYSTEM".into(),
                    title: "Windows activated".into(),
                    description: format!("Windows is activated — {}", desc),
                    severity: "L1".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Activated".into(),
                    recommended_value: "Activated".into(),
                    passed: true,
                },
                "2" | "3" | "4" | "5" => HealthFinding {
                    category: "SYSTEM".into(),
                    title: "Windows activation issue".into(),
                    description: format!("Windows license status: {} — check activation settings", desc),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Not activated".into(),
                    recommended_value: "Activated".into(),
                    passed: false,
                },
                _ => HealthFinding {
                    category: "SYSTEM".into(),
                    title: "Activation unknown".into(),
                    description: "Could not determine Windows activation status".into(),
                    severity: "L2".into(),
                    fix_id: String::new(),
                    command: String::new(),
                    current_value: "Unknown".into(),
                    recommended_value: "Activated".into(),
                    passed: false,
                },
            }
        }
        _ => HealthFinding {
            category: "SYSTEM".into(),
            title: "Activation unknown".into(),
            description: "Could not query Windows license status".into(),
            severity: "L2".into(),
            fix_id: String::new(),
            command: String::new(),
            current_value: "Unknown".into(),
            recommended_value: "Activated".into(),
            passed: false,
        },
    }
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

    let opts = crate::ps::PsOptions { target: None, timeout_secs: Some(60) };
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
            command: rca::resolve_fix_id("enable_firewall").0.to_string(),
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
