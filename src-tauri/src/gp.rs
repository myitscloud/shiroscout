// src-tauri/src/gp.rs
//
// Group Policy management — Tauri commands for GPUpdate, GPResult,
// domain trust diagnostics, and GPO analysis.
// All commands use the PowerShell bridge (ps.rs) for execution.

use tauri::Manager;
use std::process::Command;
use winreg::enums::*;
use winreg::RegKey;
use crate::ps::PsOptions;

// Helper to check if Lab Simulation Mode is enabled in config
async fn is_sim_mode(app: &tauri::AppHandle) -> bool {
    if let Ok(app_dir) = app.path().app_data_dir() {
        let config_path = app_dir.join("config.json");
        if let Ok(cfg) = crate::load_config_from_path(&config_path).await {
            return cfg.lab_simulation_mode.unwrap_or(false);
        }
    }
    false
}

// ─── GPO Result ────────────────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct GpoResult {
    pub name: String,
    pub applied: bool,
    pub details: String,
}

// ─── GPResult summary ──────────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct GpResultSummary {
    pub computer_name: String,
    pub domain: String,
    pub site: String,
    pub applied_gpos: Vec<GpoResult>,
    pub denied_gpos: Vec<GpoResult>,
    pub last_gp_update: String,
}

// ─── Domain trust status ───────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct DomainTrustStatus {
    pub secure_channel_ok: bool,
    pub domain_name: String,
    pub dc_name: String,
    pub trust_type: String,
}

// ─── Tauri Commands ────────────────────────────────────────────

/// Run gpupdate with optional target and flags.
/// target: "computer" | "user" | null (both)
/// boot: whether to add /boot flag
#[tauri::command]
pub async fn gp_run_update(
    app: tauri::AppHandle,
    target: Option<String>,
    boot: Option<bool>,
) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("Updating policy for User and Computer...\nComputer Policy update has completed successfully.\nUser Policy update has completed successfully.".to_string());
    }
    let mut cmd = Command::new("gpupdate");
    cmd.arg("/force");
    if let Some(t) = target {
        let t_lower = t.to_lowercase();
        if t_lower == "computer" || t_lower == "user" {
            cmd.arg(&format!("/target:{}", t_lower));
        }
    }
    if boot.unwrap_or(false) {
        cmd.arg("/boot");
    }

    let output = cmd.output().map_err(|e| format!("Failed to execute gpupdate: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if output.status.success() {
        Ok(if stdout.is_empty() { "gpupdate completed successfully".to_string() } else { stdout })
    } else {
        Err(if stderr.is_empty() { format!("gpupdate failed with exit code: {}", output.status.code().unwrap_or(-1)) } else { stderr })
    }
}

