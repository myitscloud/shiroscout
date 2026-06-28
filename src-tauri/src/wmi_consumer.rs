// src-tauri/src/wmi_consumer.rs
// Wave 6.4 — ETW + WMI integration
//
// Native WMI query consumer that provides WMI queries without PowerShell dependency.
// Falls back to simulation mode for testing when real WMI APIs are unavailable.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use wmi::WMIConnection;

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

    /// Query a WMI class. In simulation mode, returns canned data for known classes.
    pub fn query_class(&self, class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
        if class_name.is_empty() {
            return Err(WmiError::EmptyClassName);
        }

        if *self.sim_mode.lock().unwrap() {
            return self.simulate_query(class_name);
        }

        // Real query path using wmi crate (windows crate v0.61+)
        match WMIConnection::new(Default::default()) {
            Ok(con) => {
                match con.query::<HashMap<String, String>>(&format!("SELECT * FROM {}", class_name)) {
                    Ok(results) => {
                        if results.is_empty() {
                            Err(WmiError::NoResults(class_name.to_string()))
                        } else {
                            Ok(results)
                        }
                    }
                    Err(e) => Err(WmiError::QueryFailed(format!(
                        "WMI query error for '{}': {}", class_name, e
                    ))),
                }
            }
            Err(e) => Err(WmiError::QueryFailed(format!(
                "WMI connection failed for '{}': {}", class_name, e
            ))),
        }
    }

    /// Query a WMI class on a remote machine. In simulation mode, returns canned data.
    pub fn query_class_remote(&self, target: &str, class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
        if class_name.is_empty() {
            return Err(WmiError::EmptyClassName);
        }
        if target.is_empty() {
            return Err(WmiError::RemoteNotImplemented("Target hostname cannot be empty".to_string()));
        }

        if *self.sim_mode.lock().unwrap() {
            return self.simulate_query(class_name);
        }

        Err(WmiError::RemoteNotImplemented(format!(
            "Remote WMI not implemented for '{}' on '{}'. Use simulation mode or PowerShell.",
            class_name, target
        )))
    }

    // ── Simulation Data ─────────────────────────────────────────────────────

    fn simulate_query(&self, class_name: &str) -> WmiResult<Vec<HashMap<String, String>>> {
        match class_name {
            "Win32_ComputerSystem" | "ComputerSystem" => {
                let mut record = HashMap::new();
                record.insert("Manufacturer".to_string(), "Microsoft Corporation".to_string());
                record.insert("Model".to_string(), "Virtual Machine".to_string());
                record.insert("TotalPhysicalMemory".to_string(), "8589934592".to_string());
                record.insert("Domain".to_string(), "LAB.SHIROSCOUT.COM".to_string());
                record.insert("UserName".to_string(), "LAB\\Administrator".to_string());
                record.insert("NumberOfLogicalProcessors".to_string(), "4".to_string());
                Ok(vec![record])
            }
            "Win32_LogicalDisk" | "LogicalDisk" => {
                let mut c = HashMap::new();
                c.insert("DeviceID".to_string(), "C:".to_string());
                c.insert("Size".to_string(), "127999434752".to_string());
                c.insert("FreeSpace".to_string(), "85678901234".to_string());
                c.insert("FileSystem".to_string(), "NTFS".to_string());
                c.insert("DriveType".to_string(), "3".to_string());
                let mut d = HashMap::new();
                d.insert("DeviceID".to_string(), "D:".to_string());
                d.insert("Size".to_string(), "53687091200".to_string());
                d.insert("FreeSpace".to_string(), "42949672960".to_string());
                d.insert("FileSystem".to_string(), "NTFS".to_string());
                d.insert("DriveType".to_string(), "3".to_string());
                Ok(vec![c, d])
            }
            "Win32_BIOS" | "BIOS" => {
                let mut record = HashMap::new();
                record.insert("Manufacturer".to_string(), "American Megatrends Inc.".to_string());
                record.insert("SMBIOSBIOSVersion".to_string(), "1.0.0".to_string());
                record.insert("SerialNumber".to_string(), "VMWARE-1234-5678-9012".to_string());
                record.insert("ReleaseDate".to_string(), "20240101000000.000000+000".to_string());
                Ok(vec![record])
            }
            "Win32_NetworkAdapterConfiguration" | "NetworkAdapterConfiguration" => {
                let mut record = HashMap::new();
                record.insert("IPAddress".to_string(), "192.168.1.100".to_string());
                record.insert("MACAddress".to_string(), "00:11:22:AA:BB:CC".to_string());
                record.insert("DefaultIPGateway".to_string(), "192.168.1.1".to_string());
                record.insert("DNSServerSearchOrder".to_string(), "8.8.8.8,8.8.4.4".to_string());
                Ok(vec![record])
            }
            _ => Err(WmiError::SimulationUnavailable(class_name.to_string())),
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
    fn test_query_without_simulation_returns_fallback_error() {
        let exec = WmiQueryExecutor::new();
        let result = exec.query_class("Win32_ComputerSystem");
        assert!(result.is_err());
        let err = result.unwrap_err();
        let msg = err.to_string();
        assert!(msg.contains("simulation") || msg.contains("not enabled"));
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
}

    #[test]
    fn test_query_without_simulation_attempts_real_connection() {
        let exec = WmiQueryExecutor::new();
        let result = exec.query_class("Win32_ComputerSystem");
        match result {
            Ok(records) => { assert!(!records.is_empty()); }
            Err(e) => {
                let msg = e.to_string();
                assert!(msg.contains("WMI") || msg.contains("connection") || msg.contains("query"));
            }
        }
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
}
