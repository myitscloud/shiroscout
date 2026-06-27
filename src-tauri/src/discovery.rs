// src-tauri/src/discovery.rs
// Smart hostname discovery & triage — determines if a target is Local, Domain, Workgroup, or Offline.
// Uses WinRM first with DCOM fallback.

use serde::{Deserialize, Serialize};
use std::process::Command;
use std::sync::Mutex;
use tauri::State;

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

// ── Discovery Command ──────────────────────────────────────────

const DISCOVER_SCRIPT: &str = include_str!("../assets/discover.ps1");
const READINESS_SCRIPT: &str = include_str!("../assets/readiness.ps1");

#[tauri::command]
pub async fn check_readiness(target: String) -> Result<serde_json::Value, String> {
    let target = target.trim().to_string();
    // Set $TargetHost inline (no param block needed)
    let script = format!(
        "$TargetHost = '{}'; {}",
        target.replace('\'', "''"),
        READINESS_SCRIPT
    );
    let output = Command::new("powershell.exe")
        .args(&[
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy", "Bypass",
            "-Command", &script,
        ])
        .output()
        .map_err(|e| format!("Failed to run PowerShell: {}", e))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);

    let json_line = stdout
        .lines()
        .filter(|l| l.trim().starts_with('{'))
        .last()
        .ok_or_else(|| {
            let err = if stderr.trim().is_empty() { "no output" } else { stderr.trim() };
            format!("Readiness check failed for '{}': {}", target, err)
        })?;

    serde_json::from_str::<serde_json::Value>(json_line)
        .map_err(|e| format!("Failed to parse readiness result: {}. Raw: {}", e, json_line))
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

    let cred = cred_store.get(&target_arg);

    let mut full_script = String::from("$ErrorActionPreference = 'Stop'\n$ProgressPreference = 'SilentlyContinue'\n");
    full_script.push_str(&format!(
        "$TargetHost = '{}'\n",
        target_arg.replace('\'', "''")
    ));

    if let Some(c) = &cred {
        full_script.push_str(
            "$securePass = New-Object System.Security.SecureString\n$env:SHIRO_PASS.ToCharArray() | ForEach-Object { $securePass.AppendChar($_) }\n"
        );
        full_script.push_str(&format!(
            "$Credential = New-Object System.Management.Automation.PSCredential ('{}', $securePass)\n",
            c.username.replace('\'', "''")
        ));
    } else {
        full_script.push_str("$Credential = $null\n");
    }

    full_script.push_str(DISCOVER_SCRIPT);

    // Encode as base64 for -EncodedCommand (avoid quoting issues with -Command)
    use std::io::Write;
    let utf16le: Vec<u16> = full_script.encode_utf16().collect();
    let bytes: Vec<u8> = utf16le
        .iter()
        .flat_map(|c| c.to_le_bytes())
        .collect();
    let mut encoder = base64::write::EncoderStringWriter::new(&base64::engine::general_purpose::STANDARD);
    encoder.write_all(&bytes).expect("base64 encoding failed");
    let encoded = encoder.into_inner();

    let mut cmd = Command::new("powershell.exe");
    cmd.args(&[
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy", "Bypass",
        "-OutputFormat", "Text",
        "-EncodedCommand", &encoded,
    ]);

    if let Some(c) = &cred {
        cmd.env("SHIRO_PASS", &c.password);
    }

    let output = cmd
        .output()
        .map_err(|e| format!("Failed to run PowerShell: {}", e))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);

    // Find the last JSON line (PS may emit warnings before it)
    let json_line = stdout
        .lines()
        .filter(|l| l.trim().starts_with('{'))
        .last()
        .ok_or_else(|| {
            let err = if stderr.trim().is_empty() { "no output" } else { stderr.trim() };
            format!("Discovery failed for '{}': {}", target_arg, err)
        })?;

    serde_json::from_str::<DiscoveryResult>(json_line)
        .map_err(|e| format!("Failed to parse discovery result: {}. Raw output: {}", e, json_line))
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
}