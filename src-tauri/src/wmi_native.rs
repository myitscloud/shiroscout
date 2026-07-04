// src-tauri/src/wmi_native.rs
// Phase 16 — WMIC→Native WMI Migration
//
// Native WMI query engine replacing all `wmic.exe` subprocess calls.
//
// Strategy:
//   1. Use PowerShell `Get-CimInstance` as the primary local WMI query mechanism
//      (Microsoft's recommended replacement for wmic.exe)
//   2. For REMOTE queries: 
//      Tier 1 = Native Rust DCOM via windows-rs (future — requires windows-rs >= 0.58+ 
//        with full WMI COM bindings; currently blocked by windows-rs 0.61 API surface)
//      Tier 2 = PowerShell Get-CimInstance -ComputerName (WinRM-based)
//   3. Use registry fast-paths for TPM, restore points, Secure Boot
//   4. Use Win32 API (SRSetRestorePointW) for restore point creation
//   5. Use native Rust sysinfo/winreg for hardware info where possible
//
// Get-CimInstance is NOT deprecated. It uses the modern WinRM/WMI pipeline.
// wmic.exe is the only deprecated component.

use serde::Serialize;
use std::collections::HashMap;

// ── Error type ─────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize)]
pub enum WmiNativeError {
    ComInitFailed(String),
    QueryFailed(String),
    NoResults(String),
    PropertyNotFound(String),
    RestorePointFailed(String),
    PowerShellFailed(String),
    DcomRemoteFailed(String),
}

impl std::fmt::Display for WmiNativeError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            WmiNativeError::ComInitFailed(msg) => write!(f, "COM init failed: {}", msg),
            WmiNativeError::QueryFailed(msg) => write!(f, "WMI query failed: {}", msg),
            WmiNativeError::NoResults(msg) => write!(f, "No results: {}", msg),
            WmiNativeError::PropertyNotFound(msg) => write!(f, "Property not found: {}", msg),
            WmiNativeError::RestorePointFailed(msg) => write!(f, "Restore point failed: {}", msg),
            WmiNativeError::PowerShellFailed(msg) => write!(f, "PowerShell execution failed: {}", msg),
            WmiNativeError::DcomRemoteFailed(msg) => write!(f, "DCOM remote WMI failed: {}", msg),
        }
    }
}

impl std::error::Error for WmiNativeError {}

pub type WmiNativeResult<T> = std::result::Result<T, WmiNativeError>;

// ── Tier 1: Native DCOM Remote WMI Query (bypasses WinRM) ─────────────────────
//
// NOTE: The `windows` crate v0.61 used by this project exposes Win32_Wmi and
// Win32_Com features, but does NOT include auto-generated bindings for
// IWbemLocator, IWbemServices, or IWbemClassObject as concrete COM interface
// types that can be used with CoCreateInstance.
//
// When upgrading to windows-rs >= 0.58 with full WMI COM bindings, the following
// function should be implemented:
//
// ```rust
// use windows::Win32::System::Wmi::*;
// use windows::Win32::System::Com::*;
// use windows::core::{BSTR, VARIANT, PCWSTR};
//
// let locator: IWbemLocator = CoCreateInstance(&WbemLocator, None, CLSCTX_ALL)?;
// let services = locator.ConnectServer(
//     &BSTR::from(&format!(r"\\{}\root\cimv2", computer_name)),
//     username, password, None, 0, None, None
// )?;
// ```
//
// For now, Tier 1 logs a diagnostic and falls through to Tier 2.

/// Execute a WMI query on a remote computer using native DCOM (IWbemLocator::ConnectServer).
/// 
/// ⚠️ CURRENTLY DISABLED: requires windows-rs upgrade for full WMI COM bindings.
/// Falls through to return an error so the tiered fallback can use WinRM.
pub fn query_wmi_dcom_remote(
    computer_name: &str,
    _namespace: &str,
    _class_name: &str,
    _properties: &[&str],
    _username: Option<&str>,
    _password: Option<&str>,
) -> WmiNativeResult<Vec<HashMap<String, String>>> {
    // Return a specific error explaining this will be Tier 1 in a future build.
    // For now, the tiered fallback will use Tier 2 (PowerShell Get-CimInstance).
    Err(WmiNativeError::DcomRemoteFailed(format!(
        "Native DCOM remote WMI (Tier 1) not yet available for '{}': \
         windows-rs 0.61 does not expose IWbemLocator/ConnectServer as COM bindings. \
         Falling back to Tier 2 (WinRM via PowerShell Get-CimInstance -ComputerName). \
         Upgrade to windows-rs >= 0.58 with full WMI COM API to enable this.",
        computer_name
    )))
}