/// Run gpresult /r and parse the output into a structured summary.
#[tauri::command]
pub async fn gp_get_result(app: tauri::AppHandle) -> Result<GpResultSummary, String> {
    if is_sim_mode(&app).await {
        return Ok(GpResultSummary {
            computer_name: "SHIRO-LAB-WK01".to_string(),
            domain: "LAB.SHIROSCOUT.COM".to_string(),
            site: "Default-First-Site-Name".to_string(),
            applied_gpos: vec![
                GpoResult { name: "Default Domain Policy".to_string(), applied: true, details: "Applied".to_string() },
                GpoResult { name: "Lab-Workstation-Security-GPO".to_string(), applied: true, details: "Applied".to_string() },
                GpoResult { name: "Lab-L1-Remediation-Settings".to_string(), applied: true, details: "Applied".to_string() },
            ],
            denied_gpos: vec![
                GpoResult { name: "Legacy-Windows7-Firewall-GPO".to_string(), applied: false, details: "Filtered out (WMI Filter)".to_string() },
            ],
            last_gp_update: "The computer and user policies were successfully updated at 6/23/2026 11:30:15 PM".to_string(),
        });
    }

    // Execute gpresult /r natively
    let output = Command::new("gpresult")
        .arg("/r")
        .output()
        .map_err(|e| format!("Failed to execute gpresult: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    if !output.status.success() || stdout.trim().is_empty() {
        return Err("gpresult returned no data".to_string());
    }

    // Parse gpresult /r output in native Rust
    let mut computer_name = String::new();
    let mut domain = String::new();
    let mut site = String::new();
    let mut applied = Vec::new();
    let mut denied = Vec::new();
    let mut last_update = String::new();
    let mut section = "";

    for line in stdout.lines() {
        let t = line.trim();
        if t.is_empty() { continue; }

        // Header fields
        if t.starts_with("OS Name:") {
            computer_name = t.trim_start_matches("OS Name:").trim().to_string();
            continue;
        }
        if t.starts_with("Computer Name:") {
            computer_name = t.trim_start_matches("Computer Name:").trim().to_string();
            continue;
        }
        if t.starts_with("Site Name:") {
            site = t.trim_start_matches("Site Name:").trim().to_string();
            continue;
        }

        // Last GP update line
        if t.contains("was successfully updated") {
            last_update = t.to_string();
            continue;
        }

        // Section markers
        if t == "The following GPOs were applied:" {
            section = "applied";
            continue;
        }
        if t == "The following GPOs were not applied because they were filtered out:" {
            section = "denied";
            continue;
        }
        if t.starts_with("The ") && t.contains("is a part of the following security groups") {
            section = "";
            continue;
        }

        // RSOP header
        if let Some(pos) = t.find("RSOP data for ") {
            if let Some(on_pos) = t[pos..].find(" on ") {
                let after_on = &t[pos + on_pos + 4..];
                // Strip trailing colon
                computer_name = after_on.trim_end_matches(':').trim().to_string();
            }
            continue;
        }

        // Extract domain from computer name
        if t.starts_with("Domain:") || t.starts_with("User Domain:") {
            domain = t.split(':').nth(1).unwrap_or("").trim().to_string();
            continue;
        }

        // Applied/denied GPO entries (indented lines following section headers)
        if section == "applied" && t.starts_with("  ") {
            let name = t.trim();
            if !name.is_empty() && !name.starts_with("---") {
                applied.push(GpoResult {
                    name: name.to_string(),
                    applied: true,
                    details: "Applied".to_string(),
                });
            }
        }
        if section == "denied" && t.starts_with("  ") {
            let name = t.trim();
            if !name.is_empty() && !name.starts_with("---") {
                denied.push(GpoResult {
                    name: name.to_string(),
                    applied: false,
                    details: "Filtered out".to_string(),
                });
            }
        }

        // Try to extract domain from full computer name (e.g. SHIRO-LAB-WK01.LAB.SHIROSCOUT.COM)
        if domain.is_empty() && computer_name.contains('.') {
            let parts: Vec<&str> = computer_name.splitn(2, '.').collect();
            if parts.len() == 2 {
                domain = parts[1].to_string();
            }
        }
    }

    Ok(GpResultSummary {
        computer_name,
        domain,
        site,
        applied_gpos: applied,
        denied_gpos: denied,
        last_gp_update: last_update,
    })
}

/// Run gpresult /h to generate an HTML report and return the path.
#[tauri::command]
pub async fn gp_get_html_report(app: tauri::AppHandle) -> Result<String, String> {
    let report_path = std::path::PathBuf::from("C:\\ShiroScout_Logs\\gp-reports\\ShiroScout_GPReport.html");
    if is_sim_mode(&app).await {
        // Ensure the directory exists and write a dummy HTML file if simulating
        if let Some(parent) = report_path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let dummy_html = "<html><head><title>GPO Report</title></head><body><h1>Simulated GPO Report</h1><p>This is a simulated GPO report generated in Lab Simulation Mode.</p></body></html>";
        let _ = std::fs::write(&report_path, dummy_html);
        return Ok(report_path.to_string_lossy().to_string());
    }

    // Ensure the directory exists
    if let Some(parent) = report_path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }

    // Run gpresult /h natively — this generates an HTML file
    let output = Command::new("gpresult")
        .arg("/h")
        .arg(&report_path.to_string_lossy().to_string())
        .arg("/f")
        .output()
        .map_err(|e| format!("Failed to execute gpresult: {e}"))?;

    if output.status.success() && report_path.exists() {
        Ok(report_path.to_string_lossy().to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if stderr.is_empty() { "Failed to generate GPO HTML report".to_string() } else { stderr })
    }
}

