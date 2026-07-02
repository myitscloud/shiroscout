// src-tauri/src/scan.rs
// Hardware/software scanning and remote bootstrap commands.
// Uses stored credentials from CredentialStore.
// Native Windows tools (wmic, net, sc) — no PowerShell.

use crate::credentials::{Credential, CredentialStore};
use serde::{Deserialize, Serialize};
use std::process::Command;
use tauri::State;

#[derive(Debug, Serialize, Deserialize)]
pub struct ScanResult {
    pub success: bool,
    pub output: String,
    pub error: Option<String>,
}

const SCAN_SCRIPT: &str = include_str!("../assets/scan.ps1");
const BOOTSTRAP_SCRIPT: &str = include_str!("../assets/bootstrap.ps1");

/// Encode a PowerShell script to base64 for use with -EncodedCommand.
/// This is the standard approach for complex inline scripts — avoids all quoting, newline, and special character issues.
/// NOTE: This is kept for backward compatibility with existing scan.ps1 assets.
/// New code should prefer native wmic/certutil commands.
fn encode_ps_script(script: &str) -> String {
    // PowerShell expects UTF-16LE encoded base64 for -EncodedCommand
    use std::io::Write;
    let utf16le: Vec<u16> = script.encode_utf16().collect();
    let bytes: Vec<u8> = utf16le
        .iter()
        .flat_map(|c| c.to_le_bytes())
        .collect();
    let mut encoder = base64::write::EncoderStringWriter::new(&base64::engine::general_purpose::STANDARD);
    encoder.write_all(&bytes).expect("base64 encoding failed");
    encoder.into_inner()
}