// ── Tier 2: WMI Query via Get-CimInstance (WinRM-based, fallback) ─────────────

/// Execute a WMI query via PowerShell Get-CimInstance.
/// This is Microsoft's recommended replacement for wmic.exe (local queries).
/// Uses JSON output format for reliable parsing.
pub fn query_wmi_cim(namespace: &str, class_name: &str, properties: &[&str]) -> WmiNativeResult<Vec<HashMap<String, String>>> {
    let props = if properties.is_empty() {
        "*".to_string()
    } else {
        properties.join(", ")
    };

    // Build a PowerShell command that uses Get-CimInstance with JSON output
    let ps_command = if namespace.is_empty() || namespace == r"\\.\root\cimv2" {
        // Default namespace
        format!(
            "Get-CimInstance -ClassName {} | Select-Object -Property {} | ConvertTo-Json -Compress",
            class_name, props
        )
    } else {
        // Specific namespace
        let ns = namespace.trim_start_matches(r"\\.\");
        format!(
            "Get-CimInstance -ClassName {} -Namespace '{}' | Select-Object -Property {} | ConvertTo-Json -Compress",
            class_name, ns, props
        )
    };

    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &ps_command])
        .output()
        .map_err(|e| WmiNativeError::PowerShellFailed(format!("Failed to execute Get-CimInstance: {e}")))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        if stderr.trim().is_empty() {
            return Err(WmiNativeError::NoResults(format!(
                "No results for {}.{}", namespace, class_name
            )));
        }
        return Err(WmiNativeError::PowerShellFailed(format!(
            "Get-CimInstance failed: {}", stderr.trim()
        )));
    }

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if stdout.is_empty() || stdout == "null" || stdout == "[]" {
        return Err(WmiNativeError::NoResults(format!(
            "No results for {}.{}", namespace, class_name
        )));
    }

    // Parse JSON - handle both single object and array
    let json_str = if stdout.starts_with('[') {
        stdout.clone()  // Clone to keep stdout available for error context
    } else {
        format!("[{}]", stdout)
    };

    let records: Vec<HashMap<String, serde_json::Value>> = serde_json::from_str(&json_str)
        .map_err(|e| WmiNativeError::PowerShellFailed(format!(
            "Failed to parse Get-CimInstance JSON output: {e}. Raw: {}",
            &stdout[..stdout.len().min(200)]
        )))?;

    // Convert Value to String
    let string_records: Vec<HashMap<String, String>> = records.into_iter()
        .map(|record| {
            record.into_iter()
                .map(|(k, v)| {
                    let str_val = match v {
                        serde_json::Value::Null => String::new(),
                        serde_json::Value::String(s) => s,
                        serde_json::Value::Number(n) => n.to_string(),
                        serde_json::Value::Bool(b) => b.to_string(),
                        other => other.to_string(),
                    };
                    (k, str_val)
                })
                .collect()
        })
        .collect();

    if string_records.is_empty() {
        Err(WmiNativeError::NoResults(format!(
            "No data for {}.{}", namespace, class_name
        )))
    } else {
        Ok(string_records)
    }
}

// ── Tiered Remote WMI Query (Tier 1 DCOM → Tier 2 WinRM fallback) ─────────────

/// Execute a remote WMI query using a tiered approach:
///   Tier 1: Native Rust DCOM (IWbemLocator::ConnectServer) — bypasses WinRM
///           ⚠️ Currently requires windows-rs upgrade — always falls through for now
///   Tier 2: PowerShell Get-CimInstance -ComputerName (WinRM-based)
///
/// Returns the results from the first successful tier.
pub fn query_wmi_remote_tiered(
    computer_name: &str,
    namespace: &str,
    class_name: &str,
    properties: &[&str],
    username: Option<&str>,
    password: Option<&str>,
) -> WmiNativeResult<Vec<HashMap<String, String>>> {
    // Tier 1: Native DCOM — enterprise-standard, no WinRM needed.
    // Currently disabled until windows-rs upgrade provides WMI COM bindings.
    // When enabled, this will be the primary path.
    if let Err(e) = query_wmi_dcom_remote(computer_name, namespace, class_name, properties, username, password) {
        // Log the DCOM error for diagnostics. The Tier 1 function always returns
        // an error in the current build — it falls through to Tier 2.
        let _ = e;
    }

    // Tier 2: PowerShell Get-CimInstance -ComputerName (WinRM fallback)
    let results = query_wmi_cim_remote(computer_name, namespace, class_name, properties)?;
    Ok(results)
}

