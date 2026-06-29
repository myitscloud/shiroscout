// src-tauri/src/compliance.rs
//
// Compliance Engine — runs security/performance/configuration checks via PowerShell.
// Each check executes a PowerShell command that returns a simple "True"/"False" or
// comparable string value. Results are aggregated into a ComplianceReport.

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
    /// PowerShell command that returns the value to compare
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

// ─── Default Checks ───────────────────────────────────────────

/// Returns the built-in set of compliance checks.
pub fn get_default_checks() -> Vec<ComplianceCheck> {
    vec![
        ComplianceCheck {
            id: "firewall-enabled".to_string(),
            name: "Windows Firewall Enabled".to_string(),
            description: "Checks that Windows Firewall is enabled on all profiles.".to_string(),
            category: "Security".to_string(),
            command: "$p=Get-NetFirewallProfile -All;$p|%{$_.Enabled}|%{if($_){'True'}else{'False'}}" .to_string(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "defender-running".to_string(),
            name: "Windows Defender Running".to_string(),
            description: "Verifies that Windows Defender antivirus is actively running.".to_string(),
            category: "Security".to_string(),
            command: "$s=Get-Service -Name WinDefend -ErrorAction SilentlyContinue;if($s.Status -eq 'Running'){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "bitlocker-enabled".to_string(),
            name: "BitLocker Encryption Active".to_string(),
            description: "Checks if BitLocker drive encryption is enabled on the OS volume.".to_string(),
            category: "Security".to_string(),
            command: "$v=Get-BitLockerVolume -MountPoint $env:SystemDrive -ErrorAction SilentlyContinue;if($v.ProtectionStatus -eq 1){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "disk-free-space".to_string(),
            name: "Disk C: Free Space > 10%".to_string(),
            description: "Verifies that the system drive has at least 10% free space.".to_string(),
            category: "System Health".to_string(),
            command: "$d=Get-CimInstance Win32_LogicalDisk -Filter 'DeviceID=\"C:\"';$pct=($d.FreeSpace/$d.Size)*100;if($pct -gt 10){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "wuauserv-enabled".to_string(),
            name: "Windows Update Service Enabled".to_string(),
            description: "Checks that the Windows Update service startup type is not Disabled.".to_string(),
            category: "Configuration".to_string(),
            command: "$s=Get-CimInstance Win32_Service -Filter 'Name=\"wuauserv\"';if($s.StartMode -ne 'Disabled'){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "no-pending-reboot".to_string(),
            name: "No Pending Reboot".to_string(),
            description: "Checks if there is a pending reboot required.".to_string(),
            category: "System Health".to_string(),
            command: "$p=Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager' -Name PendingFileRenameOperations -ErrorAction SilentlyContinue;if($p){'False'}else{'True'}".to_string(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "uac-enabled".to_string(),
            name: "UAC Enabled".to_string(),
            description: "Verifies that User Account Control (UAC) is enabled.".to_string(),
            category: "Security".to_string(),
            command: "$v=Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -Name EnableLUA -ErrorAction SilentlyContinue;if($v.EnableLUA -eq 1){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "high".to_string(),
        },
        ComplianceCheck {
            id: "smartscreen-enabled".to_string(),
            name: "Windows SmartScreen Enabled".to_string(),
            description: "Checks if Windows SmartScreen is enabled for app and file protection.".to_string(),
            category: "Security".to_string(),
            command: "$v=Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer' -Name SmartScreenEnabled -ErrorAction SilentlyContinue;if($v.SmartScreenEnabled -and $v.SmartScreenEnabled -ne 'Off'){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "ps-execution-policy".to_string(),
            name: "PS Execution Policy Constrained".to_string(),
            description: "Verifies PowerShell execution policy is not Unrestricted or Bypass.".to_string(),
            category: "Security".to_string(),
            command: "$p=Get-ExecutionPolicy;if($p -eq 'Restricted' -or $p -eq 'RemoteSigned' -or $p -eq 'AllSigned'){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "last-boot-recent".to_string(),
            name: "Last Boot < 30 Days".to_string(),
            description: "Checks that the system was last booted less than 30 days ago.".to_string(),
            category: "System Health".to_string(),
            command: "$lb=(Get-CimInstance Win32_OperatingSystem).LastBootUpTime;$days=[datetime]::Now.Subtract($lb).TotalDays;if($days -lt 30){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "low".to_string(),
        },
        ComplianceCheck {
            id: "pagefile-configured".to_string(),
            name: "Page File Configured".to_string(),
            description: "Verifies that a page file is configured on the system.".to_string(),
            category: "Performance".to_string(),
            command: "$pf=Get-CimInstance Win32_PageFileUsage;if($pf.Name -and $pf.Name.Length -gt 0){'True'}else{'False'}".to_string(),
            expected_value: "True".to_string(),
            severity: "medium".to_string(),
        },
        ComplianceCheck {
            id: "time-sync-ntp".to_string(),
            name: "Time Sync with NTP Enabled".to_string(),
            description: "Checks that Windows Time service is configured to sync with an NTP server.".to_string(),
            category: "Configuration".to_string(),
            command: "$ntp=Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\W32Time\\Parameters' -Name Type -ErrorAction SilentlyContinue;if($ntp.Type -eq 'NTP'){'True'}else{'False'}".to_string(),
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
        let result = run_single_check(check).await;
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

/// Execute a single compliance check via PowerShell.
async fn run_single_check(check: &ComplianceCheck) -> ComplianceResult {
    let opts = crate::ps::PsOptions {
        target: None,
        timeout_secs: Some(15),
     require_allowlist: false};

    let value = match crate::ps::run_ps(&check.command, opts).await {
        Ok(result) => {
            if result.success {
                result.stdout.trim().to_string()
            } else {
                result.stderr.trim().to_string()
            }
        }
        Err(e) => {
            return ComplianceResult {
                check_id: check.id.clone(),
                name: check.name.clone(),
                passed: false,
                actual_value: String::new(),
                expected_value: check.expected_value.clone(),
                severity: check.severity.clone(),
                error: Some(format!("PS execution error: {e}")),
            };
        }
    };

    let passed = value.eq_ignore_ascii_case(&check.expected_value);

    ComplianceResult {
        check_id: check.id.clone(),
        name: check.name.clone(),
        passed,
        actual_value: value,
        expected_value: check.expected_value.clone(),
        severity: check.severity.clone(),
        error: None,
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