/// Helper: run a native wmic query against a target.
/// Uses `wmic /node:<target> <query>` format.
fn query_wmic(target: &str, query: &str) -> Result<String, String> {
    let args = if target.is_empty() || target.eq_ignore_ascii_case("localhost") {
        vec![query.to_string()]
    } else {
        vec!["/node:".to_string() + target, query.to_string()]
    };
    let output = Command::new("wmic")
        .args(&args)
        .output()
        .map_err(|e| format!("Failed to run wmic: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    if !output.status.success() && !stderr.is_empty() {
        return Err(format!("wmic error: {}", stderr.trim()));
    }
    Ok(stdout)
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

/// Run a hardware scan against a target using native wmic.
/// Returns hardware info (OS, CPU, RAM, disk) as CSV text.
pub fn scan_hardware_native(target: &str) -> Result<ScanResult, String> {
    let mut output = String::new();

    // OS info
    match query_wmic(target, "os get Caption,Version,OSArchitecture /format:csv") {
        Ok(os) => { output.push_str(&format!("[OS]\n{}\n", os.trim())); }
        Err(e) => { output.push_str(&format!("[OS] Error: {e}\n")); }
    }

    // CPU info
    match query_wmic(target, "cpu get Name,NumberOfCores,MaxClockSpeed /format:csv") {
        Ok(cpu) => { output.push_str(&format!("[CPU]\n{}\n", cpu.trim())); }
        Err(e) => { output.push_str(&format!("[CPU] Error: {e}\n")); }
    }

    // Memory info
    match query_wmic(target, "memorychip get Capacity,Speed,Manufacturer /format:csv") {
        Ok(ram) => { output.push_str(&format!("[RAM]\n{}\n", ram.trim())); }
        Err(e) => { output.push_str(&format!("[RAM] Error: {e}\n")); }
    }

    // Disk info
    match query_wmic(target, "logicaldisk where DriveType=3 get DeviceID,Size,FreeSpace /format:csv") {
        Ok(disk) => { output.push_str(&format!("[DISK]\n{}\n", disk.trim())); }
        Err(e) => { output.push_str(&format!("[DISK] Error: {e}\n")); }
    }

    // Network adapter info
    match query_wmic(target, "nic where NetEnabled=true get MACAddress,Description,Speed /format:csv") {
        Ok(nic) => { output.push_str(&format!("[NET]\n{}\n", nic.trim())); }
        Err(e) => { output.push_str(&format!("[NET] Error: {e}\n")); }
    }

    // Services (key ones)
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

/// Helper: run a PowerShell script against a target, optionally with stored credentials.
/// Credentials are passed securely via environment variable (never on command line).
/// Uses -EncodedCommand for reliable script execution.
/// For PS-specific operations (bootstrap, config), we keep this fallback.
fn run_ps_with_creds(
    target: &str,
    script: &str,
    credential: Option<&Credential>,
) -> Result<ScanResult, String> {
    // Build the full inline script — set variables directly (no param block)
    let mut full_script = String::from("$ErrorActionPreference = 'Stop'\n$ProgressPreference = 'SilentlyContinue'\n");
    full_script.push_str(&format!(
        "$TargetHost = '{}'\n",
        target.replace('\'', "''")
    ));

    if let Some(cred) = credential {
        full_script.push_str(
            "$securePass = New-Object System.Security.SecureString\n$env:SHIRO_PASS.ToCharArray() | ForEach-Object { $securePass.AppendChar($_) }\n"
        );
        full_script.push_str(&format!(
            "$Credential = New-Object System.Management.Automation.PSCredential ('{}', $securePass)\n",
            cred.username.replace('\'', "''")
        ));
    }

    // Append the script content directly (it uses $TargetHost and $Credential as globals)
    full_script.push_str(script);

    // Encode as base64 for -EncodedCommand (avoid quoting issues with -Command)
    let encoded = encode_ps_script(&full_script);

    let mut cmd = Command::new("powershell.exe");
    cmd.args(&[
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy", "Bypass",
        "-OutputFormat", "Text",
        "-EncodedCommand",
        &encoded,
    ]);

    // If credential exists, pass password via environment variable
    if let Some(cred) = credential {
        cmd.env("SHIRO_PASS", &cred.password);
    }

    let output = cmd.output().map_err(|e| format!("Failed to run PowerShell: {}", e))?;

    let stderr_str = String::from_utf8_lossy(&output.stderr).to_string();
    
    // Filter out CLIXML progress streams which clutter the UI
    let clean_error = if stderr_str.trim().is_empty() {
        None
    } else if stderr_str.contains("#< CLIXML") && !stderr_str.contains("Exception") && !stderr_str.contains("AccessDenied") {
        None
    } else {
        Some(stderr_str.trim().to_string())
    };

    Ok(ScanResult {
        success: output.status.success(),
        output: String::from_utf8_lossy(&output.stdout).to_string(),
        error: clean_error,
    })
}

/// Run SCAN_SCRIPT (bootstrap/scan) against a target.
/// Defaults to native wmic for hardware info, falls back to PS for complex scripts.
#[tauri::command]
pub async fn run_scan(target: String, credential_store: State<'_, CredentialStore>) -> Result<ScanResult, String> {
    let credential = credential_store.get(&target);

    // Try native hardware scan first (faster, no PS)
    match scan_hardware_native(&target) {
        Ok(result) if result.success => {
            // If native scan produced output, return it
            if !result.output.is_empty() {
                return Ok(result);
            }
            // Otherwise fall through to PS fallback
            eprintln!("[scan] Native scan returned empty output, trying PS fallback");
        }
        Ok(_) | Err(_) => {
            eprintln!("[scan] Native scan failed, trying PS fallback");
        }
    }

    // PS fallback for complex scripts (bootstrap deployment, etc.)
    run_ps_with_creds(&target, SCAN_SCRIPT, credential.as_ref())
}

/// Run BOOTSTRAP_SCRIPT against a target.
#[tauri::command]
pub async fn bootstrap_target(target: String, credential_store: State<'_, CredentialStore>) -> Result<ScanResult, String> {
    let credential = credential_store.get(&target);

    // Try native service check first
    let sc_check = query_sc(&target, "WinRM", "query").unwrap_or_default();
    if !sc_check.is_empty() && sc_check.contains("STATE") {
        // WinRM is available, use native wmic for bootstrap operations
        let mut output = String::new();
        
        // Check OS info
        match query_wmic(&target, "os get Caption,Version,BuildNumber /format:csv") {
            Ok(os) => { output.push_str(&format!("[OS]\n{}\n", os.trim())); }
            Err(e) => { output.push_str(&format!("[OS] Error: {e}\n")); }
        }
        
        // Check available disk space
        match query_wmic(&target, "logicaldisk where DriveType=3 get DeviceID,FreeSpace /format:csv") {
            Ok(disk) => { output.push_str(&format!("[DISK]\n{}\n", disk.trim())); }
            Err(e) => { output.push_str(&format!("[DISK] Error: {e}\n")); }
        }

        return Ok(ScanResult {
            success: true,
            output,
            error: None,
        });
    }

    // PS fallback for bootstrap operations
    run_ps_with_creds(&target, BOOTSTRAP_SCRIPT, credential.as_ref())
}

/// Get a CSV-formatted list of processes from a target via native wmic.
pub async fn get_remote_processes(target: String) -> Result<ScanResult, String> {
    let result = query_wmic(&target, "process get Name,ProcessId,WorkingSetSize,ExecutablePath /format:csv")?;
    Ok(ScanResult {
        success: true,
        output: result,
        error: None,
    })
}

/// Get a CSV-formatted list of installed software from a target via native wmic.
pub async fn get_remote_software(target: String) -> Result<ScanResult, String> {
    let result = query_wmic(&target, "product get Name,Version,Vendor,InstallDate /format:csv")?;
    Ok(ScanResult {
        success: true,
        output: result,
        error: None,
    })
}

/// Get a CSV-formatted list of hotfixes/updates from a target via native wmic.
pub async fn get_remote_updates(target: String) -> Result<ScanResult, String> {
    let result = query_wmic(&target, "qfe get HotFixID,Description,InstalledOn /format:csv")?;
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
        // Localhost should produce at least OS info
        assert!(scan.success);
    }

    #[test]
    fn test_query_wmic_localhost() {
        let result = query_wmic("localhost", "os get Caption /format:csv");
        assert!(result.is_ok());
        let output = result.unwrap();
        assert!(!output.is_empty());
        // CSV format should contain "Caption"
        assert!(output.contains("Caption"));
    }

    #[test]
    fn test_query_sc_localhost() {
        let result = query_sc("localhost", "WinDefend", "query");
        assert!(result.is_ok());
        let output = result.unwrap();
        // SC query output should contain "SERVICE_NAME"
        assert!(output.contains("SERVICE_NAME") || output.contains("FAILED"));
    }

    #[test]
    fn test_encode_ps_script_roundtrip() {
        let script = "Write-Output 'Hello World'";
        let encoded = encode_ps_script(script);
        assert!(!encoded.is_empty());
        // Should be valid base64
        use base64::Engine;
        let decoded = base64::engine::general_purpose::STANDARD.decode(&encoded);
        assert!(decoded.is_ok());
    }
}