/// Test the domain secure channel.
#[tauri::command]
pub async fn gp_test_secure_channel(app: tauri::AppHandle) -> Result<DomainTrustStatus, String> {
    if is_sim_mode(&app).await {
        return Ok(DomainTrustStatus {
            secure_channel_ok: true,
            domain_name: "LAB.SHIROSCOUT.COM".to_string(),
            dc_name: "LAB-DC-01.LAB.SHIROSCOUT.COM".to_string(),
            trust_type: "On-Prem AD".to_string(),
        });
    }

    // Use native commands: nltest /sc_query to test secure channel
    let sc_output = Command::new("nltest")
        .args(["/sc_query"])
        .output()
        .ok();

    let mut domain = String::new();
    let mut dc_name = String::new();
    let mut secure_channel_ok = false;
    let mut trust_type = "Unknown".to_string();

    if let Some(output) = sc_output {
        let stdout = String::from_utf8_lossy(&output.stdout);
        // Parse nltest output: "DC: \\\\LAB-DC-01.LAB.SHIROSCOUT.COM"
        // "I_NetLogonControl failed: Status of Netlogon service 0x0"
        // "The command completed successfully" = good
        let success_marker = "The command completed successfully";
        let dc_marker = "DC: \\\\";

        secure_channel_ok = stdout.contains(success_marker);

        // Extract DC name
        if let Some(dc_pos) = stdout.find(dc_marker) {
            let after_dc = &stdout[dc_pos + dc_marker.len()..];
            if let Some(end) = after_dc.find('\n') {
                dc_name = after_dc[..end].trim().trim_end_matches('\r').to_string();
            } else {
                dc_name = after_dc.trim().trim_end_matches('\r').to_string();
            }
        }

        // Extract domain from DC name
        if dc_name.contains('.') {
            let parts: Vec<&str> = dc_name.splitn(2, '.').collect();
            if parts.len() == 2 {
                domain = parts[1].to_string();
            }
        }
    }

    // If nltest didn't give us domain, try net config workstation
    if domain.is_empty() {
        if let Ok(output) = Command::new("net").args(["config", "workstation"]).output() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                let t = line.trim();
                if t.to_lowercase().starts_with("workstation domain") {
                    if let Some(val) = t.split(':').nth(1) {
                        let d = val.trim().to_string();
                        if !d.is_empty() {
                            domain = d;
                        }
                    }
                }
            }
        }
    }

    if !domain.is_empty() {
        trust_type = if domain.to_lowercase().contains("onmicrosoft") {
            "Azure AD".to_string()
        } else {
            "On-Prem AD".to_string()
        };
    }

    // If we couldn't connect, fallback to unknown
    if domain.is_empty() {
        // Try one more time with nltest to just get domain info
        if let Ok(output) = Command::new("nltest").args(["/dsgetdc:"])
            .output() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            secure_channel_ok = stdout.contains("The command completed successfully");
        }
    }

    Ok(DomainTrustStatus {
        secure_channel_ok,
        domain_name: if domain.is_empty() { "Unknown".to_string() } else { domain },
        dc_name: if dc_name.is_empty() { "N/A".to_string() } else { dc_name },
        trust_type,
    })
}

/// Helper to run a native executable and return stdout/stderr.
async fn run_native(cmd: &str, args: &[&str]) -> Result<String, String> {
    let output = Command::new(cmd)
        .args(args)
        .output()
        .map_err(|e| format!("Failed to execute {}: {e}", cmd))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if output.status.success() {
        Ok(stdout)
    } else {
        Err(if stderr.is_empty() { stdout } else { stderr })
    }
}

/// Run dcdiag test for a specific DC.
#[tauri::command]
pub async fn gp_run_dcdiag(app: tauri::AppHandle, dc_name: Option<String>) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("Domain Controller Diagnosis\n\nPerforming initial setup:\n   Done gathering physical information.\n   * Identifying AD Forest...\n   Done gathering AD Forest information.\n   * Identifying AD Domain...\n   Done gathering AD Domain information.\n\nDoing primary tests\n\n   Testing server: Default-First-Site-Name\\LAB-DC-01\n      Starting test: Connectivity\n         Connectivity test passed!\n      Starting test: NetLogons\n         NetLogons test passed!\n         [LAB-DC-01] share NETLOGON is accessible.\n\n   Passed all primary tests for LAB-DC-01.".to_string());
    }
    let dc = dc_name.unwrap_or_else(|| "localhost".to_string());
    run_native("dcdiag", &["/test:netlogons", &format!("/s:{}", dc)]).await
}

