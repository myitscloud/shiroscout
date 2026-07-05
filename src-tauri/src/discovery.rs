// src-tauri/src/discovery.rs
// Smart hostname discovery & triage — determines if a target is Local, Domain, Workgroup, or Offline.
// Uses native Rust TcpStream + winreg (no PowerShell).

use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::time::Duration;

// ── Data Structures ────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ReadinessCheck {
    #[serde(rename = "Name")]
    pub name: String,
    #[serde(rename = "Status")]
    pub status: String,      // "pass" | "warn" | "fail"
    #[serde(rename = "Detail")]
    pub detail: String,
    #[serde(rename = "Fix")]
    pub fix: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ReadinessResult {
    #[serde(rename = "AllPassed")]
    pub all_passed: bool,
    #[serde(rename = "Checks")]
    pub checks: Vec<ReadinessCheck>,
    #[serde(rename = "Failed")]
    pub failed: usize,
    #[serde(rename = "Hostname")]
    pub hostname: String,
    #[serde(rename = "Passed")]
    pub passed: usize,
    #[serde(rename = "Total")]
    pub total: usize,
    #[serde(rename = "Warnings")]
    pub warnings: usize,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct DiscoveryResult {
    #[serde(rename = "TargetType")]
    pub target_type: String,      // "Local" | "Domain" | "Workgroup" | "Unknown"
    #[serde(rename = "Status")]
    pub status: String,           // "Ready" | "AccessDenied" | "Offline" | "Error"
    #[serde(rename = "RequiresCreds")]
    pub requires_creds: bool,
    #[serde(rename = "Message")]
    pub message: String,
    #[serde(rename = "DomainName")]
    pub domain_name: Option<String>,
    #[serde(rename = "OpenPorts")]
    pub open_ports: Vec<u16>,     // Ports found open: 135, 445, 5985, 3389
}

// ── Host History (in-memory, persisted per session) ────────────

pub struct HostHistory {
    inner: Mutex<Vec<String>>,
}

impl HostHistory {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(Vec::new()),
        }
    }
}

#[tauri::command]
pub fn get_host_history(state: State<'_, HostHistory>) -> Vec<String> {
    state.inner.lock().unwrap().clone()
}

#[tauri::command]
pub fn add_host_to_history(target: String, state: State<'_, HostHistory>) {
    let mut history = state.inner.lock().unwrap();
    // Remove existing entry to move it to front (most recent)
    history.retain(|h| h.to_lowercase() != target.to_lowercase());
    history.insert(0, target);
    // Keep max 100 entries
    if history.len() > 100 {
        history.truncate(100);
    }
}

#[tauri::command]
pub fn clear_host_history(state: State<'_, HostHistory>) {
    state.inner.lock().unwrap().clear();
}

// ── Native Port Check ──────────────────────────────────────────

/// Check if a TCP port is open on a target host.
/// Resolves hostnames to IP addresses using DNS (ToSocketAddrs)
/// before connecting with a timeout.
fn check_port(host: &str, port: u16, timeout: Duration) -> bool {
    // Resolve hostname to IP addresses via DNS
    let addr_str = format!("{}:{}", host, port);
    let addrs: Vec<SocketAddr> = match addr_str.to_socket_addrs() {
        Ok(addrs) => addrs.collect(),
        Err(_) => return false, // DNS resolution failed
    };
    if addrs.is_empty() {
        return false; // No addresses resolved
    }
    // Try each resolved address until one succeeds
    for addr in &addrs {
        if TcpStream::connect_timeout(addr, timeout).is_ok() {
            return true;
        }
    }
    false
}

/// Check which of the standard remote-management ports are open.
fn check_open_ports(host: &str) -> Vec<u16> {
    let timeout = Duration::from_secs(3);
    let ports_to_check = [135u16, 445u16, 5985u16, 5986u16, 3389u16];
    ports_to_check
        .iter()
        .filter(|&&p| check_port(host, p, timeout))
        .copied()
        .collect()
}

// ── Readiness Check (Structured) ───────────────────────────────

/// Run a single protocol check against the target host.
fn check_protocol(host: &str, port: u16, timeout: Duration) -> bool {
    check_port(host, port, timeout)
}

