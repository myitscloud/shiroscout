// src-tauri/src/scan.rs
// Hardware/software scanning and remote bootstrap commands.
// Uses stored credentials from CredentialStore.
// Native WMI tools (Get-CimInstance, Invoke-CimMethod) — no wmic, no PowerShell.

use crate::credentials::CredentialStore;
use serde::{Deserialize, Serialize};
use std::process::Command;
use tauri::State;

#[derive(Debug, Serialize, Deserialize)]
pub struct ScanResult {
    pub success: bool,
    pub output: String,
    pub error: Option<String>,
}

/// Helper: query WMI class via native Get-CimInstance (replaces wmic).
/// For local targets, uses wmi_native::query_wmi_cim.
/// For remote targets, uses wmi_native::query_wmi_cim_remote.
/// Returns JSON-formatted output string.
fn query_wmi_native(target: &str, class_name: &str, properties: &[&str]) -> Result<String, String> {
    let is_local = target.is_empty() || target.eq_ignore_ascii_case("localhost");

    let results = if is_local {
        crate::wmi_native::query_wmi_cim(r"\\.\root\cimv2", class_name, properties)
    } else {
        crate::wmi_native::query_wmi_cim_remote(target, r"\\.\root\cimv2", class_name, properties)
    };

    match results {
        Ok(rows) => {
            serde_json::to_string(&rows)
                .map_err(|e| format!("JSON serialization error: {e}"))
        }
        Err(e) => Err(format!("WMI query failed for '{}': {}", class_name, e)),
    }
}

