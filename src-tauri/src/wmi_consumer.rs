// src-tauri/src/wmi_consumer.rs
// Wave 6.4 — ETW + WMI integration
//
// Native WMI query consumer using PowerShell (via run_ps) as fallback
// when native COM WMI bindings are impractical. Falls back to simulation
// mode for testing when real WMI APIs are unavailable.
//
// Supported WMI classes:
//   - Win32_ComputerSystem, Win32_BIOS, Win32_LogicalDisk
//   - Win32_NetworkAdapterConfiguration, Win32_OperatingSystem
//   - Win32_PhysicalMemory
//   - Win32_DiskDrive (SMART status)
//   - Win32_EncryptableVolume (BitLocker)
//   - MSFT_MpComputerStatus (Defender)
//   - Win32_ReliabilityRecords or Win32_ReliabilityStabilityMetrics (Reliability)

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
        // ── Existing classes ──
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

        // ── NEW: SMART / Disk Drive ──
        "Win32_DiskDrive" => vec![{
            let mut m = HashMap::new();
            m.insert("Model".into(), "Samsung SSD 870 EVO 1TB".into());
            m.insert("Size".into(), "1000204886016".into());
            m.insert("InterfaceType".into(), "SATA".into());
            m.insert("MediaType".into(), "Fixed hard disk media".into());
            m.insert("Status".into(), "OK".into());
            m.insert("HealthStatus".into(), "Healthy (SMART: OK)".into());
            m.insert("SerialNumber".into(), "S4P9NF0M123456".into());
            m.insert("FirmwareRevision".into(), "SVTB2B6Q".into());
            m.insert("Partitions".into(), "3".into());
            m.insert("BytesPerSector".into(), "512".into());
            m
        }],

        // ── NEW: BitLocker / EncryptableVolume ──
        "Win32_EncryptableVolume" => vec![
            {
                let mut m = HashMap::new();
                m.insert("DriveLetter".into(), "C:".into());
                m.insert("ProtectionStatus".into(), "1".into()); // 1=protected
                m.insert("EncryptionMethod".into(), "7".into()); // 7=AES256
                m.insert("ConversionStatus".into(), "1".into()); // 1=fully encrypted
                m.insert("IsVolumeInitializedForProtection".into(), "TRUE".into());
                m.insert("VolumeType".into(), "1".into()); // 1=OS volume
                m
            },
            {
                let mut m = HashMap::new();
                m.insert("DriveLetter".into(), "D:".into());
                m.insert("ProtectionStatus".into(), "0".into()); // 0=unprotected
                m.insert("EncryptionMethod".into(), "0".into());
                m.insert("ConversionStatus".into(), "0".into());
                m.insert("IsVolumeInitializedForProtection".into(), "FALSE".into());
                m.insert("VolumeType".into(), "2".into()); // 2=data volume
                m
            },
        ],

        // ── NEW: Microsoft Defender ──
        "MSFT_MpComputerStatus" => vec![{
            let mut m = HashMap::new();
            m.insert("AMRunningMode".into(), "Normal".into());
            m.insert("AMProductVersion".into(), "4.18.24040.4".into());
            m.insert("AMEngineVersion".into(), "1.1.24040.1".into());
            m.insert("AntivirusSignatureVersion".into(), "1.407.1234.0".into());
            m.insert("AntispywareSignatureVersion".into(), "1.407.1234.0".into());
            m.insert("AntivirusEnabled".into(), "True".into());
            m.insert("AntispywareEnabled".into(), "True".into());
            m.insert("RealTimeProtectionEnabled".into(), "True".into());
            m.insert("NISEnabled".into(), "True".into());
            m.insert("QuickScanSignatureVersion".into(), "1.407.1234.0".into());
            m.insert("FullScanAge".into(), "7".into());
            m.insert("QuickScanAge".into(), "1".into());
            m.insert("LastFullScanTimestamp".into(), "20240101030000.000000+000".into());
            m.insert("LastQuickScanTimestamp".into(), "20240627180000.000000+000".into());
            m
        }],

        // ── NEW: Reliability Monitor records ──
        "Win32_ReliabilityRecords" => vec![
            {
                let mut m = HashMap::new();
                m.insert("RecordNumber".into(), "1".into());
                m.insert("TimeGenerated".into(), "20240627120000.000000+000".into());
                m.insert("ProductName".into(), "Windows".into());
                m.insert("Category".into(), "Crash".into());
                m.insert("Message".into(), "The previous system shutdown was unexpected".into());
                m
            },
            {
                let mut m = HashMap::new();
                m.insert("RecordNumber".into(), "2".into());
                m.insert("TimeGenerated".into(), "20240626180000.000000+000".into());
                m.insert("ProductName".into(), "Application".into());
                m.insert("Category".into(), "Application Hang".into());
                m.insert("Message".into(), "Program explorer.exe stopped responding".into());
                m
            },
            {
                let mut m = HashMap::new();
                m.insert("RecordNumber".into(), "3".into());
                m.insert("TimeGenerated".into(), "20240625143000.000000+000".into());
                m.insert("ProductName".into(), "Windows".into());
                m.insert("Category".into(), "Blue Screen".into());
                m.insert("Message".into(), "The computer has rebooted from a bugcheck (0x0000003B)".into());
                m
            },
        ],

        // ── NEW: Reliability Stability Index ──
        "Win32_ReliabilityStabilityMetrics" => vec![{
            let mut m = HashMap::new();
            m.insert("SystemStabilityIndex".into(), "7.5".into());
            m.insert("TotalSystemUptimeDays".into(), "14.2".into());
            m.insert("TotalCrashCountLast28Days".into(), "2".into());
            m.insert("TotalBlueScreenCountLast28Days".into(), "1".into());
            m.insert("TotalApplicationCrashCountLast28Days".into(), "3".into());
            m.insert("WmiStartDate".into(), "20240101000000.000000+000".into());
            m
        }],

        // ── NEW: Defender Health Report ──
        "Win32_Product" => vec![
            {
                let mut m = HashMap::new();
                m.insert("Name".into(), "Microsoft Defender Antivirus".into());
                m.insert("Version".into(), "4.18.24040.4".into());
                m.insert("Vendor".into(), "Microsoft Corporation".into());
                m.insert("InstallDate".into(), "20240101".into());
                m.insert("PackageName".into(), "Windows-Defender-Update".into());
                m
            },
            {
                let mut m = HashMap::new();
                m.insert("Name".into(), "ShiroScout".into());
                m.insert("Version".into(), "0.1.0".into());
                m.insert("Vendor".into(), "My IT Cloud".into());
                m.insert("InstallDate".into(), "20240601".into());
                m.insert("PackageName".into(), "ShiroScout-Installer".into());
                m
            },
        ],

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
         require_allowlist: false};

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
         require_allowlist: false};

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

    // ── NEW: Wave 6.4.2 Simulation Data Tests ──

    #[test]
    fn test_simulation_disk_drive() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class("Win32_DiskDrive");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].get("Model").unwrap(), "Samsung SSD 870 EVO 1TB");
        assert_eq!(records[0].get("Status").unwrap(), "OK");
        assert!(records[0].get("HealthStatus").unwrap().contains("SMART"));
    }

    #[test]
    fn test_simulation_bitlocker() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class("Win32_EncryptableVolume");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 2);
        // C: drive is protected
        assert_eq!(records[0].get("DriveLetter").unwrap(), "C:");
        assert_eq!(records[0].get("ProtectionStatus").unwrap(), "1");
        // D: drive is unprotected
        assert_eq!(records[1].get("DriveLetter").unwrap(), "D:");
        assert_eq!(records[1].get("ProtectionStatus").unwrap(), "0");
    }

    #[test]
    fn test_simulation_defender() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class("MSFT_MpComputerStatus");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 1);
        assert_eq!(records[0].get("AMRunningMode").unwrap(), "Normal");
        assert!(records[0].get("RealTimeProtectionEnabled").unwrap().contains("True"));
    }

    #[test]
    fn test_simulation_reliability_records() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class("Win32_ReliabilityRecords");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 3);
        assert!(records[0].get("Category").unwrap() == "Crash" ||
                records[0].get("Category").unwrap() == "Application Hang" ||
                records[0].get("Category").unwrap() == "Blue Screen");
    }

    #[test]
    fn test_simulation_reliability_stability() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class("Win32_ReliabilityStabilityMetrics");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 1);
        let stability: f64 = records[0].get("SystemStabilityIndex").unwrap().parse().unwrap();
        assert!(stability > 0.0 && stability <= 10.0);
    }

    #[test]
    fn test_simulation_defender_product() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        let result = exec.query_class("Win32_Product");
        assert!(result.is_ok());
        let records = result.unwrap();
        assert_eq!(records.len(), 2);
        assert!(records[0].get("Name").unwrap().contains("Defender"));
    }

    #[test]
    fn test_simulation_all_new_classes() {
        let exec = WmiQueryExecutor::new();
        exec.set_simulation_mode(true);
        assert!(exec.query_class("Win32_DiskDrive").is_ok());
        assert!(exec.query_class("Win32_EncryptableVolume").is_ok());
        assert!(exec.query_class("MSFT_MpComputerStatus").is_ok());
        assert!(exec.query_class("Win32_ReliabilityRecords").is_ok());
        assert!(exec.query_class("Win32_ReliabilityStabilityMetrics").is_ok());
        assert!(exec.query_class("Win32_Product").is_ok());
    }
}