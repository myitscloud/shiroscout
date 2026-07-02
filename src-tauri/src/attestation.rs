// src-tauri/src/attestation.rs
// Environment attestation — verifies the app is running on an authorized machine.
// Uses motherboard UUID + SHA-256 hash stored via DPAPI (pure Rust Win32 FFI).
// Non-blocking: mismatches show a warning but read-only features still work.
//
// Updated 2026-05-29: migrated from PowerShell-based DPAPI to pure Rust dpapi module
// to eliminate the denylist conflict ([reflection.assembly] blocked by ps.rs).

use crate::dpapi;
use sha2::{Digest, Sha256};

/// Attestation result returned to the frontend.
#[derive(Debug, Clone, serde::Serialize)]
pub struct AttestResult {
    pub authorized: bool,
    pub fingerprint: String,
    pub reason: String,
}

/// Read the motherboard UUID via native wmic (no PowerShell).
/// This identifier is stable across reboots, OS reinstalls, Hyper-V changes,
/// and driver updates. It only changes when the physical motherboard is replaced.
fn get_motherboard_uuid() -> Result<String, String> {
    let output = std::process::Command::new("wmic")
        .args(["csproduct", "get", "UUID", "/format:value"])
        .output()
        .map_err(|e| format!("Failed to execute wmic: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    for line in stdout.lines() {
        let t = line.trim();
        if let Some(value) = t.strip_prefix("UUID=") {
            let uuid = value.trim().to_string();
            if !uuid.is_empty() && uuid != "UUID" {
                return Ok(uuid);
            }
        }
    }

    Err("Could not read motherboard UUID".to_string())
}

/// Hash the motherboard UUID with SHA-256 for a stable fingerprint.
fn hash_uuid(uuid: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(uuid.as_bytes());
    format!("{:x}", hasher.finalize())
}

/// Store the expected fingerprint hash to disk via DPAPI (pure Rust, no PS).
fn store_fingerprint(hash: &str) -> Result<(), String> {
    let encrypted = dpapi::protect(hash.as_bytes())?;
    let data_dir = std::path::PathBuf::from("C:\\ShiroScout_Logs\\db");
    std::fs::create_dir_all(&data_dir).map_err(|e| format!("Create dir error: {e}"))?;
    let path = data_dir.join("attest.dat");
    std::fs::write(&path, encrypted).map_err(|e| format!("Write attest err: {e}"))
}

/// Load and verify the stored fingerprint.
fn load_and_verify(hash: &str) -> Result<bool, String> {
    let data_dir = std::path::PathBuf::from("C:\\ShiroScout_Logs\\db");
    let path = data_dir.join("attest.dat");
    let encrypted = match std::fs::read(&path) {
        Ok(data) => data,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
            // First run — no attestation file yet. Save it now.
            return Err("FIRST_RUN".to_string());
        }
        Err(e) => return Err(format!("Read attest error: {e}")),
    };
    let decrypted = dpapi::unprotect(&encrypted)?;
    let stored = String::from_utf8_lossy(&decrypted).to_string();
    Ok(stored == hash)
}

/// Main attestation entry point. Called at app startup and optionally on-demand.
/// Returns AttestResult with authorization status and a human-readable reason.
pub fn attest_environment() -> AttestResult {
    let uuid = match get_motherboard_uuid() {
        Ok(u) => u,
        Err(e) => {
            return AttestResult {
                authorized: false,
                fingerprint: String::new(),
                reason: format!("Could not read motherboard UUID: {e}"),
            }
        }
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
