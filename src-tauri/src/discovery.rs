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
pub async fn discover_target(target: String) -> Result<DiscoveryResult, String> {
    let target = target.trim().to_string();
    let target_arg = if target.is_empty() || target == "." {
        ".".to_string()
    } else {
        target
    };

    let script = format!(
        "$TargetHost = '{}'; {}",
        target_arg.replace('\'', "''"),
        DISCOVER_SCRIPT
    );

    let output = Command::new("powershell.exe")
        .args(&[
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy", "Bypass",
            "-OutputFormat", "Text",
            "-Command", &script,
        ])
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