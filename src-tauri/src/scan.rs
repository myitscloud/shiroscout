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

// ── Tests ─────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_encode_ps_script_produces_valid_base64() {
        let script = "Write-Output 'hello'";
        let encoded = encode_ps_script(script);
        // Should produce a non-empty base64 string
        assert!(!encoded.is_empty(), "base64 should not be empty");
        // Should be valid base64 (alphanumeric + / + =)
        assert!(encoded.chars().all(|c| c.is_ascii_alphanumeric() || c == '/' || c == '+' || c == '='),
            "should be valid base64: {}", encoded);
    }

    #[test]
    fn test_encode_ps_script_different_inputs() {
        let empty = encode_ps_script("");
        let simple = encode_ps_script("Write-Output 'test'");
        let complex = encode_ps_script("$ErrorActionPreference = 'Stop'\nGet-Process | Where-Object { $_.CPU -gt 10 }");

        // Empty input produces empty output (no UTF-16 bytes to encode)
        assert!(empty.is_empty(), "empty script should produce empty output");
        assert!(!simple.is_empty());
        assert!(!complex.is_empty());
        // More complex script should produce longer base64
        assert!(complex.len() > simple.len(), "complex script should produce longer output");
    }

    #[test]
    fn test_scan_result_serialization() {
        let result = ScanResult {
            success: true,
            output: "OK".to_string(),
            error: None,
        };
        let json = serde_json::to_value(&result).unwrap();
        assert_eq!(json["success"], true);
        assert_eq!(json["output"], "OK");
        assert!(json["error"].is_null());
    }

    #[test]
    fn test_scan_result_with_error() {
        let result = ScanResult {
            success: false,
            output: String::new(),
            error: Some("Access denied".to_string()),
        };
        let json = serde_json::to_value(&result).unwrap();
        assert_eq!(json["success"], false);
        assert_eq!(json["error"], "Access denied");
    }

    #[test]
    fn test_scan_result_deserialization() {
        let json = r#"{"success": true, "output": "Completed", "error": null}"#;
        let result: ScanResult = serde_json::from_str(json).unwrap();
        assert!(result.success);
        assert_eq!(result.output, "Completed");
        assert!(result.error.is_none());
    }

    #[test]
    fn test_scan_result_round_trip() {
        let original = ScanResult {
            success: true,
            output: "Scan complete".to_string(),
            error: Some("Warning: 3 items failed".to_string()),
        };
        let json = serde_json::to_string(&original).unwrap();
        let deserialized: ScanResult = serde_json::from_str(&json).unwrap();
        assert_eq!(deserialized.success, original.success);
        assert_eq!(deserialized.output, original.output);
        assert_eq!(deserialized.error, original.error);
    }
}