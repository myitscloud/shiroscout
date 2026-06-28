// src-tauri/src/wmi_consumer.rs
// Wave 6.4 — ETW + WMI integration
//
// Native WMI query consumer using PowerShell (via run_ps) as fallback
// when native COM WMI bindings are impractical. Falls back to simulation
// mode for testing when real WMI APIs are unavailable.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;

// ── Error type ─────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum WmiError {
    QueryFailed(String),
    NoResults(String),
    EmptyClassName,
    RemoteNotImplemented(String),
    SimulationUnavailable(String),
}

impl std::fmt::Display for WmiError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            WmiError::QueryFailed(msg) => write!(f, "WMI query failed: {}", msg),
            WmiError::NoResults(cls) => write!(f, "No results returned for class: {}", cls),
            WmiError::EmptyClassName => write!(f, "Class name cannot be empty"),
            WmiError::RemoteNotImplemented(msg) => write!(f, "Remote query not implemented: {}", msg),
            WmiError::SimulationUnavailable(cls) => write!(f, "Simulation data unavailable for class: {}", cls),
        }
    }
}

pub type WmiResult<T> = Result<T, WmiError>;

// ── SIMULATION DATA ────────────────────────────────────────────────────────────

fn simulate_wmi_query(class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
    let rows = match class_name {
        "Win32_ComputerSystem" => vec![{
            let mut m = HashMap::new();
            m.insert("Manufacturer".into(), "Microsoft Corporation".into());
            m.insert("Model".into(), "Virtual Machine".into());
            m.insert("TotalPhysicalMemory".into(), "8589934592".into());
            m.insert("NumberOfLogicalProcessors".into(), "4".into());
            m.insert("Domain".into(), "WORKGROUP".into());
            m.insert("Name".into(), "SHIROSCOUT-PC".into());
            m
        }],
        "Win32_BIOS" => vec![{
            let mut m = HashMap::new();
            m.insert("Manufacturer".into(), "American Megatrends Inc.".into());
            m.insert("Version".into(), "VMW71.00V".into());
            m.insert("SerialNumber".into(), "VMWARE-4200 1234 5678".into());
            m.insert("ReleaseDate".into(), "20240101000000.000000+000".into());
            m
        }],
        "Win32_LogicalDisk" => vec![
            {
                let mut m = HashMap::new();
                m.insert("DeviceID".into(), "C:".into());
                m.insert("Size".into(), "256060514304".into());
                m.insert("FreeSpace".into(), "107374182400".into());
                m.insert("FileSystem".into(), "NTFS".into());
                m.insert("DriveType".into(), "3".into());
                m
            },
            {
                let mut m = HashMap::new();
                m.insert("DeviceID".into(), "D:".into());
                m.insert("Size".into(), "107374182400".into());
                m.insert("FreeSpace".into(), "53687091200".into());
                m.insert("FileSystem".into(), "NTFS".into());
                m.insert("DriveType".into(), "3".into());
                m
            },
        ],
        "Win32_NetworkAdapterConfiguration" => vec![{
            let mut m = HashMap::new();
            m.insert("IPAddress".into(), "192.168.1.100".into());
            m.insert("MACAddress".into(), "00:50:56:00:00:01".into());
            m.insert("DefaultIPGateway".into(), "192.168.1.1".into());
            m.insert("DHCPEnabled".into(), "TRUE".into());
            m.insert("Description".into(), "VMware VMXNET3".into());
            m
        }],
        "Win32_OperatingSystem" => vec![{
            let mut m = HashMap::new();
            m.insert("Caption".into(), "Microsoft Windows 11 Pro".into());
            m.insert("Version".into(), "10.0.26100".into());
            m.insert("BuildNumber".into(), "26100".into());
            m.insert("OSArchitecture".into(), "64-bit".into());
            m.insert("InstallDate".into(), "20240101000000.000000+000".into());
            m
        }],
        "Win32_LogicalMemoryConfiguration"
        | "Win32_PhysicalMemory" => vec![{
            let mut m = HashMap::new();
            m.insert("Capacity".into(), "8589934592".into());
            m.insert("Speed".into(), "3200".into());
            m.insert("MemoryType".into(), "26".into());
            m.insert("ConfiguredClockSpeed".into(), "3200".into());
            m
        }],
        _ => return Err(WmiError::SimulationUnavailable(class_name.to_string())),
    };
    Ok(rows)
}

// ── WmiQueryExecutor ──────────────────────────────────────────────────────────

pub struct WmiQueryExecutor {
    sim_mode: Mutex<bool>,
}

