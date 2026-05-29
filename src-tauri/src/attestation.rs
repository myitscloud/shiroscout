// src-tauri/src/attestation.rs
// Environment attestation — verifies the app is running on an authorized machine.
// Uses motherboard UUID + SHA-256 hash stored via DPAPI (Windows Data Protection API).
// Non-blocking: mismatches show a warning but read-only features still work.

use crate::ps;
use sha2::{Digest, Sha256};

/// Attestation result returned to the frontend.
#[derive(Debug, serde::Serialize)]
pub struct AttestResult {
    pub authorized: bool,
    pub fingerprint: String,
    pub reason: String,
}

/// Read the motherboard UUID via WMI.
/// This identifier is stable across reboots, OS reinstalls, Hyper-V changes,
/// and driver updates. It only changes when the physical motherboard is replaced.
fn get_motherboard_uuid() -> Result<String, String> {
    let cmd = "(Get-CimInstance Win32_ComputerSystemProduct).UUID";
    let opts = ps::PsOptions { target: None, timeout_secs: Some(5) };
    let rt = tokio::runtime::Runtime::new().map_err(|e| format!("Tokio error: {e}"))?;
    let result = rt.block_on(ps::run_ps(cmd, opts)).map_err(|e| e.message)?;
    let uuid = result.stdout.trim().to_string();
    if uuid.is_empty() {
        return Err("Could not read motherboard UUID".to_string());
    }
    Ok(uuid)
}

/// Hash the motherboard UUID with SHA-256 for a stable fingerprint.
fn hash_uuid(uuid: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(uuid.as_bytes());
    format!("{:x}", hasher.finalize())
}

/// Windows DPAPI: encrypt data bound to the current machine.
/// Only the current machine can decrypt this blob.
fn dpapi_protect(data: &[u8]) -> Result<Vec<u8>, String> {
    // Use PowerShell to invoke .NET ProtectedData.Protect with CurrentUser scope.
    // This binds the blob to this specific machine + user account.
    // Cross-machine copies fail to decrypt.
    let b64 = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, data);
    let cmd = format!(
        r#"[System.Reflection.Assembly]::LoadWithPartialName('System.Security') | Out-Null;
$bytes = [System.Convert]::FromBase64String('{b64}');
$enc = [System.Security.Cryptography.ProtectedData]::Protect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser);
[System.Convert]::ToBase64String($enc)"#,
    );
    let opts = ps::PsOptions { target: None, timeout_secs: Some(5) };
    let rt = tokio::runtime::Runtime::new().map_err(|e| format!("Tokio error: {e}"))?;
    let result = rt.block_on(ps::run_ps(&cmd, opts)).map_err(|e| e.message)?;
    let b64_enc = result.stdout.trim().to_string();
    base64::Engine::decode(&base64::engine::general_purpose::STANDARD, &b64_enc)
        .map_err(|e| format!("DPAPI protect decode error: {e}"))
}

/// Windows DPAPI: decrypt data bound to the current machine.
/// Will fail if the blob was created on a different machine.
fn dpapi_unprotect(data: &[u8]) -> Result<Vec<u8>, String> {
    let b64 = base64::Engine::encode(&base64::engine::general_purpose::STANDARD, data);
    let cmd = format!(
        r#"[System.Reflection.Assembly]::LoadWithPartialName('System.Security') | Out-Null;
$bytes = [System.Convert]::FromBase64String('{b64}');
$dec = [System.Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser);
[System.Convert]::ToBase64String($dec)"#,
    );
    let opts = ps::PsOptions { target: None, timeout_secs: Some(5) };
    let rt = tokio::runtime::Runtime::new().map_err(|e| format!("Tokio error: {e}"))?;
    let result = rt.block_on(ps::run_ps(&cmd, opts)).map_err(|e| e.message)?;
    let b64_dec = result.stdout.trim().to_string();
    base64::Engine::decode(&base64::engine::general_purpose::STANDARD, &b64_dec)
        .map_err(|e| format!("DPAPI unprotect decode error: {e}"))
}

/// Store the expected fingerprint hash to disk via DPAPI.
fn store_fingerprint(hash: &str) -> Result<(), String> {
    let data = hash.as_bytes().to_vec();
    let encrypted = dpapi_protect(&data)?;
    // Write to app data directory
    let data_dir = dirs::data_dir()
        .ok_or("No app data directory")?
        .join("com.shiroscout.app");
    std::fs::create_dir_all(&data_dir).map_err(|e| format!("Create dir error: {e}"))?;
    let path = data_dir.join("attest.dat");
    std::fs::write(&path, encrypted).map_err(|e| format!("Write attest err: {e}"))
}

/// Load and verify the stored fingerprint.
fn load_and_verify(hash: &str) -> Result<bool, String> {
    let data_dir = dirs::data_dir()
        .ok_or("No app data directory")?
        .join("com.shiroscout.app");
    let path = data_dir.join("attest.dat");
    let encrypted = match std::fs::read(&path) {
        Ok(data) => data,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            // First run — no attestation file yet. Save it now.
            return Err("FIRST_RUN".to_string());
        }
        Err(e) => return Err(format!("Read attest error: {e}")),
    };
    let decrypted = dpapi_unprotect(&encrypted)?;
    let stored = String::from_utf8_lossy(&decrypted).to_string();
    Ok(stored == hash)
}

/// Main attestation entry point. Called at app startup and optionally on-demand.
/// Returns AttestResult with authorization status and a human-readable reason.
pub fn attest_environment() -> AttestResult {
    let uuid = match get_motherboard_uuid() {
        Ok(u) => u,
        Err(e) => return AttestResult {
            authorized: false,
            fingerprint: String::new(),
            reason: format!("Could not read motherboard UUID: {e}"),
        },
    };
    let hash = hash_uuid(&uuid);
    let short_hash = hash.chars().take(8).collect::<String>();

    match load_and_verify(&hash) {
        Ok(true) => AttestResult {
            authorized: true,
            fingerprint: short_hash,
            reason: "Machine fingerprint verified.".to_string(),
        },
        Ok(false) => AttestResult {
            authorized: false,
            fingerprint: short_hash,
            reason: "Machine fingerprint mismatch — hardware may have changed. Read-only features still available.".to_string(),
        },
        Err(msg) if msg == "FIRST_RUN" => {
            // First launch on this machine — save the fingerprint and authorize
            if let Err(e) = store_fingerprint(&hash) {
                return AttestResult {
                    authorized: false,
                    fingerprint: short_hash,
                    reason: format!("First run — could not save attestation: {e}"),
                };
            }
            AttestResult {
                authorized: true,
                fingerprint: short_hash,
                reason: "First run — machine fingerprint recorded.".to_string(),
            }
        }
        Err(e) => AttestResult {
            authorized: false,
            fingerprint: short_hash,
            reason: format!("Attestation error: {e}"),
        },
    }
}