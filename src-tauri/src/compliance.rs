// src-tauri/src/compliance.rs
//
// Compliance Engine — runs security/performance/configuration checks.
// Phase 11, Wave 11.6.1: All checks converted to native Rust (no PowerShell).
// Uses fix_cmds.rs native functions, winreg, sysinfo, and std::process::Command.

use chrono::Local;
use serde::{Deserialize, Serialize};

// ─── Types ─────────────────────────────────────────────────────

/// A single compliance check definition.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComplianceCheck {
    /// Unique check ID (kebab-case, e.g. "firewall-enabled")
    pub id: String,
    /// Human-readable check name
    pub name: String,
    /// Longer description of what this check verifies
    pub description: String,
    /// Category: "Security", "Performance", "Configuration", "System Health"
    pub category: String,
    /// Stored for reference; native dispatch uses check_id
    #[serde(default)]
    pub command: String,
    /// The expected value (compared as trimmed string)
    pub expected_value: String,
    /// Severity level
    pub severity: String,
}

/// Result of a single compliance check.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComplianceResult {
    pub check_id: String,
    pub name: String,
    pub passed: bool,
    pub actual_value: String,
    pub expected_value: String,
    pub severity: String,
    pub error: Option<String>,
}

/// Full compliance report for a target machine.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ComplianceReport {
    pub computer_name: String,
    pub timestamp: String,
    pub total_checks: u32,
    pub passed: u32,
    pub failed: u32,
    pub results: Vec<ComplianceResult>,
}

// ─── Native Check Implementations ────────────────────────────

/// Get disk usage info using sysinfo (already a dependency).
fn get_disk_free_pct(mount_point: &str) -> Result<f64, String> {
    use sysinfo::{Disks, System};
    let s = System::new_all();
    let disks = Disks::new_with_refreshed_list();
    for disk in &disks {
        if disk.mount_point().to_string_lossy().eq_ignore_ascii_case(mount_point)
            || disk.mount_point().to_string_lossy().eq_ignore_ascii_case(mount_point.trim_end_matches('\\').trim_end_matches(':'))
        {
            let total = disk.total_space() as f64;
            let free = disk.available_space() as f64;
            if total > 0.0 {
                return Ok((free / total) * 100.0);
            }
        }
    }
    // Fallback: try common mount points
    let target = if mount_point.starts_with("C") { "C:" } else { mount_point };
    let s = System::new_all();
    let disks = Disks::new_with_refreshed_list();
    for disk in &disks {
        let mp = disk.mount_point().to_string_lossy().to_string();
        if mp.eq_ignore_ascii_case(target) || mp.eq_ignore_ascii_case(target.trim_end_matches(':')) {
            let total = disk.total_space() as f64;
            let free = disk.available_space() as f64;
            if total > 0.0 {
                return Ok((free / total) * 100.0);
            }
        }
    }
    Err(format!("Disk {} not found", mount_point))
}