/// Run nltest to list domain controllers.
#[tauri::command]
pub async fn gp_list_domain_controllers(app: tauri::AppHandle, domain_name: Option<String>) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("List of DCs in domain LAB.SHIROSCOUT.COM:\nLAB-DC-01.LAB.SHIROSCOUT.COM [PDC, GC, LDAP, DS, KDC] (10.0.0.10)\nLAB-DC-02.LAB.SHIROSCOUT.COM [GC, LDAP, DS, KDC] (10.0.0.11)\nThe command completed successfully.".to_string());
    }
    let domain = domain_name.unwrap_or_default();
    if domain.is_empty() {
        run_native("nltest", &["/dclist:"]).await
    } else {
        run_native("nltest", &[&format!("/dclist:{}", domain)]).await
    }
}

/// Run w32tm /resync to sync time with DC.
#[tauri::command]
pub async fn gp_sync_time(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("Sending resync command to local computer...\nThe command completed successfully.\nTime synced with LAB-DC-01.LAB.SHIROSCOUT.COM (stratums: 2).".to_string());
    }
    run_native("w32tm", &["/resync", "/force"]).await
}

/// Run klist to show Kerberos tickets.
#[tauri::command]
pub async fn gp_list_kerberos_tickets(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("Cached Tickets: (3)\n\n#0> Client: Administrator @ LAB.SHIROSCOUT.COM\n    Server: krbtgt/LAB.SHIROSCOUT.COM @ LAB.SHIROSCOUT.COM\n    KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96\n    Ticket Flags 0x40e10000 -> forwardable renewable pre-authent\n    Start Time: 6/23/2026 23:00:00 (Local)\n    End Time:   6/24/2026 09:00:00 (Local)\n    Renew Time: 6/30/2026 23:00:00 (Local)\n\n#1> Client: Administrator @ LAB.SHIROSCOUT.COM\n    Server: LDAP/LAB-DC-01.LAB.SHIROSCOUT.COM @ LAB.SHIROSCOUT.COM\n    KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96\n    Ticket Flags 0x40a10000 -> forwardable pre-authent\n    Start Time: 6/23/2026 23:05:00 (Local)\n    End Time:   6/24/2026 09:00:00 (Local)\n    Renew Time: 6/30/2026 23:00:00 (Local)".to_string());
    }
    run_native("klist", &[]).await
}

/// Run dsregcmd /status for Azure AD / Entra ID status.
#[tauri::command]
pub async fn gp_dsregcmd_status(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("+----------------------------------------------------------------------+\n| Device State                                                         |\n+----------------------------------------------------------------------+\n\n             AzureAdJoined : YES\n          EnterpriseJoined : NO\n              DomainJoined : YES\n                DomainName : LAB.SHIROSCOUT.COM\n               Device Name : SHIRO-LAB-WK01".to_string());
    }
    run_native("dsregcmd", &["/status"]).await
}

/// Run whoami /groups to list group memberships.
#[tauri::command]
pub async fn gp_whoami_groups(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("GROUP INFORMATION\n-----------------\n\nGroup Name: Everyone\nType: Well-known group\nSID: S-1-1-0\nAttributes: Mandatory group, Enabled by default, Enabled group\n\nGroup Name: BUILTIN\\Administrators\nType: Alias\nSID: S-1-5-32-544\nAttributes: Mandatory group, Enabled by default, Enabled group, Owner\n\nGroup Name: LAB\\Domain Users\nType: Group\nSID: S-1-5-21-12345678-12345678-12345678-513\nAttributes: Mandatory group, Enabled by default, Enabled group\n\nGroup Name: LAB\\Workstation Admins\nType: Group\nSID: S-1-5-21-12345678-12345678-12345678-1102\nAttributes: Mandatory group, Enabled by default, Enabled group".to_string());
    }
    run_native("whoami", &["/groups", "/fo", "list"]).await
}

/// Run net config workstation for domain info.
#[tauri::command]
pub async fn gp_net_config_workstation(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("Computer name                        \\\\SHIRO-LAB-WK01\nFull Computer name                   SHIRO-LAB-WK01.LAB.SHIROSCOUT.COM\nUser name                            Administrator\n\nWorkstation active on\n      NetbiosSmb (000000000000)\n\nSoftware version                     Windows 11 Enterprise\nWorkstation domain                   LAB.SHIROSCOUT.COM\nLogon domain                         LAB\n\nCOM timeout (sec)                    3600\nSend count                           16\nSend window (sec)                    250\nThe command completed successfully.".to_string());
    }
    run_native("net", &["config", "workstation"]).await
}