/// Build the full readiness check set for a target host.
fn run_readiness_checks(host: &str) -> Vec<ReadinessCheck> {
    let timeout = Duration::from_secs(3);
    let host_lower = host.to_lowercase();
    let is_local = host_lower == "." || host_lower == "localhost" || host_lower == "127.0.0.1";
    let host_for_check = if is_local { "127.0.0.1" } else { host };

    let mut checks = Vec::new();

    // ICMP / basic reachability (ping via port echo or just port scan presence)
    let icmp_ok = check_open_ports(host_for_check);
    checks.push(ReadinessCheck {
        name: "ICMP".into(),
        status: if !icmp_ok.is_empty() { "pass".into() } else { "fail".into() },
        detail: if !icmp_ok.is_empty() {
            format!("Host reachable — {} port(s) open", icmp_ok.len())
        } else {
            "Host is not reachable on any standard management port".into()
        },
        fix: if icmp_ok.is_empty() {
            "Check firewall rules, network connectivity, and that the host is powered on.".into()
        } else {
            String::new()
        },
    });

    // DCOM (DCE/RPC) — port 135
    let dcom_ok = check_protocol(host_for_check, 135, timeout);
    checks.push(ReadinessCheck {
        name: "DCOM".into(),
        status: if dcom_ok { "pass".into() } else { "fail".into() },
        detail: if dcom_ok {
            "DCE/RPC endpoint mapper is reachable (port 135)".into()
        } else {
            "DCE/RPC endpoint mapper is not reachable".into()
        },
        fix: if dcom_ok { String::new() } else {
            "Ensure 'Remote Procedure Call (RPC)' service is running and port 135 is allowed through Windows Firewall.".into()
        },
    });

    // SMB — port 445
    let smb_ok = check_protocol(host_for_check, 445, timeout);
    checks.push(ReadinessCheck {
        name: "SMB".into(),
        status: if smb_ok { "pass".into() } else { "fail".into() },
        detail: if smb_ok {
            "SMB service is reachable (port 445)".into()
        } else {
            "SMB service is not reachable".into()
        },
        fix: if smb_ok { String::new() } else {
            "Enable 'File and Printer Sharing' in Windows Firewall, or ensure the Server service (lanmanserver) is running.".into()
        },
    });

    // RDP — port 3389
    let rdp_ok = check_protocol(host_for_check, 3389, timeout);
    checks.push(ReadinessCheck {
        name: "RDP".into(),
        status: if rdp_ok { "pass".into() } else { "fail".into() },
        detail: if rdp_ok {
            "Remote Desktop service is reachable (port 3389)".into()
        } else {
            "Remote Desktop service is not reachable".into()
        },
        fix: if rdp_ok { String::new() } else {
            "Enable Remote Desktop in System Settings or run: 'reg add \"HKLM\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server\" /v fDenyTSConnections /t REG_DWORD /d 0 /f'".into()
        },
    });

    // WSMan/WinRM — port 5985 (HTTP)
    let wsman_ok = check_protocol(host_for_check, 5985, timeout);
    checks.push(ReadinessCheck {
        name: "WSMan".into(),
        status: if wsman_ok { "pass".into() } else { "warn".into() },
        detail: if wsman_ok {
            "Windows Remote Management (WinRM) is reachable on port 5985".into()
        } else {
            "Windows Remote Management (WinRM) is not reachable on port 5985".into()
        },
        fix: if wsman_ok { String::new() } else {
            "Run: 'Enable-PSRemoting -Force' on the target host. Ensure WinRM service is running and firewall rule 'Windows Remote Management (HTTP-In)' is enabled.".into()
        },
    });

    // WinRM HTTPS — port 5986
    let wsman_ssl_ok = check_protocol(host_for_check, 5986, timeout);
    checks.push(ReadinessCheck {
        name: "WinRM-SSL".into(),
        status: if wsman_ssl_ok { "pass".into() } else { "warn".into() },
        detail: if wsman_ssl_ok {
            "Windows Remote Management (HTTPS) is reachable on port 5986".into()
        } else {
            "Windows Remote Management (HTTPS) is not reachable on port 5986".into()
        },
        fix: if wsman_ssl_ok { String::new() } else {
            "Configure WinRM with HTTPS binding using: 'winrm create winrm/config/Listener?Address=*+Transport=HTTPS'".into()
        },
    });

    checks
}

// ── Discovery Command (Native) ─────────────────────────────────

#[tauri::command]
pub async fn check_readiness(target: String) -> ReadinessResult {
    let target = target.trim().to_string();
    let hostname = if target.is_empty() || target == "." {
        "localhost".to_string()
    } else {
        target.clone()
    };

    let host_for_checks = hostname.clone();
    let checks = tokio::task::spawn_blocking(move || {
        run_readiness_checks(&host_for_checks)
    }).await.unwrap_or_else(|_| vec![]);

    let total = checks.len();
    let passed = checks.iter().filter(|c| c.status == "pass").count();
    let warnings = checks.iter().filter(|c| c.status == "warn").count();
    let failed = checks.iter().filter(|c| c.status == "fail").count();
    let all_passed = failed == 0 && warnings == 0;

    ReadinessResult {
        all_passed,
        checks,
        failed,
        hostname,
        passed,
        total,
        warnings,
    }
}