/// Execute a compliance check using native Rust (no PowerShell).
fn run_native_check(check: &ComplianceCheck) -> ComplianceResult {
    let result = match check.id.as_str() {
        // Security: Firewall enabled on all profiles
        "firewall-enabled" => {
            #[cfg(windows)]
            {
                // Use native netsh to check firewall status
                let output = std::process::Command::new("netsh")
                    .args(["advfirewall", "show", "allprofiles", "state"])
                    .output();
                match output {
                    Ok(o) if o.status.success() => {
                        let stdout = String::from_utf8_lossy(&o.stdout);
                        let enabled = stdout.to_lowercase().contains("on");
                        (enabled.to_string(), None)
                    }
                    Ok(o) => {
                        let stderr = String::from_utf8_lossy(&o.stderr).to_string();
                        ("False".to_string(), Some(stderr))
                    }
                    Err(e) => ("False".to_string(), Some(format!("netsh error: {e}"))),
                }
            }
            #[cfg(not(windows))]
            ("False".to_string(), Some("Windows-only check".to_string()))
        }

        // Security: Windows Defender running
        "defender-running" => {
            #[cfg(windows)]
            {
                let output = std::process::Command::new("cmd")
                    .args(["/c", "sc query WinDefend | findstr STATE"])
                    .output();
                match output {
                    Ok(o) => {
                        let stdout = String::from_utf8_lossy(&o.stdout);
                        let running = stdout.contains("RUNNING");
                        (running.to_string(), None)
                    }
                    Err(e) => ("False".to_string(), Some(format!("sc query error: {e}"))),
                }
            }
            #[cfg(not(windows))]
            ("False".to_string(), Some("Windows-only check".to_string()))
        }

        // Security: BitLocker encryption on OS volume
        "bitlocker-enabled" => {
            #[cfg(windows)]
            {
                let output = std::process::Command::new("cmd")
                    .args(["/c", "manage-bde -status C: | findstr Protection"])
                    .output();
                match output {
                    Ok(o) => {
                        let stdout = String::from_utf8_lossy(&o.stdout);
                        let protected =
                            stdout.contains("On") || stdout.to_lowercase().contains("protection on");
                        (protected.to_string(), None)
                    }
                    Err(e) => {
                        ("False".to_string(), Some(format!("manage-bde error: {e}")))
                    }
                }
            }
            #[cfg(not(windows))]
            ("False".to_string(), Some("Windows-only check".to_string()))
        }

        // System Health: Disk C: free space > 10%
        "disk-free-space" => {
            match get_disk_free_pct("C:") {
                Ok(free_pct) => {
                    let passed = free_pct > 10.0;
                    (passed.to_string(), None)
                }
                Err(e) => ("False".to_string(), Some(format!("disk check error: {e}"))),
            }
        }

        // Configuration: Windows Update service not disabled
        "wuauserv-enabled" => {
            #[cfg(windows)]
            {
                use winreg::enums::*;
                use winreg::RegKey;
                let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
                match hklm.open_subkey_with_flags(
                    r"SYSTEM\CurrentControlSet\Services\wuauserv",
                    KEY_READ,
                ) {
                    Ok(key) => {
                        let start = key.get_value::<u32, _>("Start").unwrap_or(3);
                        // Start=4 is disabled
                        let not_disabled = start != 4;
                        (not_disabled.to_string(), None)
                    }
                    Err(e) => {
                        ("False".to_string(), Some(format!("registry error: {e}")))
                    }
                }
            }
            #[cfg(not(windows))]
            ("False".to_string(), Some("Windows-only check".to_string()))
        }

        // System Health: No pending reboot
        "no-pending-reboot" => {
            #[cfg(windows)]
            {
                let pending = crate::fix_cmds::is_reboot_pending()
                    .map(|s| s.eq_ignore_ascii_case("true"))
                    .unwrap_or(true);
                // is_reboot_pending returns "true" if reboot IS pending
                let no_pending = !pending;
                (no_pending.to_string(), None)
            }
            #[cfg(not(windows))]
            ("True".to_string(), None)
        }

        // Security: UAC enabled
        "uac-enabled" => {
            #[cfg(windows)]
            {
                use winreg::enums::*;
                use winreg::RegKey;
                let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
                match hklm.open_subkey_with_flags(
                    r"SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System",
                    KEY_READ,
                ) {
                    Ok(key) => {
                        let enable_lua = key.get_value::<u32, _>("EnableLUA").unwrap_or(0);
                        let enabled = enable_lua == 1;
                        (enabled.to_string(), None)
                    }
                    Err(e) => {
                        ("False".to_string(), Some(format!("registry error: {e}")))
                    }
                }
            }
            #[cfg(not(windows))]
            ("False".to_string(), Some("Windows-only check".to_string()))
        }

        // Security: SmartScreen enabled
        "smartscreen-enabled" => {
            #[cfg(windows)]
            {
                use winreg::enums::*;
                use winreg::RegKey;
                let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
                match hklm.open_subkey_with_flags(
                    r"SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer",
                    KEY_READ,
                ) {
                    Ok(key) => {
                        let val: String =
                            key.get_value("SmartScreenEnabled").unwrap_or_default();
                        let enabled = !val.is_empty()
                            && val.to_lowercase() != "off"
                            && val.to_lowercase() != "requireadmin";
                        (enabled.to_string(), None)
                    }
                    Err(_) => {
                        // Key may not exist on Server Core — not necessarily a failure
                        ("False".to_string(), None)
                    }
                }
            }
            #[cfg(not(windows))]
            ("False".to_string(), Some("Windows-only check".to_string()))
        }

        // Security: PS Execution Policy constrained
        "ps-execution-policy" => {
            #[cfg(windows)]
            {
                use winreg::enums::*;
                use winreg::RegKey;
                let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
                match hklm.open_subkey_with_flags(
                    r"SOFTWARE\Microsoft\PowerShell\1\ShellIds\Microsoft.PowerShell",
                    KEY_READ,
                ) {
                    Ok(key) => {
                        let policy: String =
                            key.get_value("ExecutionPolicy").unwrap_or_default();
                        let constrained = policy.eq_ignore_ascii_case("Restricted")
                            || policy.eq_ignore_ascii_case("RemoteSigned")
                            || policy.eq_ignore_ascii_case("AllSigned");
                        (constrained.to_string(), None)
                    }
                    Err(_) => {
                        // Default Windows policy is Restricted
                        ("True".to_string(), None)
                    }
                }
            }
            #[cfg(not(windows))]
            ("True".to_string(), None)
        }

        // System Health: Last boot < 30 days
        "last-boot-recent" => {
            #[cfg(windows)]
            {
                let output = std::process::Command::new("cmd")
                    .args(["/c", "wmic os get lastbootuptime /format:value"])
                    .output();
                match output {
                    Ok(o) => {
                        let stdout = String::from_utf8_lossy(&o.stdout);
                        // Parse "LastBootUpTime=YYYYMMDDHHMMSS..."
                        if let Some(line) = stdout.lines().find(|l| l.contains("LastBootUpTime="))
                        {
                            let val = line.trim().trim_start_matches("LastBootUpTime=");
                            if val.len() >= 14 {
                                if let Ok(epoch_secs) = val[..14].parse::<i64>() {
                                    // WMIC format: YYYYMMDDHHMMSS
                                    let year = epoch_secs / 10000000000;
                                    let month = (epoch_secs / 100000000) % 100;
                                    let day = (epoch_secs / 1000000) % 100;
                                    if let Some(boot_time) =
                                        chrono::NaiveDate::from_ymd_opt(year as i32, month as u32, day as u32)
                                    {
                                        let boot_datetime =
                                            boot_time.and_hms_opt(0, 0, 0).unwrap();
                                        let now = chrono::Local::now().naive_local();
                                        let days_since_boot =
                                            (now - boot_datetime).num_days();
                                        let recent = days_since_boot < 30;
                                        (recent.to_string(), None)
                                    } else {
                                        ("True".to_string(), None)
                                    }
                                } else {
                                    ("True".to_string(), None)
                                }
                            } else {
                                ("True".to_string(), None)
                            }
                        } else {
                            ("True".to_string(), None)
                        }
                    }
                    Err(e) => {
                        ("False".to_string(), Some(format!("wmic error: {e}")))
                    }
                }
            }
            #[cfg(not(windows))]
            ("True".to_string(), None)
        }

        // Performance: Page file configured
        "pagefile-configured" => {
            #[cfg(windows)]
            {
                // Check registry for pagefile configuration
                use winreg::enums::*;
                use winreg::RegKey;
                let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
                match hklm.open_subkey_with_flags(
                    r"SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management",
                    KEY_READ,
                ) {
                    Ok(key) => {
                        let existing: String =
                            key.get_value("ExistingPageFiles").unwrap_or_default();
                        let configured = !existing.is_empty();
                        (configured.to_string(), None)
                    }
                    Err(_) => ("False".to_string(), None)
                }
            }
            #[cfg(not(windows))]
            ("False".to_string(), Some("Windows-only check".to_string()))
        }

        // Configuration: Time sync NTP enabled
        "time-sync-ntp" => {
            #[cfg(windows)]
            {
                use winreg::enums::*;
                use winreg::RegKey;
                let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
                match hklm.open_subkey_with_flags(
                    r"SYSTEM\CurrentControlSet\Services\W32Time\Parameters",
                    KEY_READ,
                ) {
                    Ok(key) => {
                        let ntp_type: String =
                            key.get_value("Type").unwrap_or_default();
                        let is_ntp = ntp_type.eq_ignore_ascii_case("NTP");
                        (is_ntp.to_string(), None)
                    }
                    Err(e) => {
                        ("False".to_string(), Some(format!("registry error: {e}")))
                    }
                }
            }
            #[cfg(not(windows))]
            ("False".to_string(), Some("Windows-only check".to_string()))
        }

        // Unknown check — return error
        _ => {
            return ComplianceResult {
                check_id: check.id.clone(),
                name: check.name.clone(),
                passed: false,
                actual_value: String::new(),
                expected_value: check.expected_value.clone(),
                severity: check.severity.clone(),
                error: Some(format!("Unknown check id: {}", check.id)),
            };
        }
    };

    let (actual_value_str, error_opt) = result;
    let passed = actual_value_str.eq_ignore_ascii_case(&check.expected_value);

    ComplianceResult {
        check_id: check.id.clone(),
        name: check.name.clone(),
        passed,
        actual_value: actual_value_str,
        expected_value: check.expected_value.clone(),
        severity: check.severity.clone(),
        error: error_opt,
    }
}