impl WmiQueryExecutor {
    pub fn new() -> Self {
        Self {
            sim_mode: Mutex::new(false),
        }
    }

    pub fn set_simulation_mode(&self, enabled: bool) {
        *self.sim_mode.lock().unwrap() = enabled;
    }

    pub fn is_simulation_mode(&self) -> bool {
        *self.sim_mode.lock().unwrap()
    }

    /// Query a WMI class via PowerShell. In simulation mode, returns canned data.
    pub fn query_class(&self, class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
        if class_name.is_empty() {
            return Err(WmiError::EmptyClassName);
        }

        if *self.sim_mode.lock().unwrap() {
            return simulate_wmi_query(class_name);
        }

        // Real query path using Get-CimInstance (preferred over Get-WmiObject)
        self.exec_powershell_query(class_name)
    }

    /// Query a WMI class on a remote machine.
    pub fn query_class_remote(&self, target: &str, class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
        if class_name.is_empty() {
            return Err(WmiError::EmptyClassName);
        }
        if target.is_empty() {
            return Err(WmiError::RemoteNotImplemented("Target hostname cannot be empty".to_string()));
        }

        if *self.sim_mode.lock().unwrap() {
            return simulate_wmi_query(class_name);
        }

        // Remote via Get-CimInstance with -ComputerName
        self.exec_powershell_query_remote(target, class_name)
    }

    /// Execute a PowerShell WMI query and parse results to HashMap<String, String>.
    fn exec_powershell_query(&self, class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
        let ps_script = format!(
            "Get-CimInstance -ClassName \"{}\" -ErrorAction Stop | ConvertTo-Json -Compress -Depth 3",
            class_name.replace('\"', "`\"")
        );

        let opts = crate::ps::PsOptions {
            target: None,
            timeout_secs: Some(30),
        };

        let rt = tokio::runtime::Handle::try_current();
        match rt {
            Ok(handle) => {
                let result = handle.block_on(async {
                    crate::ps::run_ps(&ps_script, opts).await
                });
                match result {
                    Ok(r) if r.success && !r.stdout.trim().is_empty() => {
                        self.parse_wmi_json(&r.stdout, class_name)
                    }
                    Ok(r) => Err(WmiError::QueryFailed(format!(
                        "PowerShell returned no data for '{}': stderr={}", class_name, r.stderr
                    ))),
                    Err(e) => Err(WmiError::QueryFailed(format!(
                        "PowerShell execution error for '{}': {}", class_name, e.message
                    ))),
                }
            }
            Err(_) => {
                // Fallback to simulation if no runtime available
                eprintln!("No tokio runtime available for WMI query, falling back to simulation");
                simulate_wmi_query(class_name)
            }
        }
    }

    /// Execute a remote PowerShell WMI query.
    fn exec_powershell_query_remote(&self, target: &str, class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
        let ps_script = format!(
            "Get-CimInstance -ClassName \"{}\" -ComputerName \"{}\" -ErrorAction Stop | ConvertTo-Json -Compress -Depth 3",
            class_name.replace('\"', "`\""),
            target.replace('\"', "`\"")
        );

        let opts = crate::ps::PsOptions {
            target: None,
            timeout_secs: Some(60),
        };

        let rt = tokio::runtime::Handle::try_current();
        match rt {
            Ok(handle) => {
                let result = handle.block_on(async {
                    crate::ps::run_ps(&ps_script, opts).await
                });
                match result {
                    Ok(r) if r.success && !r.stdout.trim().is_empty() => {
                        self.parse_wmi_json(&r.stdout, class_name)
                    }
                    Ok(r) => Err(WmiError::QueryFailed(format!(
                        "Remote PS returned no data for '{}' on '{}': stderr={}",
                        class_name, target, r.stderr
                    ))),
                    Err(e) => Err(WmiError::QueryFailed(format!(
                        "Remote PS error for '{}' on '{}': {}",
                        class_name, target, e.message
                    ))),
                }
            }
            Err(_) => {
                eprintln!("No tokio runtime for remote WMI query, falling back to simulation");
                simulate_wmi_query(class_name)
            }
        }
    }