#[tauri::command]
pub async fn discover_target(
    target: String,
    cred_store: State<'_, crate::credentials::CredentialStore>,
) -> Result<DiscoveryResult, String> {
    let target = target.trim().to_string();
    let target_arg = if target.is_empty() || target == "." {
        ".".to_string()
    } else {
        target
    };

    let _cred = cred_store.get(&target_arg);

    // ── Local Machine Discovery ──
    if target_arg == "." || target_arg.to_lowercase() == "localhost" || target_arg == "127.0.0.1" {
        // Determine domain join status from registry (native)
        let domain_name = get_domain_name();
        let target_type = if domain_name.is_some() { "Domain" } else { "Workgroup" };

        // Check open ports locally
        let open_ports = check_open_ports("127.0.0.1");

        return Ok(DiscoveryResult {
            target_type: target_type.to_string(),
            status: "Ready".to_string(),
            requires_creds: false,
            message: "Local machine discovered successfully".to_string(),
            domain_name,
            open_ports,
        });
    }

    // ── Remote Machine Discovery ──
    // Check open ports
    let open_ports = check_open_ports(&target_arg);

    if open_ports.is_empty() {
        return Ok(DiscoveryResult {
            target_type: "Unknown".to_string(),
            status: "Offline".to_string(),
            requires_creds: false,
            message: format!("Host '{}' is not reachable on any management port", target_arg),
            domain_name: None,
            open_ports: vec![],
        });
    }

    // Port 445 open → likely Windows domain member; try to determine domain
    let domain_name = if open_ports.contains(&445) {
        get_remote_domain_name(&target_arg)
    } else {
        None
    };

    let target_type = if domain_name.is_some() {
        "Domain"
    } else if open_ports.contains(&445) || open_ports.contains(&135) {
        "Workgroup"
    } else {
        "Unknown"
    };

    // Domain targets and workgroup targets ALWAYS require credentials.
    // Never assume the current user's session has the right privileges.
    // Enterprise IT often uses separate admin, DA, and service accounts.
    let requires_creds = target_type == "Domain" || target_type == "Workgroup";

    Ok(DiscoveryResult {
        target_type: target_type.to_string(),
        status: "Ready".to_string(),
        requires_creds,
        message: format!("Host '{}' discovered with {} open port(s)", target_arg, open_ports.len()),
        domain_name,
        open_ports,
    })
}

/// Get the domain name from the registry (local machine).
fn get_domain_name() -> Option<String> {
    use winreg::enums::*;
    use winreg::RegKey;
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    if let Ok(key) = hklm.open_subkey(r"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters") {
        if let Ok(domain) = key.get_value::<String, _>("Domain") {
            if !domain.is_empty() && !domain.to_lowercase().contains("workgroup") {
                return Some(domain);
            }
        }
    }
    None
}

/// Attempt to determine remote domain name via nbtstat (native).
fn get_remote_domain_name(host: &str) -> Option<String> {
    let output = std::process::Command::new("nbtstat")
        .args(["-A", host])
        .output()
        .ok()?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    // Look for domain name in nbtstat output (line with <00> type GROUP)
    for line in stdout.lines() {
        if line.contains("<00>") && line.contains("GROUP") {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if let Some(name) = parts.first() {
                let name = name.to_string();
                if !name.is_empty() {
                    return Some(name);
                }
            }
        }
    }
    None
}