// ─── Default Checks ───────────────────────────────────────────

/// Returns the built-in set of compliance checks.
pub fn get_default_checks() -> Vec<ComplianceCheck> {
    vec![
        ComplianceCheck {
            id: "firewall-enabled".to_string(),
            name: "Windows Firewall Enabled".to_string(),
            description: "Checks that Windows Firewall is enabled on all profiles.".to_string(),
            category: "Security".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "defender-running".to_string(),
            name: "Windows Defender Running".to_string(),
            description: "Verifies that Windows Defender antivirus is actively running.".to_string(),
            category: "Security".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "bitlocker-enabled".to_string(),
            name: "BitLocker Encryption Active".to_string(),
            description: "Checks if BitLocker drive encryption is enabled on the OS volume.".to_string(),
            category: "Security".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "disk-free-space".to_string(),
            name: "Disk C: Free Space > 10%".to_string(),
            description: "Verifies that the system drive has at least 10% free space.".to_string(),
            category: "System Health".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "wuauserv-enabled".to_string(),
            name: "Windows Update Service Enabled".to_string(),
            description: "Checks that the Windows Update service startup type is not Disabled.".to_string(),
            category: "Configuration".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "no-pending-reboot".to_string(),
            name: "No Pending Reboot".to_string(),
            description: "Checks if there is a pending reboot required.".to_string(),
            category: "System Health".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "uac-enabled".to_string(),
            name: "UAC Enabled".to_string(),
            description: "Verifies that User Account Control (UAC) is enabled.".to_string(),
            category: "Security".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "smartscreen-enabled".to_string(),
            name: "Windows SmartScreen Enabled".to_string(),
            description: "Checks if Windows SmartScreen is enabled for app and file protection.".to_string(),
            category: "Security".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "ps-execution-policy".to_string(),
            name: "PS Execution Policy Constrained".to_string(),
            description: "Verifies PowerShell execution policy is not Unrestricted or Bypass.".to_string(),
            category: "Security".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "last-boot-recent".to_string(),
            name: "Last Boot < 30 Days".to_string(),
            description: "Checks that the system was last booted less than 30 days ago.".to_string(),
            category: "System Health".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "low".to_string(),
        },
        ComplianceCheck {
            id: "pagefile-configured".to_string(),
            name: "Page File Configured".to_string(),
            description: "Verifies that a page file is configured on the system.".to_string(),
            category: "Performance".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "time-sync-ntp".to_string(),
            name: "Time Sync with NTP Enabled".to_string(),
            description: "Checks that Windows Time service is configured to sync with an NTP server.".to_string(),
            category: "Configuration".to_string(),
            command: String::new(),
            expected_value: "True".to_string(),
            severity: "low".to_string(),
        },
    ]
}