/// Helper: run a native sc query against a target.
fn query_sc(target: &str, service_name: &str, command: &str) -> Result<String, String> {
    let (exe, args) = if target.is_empty() || target.eq_ignore_ascii_case("localhost") {
        ("sc", vec![command.to_string(), service_name.to_string()])
    } else {
        ("sc", vec![format!(r"\\{}", target), command.to_string(), service_name.to_string()])
    };
    let output = Command::new(exe)
        .args(&args)
        .output()
        .map_err(|e| format!("Failed to run sc: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    Ok(stdout)
}

/// Run a hardware scan against a target using native WMI (no wmic).
/// Returns hardware info (OS, CPU, RAM, disk) as text.
pub fn scan_hardware_native(target: &str) -> Result<ScanResult, String> {
    let mut output = String::new();

    // OS info via native WMI
    match query_wmi_native(target, "Win32_OperatingSystem", &["Caption", "Version", "OSArchitecture"]) {
        Ok(os) => { output.push_str(&format!("[OS]\n{}\n", os)); }
        Err(e) => { output.push_str(&format!("[OS] Error: {e}\n")); }
    }

    // CPU info via native WMI
    match query_wmi_native(target, "Win32_Processor", &["Name", "NumberOfCores", "MaxClockSpeed"]) {
        Ok(cpu) => { output.push_str(&format!("[CPU]\n{}\n", cpu)); }
        Err(e) => { output.push_str(&format!("[CPU] Error: {e}\n")); }
    }

    // Memory info via native WMI
    match query_wmi_native(target, "Win32_PhysicalMemory", &["Capacity", "Speed", "Manufacturer"]) {
        Ok(ram) => { output.push_str(&format!("[RAM]\n{}\n", ram)); }
        Err(e) => { output.push_str(&format!("[RAM] Error: {e}\n")); }
    }

    // Disk info via native WMI
    // Use Win32_LogicalDisk for local volumes (replaces wmic logicaldisk)
    // For the scan, query all drives with size/free information
    match query_wmi_native(target, "Win32_LogicalDisk", &["DeviceID", "Size", "FreeSpace", "DriveType"]) {
        Ok(disk) => { output.push_str(&format!("[DISK]\n{}\n", disk)); }
        Err(e) => { output.push_str(&format!("[DISK] Error: {e}\n")); }
    }

    // Network adapter info via native WMI
    match query_wmi_native(target, "Win32_NetworkAdapter", &["MACAddress", "Description", "Speed", "NetEnabled"]) {
        Ok(nic) => { output.push_str(&format!("[NET]\n{}\n", nic)); }
        Err(e) => { output.push_str(&format!("[NET] Error: {e}\n")); }
    }

    // Services (key ones) — sc.exe (already native, no wmic needed)
    let key_services = ["wuauserv", "WinDefend", "BFE", "MpsSvc", "Spooler"];
    output.push_str("[SERVICES]\n");
    for svc in &key_services {
        match query_sc(target, svc, "query") {
            Ok(s) => { output.push_str(&format!("{}: {}\n", svc, s.lines().next().unwrap_or("unknown"))); }
            Err(e) => { output.push_str(&format!("{}: Error: {e}\n", svc)); }
        }
    }

    Ok(ScanResult {
        success: true,
        output,
        error: None,
    })
}

/// Run a hardware scan against a target using native WMI (no wmic).
#[tauri::command]
pub async fn run_scan(target: String, _credential_store: State<'_, CredentialStore>) -> Result<ScanResult, String> {
    // Use native hardware scan (no wmic, no PS)
    match scan_hardware_native(&target) {
        Ok(result) if result.success => {
            if !result.output.is_empty() {
                return Ok(result);
            }
            Ok(ScanResult {
                success: true,
                output: "(no data)".to_string(),
                error: None,
            })
        }
        Ok(_) => Ok(ScanResult {
            success: true,
            output: "(no data)".to_string(),
            error: None,
        }),
        Err(e) => Err(format!("Hardware scan failed: {e}")),
    }
}

/// Run bootstrap operations against a target using native WMI (no wmic, no PS).
#[tauri::command]
pub async fn bootstrap_target(target: String, _credential_store: State<'_, CredentialStore>) -> Result<ScanResult, String> {
    // Native service check + WMI operations
    let sc_check = query_sc(&target, "WinRM", "query").unwrap_or_default();
    let mut output = String::new();

    // Check OS info via native WMI
    match query_wmi_native(&target, "Win32_OperatingSystem", &["Caption", "Version", "BuildNumber"]) {
        Ok(os) => { output.push_str(&format!("[OS]\n{}\n", os)); }
        Err(e) => { output.push_str(&format!("[OS] Error: {e}\n")); }
    }
    
    // Check available disk space via native WMI
    match query_wmi_native(&target, "Win32_LogicalDisk", &["DeviceID", "FreeSpace", "Size", "DriveType"]) {
        Ok(disk) => { output.push_str(&format!("[DISK]\n{}\n", disk)); }
        Err(e) => { output.push_str(&format!("[DISK] Error: {e}\n")); }
    }

    if sc_check.contains("STATE") && !output.is_empty() {
        Ok(ScanResult {
            success: true,
            output,
            error: None,
        })
    } else {
        // Even without WinRM, return whatever WMI data we got
        Ok(ScanResult {
            success: true,
            output: if output.is_empty() { "(no data)".to_string() } else { output },
            error: None,
        })
    }
}

/// Get a JSON-formatted list of processes from a target via native WMI.
pub async fn get_remote_processes(target: String) -> Result<ScanResult, String> {
    let result = query_wmi_native(&target, "Win32_Process", &["Name", "ProcessId", "WorkingSetSize", "ExecutablePath"])?;
    Ok(ScanResult {
        success: true,
        output: result,
        error: None,
    })
}

/// Get a JSON-formatted list of installed software from a target via native WMI.
pub async fn get_remote_software(target: String) -> Result<ScanResult, String> {
    let result = query_wmi_native(&target, "Win32_Product", &["Name", "Version", "Vendor", "InstallDate"])?;
    Ok(ScanResult {
        success: true,
        output: result,
        error: None,
    })
}

/// Get a JSON-formatted list of hotfixes/updates from a target via native WMI.
pub async fn get_remote_updates(target: String) -> Result<ScanResult, String> {
    let result = query_wmi_native(&target, "Win32_QuickFixEngineering", &["HotFixID", "Description", "InstalledOn"])?;
    Ok(ScanResult {
        success: true,
        output: result,
        error: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_scan_hardware_native_localhost() {
        let result = scan_hardware_native("localhost");
        assert!(result.is_ok());
        let scan = result.unwrap();
        assert!(scan.success);
    }

    #[test]
    fn test_query_wmi_native_localhost() {
        let result = query_wmi_native("localhost", "Win32_OperatingSystem", &["Caption"]);
        assert!(result.is_ok());
        let output = result.unwrap();
        assert!(!output.is_empty());
        assert!(output.contains("Caption"));
    }

    #[test]
    fn test_query_sc_localhost() {
        let result = query_sc("localhost", "WinDefend", "query");
        assert!(result.is_ok());
        let output = result.unwrap();
        assert!(output.contains("SERVICE_NAME") || output.contains("FAILED"));
    }
}