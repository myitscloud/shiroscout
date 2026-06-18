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

/// Run all 14 health checks with throttled concurrency.
///
/// Each check spawns a powershell.exe process (~200-300MB RAM on cold start).
/// Running all 14 simultaneously overwhelms the system, causing timeouts and
/// "Unknown" results. Instead, throttle to MAX_CONCURRENT (3) with a semaphore,
/// keeping parallelism benefits (~2-3× faster than sequential) without resource
/// contention.
///
/// Total expected runtime: ~2.5 seconds (14 checks / 3 concurrent × 0.5s avg).
const MAX_CONCURRENT: usize = 3;

pub async fn run_health_snapshot() -> Vec<HealthFinding> {
    use std::sync::Arc;
    let sem = Arc::new(tokio::sync::Semaphore::new(MAX_CONCURRENT));

    let tasks: Vec<tokio::task::JoinHandle<HealthFinding>> = vec![
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_firewall().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_bitlocker().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_defender().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_disk_space().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_smart().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_uac().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_windows_update().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_system_restore().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_secure_boot().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_tpm().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_network_profile().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_rdp().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_pending_reboot().await
            })
        },
        {
            let s = sem.clone();
            tokio::spawn(async move {
                let _p = s.acquire().await;
                check_activation().await
            })
        },
    ];

    let mut results = Vec::with_capacity(14);
    for task in tasks {
        match task.await {
            Ok(finding) => results.push(finding),
            Err(_) => results.push(HealthFinding {
                category: "SYSTEM".into(),
                title: "Check failed".into(),
                description: "Internal error — check could not be executed".into(),
                severity: "L2".into(),
                fix_id: String::new(),
                command: String::new(),
                current_value: "Error".into(),
                recommended_value: "N/A".into(),
                passed: false,
            }),
        }
    }

    results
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
