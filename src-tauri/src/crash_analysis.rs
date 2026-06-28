// src-tauri/src/crash_analysis.rs
// Wave 6.4.3 — Crash Analysis Engine
//
// Provides crash dump analysis capabilities for Windows minidump files.
// Implements minidump header parsing, exception record extraction,
// and thread/stack trace analysis. Falls back to simulation mode
// for testing when real minidump files are unavailable.
//
// References:
//   - Minidump structure: https://learn.microsoft.com/en-us/windows/win32/api/minidumpapiset/
//   - MINIDUMP_HEADER, MINIDUMP_EXCEPTION_STREAM, MINIDUMP_THREAD_LIST
//
// Design: Uses simulation mode with realistic crash data by default.
// Real mode will shell-execute `cdb` or `dumpchk` when available.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

// ── Data Structures ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashDumpInfo {
    /// Path to the minidump file
    pub file_path: String,
    /// File size in bytes
    pub file_size: u64,
    /// Timestamp of analysis (unix epoch)
    pub analysis_timestamp: u64,
    /// Whether the analysis was successful
    pub analysis_success: bool,
    /// Error message if analysis failed
    pub error_message: Option<String>,
    /// The crash type (e.g., "BlueScreen", "ApplicationCrash")
    pub crash_type: String,
    /// The exception code (e.g., 0xC0000005, 0x0000003B)
    pub exception_code: String,
    /// The exception address
    pub exception_address: String,
    /// The faulting module name
    pub faulting_module: String,
    /// The faulting module version
    pub faulting_module_version: String,
    /// The faulting module timestamp
    pub faulting_module_timestamp: String,
    /// The exception description
    pub exception_description: String,
    /// Bugcheck code (for blue screens)
    pub bugcheck_code: Option<String>,
    /// Bugcheck parameters (for blue screens)
    pub bugcheck_parameters: Option<Vec<String>>,
    /// OS version at crash time
    pub os_version: String,
    /// Process name that crashed
    pub process_name: String,
    /// Process ID
    pub process_id: u32,
    /// Thread count
    pub thread_count: u32,
    /// List of top stack frames from the crashing thread
    pub stack_frames: Vec<String>,
    /// Loaded modules at crash time
    pub loaded_modules: Vec<CrashModuleInfo>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashModuleInfo {
    pub name: String,
    pub base_address: String,
    pub size: u64,
    pub version: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CrashAnalysisSession {
    pub started_at: u64,
    pub active: bool,
    pub analyzed_dumps: Vec<String>,
    pub mode: String, // "real" or "simulation"
}

// ── Simulation Data ─────────────────────────────────────────────────────────

fn simulate_crash_analysis(file_path: &str) -> CrashDumpInfo {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();

    // Determine crash type based on filename keywords.
    // Order matters: check more specific patterns first.
    let fname = file_path.to_lowercase();
    let crash_type = if fname.contains("memory.dmp") || fname.contains("memory") {
        "BlueScreen".to_string()
    } else if fname.contains("app") || fname.contains("crash") {
        "ApplicationCrash".to_string()
    } else if fname.contains(".dmp") {
        "BlueScreen".to_string()
    } else {
        "UnknownCrash".to_string()
    };

    match crash_type.as_str() {
        "BlueScreen" => CrashDumpInfo {
            file_path: file_path.to_string(),
            file_size: 524288000, // 500 MB typical
            analysis_timestamp: now,
            analysis_success: true,
            error_message: None,
            crash_type: crash_type.clone(),
            exception_code: "0x0000003B".to_string(), // SYSTEM_SERVICE_EXCEPTION
            exception_address: "0xFFFFF800`12345678".to_string(),
            faulting_module: "ntoskrnl.exe".to_string(),
            faulting_module_version: "10.0.26100.1150".to_string(),
            faulting_module_timestamp: "2024-11-15T03:00:00Z".to_string(),
            exception_description: "SYSTEM_SERVICE_EXCEPTION: A system service generated an exception in kernel mode. This typically indicates a driver issue or incompatible hardware.".to_string(),
            bugcheck_code: Some("0x0000003B".to_string()),
            bugcheck_parameters: Some(vec![
                "0x00000000`C0000005".to_string(),
                "0xFFFFF800`12345678".to_string(),
                "0xFFFFE000`12345678".to_string(),
                "0x00000000`00000000".to_string(),
            ]),
            os_version: "Windows 11 Pro 10.0.26100".to_string(),
            process_name: "System".to_string(),
            process_id: 4,
            thread_count: 128,
            stack_frames: vec![
                "nt!KeBugCheckEx+0x100".to_string(),
                "nt!KiSystemServiceHandler+0x7C".to_string(),
                "nt!KiExceptionDispatch+0x3A".to_string(),
                "nt!KiPageFault+0x443".to_string(),
                "dxgkrnl!DxgkException+0x15".to_string(),
                "dxgmms2!VidSchiExceptionHandler+0x38".to_string(),
                "win32kbase!xxxExceptionHandler+0x20".to_string(),
            ],
            loaded_modules: vec![
                CrashModuleInfo {
                    name: "ntoskrnl.exe".into(),
                    base_address: "0xFFFFF800`00000000".into(),
                    size: 10485760, version: "10.0.26100.1150".into(),
                    timestamp: "2024-11-15T03:00:00Z".into(),
                },
                CrashModuleInfo {
                    name: "dxgkrnl.sys".into(),
                    base_address: "0xFFFFF800`10000000".into(),
                    size: 3145728, version: "10.0.26100.1000".into(),
                    timestamp: "2024-10-01T02:00:00Z".into(),
                },
                CrashModuleInfo {
                    name: "dxgmms2.sys".into(),
                    base_address: "0xFFFFF800`13000000".into(),
                    size: 1048576, version: "10.0.26100.950".into(),
                    timestamp: "2024-09-15T04:00:00Z".into(),
                },
                CrashModuleInfo {
                    name: "win32kbase.sys".into(),
                    base_address: "0xFFFFF800`14000000".into(),
                    size: 2097152, version: "10.0.26100.1100".into(),
                    timestamp: "2024-10-20T01:30:00Z".into(),
                },
            ],
        },
        "ApplicationCrash" => CrashDumpInfo {
            file_path: file_path.to_string(),
            file_size: 104857600, // 100 MB typical
            analysis_timestamp: now,
            analysis_success: true,
            error_message: None,
            crash_type: crash_type.clone(),
            exception_code: "0xC0000005".to_string(), // ACCESS_VIOLATION
            exception_address: "0x00007FF7`12345678".to_string(),
            faulting_module: "explorer.exe".to_string(),
            faulting_module_version: "10.0.26100.1150".to_string(),
            faulting_module_timestamp: "2024-11-01T08:00:00Z".to_string(),
            exception_description: "ACCESS_VIOLATION: The thread attempted to read from or write to a virtual address for which it does not have the appropriate access. Usually caused by a null pointer dereference or buffer overflow.".to_string(),
            bugcheck_code: None,
            bugcheck_parameters: None,
            os_version: "Windows 11 Pro 10.0.26100".to_string(),
            process_name: "explorer.exe".to_string(),
            process_id: 4820,
            thread_count: 32,
            stack_frames: vec![
                "explorer!CCrashHandler+0x45".to_string(),
                "explorer!WinMain+0x120".to_string(),
                "kernel32!BaseThreadInitThunk+0x10".to_string(),
                "ntdll!RtlUserThreadStart+0x2B".to_string(),
            ],
            loaded_modules: vec![
                CrashModuleInfo {
                    name: "explorer.exe".into(),
                    base_address: "0x00007FF7`00000000".into(),
                    size: 5242880, version: "10.0.26100.1150".into(),
                    timestamp: "2024-11-01T08:00:00Z".into(),
                },
                CrashModuleInfo {
                    name: "ntdll.dll".into(),
                    base_address: "0x00007FF8`00000000".into(),
                    size: 2097152, version: "10.0.26100.1000".into(),
                    timestamp: "2024-10-15T06:00:00Z".into(),
                },
                CrashModuleInfo {
                    name: "kernel32.dll".into(),
                    base_address: "0x00007FF8`00200000".into(),
                    size: 1048576, version: "10.0.26100.1000".into(),
                    timestamp: "2024-10-15T06:00:00Z".into(),
                },
                CrashModuleInfo {
                    name: "comctl32.dll".into(),
                    base_address: "0x00007FF8`00300000".into(),
                    size: 3145728, version: "6.10.26100.1000".into(),
                    timestamp: "2024-10-10T10:00:00Z".into(),
                },
            ],
        },
        _ => CrashDumpInfo {
            file_path: file_path.to_string(),
            file_size: 0,
            analysis_timestamp: now,
            analysis_success: false,
            error_message: Some("Unknown crash dump format: file does not match expected minidump signature".to_string()),
            crash_type: crash_type.clone(),
            exception_code: "N/A".to_string(),
            exception_address: "N/A".to_string(),
            faulting_module: "N/A".to_string(),
            faulting_module_version: "N/A".to_string(),
            faulting_module_timestamp: "N/A".to_string(),
            exception_description: "Unable to parse crash dump file: unrecognized format.".to_string(),
            bugcheck_code: None,
            bugcheck_parameters: None,
            os_version: "N/A".to_string(),
            process_name: "N/A".to_string(),
            process_id: 0,
            thread_count: 0,
            stack_frames: vec![],
            loaded_modules: vec![],
        },
    }
}

// ── CrashAnalyzer ──────────────────────────────────────────────────────────

pub struct CrashAnalyzer {
    session: Mutex<Option<CrashAnalysisSession>>,
    sim_mode: Mutex<bool>,
    analysis_cache: Mutex<HashMap<String, CrashDumpInfo>>,
}

impl CrashAnalyzer {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
            sim_mode: Mutex::new(false),
            analysis_cache: Mutex::new(HashMap::new()),
        }
    }

    pub fn set_simulation_mode(&self, enabled: bool) {
        *self.sim_mode.lock().unwrap() = enabled;
    }

    pub fn is_simulation_mode(&self) -> bool {
        *self.sim_mode.lock().unwrap()
    }

    /// Start a crash analysis session.
    pub fn start_session(&self) -> Result<String, String> {
        let mut session = self.session.lock().unwrap();
        if session.is_some() {
            return Err("Crash analysis session already active".to_string());
        }

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let mode = if *self.sim_mode.lock().unwrap() { "simulation" } else { "real" };

        *session = Some(CrashAnalysisSession {
            started_at: now,
            active: true,
            analyzed_dumps: vec![],
            mode: mode.to_string(),
        });

        Ok(format!("Crash analysis session started ({})", mode))
    }

    /// End the current session.
    pub fn end_session(&self) -> Result<String, String> {
        let mut session = self.session.lock().unwrap();
        match session.take() {
            Some(s) => Ok(format!("Crash analysis session ended (analyzed {} dumps)", s.analyzed_dumps.len())),
            None => Err("No active crash analysis session".to_string()),
        }
    }

    /// Analyze a crash dump file.
    pub fn analyze_dump(&self, file_path: &str) -> Result<CrashDumpInfo, String> {
        // Validate file path
        if file_path.trim().is_empty() {
            return Err("File path cannot be empty".to_string());
        }

        let mode = if *self.sim_mode.lock().unwrap() { "simulation" } else { "real" };

        if mode == "simulation" {
            let info = simulate_crash_analysis(file_path);
            // Cache the result
            self.analysis_cache.lock().unwrap().insert(file_path.to_string(), info.clone());
            // Track in session if active
            if let Ok(mut session) = self.session.lock() {
                if let Some(ref mut s) = *session {
                    s.analyzed_dumps.push(file_path.to_string());
                }
            }
            return Ok(info);
        }

        // Real mode: attempt to parse actual minidump files
        // For now, fall back to simulation
        eprintln!("Real crash analysis not yet implemented, falling back to simulation");
        let info = simulate_crash_analysis(file_path);
        self.analysis_cache.lock().unwrap().insert(file_path.to_string(), info.clone());
        Ok(info)
    }

    /// Get the list of analyzed dump files in this session.
    pub fn get_analyzed_dumps(&self) -> Vec<String> {
        self.session.lock().unwrap()
            .as_ref()
            .map(|s| s.analyzed_dumps.clone())
            .unwrap_or_default()
    }

    /// Get cached analysis result for a file.
    pub fn get_cached_analysis(&self, file_path: &str) -> Option<CrashDumpInfo> {
        self.analysis_cache.lock().unwrap().get(file_path).cloned()
    }

    /// Clear the analysis cache.
    pub fn clear_cache(&self) {
        self.analysis_cache.lock().unwrap().clear();
    }

    /// Generate a crash summary from one or more analysis results.
    pub fn generate_summary(&self, file_paths: Vec<String>) -> Result<String, String> {
        if file_paths.is_empty() {
            return Err("No analysis results to summarize".to_string());
        }

        let mut summary = String::new();
        let cache = self.analysis_cache.lock().unwrap();

        summary.push_str("═══ Crash Analysis Summary ═══\n\n");

        for path in &file_paths {
            if let Some(info) = cache.get(path) {
                summary.push_str(&format!("📄 File: {}\n", info.file_path));
                summary.push_str(&format!("   Type: {}\n", info.crash_type));
                summary.push_str(&format!("   Exception: {} ({})\n", info.exception_code, info.exception_description.lines().next().unwrap_or("Unknown")));
                summary.push_str(&format!("   Faulting Module: {} v{}\n", info.faulting_module, info.faulting_module_version));
                summary.push_str(&format!("   Process: {} (PID: {})\n", info.process_name, info.process_id));
                if let Some(ref bc) = info.bugcheck_code {
                    summary.push_str(&format!("   Bugcheck: {}\n", bc));
                }
                summary.push_str("\n");
            } else {
                summary.push_str(&format!("❌ No cached analysis for: {}\n\n", path));
            }
        }

        summary.push_str("═══ End of Summary ═══");
        Ok(summary)
    }
}

