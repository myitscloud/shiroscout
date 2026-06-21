// src-tauri/src/backend/win_wmi.rs
//
// Native Windows queries via `windows` and `winreg` crates.
// Phase 1-3: Wire into dashboard and remote metrics commands.
#![allow(dead_code)]
// Replaces `Get-CimInstance` with zero PowerShell subprocess overhead.

use winreg::enums::*;
use winreg::RegKey;

/// Query local machine GUID from registry.
pub fn get_local_machine_guid() -> Result<String, String> {
    let key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(r"SOFTWARE\Microsoft\Cryptography", KEY_READ)
        .map_err(|e| format!("RegOpen: {}", e))?;
    let guid: String = key.get_value("MachineGuid").unwrap_or_default();
    Ok(guid)
}

/// Check if Windows is domain-joined using environment variables.
/// TODO: Replace with NetGetJoinInformation Win32 API for instant detection.
pub fn is_domain_joined() -> Result<(bool, String), String> {
    let userdomain = std::env::var("USERDOMAIN").unwrap_or_default();
    let hostname = std::env::var("COMPUTERNAME").unwrap_or_default();
    let is_domain = !userdomain.is_empty()
        && userdomain.to_uppercase() != hostname.to_uppercase();
    Ok((is_domain, if is_domain { userdomain } else { "Workgroup".into() }))
}

/// Query BIOS info from registry.
/// Faster than Get-CimInstance Win32_BIOS.
pub fn get_bios_info() -> Result<serde_json::Value, String> {
    let key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(r"HARDWARE\DESCRIPTION\System\BIOS", KEY_READ)
        .map_err(|e| format!("RegOpen BIOS: {}", e))?;

    let manufacturer: String = key.get_value("BaseBoardManufacturer").unwrap_or_default();
    let product: String = key.get_value("BaseBoardProduct").unwrap_or_default();
    let bios_ver: String = key.get_value("BIOSVersion").unwrap_or_default();
    let serial: String = key.get_value("SystemSerialNumber").unwrap_or_default();

    Ok(serde_json::json!({
        "manufacturer": manufacturer,
        "product": product,
        "biosVersion": bios_ver,
        "serialNumber": serial,
    }))
}

/// Query OS install info from registry.
/// Faster than Get-CimInstance Win32_OperatingSystem.
pub fn get_os_info() -> Result<serde_json::Value, String> {
    let key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", KEY_READ)
        .map_err(|e| format!("RegOpen OS: {}", e))?;

    let product_name: String = key.get_value("ProductName").unwrap_or_default();
    let install_date: String = key.get_value("InstallDate").unwrap_or_default();
    let edition: String = key.get_value("EditionID").unwrap_or_default();
    let display_ver: String = key.get_value("DisplayVersion").unwrap_or_default();

    Ok(serde_json::json!({
        "productName": product_name,
        "editionId": edition,
        "displayVersion": display_ver,
        "installDate": install_date,
    }))
}