// ─── Execution ─────────────────────────────────────────────────

/// Run all specified compliance checks and return a report.
pub async fn run_compliance_checks(
    computer_name: &str,
    checks: Vec<ComplianceCheck>,
) -> ComplianceReport {
    let mut results = Vec::with_capacity(checks.len());

    for check in &checks {
        let result = run_native_check(check);
        results.push(result);
    }

    let passed = results.iter().filter(|r| r.passed).count() as u32;
    let failed = results.iter().filter(|r| !r.passed).count() as u32;

    ComplianceReport {
        computer_name: computer_name.to_string(),
        timestamp: Local::now().format("%Y-%m-%dT%H:%M:%S%.3f").to_string(),
        total_checks: checks.len() as u32,
        passed,
        failed,
        results,
    }
}

// ─── Tauri Commands ───────────────────────────────────────────

/// List all default compliance checks.
#[tauri::command]
pub fn compliance_list_checks() -> Vec<ComplianceCheck> {
    get_default_checks()
}

/// Run all compliance checks and return the report.
#[tauri::command]
pub async fn compliance_run_all(
    computer_name: Option<String>,
) -> Result<ComplianceReport, String> {
    let name = computer_name.unwrap_or_else(|| "localhost".to_string());
    let checks = get_default_checks();
    let report = run_compliance_checks(&name, checks).await;
    Ok(report)
}

/// Run compliance checks filtered by category.
#[tauri::command]
pub async fn compliance_run_category(
    category: String,
    computer_name: Option<String>,
) -> Result<ComplianceReport, String> {
    let name = computer_name.unwrap_or_else(|| "localhost".to_string());
    let all_checks = get_default_checks();
    let filtered: Vec<ComplianceCheck> = all_checks
        .into_iter()
        .filter(|c| c.category.eq_ignore_ascii_case(&category))
        .collect();

    if filtered.is_empty() {
        return Err(format!(
            "No compliance checks found for category '{}'. Valid categories: Security, Performance, Configuration, System Health",
            category
        ));
    }

    let report = run_compliance_checks(&name, filtered).await;
    Ok(report)
}