// ── Tests ─────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_host_history_new_empty() {
        let hist = HostHistory::new();
        let inner = hist.inner.lock().unwrap();
        assert!(inner.is_empty());
    }

    #[test]
    fn test_host_history_inner_adds_to_front() {
        let hist = HostHistory::new();
        {
            let mut inner = hist.inner.lock().unwrap();
            // Simulate add_host_to_history logic
            inner.retain(|h| h.to_lowercase() != "pc1".to_string());
            inner.insert(0, "pc1".to_string());
            inner.retain(|h| h.to_lowercase() != "pc2".to_string());
            inner.insert(0, "pc2".to_string());
        }
        let inner = hist.inner.lock().unwrap();
        assert_eq!(inner.len(), 2);
        assert_eq!(inner[0], "pc2");
        assert_eq!(inner[1], "pc1");
    }

    #[test]
    fn test_host_history_deduplicates_case_insensitive() {
        let hist = HostHistory::new();
        {
            let mut inner = hist.inner.lock().unwrap();
            inner.retain(|h| h.to_lowercase() != "pc-one".to_lowercase());
            inner.insert(0, "PC-ONE".to_string());
            inner.retain(|h| h.to_lowercase() != "pc-one".to_lowercase());
            inner.insert(0, "pc-one".to_string());
        }
        let inner = hist.inner.lock().unwrap();
        assert_eq!(inner.len(), 1);
        assert_eq!(inner[0], "pc-one");
    }

    #[test]
    fn test_host_history_truncates_at_100() {
        let hist = HostHistory::new();
        {
            let mut inner = hist.inner.lock().unwrap();
            for i in 0..150 {
                inner.retain(|h| h.to_lowercase() != format!("pc-{}", i).to_lowercase());
                inner.insert(0, format!("pc-{}", i));
                if inner.len() > 100 {
                    inner.truncate(100);
                }
            }
        }
        let inner = hist.inner.lock().unwrap();
        assert_eq!(inner.len(), 100);
        assert_eq!(inner[0], "pc-149");
    }

    #[test]
    fn test_host_history_clear() {
        let hist = HostHistory::new();
        {
            let mut inner = hist.inner.lock().unwrap();
            inner.push("pc1".to_string());
            inner.push("pc2".to_string());
        }
        {
            let mut inner = hist.inner.lock().unwrap();
            inner.clear();
        }
        let inner = hist.inner.lock().unwrap();
        assert!(inner.is_empty());
    }

    #[test]
    fn test_discovery_result_serialization() {
        let result = DiscoveryResult {
            target_type: "Domain".to_string(),
            status: "Ready".to_string(),
            requires_creds: false,
            message: "OK".to_string(),
            domain_name: Some("contoso.com".to_string()),
            open_ports: vec![135, 445, 5985],
        };
        let json = serde_json::to_value(&result).unwrap();
        assert_eq!(json["TargetType"], "Domain");
        assert_eq!(json["Status"], "Ready");
        assert_eq!(json["RequiresCreds"], false);
        assert_eq!(json["DomainName"], "contoso.com");
        assert_eq!(json["OpenPorts"], serde_json::json!([135, 445, 5985]));
    }

    #[test]
    fn test_discovery_result_deserialization() {
        let json = r#"{
            "TargetType": "Workgroup",
            "Status": "Offline",
            "RequiresCreds": true,
            "Message": "No route to host",
            "DomainName": null,
            "OpenPorts": []
        }"#;
        let result: DiscoveryResult = serde_json::from_str(json).unwrap();
        assert_eq!(result.target_type, "Workgroup");
        assert_eq!(result.status, "Offline");
        assert!(result.requires_creds);
        assert_eq!(result.message, "No route to host");
        assert!(result.domain_name.is_none());
        assert!(result.open_ports.is_empty());
    }

    #[test]
    fn test_discovery_result_default_values() {
        let result = DiscoveryResult {
            target_type: "Unknown".to_string(),
            status: "Error".to_string(),
            requires_creds: false,
            message: String::new(),
            domain_name: None,
            open_ports: vec![],
        };
        assert_eq!(result.target_type, "Unknown");
        assert!(result.open_ports.is_empty());
    }

    #[test]
    fn test_check_port_timeout() {
        // A non-routable IP should timeout quickly
        let result = check_port("10.255.255.1", 9999, Duration::from_millis(100));
        assert!(!result);
    }

    #[test]
    fn test_get_domain_name_from_registry() {
        // Should either return Some or None without panicking
        let domain = get_domain_name();
        // Just verify it doesn't panic and returns a consistent type
        if let Some(ref d) = domain {
            assert!(!d.is_empty());
        }
    }

    #[test]
    fn test_check_open_ports_empty() {
        // Non-routable IP should return empty
        let ports = check_open_ports("10.255.255.1");
        assert!(ports.is_empty());
    }

    // ── Readiness Results tests ────────────────────────────────

    #[test]
    fn test_readiness_check_serialization() {
        let check = ReadinessCheck {
            name: "SMB".into(),
            status: "pass".into(),
            detail: "SMB is reachable".into(),
            fix: String::new(),
        };
        let json = serde_json::to_value(&check).unwrap();
        assert_eq!(json["Name"], "SMB");
        assert_eq!(json["Status"], "pass");
        assert_eq!(json["Detail"], "SMB is reachable");
        assert_eq!(json["Fix"], "");
    }

    #[test]
    fn test_readiness_result_serialization() {
        let result = ReadinessResult {
            all_passed: true,
            checks: vec![
                ReadinessCheck {
                    name: "ICMP".into(),
                    status: "pass".into(),
                    detail: "Reachable".into(),
                    fix: String::new(),
                },
                ReadinessCheck {
                    name: "SMB".into(),
                    status: "pass".into(),
                    detail: "Port 445 open".into(),
                    fix: String::new(),
                },
            ],
            failed: 0,
            hostname: "pc-01".into(),
            passed: 2,
            total: 2,
            warnings: 0,
        };
        let json = serde_json::to_value(&result).unwrap();
        assert_eq!(json["AllPassed"], true);
        assert_eq!(json["Failed"], 0);
        assert_eq!(json["Passed"], 2);
        assert_eq!(json["Total"], 2);
        assert_eq!(json["Warnings"], 0);
        assert_eq!(json["Hostname"], "pc-01");
        assert_eq!(json["Checks"].as_array().unwrap().len(), 2);
        assert_eq!(json["Checks"][0]["Name"], "ICMP");
        assert_eq!(json["Checks"][1]["Name"], "SMB");
    }

    #[test]
    fn test_readiness_result_deserialization() {
        let json = r#"{
            "AllPassed": false,
            "Checks": [
                {"Name":"ICMP","Status":"fail","Detail":"Unreachable","Fix":"Check power/network"},
                {"Name":"RDP","Status":"pass","Detail":"Port 3389 open","Fix":""}
            ],
            "Failed": 1,
            "Hostname": "remote-pc",
            "Passed": 1,
            "Total": 2,
            "Warnings": 0
        }"#;
        let result: ReadinessResult = serde_json::from_str(json).unwrap();
        assert!(!result.all_passed);
        assert_eq!(result.failed, 1);
        assert_eq!(result.passed, 1);
        assert_eq!(result.total, 2);
        assert_eq!(result.hostname, "remote-pc");
        assert_eq!(result.checks[0].name, "ICMP");
        assert_eq!(result.checks[0].status, "fail");
        assert_eq!(result.checks[1].name, "RDP");
        assert_eq!(result.checks[1].status, "pass");
    }

    #[test]
    fn test_run_readiness_checks_offline_host() {
        // A non-routable host should produce failure checks with actionable fixes
        let checks = run_readiness_checks("10.255.255.1");
        assert!(!checks.is_empty(), "Should always return checks");
        // ICMP should fail
        let icmp = checks.iter().find(|c| c.name == "ICMP").unwrap();
        assert_eq!(icmp.status, "fail");
        assert!(!icmp.fix.is_empty(), "Should have a fix suggestion");
    }

    #[test]
    fn test_run_readiness_checks_localhost_defaults() {
        // Localhost should typically have some ports open (RPC, etc.)
        let checks = run_readiness_checks("127.0.0.1");
        assert!(!checks.is_empty(), "Should always return checks");
        // Verify all expected check names are present
        let names: Vec<&str> = checks.iter().map(|c| c.name.as_str()).collect();
        assert!(names.contains(&"ICMP"));
        assert!(names.contains(&"DCOM"));
        assert!(names.contains(&"SMB"));
        assert!(names.contains(&"RDP"));
        assert!(names.contains(&"WSMan"));
        assert!(names.contains(&"WinRM-SSL"));
        assert_eq!(checks.len(), 6);
    }

    #[test]
    fn test_readiness_check_passed_warn_fail_counts() {
        let result = ReadinessResult {
            all_passed: false,
            checks: vec![
                ReadinessCheck {
                    name: "A".into(), status: "pass".into(),
                    detail: "".into(), fix: "".into(),
                },
                ReadinessCheck {
                    name: "B".into(), status: "warn".into(),
                    detail: "".into(), fix: "".into(),
                },
                ReadinessCheck {
                    name: "C".into(), status: "fail".into(),
                    detail: "".into(), fix: "".into(),
                },
                ReadinessCheck {
                    name: "D".into(), status: "pass".into(),
                    detail: "".into(), fix: "".into(),
                },
            ],
            failed: 1,
            hostname: "test".into(),
            passed: 2,
            total: 4,
            warnings: 1,
        };
        assert!(!result.all_passed);
        assert_eq!(result.failed, 1);
        assert_eq!(result.warnings, 1);
        assert_eq!(result.passed, 2);
        assert_eq!(result.total, 4);
    }
}