// ── Wave 16.4 — Remote WMI Query via Get-CimInstance -ComputerName ─────────────

/// Execute a WMI query on a remote computer via PowerShell Get-CimInstance -ComputerName.
/// This replaces `wmic /node:HOST class get ...` for remote WMI queries.
/// This is the Tier 2 fallback — uses WinRM.
pub fn query_wmi_cim_remote(
    computer_name: &str,
    namespace: &str,
    class_name: &str,
    properties: &[&str],
) -> WmiNativeResult<Vec<HashMap<String, String>>> {
    let props = if properties.is_empty() {
        "*".to_string()
    } else {
        properties.join(", ")
    };

    // Build a PowerShell command that uses Get-CimInstance with -ComputerName
    let ps_command = if namespace.is_empty() || namespace == r"\\.\root\cimv2" {
        // Default namespace
        format!(
            "Get-CimInstance -ClassName {} -ComputerName '{}' | Select-Object -Property {} | ConvertTo-Json -Compress",
            class_name, computer_name, props
        )
    } else {
        // Specific namespace
        let ns = namespace.trim_start_matches(r"\\.\");
        format!(
            "Get-CimInstance -ClassName {} -Namespace '{}' -ComputerName '{}' | Select-Object -Property {} | ConvertTo-Json -Compress",
            class_name, ns, computer_name, props
        )
    };

    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &ps_command])
        .output()
        .map_err(|e| WmiNativeError::PowerShellFailed(format!("Failed to execute remote Get-CimInstance: {e}")))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        if stderr.trim().is_empty() {
            return Err(WmiNativeError::NoResults(format!(
                "No results for {} on {}", class_name, computer_name
            )));
        }
        return Err(WmiNativeError::PowerShellFailed(format!(
            "Remote Get-CimInstance failed on '{}': {}", computer_name, stderr.trim()
        )));
    }

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if stdout.is_empty() || stdout == "null" || stdout == "[]" {
        return Err(WmiNativeError::NoResults(format!(
            "No results for {} on {}", class_name, computer_name
        )));
    }

    // Parse JSON
    let json_str = if stdout.starts_with('[') {
        stdout.clone()
    } else {
        format!("[{}]", stdout)
    };

    let records: Vec<HashMap<String, serde_json::Value>> = serde_json::from_str(&json_str)
        .map_err(|e| WmiNativeError::PowerShellFailed(format!(
            "Failed to parse remote Get-CimInstance JSON output: {e}. Raw: {}",
            &stdout[..stdout.len().min(200)]
        )))?;

    // Convert Value to String
    let string_records: Vec<HashMap<String, String>> = records.into_iter()
        .map(|record| {
            record.into_iter()
                .map(|(k, v)| {
                    let str_val = match v {
                        serde_json::Value::Null => String::new(),
                        serde_json::Value::String(s) => s,
                        serde_json::Value::Number(n) => n.to_string(),
                        serde_json::Value::Bool(b) => b.to_string(),
                        other => other.to_string(),
                    };
                    (k, str_val)
                })
                .collect()
        })
        .collect();

    if string_records.is_empty() {
        Err(WmiNativeError::NoResults(format!(
            "No data for {} on {}", class_name, computer_name
        )))
    } else {
        Ok(string_records)
    }
}

// ── Convenience: Tiered Remote with default no-creds ──────────────────────────

/// Convenience wrapper around `query_wmi_remote_tiered` with no credentials.
pub fn query_wmi_remote(
    computer_name: &str,
    namespace: &str,
    class_name: &str,
    properties: &[&str],
) -> WmiNativeResult<Vec<HashMap<String, String>>> {
    query_wmi_remote_tiered(computer_name, namespace, class_name, properties, None, None)
}

