// src-tauri/src/backend/environment.rs
//
// Native Windows environment detection — replaces string/env parsing.
// Phase 1-3: Wire into environment detection commands.
#![allow(dead_code)]
// Uses winreg + windows crate for instant domain, OS, and hardware detection.

use winreg::enums::*;
use winreg::RegKey;

/// Result of environment detection.
#[derive(Debug, serde::Serialize)]
pub struct EnvironmentInfo {
    pub hostname: String,
    pub domain: String,
    pub is_domain_joined: bool,
    pub os_product_name: String,
    pub os_display_version: String,
    pub os_architecture: String,
}

/// Detect environment using native Win32 registry + env vars.
/// No PowerShell processes spawned.
pub fn detect() -> EnvironmentInfo {
    let hostname = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "Unknown".into());
    let userdomain = std::env::var("USERDOMAIN").unwrap_or_default();
    let is_domain = !userdomain.is_empty()
        && userdomain.to_uppercase() != hostname.to_uppercase();

    // Read OS info from registry (fast, no PS)
    let os_key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", KEY_READ)
        .ok();

    let product_name = os_key
        .as_ref()
        .and_then(|k| k.get_value("ProductName").ok())
        .unwrap_or_else(|| "Windows".into());

    let display_version = os_key
        .as_ref()
        .and_then(|k| k.get_value("DisplayVersion").ok())
        .unwrap_or_default();

    // Architecture via PROCESSOR_ARCHITECTURE env var
    let arch = std::env::var("PROCESSOR_ARCHITECTURE")
        .unwrap_or_else(|_| "AMD64".into());

    EnvironmentInfo {
        hostname,
        domain: if is_domain { userdomain } else { "Workgroup".into() },
        is_domain_joined: is_domain,
        os_product_name: product_name,
        os_display_version: display_version,
        os_architecture: arch,
    }
}