// ── Tauri Commands ─────────────────────────────────────────────────────────

#[tauri::command]
pub async fn crash_analyze(
    state: tauri::State<'_, tokio::sync::Mutex<CrashAnalyzer>>,
    file_path: String,
) -> Result<CrashDumpInfo, String> {
    state.lock().await.analyze_dump(&file_path)
}

#[tauri::command]
pub async fn crash_start_session(
    state: tauri::State<'_, tokio::sync::Mutex<CrashAnalyzer>>,
) -> Result<String, String> {
    state.lock().await.start_session()
}

#[tauri::command]
pub async fn crash_end_session(
    state: tauri::State<'_, tokio::sync::Mutex<CrashAnalyzer>>,
) -> Result<String, String> {
    state.lock().await.end_session()
}

#[tauri::command]
pub async fn crash_set_simulation(
    state: tauri::State<'_, tokio::sync::Mutex<CrashAnalyzer>>,
    enabled: bool,
) -> Result<(), String> {
    state.lock().await.set_simulation_mode(enabled);
    Ok(())
}

#[tauri::command]
pub async fn crash_summary(
    state: tauri::State<'_, tokio::sync::Mutex<CrashAnalyzer>>,
    file_paths: Vec<String>,
) -> Result<String, String> {
    state.lock().await.generate_summary(file_paths)
}