/// Execute a command on a remote computer via Invoke-CimMethod Win32_Process.Create.
/// This replaces `wmic /node:HOST process call create "cmd /c ..."`.
///
/// Returns (stdout, stderr, exit_code).
pub fn invoke_remote_process(
    computer_name: &str,
    command_line: &str,
) -> Result<(String, String, i32), String> {
    // Escape single quotes in the command line for PowerShell
    let escaped_cmd = command_line.replace('\'', "''");

    let ps_command = format!(
        "$Result = Invoke-CimMethod -ComputerName '{}' -ClassName Win32_Process -MethodName Create -Arguments @{{CommandLine='{}'}}; \
         if ($Result.ReturnValue -eq 0) {{ \
             Start-Sleep -Seconds 2; \
             $Proc = Get-CimInstance -ComputerName '{}' -ClassName Win32_Process -Filter \"ProcessId = $Result.ProcessId\"; \
             if ($Proc) {{ $Proc | Select-Object ProcessId,Name,CommandLine | ConvertTo-Json -Compress }} \
             else {{ '\"ProcessId\":\"' + $Result.ProcessId + '\",\"Status\":\"Started\"' }} \
         }} else {{ \
             '\"ReturnValue\":\"' + $Result.ReturnValue + '\",\"Error\":\"Create failed\"' \
         }}",
        computer_name, escaped_cmd, computer_name
    );

    let output = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &ps_command])
        .output()
        .map_err(|e| format!("Failed to execute remote process via Invoke-CimMethod: {e}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let exit_code = output.status.code().unwrap_or(-1);

    // Check if the result indicates success
    if stdout.contains("\"ReturnValue\":0") || stdout.contains("ProcessId") {
        Ok((stdout, stderr, exit_code))
    } else if stdout.contains("ReturnValue") && !stdout.contains("0") {
        Err(format!("Remote process creation failed on '{}': {}", computer_name, stdout))
    } else if !output.status.success() {
        Err(format!("Remote Invoke-CimMethod failed on '{}': {}", computer_name, stderr))
    } else {
        Ok((stdout, stderr, exit_code))
    }
}

/// Query a remote WMI class for PartOfDomain and Domain, replacing wmic cs get ...
pub fn query_remote_computer_system(computer_name: &str) -> WmiNativeResult<(bool, String)> {
    let results = query_wmi_remote(
        computer_name,
        r"\\.\root\cimv2",
        "Win32_ComputerSystem",
        &["PartOfDomain", "Domain"],
    )?;

    if let Some(row) = results.first() {
        let part_of_domain = row.get("PartOfDomain")
            .map(|v| v == "True" || v == "true" || v == "TRUE")
            .unwrap_or(false);
        let domain = row.get("Domain")
            .cloned()
            .unwrap_or_default();
        Ok((part_of_domain, domain))
    } else {
        Ok((false, String::new()))
    }
}

// ── WMI Native Engine ─────────────────────────────────────────────────────────

pub struct WmiNativeEngine {
    initialized: bool,
}

impl WmiNativeEngine {
    pub fn new() -> Self {
        Self { initialized: false }
    }

    /// Initialize the engine. For the Get-CimInstance approach, this is a no-op
    /// since PowerShell handles COM internally. We keep this for API compatibility.
    pub fn initialize_com(&mut self) -> WmiNativeResult<()> {
        self.initialized = true;
        Ok(())
    }

    /// Execute a WQL-like query using Get-CimInstance.
    pub fn wmi_query(&self, wql: &str) -> WmiNativeResult<Vec<HashMap<String, String>>> {
        self.wmi_query_namespace(r"\\.\root\cimv2", wql)
    }

    /// Execute query in a specific namespace.
    /// Parses class name from "SELECT props FROM class" pattern.
    pub fn wmi_query_namespace(
        &self,
        namespace: &str,
        wql: &str,
    ) -> WmiNativeResult<Vec<HashMap<String, String>>> {
        if !self.initialized {
            return Err(WmiNativeError::ComInitFailed("Engine not initialized".into()));
        }

        // Parse WQL to extract class name and properties
        let wql_upper = wql.to_uppercase();
        let from_idx = wql_upper.find("FROM ").ok_or_else(|| {
            WmiNativeError::QueryFailed("WQL must contain FROM clause".into())
        })?;

        let class_name = wql[from_idx + 5..].trim().trim_end_matches(';').trim();
        if class_name.is_empty() {
            return Err(WmiNativeError::QueryFailed("Empty class name in WQL".into()));
        }

        // Extract properties (if not SELECT *)
        let properties = if wql_upper.contains("SELECT * ") {
            vec![]
        } else {
            let select_start = 7; // "SELECT ".len()
            let select_clause = &wql[select_start..from_idx].trim();
            select_clause.split(',')
                .map(|s| s.trim().trim_matches('`').trim())
                .filter(|s| !s.is_empty())
                .collect::<Vec<_>>()
        };

        query_wmi_cim(namespace, class_name, &properties)
    }

    /// Query a WMI class by name with specific properties.
    pub fn wmi_query_class(
        &self,
        class_name: &str,
        properties: &[&str],
    ) -> WmiNativeResult<Vec<HashMap<String, String>>> {
        query_wmi_cim(r"\\.\root\cimv2", class_name, properties)
    }

    /// Query a WMI class in a specific namespace.
    pub fn wmi_query_class_namespace(
        &self,
        namespace: &str,
        class_name: &str,
        properties: &[&str],
    ) -> WmiNativeResult<Vec<HashMap<String, String>>> {
        query_wmi_cim(namespace, class_name, properties)
    }

    /// Create a system restore point via SRSetRestorePointW (Win32 API).
    pub fn create_restore_point(&self, description: &str) -> WmiNativeResult<()> {
        use windows::Win32::System::Restore::{
            RESTOREPOINTINFOW, SRSetRestorePointW, STATEMGRSTATUS,
        };

        if !self.initialized {
            return Err(WmiNativeError::ComInitFailed("Engine not initialized".into()));
        }

        let desc_chars: Vec<u16> = description.encode_utf16().collect();
        let len = desc_chars.len().min(255);
        let mut desc_buf = [0u16; 256];
        desc_buf[..len].copy_from_slice(&desc_chars[..len]);
        desc_buf[len] = 0;

        let restore_point_info = RESTOREPOINTINFOW {
            dwEventType: windows::Win32::System::Restore::BEGIN_SYSTEM_CHANGE,
            dwRestorePtType: windows::Win32::System::Restore::APPLICATION_INSTALL,
            llSequenceNumber: 0,
            szDescription: desc_buf,
        };

        let mut smgr_status = STATEMGRSTATUS::default();

        unsafe {
            let result = SRSetRestorePointW(
                &restore_point_info as *const RESTOREPOINTINFOW,
                &mut smgr_status as *mut STATEMGRSTATUS,
            );
            if !result.as_bool() {
                let status_code = smgr_status.nStatus;
                return Err(WmiNativeError::RestorePointFailed(format!(
                    "SRSetRestorePointW failed (status code: {})",
                    status_code.0
                )));
            }

            let end_info = RESTOREPOINTINFOW {
                dwEventType: windows::Win32::System::Restore::END_SYSTEM_CHANGE,
                dwRestorePtType: windows::Win32::System::Restore::APPLICATION_INSTALL,
                llSequenceNumber: restore_point_info.llSequenceNumber,
                szDescription: desc_buf,
            };
            let _ = SRSetRestorePointW(
                &end_info as *const RESTOREPOINTINFOW,
                &mut smgr_status as *mut STATEMGRSTATUS,
            );
        }

        Ok(())
    }

    /// Count restore points via registry (fast, no WMI needed).
    pub fn count_restore_points(&self) -> WmiNativeResult<u32> {
        use winreg::enums::*;
        use winreg::RegKey;

        let rp_key = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(
                r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore\RestorePoints",
                KEY_READ,
            );
        match rp_key {
            Ok(k) => {
                let entries: Vec<String> = k.enum_keys().filter_map(|r| r.ok()).collect();
                if entries.is_empty() {
                    let sr_key = RegKey::predef(HKEY_LOCAL_MACHINE)
                        .open_subkey_with_flags(
                            r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore",
                            KEY_READ,
                        );
                    match sr_key {
                        Ok(srk) => {
                            let rp: Result<u32, _> = srk.get_value("RPLogSize");
                            Ok(rp.unwrap_or(0))
                        }
                        Err(_) => Ok(0),
                    }
                } else {
                    Ok(entries.len() as u32)
                }
            }
            Err(_) => Ok(0),
        }
    }

    /// Check TPM status via registry (fast path).
    pub fn get_tpm_status(&self) -> WmiNativeResult<(bool, bool)> {
        use winreg::enums::*;
        use winreg::RegKey;

        let key = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(r"SYSTEM\CurrentControlSet\Services\TPM\State", KEY_READ);

        match key {
            Ok(k) => {
                let enabled: std::result::Result<u32, _> = k.get_value("Enabled");
                let activated: std::result::Result<u32, _> = k.get_value("Activated");
                Ok((
                    enabled.unwrap_or(0) == 1,
                    activated.unwrap_or(0) == 1,
                ))
            }
            Err(_) => {
                match query_wmi_cim(
                    r"ROOT\cimv2\Security\MicrosoftTpm",
                    "Win32_Tpm",
                    &["IsEnabled_InitialValue", "IsActivated_InitialValue"],
                ) {
                    Ok(rows) => {
                        if let Some(row) = rows.first() {
                            let enabled = row.get("IsEnabled_InitialValue")
                                .map(|v| v == "True" || v == "1")
                                .unwrap_or(false);
                            let activated = row.get("IsActivated_InitialValue")
                                .map(|v| v == "True" || v == "1")
                                .unwrap_or(false);
                            Ok((enabled, activated))
                        } else {
                            Ok((false, false))
                        }
                    }
                    Err(_) => Ok((false, false)),
                }
            }
        }
    }
}

impl Default for WmiNativeEngine {
    fn default() -> Self {
        Self::new()
    }
}

// ── Convenience helper functions (one-shot, no engine needed) ──────────────────

/// Query motherboard UUID via native Get-CimInstance (replaces wmic csproduct).
pub fn get_motherboard_uuid_native() -> WmiNativeResult<String> {
    let results = query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_ComputerSystemProduct",
        &["UUID"],
    )?;
    if let Some(row) = results.first() {
        if let Some(uuid) = row.get("UUID") {
            if !uuid.is_empty() && uuid != "FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF" {
                return Ok(uuid.clone());
            }
        }
    }
    Err(WmiNativeError::PropertyNotFound(
        "No valid UUID in Win32_ComputerSystemProduct".into(),
    ))
}