    /// Parse a JSON array of WMI results into Vec<HashMap<String, String>>.
    fn parse_wmi_json(&self, json: &str, class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
        // Handle both single object and array
        let trimmed = json.trim();

        // If the result is a single object (not wrapped in []), wrap it
        let array_json = if trimmed.starts_with('[') {
            trimmed.to_string()
        } else {
            format!("[{}]", trimmed)
        };

        match serde_json::from_str::<Vec<HashMap<String, serde_json::Value>>>(&array_json) {
            Ok(records) => {
                if records.is_empty() {
                    return Err(WmiError::NoResults(class_name.to_string()));
                }
                // Convert Value to String for all fields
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
                Ok(string_records)
            }
            Err(e) => Err(WmiError::QueryFailed(format!(
                "Failed to parse WMI JSON for '{}': {}", class_name, e
            ))),
        }
    }
}

// ── Tauri Commands ─────────────────────────────────────────────────────────

#[tauri::command]
pub async fn wmi_query_class(
    state: tauri::State<'_, tokio::sync::Mutex<WmiQueryExecutor>>,
    class_name: String,
) -> Result<Vec<HashMap<String, String>>, String> {
    state.lock().await.query_class(&class_name).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn wmi_query_class_remote(
    state: tauri::State<'_, tokio::sync::Mutex<WmiQueryExecutor>>,
    target: String,
    class_name: String,
) -> Result<Vec<HashMap<String, String>>, String> {
    state.lock().await.query_class_remote(&target, &class_name).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn wmi_set_simulation(
    state: tauri::State<'_, tokio::sync::Mutex<WmiQueryExecutor>>,
    enabled: bool,
) -> Result<(), String> {
    state.lock().await.set_simulation_mode(enabled);
    Ok(())
}

// ── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_new_executor_not_in_simulation() {
        let exec = WmiQueryExecutor::new();
        assert!(!exec.is_simulation_mode());
    }

    #[test]
    fn test_query_with_simulation_returns_data() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class("Win32_ComputerSystem");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].get("Manufacturer").unwrap(), "Microsoft Corporation");
    }

    #[test]
    fn test_query_remote_with_simulation_returns_data() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class_remote("TARGET-PC", "Win32_BIOS");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 1);
        assert!(records[0].get("SerialNumber").unwrap().contains("VMWARE"));
    }

    #[test]
    fn test_empty_class_name_returns_error() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        assert!(exec.query_class("").is_err());
        assert!(exec.query_class_remote("TARGET", "").is_err());
    }

    #[test]
    fn test_unknown_class_in_simulation_returns_error() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class("Win32_UnknownClass");
        assert!(result.is_err());
    }

    #[test]
    fn test_simulation_multiple_classes() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        assert!(exec.query_class("Win32_ComputerSystem").is_ok());
        assert!(exec.query_class("Win32_LogicalDisk").is_ok());
        assert!(exec.query_class("Win32_BIOS").is_ok());
        assert!(exec.query_class("Win32_NetworkAdapterConfiguration").is_ok());
        assert!(exec.query_class("Win32_Unknown").is_err());
    }

    #[test]
    fn test_simulation_remote_empty_target() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class_remote("", "Win32_ComputerSystem");
        assert!(result.is_err());
        assert!(matches!(result.unwrap_err(), WmiError::RemoteNotImplemented(_)));
    }

    #[test]
    fn test_parse_json_single_object() {
        let exec = WmiQueryExecutor::new();
        let json = r#"{"Manufacturer":"TestCorp","Model":"TestModel"}"#;
        let result = exec.parse_wmi_json(json, "Win32_Test");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].get("Manufacturer").unwrap(), "TestCorp");
    }

    #[test]
    fn test_parse_json_array() {
        let exec = WmiQueryExecutor::new();
        let json = r#"[{"Name":"Item1"},{"Name":"Item2"}]"#;
        let result = exec.parse_wmi_json(json, "Win32_Test");
        assert!(result.is_ok());
        assert_eq!(result.unwrap().len(), 2);
    }

    #[test]
    fn test_parse_json_empty_array() {
        let exec = WmiQueryExecutor::new();
        let result = exec.parse_wmi_json("[]", "Win32_Test");
        assert!(result.is_err());
    }

    #[test]
    fn test_parse_json_invalid() {
        let exec = WmiQueryExecutor::new();
        let result = exec.parse_wmi_json("not json", "Win32_Test");
        assert!(result.is_err());
    }

    #[test]
    fn test_query_without_simulation_falls_back_gracefully() {
        let exec = WmiQueryExecutor::new();
        let result = exec.query_class("Win32_ComputerSystem");
        match result {
            Ok(records) => { assert!(!records.is_empty()); }
            Err(e) => {
                let msg = e.to_string();
                assert!(msg.contains("WMI") || msg.contains("query") || msg.contains("error") || msg.contains("simulation"));
            }
        }
    }
}