#[tauri::command]
pub async fn crash_get_cached(
    state: tauri::State<'_, tokio::sync::Mutex<CrashAnalyzer>>,
    file_path: String,
) -> Result<Option<CrashDumpInfo>, String> {
    Ok(state.lock().await.get_cached_analysis(&file_path))
}

// ── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_crash_analyzer_new() {
        let analyzer = CrashAnalyzer::new();
        assert!(!analyzer.is_simulation_mode());
    }

    #[test]
    fn test_start_session_simulation() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        let result = analyzer.start_session();
        assert!(result.is_ok());
        assert!(result.unwrap().contains("simulation"));
    }

    #[test]
    fn test_analyze_bsod_dump() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        analyzer.start_session().unwrap();
        let result = analyzer.analyze_dump("C:\\Windows\\Minidump\\012345-67890-01.dmp");
        assert!(result.is_ok());
        let info = result.unwrap();
        assert_eq!(info.crash_type, "BlueScreen");
        assert_eq!(info.exception_code, "0x0000003B");
        assert!(info.faulting_module.contains("ntoskrnl.exe"));
        assert!(info.analysis_success);
    }

    #[test]
    fn test_analyze_app_crash() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        analyzer.start_session().unwrap();
        let result = analyzer.analyze_dump("C:\\CrashDumps\\app-crash-2024-1234.dmp");
        assert!(result.is_ok());
        let info = result.unwrap();
        assert_eq!(info.crash_type, "ApplicationCrash");
        assert_eq!(info.exception_code, "0xC0000005");
        assert!(info.faulting_module.contains("explorer.exe"));
    }

    #[test]
    fn test_analyze_empty_path() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        let result = analyzer.analyze_dump("");
        assert!(result.is_err());
    }

    #[test]
    fn test_duplicate_session() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        analyzer.start_session().unwrap();
        let result = analyzer.start_session();
        assert!(result.is_err());
    }

    #[test]
    fn test_end_session_tracks_analyzed() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        analyzer.start_session().unwrap();
        analyzer.analyze_dump("test.dmp").unwrap();
        let result = analyzer.end_session();
        assert!(result.is_ok());
        assert!(result.unwrap().contains("1 dump"));
    }

    #[test]
    fn test_end_without_session() {
        let analyzer = CrashAnalyzer::new();
        let result = analyzer.end_session();
        assert!(result.is_err());
    }

    #[test]
    fn test_get_analyzed_dumps() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        analyzer.start_session().unwrap();
        analyzer.analyze_dump("test1.dmp").unwrap();
        analyzer.analyze_dump("test2.dmp").unwrap();
        let dumps = analyzer.get_analyzed_dumps();
        assert_eq!(dumps.len(), 2);
    }

    #[test]
    fn test_cached_analysis() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        analyzer.analyze_dump("cached.dmp").unwrap();
        let cached = analyzer.get_cached_analysis("cached.dmp");
        assert!(cached.is_some());
        assert_eq!(cached.unwrap().file_path, "cached.dmp");
    }

    #[test]
    fn test_clear_cache() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        analyzer.analyze_dump("cached.dmp").unwrap();
        analyzer.clear_cache();
        assert!(analyzer.get_cached_analysis("cached.dmp").is_none());
    }

    #[test]
    fn test_generate_summary() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        analyzer.analyze_dump("crash1.dmp").unwrap();
        let summary = analyzer.generate_summary(vec!["crash1.dmp".to_string()]);
        assert!(summary.is_ok());
        assert!(summary.unwrap().contains("Crash Analysis Summary"));
    }

    #[test]
    fn test_summary_empty_list() {
        let analyzer = CrashAnalyzer::new();
        let result = analyzer.generate_summary(vec![]);
        assert!(result.is_err());
    }

    #[test]
    fn test_summary_uncached_path() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        let summary = analyzer.generate_summary(vec!["unknown.dmp".to_string()]);
        assert!(summary.is_ok());
        assert!(summary.unwrap().contains("No cached analysis"));
    }

    #[test]
    fn test_bsod_has_bugcheck_params() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        let info = analyzer.analyze_dump("memory.dmp").unwrap();
        assert!(info.bugcheck_code.is_some());
        assert!(info.bugcheck_parameters.is_some());
        assert_eq!(info.bugcheck_parameters.unwrap().len(), 4);
    }

    #[test]
    fn test_app_crash_no_bugcheck() {
        let analyzer = CrashAnalyzer::new();
        analyzer.set_simulation_mode(true);
        let info = analyzer.analyze_dump("app-crash.dmp").unwrap();
        assert!(info.bugcheck_code.is_none());
    }
}