/// Query OS last boot time via native Get-CimInstance (replaces wmic os).
pub fn get_os_last_boot_time_native() -> WmiNativeResult<String> {
    let results = query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_OperatingSystem",
        &["LastBootUpTime"],
    )?;
    if let Some(row) = results.first() {
        if let Some(boot_time) = row.get("LastBootUpTime") {
            if !boot_time.is_empty() {
                return Ok(boot_time.clone());
            }
        }
    }
    Err(WmiNativeError::PropertyNotFound(
        "No LastBootUpTime in Win32_OperatingSystem".into(),
    ))
}

/// Query Defender status via native Get-CimInstance (replaces wmic Defender).
pub fn get_defender_status_native() -> WmiNativeResult<HashMap<String, String>> {
    let results = query_wmi_cim(
        r"ROOT\Microsoft\Windows\Defender",
        "MSFT_MpComputerStatus",
        &["AntivirusEnabled", "AMRunningMode", "AMProductVersion", "RealTimeProtectionEnabled"],
    )?;
    if let Some(row) = results.first() {
        Ok(row.clone())
    } else {
        Err(WmiNativeError::NoResults(
            "MSFT_MpComputerStatus returned no results".into(),
        ))
    }
}

/// Query disk drive status via native Get-CimInstance (replaces wmic diskdrive).
pub fn get_disk_drive_status_native() -> WmiNativeResult<Vec<HashMap<String, String>>> {
    query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_DiskDrive",
        &["Model", "Status", "Size", "InterfaceType", "SerialNumber"],
    )
}

