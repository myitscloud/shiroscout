// src-tauri/src/scan.rs
// Hardware/software scanning and remote bootstrap commands.
// Uses stored credentials from CredentialStore.
// Scripts are passed via -EncodedCommand (base64) to avoid quoting/newline issues with inline -Command.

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

/// Helper: run a PowerShell script against a target, optionally with stored credentials.
/// Credentials are passed securely via environment variable (never on command line).
/// Uses -EncodedCommand for reliable script execution.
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

/// Scan a target machine for hardware/software inventory.
#[tauri::command]
pub async fn run_scan(
    target: String,
    cred_store: State<'_, CredentialStore>,
) -> Result<ScanResult, String> {
    let cred = cred_store.get(&target);
    run_ps_with_creds(&target, SCAN_SCRIPT, cred.as_ref())
}

/// Bootstrap a target machine — enable WinRM, set registry, set network to Private.
/// Requires stored credentials and explicit user consent (handled in frontend).
#[tauri::command]
pub async fn bootstrap_target(
    target: String,
    cred_store: State<'_, CredentialStore>,
) -> Result<ScanResult, String> {
    let cred = cred_store
        .get(&target)
        .ok_or_else(|| "No credentials stored for this target. Please provide credentials first.".to_string())?;
    run_ps_with_creds(&target, BOOTSTRAP_SCRIPT, Some(&cred))
}