/// Check GPO operational logs for errors using native wevtutil.
#[tauri::command]
pub async fn gp_check_gpo_errors(app: tauri::AppHandle, max_events: Option<u32>) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("No GPO errors found.".to_string());
    }
    let limit = max_events.unwrap_or(20);

    // Use native wevtutil to query GPO operational errors (no PowerShell)
    let output = Command::new("wevtutil")
        .args([
            "qe",
            "Microsoft-Windows-GroupPolicy/Operational",
            "/q",
            "*[System[Level=2]]",
            "/c",
            &limit.to_string(),
            "/f",
            "text",
        ])
        .output()
        .map_err(|e| format!("Failed to query GPO events: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if output.status.success() && !stdout.is_empty() {
        Ok(stdout)
    } else if stdout.is_empty() {
        Ok("No GPO errors found.".to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if stderr.is_empty() { "Failed to query GPO events".to_string() } else { stderr })
    }
}

/// List logon scripts from registry using native winreg.
#[tauri::command]
pub async fn gp_list_logon_scripts(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("=== HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Group Policy\\Scripts\\Logon ===\n  Script0 = \\\\LAB.SHIROSCOUT.COM\\SYSVOL\\LAB.SHIROSCOUT.COM\\scripts\\map-drives.ps1\n  Script1 = \\\\LAB.SHIROSCOUT.COM\\SYSVOL\\LAB.SHIROSCOUT.COM\\scripts\\audit-logon.ps1".to_string());
    }

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let mut results: Vec<String> = Vec::new();
    let script_paths = [
        r"Software\Microsoft\Windows\CurrentVersion\Group Policy\Scripts\Logon",
        r"Software\Microsoft\Windows\CurrentVersion\Group Policy\Scripts\Logoff",
    ];

    for path in &script_paths {
        if let Ok(key) = hklm.open_subkey_with_flags(*path, KEY_READ) {
            results.push(format!("=== HKLM:\\{} ===", path));
            for name in key.enum_values().filter_map(|v| v.ok()) {
                if !name.0.starts_with("PS") {
                    let val = name.1.to_string();
                    results.push(format!("  {} = {}", name.0, val));
                }
            }
        }
    }

    if results.is_empty() {
        Ok("No logon/logoff scripts found.".to_string())
    } else {
        Ok(results.join("\n"))
    }
}

/// Check NETLOGON and SYSVOL share availability using native commands.
#[tauri::command]
pub async fn gp_check_domain_shares(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("NETLOGON: ACCESSIBLE\nSYSVOL:   ACCESSIBLE".to_string());
    }

    // Get domain from registry (native, no PowerShell)
    let domain = get_domain_from_registry().unwrap_or_default();

    if domain.is_empty() {
        return Ok("NETLOGON: NOT ACCESSIBLE (no domain)\nSYSVOL:   NOT ACCESSIBLE (no domain)".to_string());
    }

    let netlogon_path = format!(r"\\{}\NETLOGON", domain);
    let sysvol_path = format!(r"\\{}\SYSVOL", domain);

    let netlogon_ok = std::fs::metadata(&netlogon_path).is_ok();
    let sysvol_ok = std::fs::metadata(&sysvol_path).is_ok();

    Ok(format!(
        "NETLOGON: {}\nSYSVOL:   {}",
        if netlogon_ok { "ACCESSIBLE" } else { "NOT ACCESSIBLE" },
        if sysvol_ok { "ACCESSIBLE" } else { "NOT ACCESSIBLE" }
    ))
}

/// Get the AD domain name from the Windows registry (native).
fn get_domain_from_registry() -> Option<String> {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters",
        KEY_READ,
    ) {
        if let Ok(domain) = key.get_value::<String, _>("Domain") {
            if !domain.is_empty() {
                return Some(domain);
            }
        }
        // Fallback to DhcpDomain
        if let Ok(domain) = key.get_value::<String, _>("DhcpDomain") {
            if !domain.is_empty() {
                return Some(domain);
            }
        }
    }
    // Last resort: try NV Domain
    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters",
        KEY_READ,
    ) {
        if let Ok(domain) = key.get_value::<String, _>("NV Domain") {
            if !domain.is_empty() {
                return Some(domain);
            }
        }
    }
    None
}
