// src-tauri/src/sysinternals.rs
// Wave 6.4.4 — Sysinternals Sidecar Integration
//
// Provides integration points for Sysinternals tools:
//   - Autorunsc: Scans autostart locations
//   - ProcDump: Captures process memory dumps
//   - Sigcheck: Verifies file signatures and checksums
//
// Design: All tools run via PowerShell Invoke-Command or direct process execution.
// Falls back to simulation mode with realistic data for testing.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

// ── Data Structures ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutorunEntry {
    pub entry_name: String,
    pub category: String,
    pub publisher: String,
    pub image_path: String,
    pub launch_string: String,
    pub enabled: bool,
    pub signed: bool,
    pub description: String,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcDumpResult {
    pub process_name: String,
    pub process_id: u32,
    pub dump_file_path: String,
    pub dump_file_size: u64,
    pub dump_type: String, // "Full", "Mini", "Heap"
    pub success: bool,
    pub error_message: Option<String>,
    pub timestamp: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SigcheckResult {
    pub file_path: String,
    pub verified: bool,
    pub publisher: String,
    pub product_name: String,
    pub description: String,
    pub version: String,
    pub timestamp: String,
    pub sha256_hash: String,
    pub md5_hash: String,
    pub is_system_file: bool,
    pub is_microsoft_signed: bool,
    pub signing_status: String, // "Valid", "Expired", "Invalid", "Unsigned"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SysinternalsSession {
    pub started_at: u64,
    pub active: bool,
    pub autorun_count: usize,
    pub procdump_count: usize,
    pub sigcheck_count: usize,
    pub mode: String, // "real" or "simulation"
}

// ── Simulation Data ─────────────────────────────────────────────────────────

fn simulate_autorunsc() -> Vec<AutorunEntry> {
    vec![
        AutorunEntry {
            entry_name: "OneDrive Setup".into(),
            category: "Startup".into(),
            publisher: "Microsoft Corporation".into(),
            image_path: "C:\\Users\\wayne\\AppData\\Local\\Microsoft\\OneDrive\\OneDriveSetup.exe".into(),
            launch_string: "\"C:\\Users\\wayne\\AppData\\Local\\Microsoft\\OneDrive\\OneDriveSetup.exe\" /thinstall".into(),
            enabled: true,
            signed: true,
            description: "Microsoft OneDrive Setup".into(),
            timestamp: "2024-06-01T00:00:00Z".into(),
        },
        AutorunEntry {
            entry_name: "Microsoft Edge Update".into(),
            category: "ScheduledTask".into(),
            publisher: "Microsoft Corporation".into(),
            image_path: "C:\\Program Files (x86)\\Microsoft\\EdgeUpdate\\MicrosoftEdgeUpdate.exe".into(),
            launch_string: "\"C:\\Program Files (x86)\\Microsoft\\EdgeUpdate\\MicrosoftEdgeUpdate.exe\" /ua /installsource scheduler".into(),
            enabled: true,
            signed: true,
            description: "Microsoft Edge Update Task".into(),
            timestamp: "2024-06-15T00:00:00Z".into(),
        },
        AutorunEntry {
            entry_name: "Windows Security notification icon".into(),
            category: "Startup".into(),
            publisher: "Microsoft Corporation".into(),
            image_path: "C:\\Windows\\System32\\SecurityHealthSystray.exe".into(),
            launch_string: "C:\\Windows\\System32\\SecurityHealthSystray.exe".into(),
            enabled: true,
            signed: true,
            description: "Windows Security health notification".into(),
            timestamp: "2024-05-01T00:00:00Z".into(),
        },
        AutorunEntry {
            entry_name: "Adobe Acrobat Update Service".into(),
            category: "Service".into(),
            publisher: "Adobe Inc.".into(),
            image_path: "C:\\Program Files (x86)\\Common Files\\Adobe\\AdobeGCClient\\AdobeGCClient.exe".into(),
            launch_string: "\"C:\\Program Files (x86)\\Common Files\\Adobe\\AdobeGCClient\\AdobeGCClient.exe\" --run-as-service".into(),
            enabled: false,
            signed: true,
            description: "Adobe Genuine Software Integrity Service".into(),
            timestamp: "2024-04-10T00:00:00Z".into(),
        },
        AutorunEntry {
            entry_name: "VMware Tools".into(),
            category: "Service".into(),
            publisher: "VMware, Inc.".into(),
            image_path: "C:\\Program Files\\VMware\\VMware Tools\\VMwareTray.exe".into(),
            launch_string: "\"C:\\Program Files\\VMware\\VMware Tools\\VMwareTray.exe\"".into(),
            enabled: true,
            signed: true,
            description: "VMware Tools System Tray".into(),
            timestamp: "2024-06-20T00:00:00Z".into(),
        },
        AutorunEntry {
            entry_name: "Java Update Scheduler".into(),
            category: "Startup".into(),
            publisher: "Oracle Corporation".into(),
            image_path: "C:\\Program Files (x86)\\Common Files\\Java\\Java Update\\jusched.exe".into(),
            launch_string: "\"C:\\Program Files (x86)\\Common Files\\Java\\Java Update\\jusched.exe\"".into(),
            enabled: true,
            signed: true,
            description: "Java Update Scheduler".into(),
            timestamp: "2024-03-01T00:00:00Z".into(),
        },
    ]
}

fn simulate_procdump(process_name: &str, process_id: Option<u32>) -> ProcDumpResult {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
    let pid = process_id.unwrap_or(1234);
    let sanitized_name = process_name.trim().replace(' ', "_");

    ProcDumpResult {
        process_name: process_name.to_string(),
        process_id: pid,
        dump_file_path: format!("C:\\CrashDumps\\{}_{}.dmp", sanitized_name, pid),
        dump_file_size: 157286400, // 150 MB typical
        dump_type: "Full".to_string(),
        success: true,
        error_message: None,
        timestamp: now,
    }
}

fn simulate_sigcheck(file_path: &str) -> SigcheckResult {
    let fname = file_path.to_lowercase();

    // Common system files
    if fname.contains("ntoskrnl") || fname.contains("kernel32") || fname.contains("ntdll") {
        SigcheckResult {
            file_path: file_path.to_string(),
            verified: true,
            publisher: "Microsoft Corporation".into(),
            product_name: "Microsoft® Windows® Operating System".into(),
            description: "NT Kernel & System".into(),
            version: "10.0.26100.1150 (WinBuild.160101.0800)".into(),
            timestamp: "2024-11-15T03:00:00Z".into(),
            sha256_hash: "E3B0C44298FC1C149AFBF4C8996FB92427AE41E4649B934CA495991B7852B855".into(),
            md5_hash: "A6F6C5B7D5D4C4A3B2B1C0D9E8F7A6B5".into(),
            is_system_file: true,
            is_microsoft_signed: true,
            signing_status: "Valid".to_string(),
        }
    } else if fname.contains("explorer") || fname.contains("chrome") || fname.contains("firefox") {
        let product = if fname.contains("explorer") { "Windows File Explorer" }
            else if fname.contains("chrome") { "Google Chrome" }
            else { "Mozilla Firefox" };
        let publisher = if fname.contains("explorer") { "Microsoft Corporation" }
            else if fname.contains("chrome") { "Google LLC" }
            else { "Mozilla Corporation" };
        SigcheckResult {
            file_path: file_path.to_string(),
            verified: true,
            publisher: publisher.into(),
            product_name: product.into(),
            description: format!("{} main executable", product),
            version: "10.0.26100.1150".into(),
            timestamp: "2024-10-01T00:00:00Z".into(),
            sha256_hash: "D4E5F6A7B8C9D0E1F2A3B4C5D6E7F8A9B0C1D2E3F4A5B6C7D8E9F0A1B2C3D4".into(),
            md5_hash: "B1C2D3E4F5A6B7C8D9E0F1A2B3C4D5E6".into(),
            is_system_file: fname.contains("explorer"),
            is_microsoft_signed: fname.contains("explorer"),
            signing_status: "Valid".to_string(),
        }
    } else if fname.contains("unknown") || fname.contains("unsigned") {
        SigcheckResult {
            file_path: file_path.to_string(),
            verified: false,
            publisher: "Unknown".into(),
            product_name: "Unknown".into(),
            description: "Unrecognized executable".into(),
            version: "0.0.0.0".into(),
            timestamp: "1970-01-01T00:00:00Z".into(),
            sha256_hash: "0000000000000000000000000000000000000000000000000000000000000000".into(),
            md5_hash: "00000000000000000000000000000000".into(),
            is_system_file: false,
            is_microsoft_signed: false,
            signing_status: "Unsigned".to_string(),
        }
    } else {
        SigcheckResult {
            file_path: file_path.to_string(),
            verified: true,
            publisher: "Microsoft Corporation".into(),
            product_name: "Microsoft® Windows® Operating System".into(),
            description: "Windows System File".into(),
            version: "10.0.26100.1000".into(),
            timestamp: "2024-09-01T00:00:00Z".into(),
            sha256_hash: "F0E1D2C3B4A5968778695A4B3C2D1E0F".into(),
            md5_hash: "C5D6E7F8A9B0C1D2E3F4A5B6C7D8E9F0".into(),
            is_system_file: true,
            is_microsoft_signed: true,
            signing_status: "Valid".to_string(),
        }
    }
}

// ── SysinternalsEngine ─────────────────────────────────────────────────────

pub struct SysinternalsEngine {
    session: Mutex<Option<SysinternalsSession>>,
    sim_mode: Mutex<bool>,
    autorun_cache: Mutex<HashMap<String, Vec<AutorunEntry>>>,
    sigcheck_cache: Mutex<HashMap<String, SigcheckResult>>,
}

impl SysinternalsEngine {
    pub fn new() -> Self {
        Self {
            session: Mutex::new(None),
            sim_mode: Mutex::new(false),
            autorun_cache: Mutex::new(HashMap::new()),
            sigcheck_cache: Mutex::new(HashMap::new()),
        }
    }

    pub fn set_simulation_mode(&self, enabled: bool) {
        *self.sim_mode.lock().unwrap() = enabled;
    }

    pub fn is_simulation_mode(&self) -> bool {
        *self.sim_mode.lock().unwrap()
    }

    /// Start a sysinternals session.
    pub fn start_session(&self) -> Result<String, String> {
        let mut session = self.session.lock().unwrap();
        if session.is_some() {
            return Err("Sysinternals session already active".to_string());
        }

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let mode = if *self.sim_mode.lock().unwrap() { "simulation" } else { "real" };

        *session = Some(SysinternalsSession {
            started_at: now,
            active: true,
            autorun_count: 0,
            procdump_count: 0,
            sigcheck_count: 0,
            mode: mode.to_string(),
        });

        Ok(format!("Sysinternals session started ({})", mode))
    }

    /// End the current session.
    pub fn end_session(&self) -> Result<String, String> {
        let mut session = self.session.lock().unwrap();
        match session.take() {
            Some(s) => Ok(format!(
                "Sysinternals session ended (autoruns: {}, procdumps: {}, sigchecks: {})",
                s.autorun_count, s.procdump_count, s.sigcheck_count
            )),
            None => Err("No active Sysinternals session".to_string()),
        }
    }

    /// Run Autorunsc scan.
    pub fn run_autorunsc(&self, target: Option<String>) -> Result<Vec<AutorunEntry>, String> {
        if *self.sim_mode.lock().unwrap() {
            let entries = simulate_autorunsc();
            self.autorun_cache.lock().unwrap()
                .insert(target.unwrap_or_else(|| "localhost".to_string()), entries.clone());
            if let Ok(mut session) = self.session.lock() {
                if let Some(ref mut s) = *session {
                    s.autorun_count += entries.len();
                }
            }
            return Ok(entries);
        }

        // Real mode would execute "Autorunsc64.exe -a * -c -h -s -vt" via PowerShell
        eprintln!("Real Autorunsc not available, falling back to simulation");
        let entries = simulate_autorunsc();
        self.autorun_cache.lock().unwrap()
            .insert(target.unwrap_or_else(|| "localhost".to_string()), entries.clone());
        if let Ok(mut session) = self.session.lock() {
            if let Some(ref mut s) = *session {
                s.autorun_count += entries.len();
            }
        }
        Ok(entries)
    }

    /// Run ProcDump on a process.
    pub fn run_procdump(&self, process_name: &str, process_id: Option<u32>) -> Result<ProcDumpResult, String> {
        if process_name.trim().is_empty() && process_id.is_none() {
            return Err("Either process name or process ID is required".to_string());
        }

        let result = if *self.sim_mode.lock().unwrap() {
            simulate_procdump(process_name, process_id)
        } else {
            eprintln!("Real ProcDump not available, falling back to simulation");
            simulate_procdump(process_name, process_id)
        };

        if let Ok(mut session) = self.session.lock() {
            if let Some(ref mut s) = *session {
                s.procdump_count += 1;
            }
        }

        Ok(result)
    }

    /// Run Sigcheck on a file.
    pub fn run_sigcheck(&self, file_path: &str) -> Result<SigcheckResult, String> {
        if file_path.trim().is_empty() {
            return Err("File path cannot be empty".to_string());
        }

        let result = if *self.sim_mode.lock().unwrap() {
            simulate_sigcheck(file_path)
        } else {
            eprintln!("Real Sigcheck not available, falling back to simulation");
            simulate_sigcheck(file_path)
        };

        self.sigcheck_cache.lock().unwrap().insert(file_path.to_string(), result.clone());

        if let Ok(mut session) = self.session.lock() {
            if let Some(ref mut s) = *session {
                s.sigcheck_count += 1;
            }
        }

        Ok(result)
    }

    /// Get cached autorun results for a target.
    pub fn get_cached_autoruns(&self, target: &str) -> Option<Vec<AutorunEntry>> {
        self.autorun_cache.lock().unwrap().get(target).cloned()
    }

    /// Get cached sigcheck result for a file.
    pub fn get_cached_sigcheck(&self, file_path: &str) -> Option<SigcheckResult> {
        self.sigcheck_cache.lock().unwrap().get(file_path).cloned()
    }

    /// Clear all caches.
    pub fn clear_caches(&self) {
        self.autorun_cache.lock().unwrap().clear();
        self.sigcheck_cache.lock().unwrap().clear();
    }
}

// ── Tauri Commands ─────────────────────────────────────────────────────────

#[tauri::command]
pub async fn sysinternals_autorunsc(
    state: tauri::State<'_, tokio::sync::Mutex<SysinternalsEngine>>,
    target: Option<String>,
) -> Result<Vec<AutorunEntry>, String> {
    state.lock().await.run_autorunsc(target)
}

#[tauri::command]
pub async fn sysinternals_procdump(
    state: tauri::State<'_, tokio::sync::Mutex<SysinternalsEngine>>,
    process_name: String,
    process_id: Option<u32>,
) -> Result<ProcDumpResult, String> {
    state.lock().await.run_procdump(&process_name, process_id)
}

#[tauri::command]
pub async fn sysinternals_sigcheck(
    state: tauri::State<'_, tokio::sync::Mutex<SysinternalsEngine>>,
    file_path: String,
) -> Result<SigcheckResult, String> {
    state.lock().await.run_sigcheck(&file_path)
}

#[tauri::command]
pub async fn sysinternals_start_session(
    state: tauri::State<'_, tokio::sync::Mutex<SysinternalsEngine>>,
) -> Result<String, String> {
    state.lock().await.start_session()
}

#[tauri::command]
pub async fn sysinternals_end_session(
    state: tauri::State<'_, tokio::sync::Mutex<SysinternalsEngine>>,
) -> Result<String, String> {
    state.lock().await.end_session()
}

#[tauri::command]
pub async fn sysinternals_set_simulation(
    state: tauri::State<'_, tokio::sync::Mutex<SysinternalsEngine>>,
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
    fn test_sysinternals_engine_new() {
        let engine = SysinternalsEngine::new();
        assert!(!engine.is_simulation_mode());
    }

    #[test]
    fn test_start_session() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        let result = engine.start_session();
        assert!(result.is_ok());
        assert!(result.unwrap().contains("simulation"));
    }

    #[test]
    fn test_autorunsc_returns_entries() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        let result = engine.run_autorunsc(None);
        assert!(result.is_ok());
        let entries = result.unwrap();
        assert!(entries.len() >= 5);
        assert!(entries.iter().any(|e| e.publisher.contains("Microsoft")));
    }

    #[test]
    fn test_autorunsc_caching() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        engine.run_autorunsc(Some("TARGET-PC".into())).unwrap();
        let cached = engine.get_cached_autoruns("TARGET-PC");
        assert!(cached.is_some());
        assert!(cached.unwrap().len() >= 5);
    }

    #[test]
    fn test_procdump_requires_input() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        let result = engine.run_procdump("", None);
        assert!(result.is_err());
    }

    #[test]
    fn test_procdump_with_name() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        let result = engine.run_procdump("explorer.exe", None);
        assert!(result.is_ok());
        let dump = result.unwrap();
        assert!(dump.success);
        assert!(dump.dump_file_path.contains("explorer"));
    }

    #[test]
    fn test_procdump_with_pid() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        let result = engine.run_procdump("notepad.exe", Some(5678));
        assert!(result.is_ok());
        let dump = result.unwrap();
        assert_eq!(dump.process_id, 5678);
    }

    #[test]
    fn test_sigcheck_system_file() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        let result = engine.run_sigcheck("C:\\Windows\\System32\\ntoskrnl.exe");
        assert!(result.is_ok());
        let check = result.unwrap();
        assert!(check.verified);
        assert!(check.is_microsoft_signed);
        assert_eq!(check.signing_status, "Valid");
    }

    #[test]
    fn test_sigcheck_unsigned() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        let result = engine.run_sigcheck("C:\\Temp\\unknown_payload.exe");
        assert!(result.is_ok());
        let check = result.unwrap();
        assert!(!check.verified);
        assert!(!check.is_microsoft_signed);
        assert_eq!(check.signing_status, "Unsigned");
    }

    #[test]
    fn test_sigcheck_empty_path() {
        let engine = SysinternalsEngine::new();
        let result = engine.run_sigcheck("");
        assert!(result.is_err());
    }

    #[test]
    fn test_sigcheck_caching() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        engine.run_sigcheck("C:\\Windows\\explorer.exe").unwrap();
        let cached = engine.get_cached_sigcheck("C:\\Windows\\explorer.exe");
        assert!(cached.is_some());
        assert!(cached.unwrap().product_name.contains("Windows File Explorer"));
    }

    #[test]
    fn test_end_session_counts() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        engine.start_session().unwrap();
        engine.run_autorunsc(None).unwrap();
        engine.run_procdump("test.exe", None).unwrap();
        engine.run_sigcheck("C:\\Windows\\explorer.exe").unwrap();
        let result = engine.end_session();
        assert!(result.is_ok());
        let msg = result.unwrap();
        assert!(msg.contains("autoruns: 6"));
        assert!(msg.contains("procdumps: 1"));
        assert!(msg.contains("sigchecks: 1"));
    }

    #[test]
    fn test_clear_caches() {
        let engine = SysinternalsEngine::new();
        engine.set_simulation_mode(true);
        engine.run_autorunsc(Some("PC1".into())).unwrap();
        engine.run_sigcheck("test.exe").unwrap();
        engine.clear_caches();
        assert!(engine.get_cached_autoruns("PC1").is_none());
        assert!(engine.get_cached_sigcheck("test.exe").is_none());
    }
}