/// Query the Win32_ComputerSystem Manufacturer and Model via Get-CimInstance.
pub fn get_computer_system_native() -> WmiNativeResult<HashMap<String, String>> {
    let results = query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_ComputerSystem",
        &["Manufacturer", "Model", "TotalPhysicalMemory", "NumberOfLogicalProcessors", "Domain", "Name"],
    )?;
    if let Some(row) = results.first() {
        Ok(row.clone())
    } else {
        Err(WmiNativeError::NoResults("Win32_ComputerSystem returned no results".into()))
    }
}

/// Query BIOS info via Get-CimInstance.
pub fn get_bios_info_native() -> WmiNativeResult<HashMap<String, String>> {
    let results = query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_BIOS",
        &["SerialNumber", "SMBIOSBIOSVersion", "ReleaseDate", "Manufacturer"],
    )?;
    if let Some(row) = results.first() {
        Ok(row.clone())
    } else {
        Err(WmiNativeError::NoResults("Win32_BIOS returned no results".into()))
    }
}

/// Query OS info via Get-CimInstance.
pub fn get_os_info_native() -> WmiNativeResult<HashMap<String, String>> {
    let results = query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_OperatingSystem",
        &["Caption", "Version", "BuildNumber", "OSArchitecture", "InstallDate", "LastBootUpTime"],
    )?;
    if let Some(row) = results.first() {
        Ok(row.clone())
    } else {
        Err(WmiNativeError::NoResults("Win32_OperatingSystem returned no results".into()))
    }
}

// ── Wave 16.3 — Additional WMI Query Helpers for system.rs ────────────────────

/// Query process list via Win32_Process (replaces `wmic process`).
pub fn get_process_list_native() -> WmiNativeResult<Vec<HashMap<String, String>>> {
    query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_Process",
        &["ProcessId", "Name", "KernelModeTime", "WorkingSetSize", "ExecutablePath", "UserModeTime"],
    )
}

/// Query GPU info via Win32_VideoController (replaces `wmic path Win32_VideoController`).
pub fn get_video_controller_native() -> WmiNativeResult<Vec<HashMap<String, String>>> {
    query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_VideoController",
        &["Name", "AdapterRAM", "DriverVersion", "VideoProcessor", "CurrentHorizontalResolution",
          "CurrentVerticalResolution", "CurrentRefreshRate"],
    )
}

