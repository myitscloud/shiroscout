// src-tauri/src/discovery.rs
// Smart hostname discovery & triage — determines if a target is Local, Domain, Workgroup, or Offline.
// Uses native Rust TcpStream + winreg (no PowerShell).

use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;
use std::net::TcpStream;
use std::time::Duration;

// ── Data Structures ────────────────────────────────────────────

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
fn check_port(host: &str, port: u16, timeout: Duration) -> bool {
    TcpStream::connect_timeout(
        &format!("{}:{}", host, port).parse().unwrap(),
        timeout,
    ).is_ok()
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

// ── Discovery Command (Native) ─────────────────────────────────

#[tauri::command]
pub async fn check_readiness(target: String) -> Result<serde_json::Value, String> {
    let target = target.trim().to_string();
    if target.is_empty() || target == "." {
        // Local machine — always ready
        return Ok(serde_json::json!({
            "Status": "Ready",
            "TargetType": "Local",
            "Message": "Local machine is ready",
            "OpenPorts": [],
            "DomainName": null
        }));
    }

    // Check if host is reachable via DNS
    let host_str = target.clone();
    let reachable = tokio::task::spawn_blocking(move || {
        let open_ports = check_open_ports(&host_str);
        !open_ports.is_empty()
    }).await.map_err(|e| format!("Readiness check error: {}", e))?;

    if reachable {
        Ok(serde_json::json!({
            "Status": "Ready",
            "TargetType": "Remote",
            "Message": format!("Host '{}' is reachable", target),
            "OpenPorts": [],
            "DomainName": null
        }))
    } else {
        Ok(serde_json::json!({
            "Status": "Offline",
            "TargetType": "Unknown",
            "Message": format!("Host '{}' is not reachable", target),
            "OpenPorts": [],
            "DomainName": null
        }))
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

    let requires_creds = open_ports.contains(&5985) || open_ports.contains(&5986);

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
}