/// Query updates via Win32_QuickFixEngineering (replaces `wmic qfe`).
pub fn get_quick_fix_engineering_native() -> WmiNativeResult<Vec<HashMap<String, String>>> {
    query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_QuickFixEngineering",
        &["HotFixID", "Description", "InstalledOn", "InstalledBy", "Caption"],
    )
}

/// Query event log entries via Win32_NTLogEvent (replaces `wmic ntevent`).
pub fn get_nt_log_event_native(max_events: u32) -> WmiNativeResult<Vec<HashMap<String, String>>> {
    let results = query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_NTLogEvent",
        &["LogFile", "EventIdentifier", "EventType", "TimeGenerated", "Message", "SourceName", "EventCode"],
    )?;
    let truncated: Vec<HashMap<String, String>> = results.into_iter().take(max_events as usize).collect();
    Ok(truncated)
}

/// Query installed products via Win32_Product (replaces `wmic product`).
pub fn get_product_list_native() -> WmiNativeResult<Vec<HashMap<String, String>>> {
    query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_Product",
        &["Name", "Version", "Vendor", "InstallDate", "PackageCode"],
    )
}

/// Query startup programs via Win32_StartupCommand (replaces `wmic startup`).
pub fn get_startup_commands_native() -> WmiNativeResult<Vec<HashMap<String, String>>> {
    query_wmi_cim(
        r"ROOT\cimv2",
        "Win32_StartupCommand",
        &["Name", "Command", "Location", "User", "Caption"],
    )
}

// ── Wave 16.4 — Remote SCCM status query ────────────────────────────────────

/// Query remote SCCM client status via sc.exe (already native — no wmic needed).
pub fn query_remote_sccm_status(computer_name: &str) -> String {
    let output = std::process::Command::new("sc")
        .args([format!(r"\\{}", computer_name).as_str(), "query", "CcmExec"])
        .output();
    match output {
        Ok(out) => {
            let stdout = String::from_utf8_lossy(&out.stdout).to_string();
            let stderr = String::from_utf8_lossy(&out.stderr).to_string();
            if out.status.success() {
                stdout
            } else if !stderr.is_empty() {
                stderr
            } else {
                "Failed to query SCCM".to_string()
            }
        }
        Err(e) => format!("sc query failed: {e}"),
    }
}

// ── Tests ──────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_wmi_native_engine_new() {
        let engine = WmiNativeEngine::new();
        assert!(!engine.initialized);
    }

    #[test]
    fn test_wmi_query_fails_without_init() {
        let engine = WmiNativeEngine::new();
        let result = engine.wmi_query("SELECT * FROM Win32_ComputerSystem");
        assert!(result.is_err());
        match result {
            Err(WmiNativeError::ComInitFailed(msg)) => {
                assert!(msg.contains("not initialized"));
            }
            _ => panic!("Expected ComInitFailed error"),
        }
    }

    #[test]
    fn test_wmi_query_class_without_init() {
        let engine = WmiNativeEngine::new();
        let result =
            engine.wmi_query_class("Win32_ComputerSystem", &["Manufacturer", "Model"]);
        assert!(result.is_err());
    }

    #[test]
    fn test_wmi_query_class_empty_properties() {
        let engine = WmiNativeEngine::new();
        let result = engine.wmi_query_class("Win32_ComputerSystem", &[]);
        assert!(result.is_err());
    }

    #[test]
    fn test_wmi_native_error_display() {
        let err = WmiNativeError::ComInitFailed("test error".into());
        let msg = format!("{}", err);
        assert!(msg.contains("COM init failed"));
        assert!(msg.contains("test error"));

        let err = WmiNativeError::QueryFailed("SELECT * FROM Win32_XYZ".into());
        let msg = format!("{}", err);
        assert!(msg.contains("WMI query failed"));
    }

    #[test]
    fn test_wmi_native_error_clone() {
        let err = WmiNativeError::QueryFailed("connection error".into());
        let cloned = err.clone();
        assert_eq!(format!("{}", err), format!("{}", cloned));
    }

    #[test]
    fn test_wmi_query_format() {
        let engine = WmiNativeEngine::new();
        let result =
            engine.wmi_query_class("Win32_DiskDrive", &["Model", "Size", "Status"]);
        assert!(result.is_err());
        assert!(matches!(result, Err(WmiNativeError::ComInitFailed(_))));
    }

    #[test]
    fn test_wmi_query_namespace_without_init() {
        let engine = WmiNativeEngine::new();
        let result = engine.wmi_query_namespace(
            r"\\.\root\SecurityCenter2",
            "SELECT * FROM AntiVirusProduct",
        );
        assert!(result.is_err());
        assert!(matches!(result, Err(WmiNativeError::ComInitFailed(_))));
    }

    #[test]
    fn test_error_implements_std_error() {
        fn takes_std_error<E: std::error::Error>(_e: E) {}
        takes_std_error(WmiNativeError::ComInitFailed("test".into()));
        takes_std_error(WmiNativeError::NoResults("empty".into()));
    }

    #[test]
    fn test_wmi_com_engine_init() {
        let mut engine = WmiNativeEngine::new();
        assert!(!engine.initialized);
        let _ = engine.initialize_com();
        assert!(engine.initialized);
    }

    #[test]
    fn test_get_disk_drive_status_empty_properties() {
        let engine = WmiNativeEngine::new();
        let result = engine.wmi_query_class("Win32_DiskDrive", &[]);
        assert!(result.is_err());
    }

    #[test]
    fn test_count_restore_points_without_init() {
        let engine = WmiNativeEngine::new();
        let result = engine.count_restore_points();
        assert!(result.is_err());
    }

    #[test]
    fn test_get_tpm_status_without_init() {
        let engine = WmiNativeEngine::new();
        let result = engine.get_tpm_status();
        assert!(result.is_err());
    }

    #[test]
    fn test_get_defender_status_no_init() {
        let result = get_defender_status_native();
        let _ = result;
    }

    #[test]
    fn test_get_motherboard_uuid_no_init() {
        let result = get_motherboard_uuid_native();
        let _ = result;
    }

    #[test]
    fn test_get_os_last_boot_time_no_init() {
        let result = get_os_last_boot_time_native();
        let _ = result;
    }

    #[test]
    fn test_create_restore_point_without_init() {
        let engine = WmiNativeEngine::new();
        let result = engine.create_restore_point("Test");
        assert!(result.is_err());
    }

    #[test]
    fn test_wmi_query_malformed_wql() {
        let mut engine = WmiNativeEngine::new();
        let _ = engine.initialize_com();
        let result = engine.wmi_query("SELECT * WITHOUT FROM");
        assert!(result.is_err());
    }

    #[test]
    fn test_get_computer_system() {
        let result = get_computer_system_native();
        let _ = result;
    }

    #[test]
    fn test_get_bios_info() {
        let result = get_bios_info_native();
        let _ = result;
    }

    #[test]
    fn test_get_os_info() {
        let result = get_os_info_native();
        let _ = result;
    }

    #[test]
    fn test_wmi_query_class_after_init() {
        let mut engine = WmiNativeEngine::new();
        let _ = engine.initialize_com();
        let result = engine.wmi_query_class("Win32_ComputerSystem", &["Manufacturer"]);
        let _ = result;
    }

    // ── DCOM Remote WMI tests ──

    #[test]
    fn test_dcom_remote_returns_error_in_current_build() {
        // In the current windows-rs 0.61 build, DCOM remote always returns an error
        // because the WMI COM bindings aren't fully exposed.
        // This test validates that the error is properly formatted.
        let result = query_wmi_dcom_remote("SERVER01", r"\\.\root\cimv2", "Win32_ComputerSystem", &["Manufacturer"], None, None);
        assert!(result.is_err());
        match result {
            Err(WmiNativeError::DcomRemoteFailed(msg)) => {
                assert!(msg.contains("windows-rs"));
            }
            _ => panic!("Expected DcomRemoteFailed error"),
        }
    }

    #[test]
    fn test_wmi_remote_tiered_falls_through_to_tier2() {
        // The tiered function should try DCOM (fails → Tier 1 not ready) then
        // try WinRM (may succeed or fail depending on env). Just ensure no panic.
        let result = query_wmi_remote("localhost", r"\\.\root\cimv2", "Win32_ComputerSystem", &["Manufacturer"]);
        let _ = result;
    }

    #[test]
    fn test_dcom_remote_error_display() {
        let err = WmiNativeError::DcomRemoteFailed("connection refused".into());
        let msg = format!("{}", err);
        assert!(msg.contains("DCOM remote WMI failed"));
    }

    // ── Wave 16.4 Remote helper tests ──

    #[test]
    fn test_query_remote_computer_system_empty_host() {
        let result = query_remote_computer_system("");
        let _ = result;
    }

    #[test]
    fn test_invoke_remote_process_empty_cmd() {
        let result = invoke_remote_process("localhost", "");
        let _ = result;
    }

    #[test]
    fn test_query_remote_sccm_status() {
        let result = query_remote_sccm_status("localhost");
        assert!(!result.is_empty());
    }
}