// src-tauri/src/commands.rs
//
// Tauri command wrappers for system.rs — Issue #116
// All PowerShell scripts live in system.rs, never in the frontend.

use crate::ps::PsOptions;
use crate::system;

use tauri::State;

// Re-export AppState so commands.rs can reference it for check_authorized.
use crate::AppState;

/// Check whether the current machine is authorized for destructive operations.
/// Delegates to the check_authorized helper in main.rs.
fn check_authorized(state: &State<'_, AppState>) -> Result<(), String> {
    crate::check_authorized(state)
}

// ─── Dashboard ────────────────────────────────────────────────

#[tauri::command]
pub async fn get_dashboard_stats() -> Result<system::DashboardStats, String> {
    system::get_dashboard_stats().await
}

#[tauri::command]
pub async fn get_dashboard_issues() -> Result<Vec<system::DashboardIssue>, String> {
    system::get_dashboard_issues().await
}

// ─── Processes ────────────────────────────────────────────────

#[tauri::command]
pub async fn get_processes() -> Result<Vec<system::ProcessInfo>, String> {
    system::get_processes().await
}

#[tauri::command]
pub async fn kill_process(
    state: State<'_, AppState>,
    pid: i32,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::kill_process(pid).await
}

// ─── Services ─────────────────────────────────────────────────

#[tauri::command]
pub async fn get_services() -> Result<Vec<system::ServiceInfo>, String> {
    system::get_services().await
}

#[tauri::command]
pub async fn start_service(
    state: State<'_, AppState>,
    name: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::start_service(&name).await
}

#[tauri::command]
pub async fn stop_service(
    state: State<'_, AppState>,
    name: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::stop_service(&name).await
}

#[tauri::command]
pub async fn restart_service(
    state: State<'_, AppState>,
    name: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::restart_service(&name).await
}

// ─── Disk ─────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_drives() -> Result<Vec<system::DriveInfo>, String> {
    system::get_drives().await
}

#[tauri::command]
pub async fn get_smart_data() -> Result<serde_json::Value, String> {
    system::get_smart_data().await
}

// ─── Network ──────────────────────────────────────────────────

#[tauri::command]
pub async fn get_network_adapters() -> Result<Vec<system::AdapterInfo>, String> {
    system::get_network_adapters().await
}

// ─── Event Viewer ─────────────────────────────────────────────

#[tauri::command]
pub async fn get_events() -> Result<Vec<system::EventLogEntry>, String> {
    system::get_events().await
}

// ─── System Info ──────────────────────────────────────────────

#[tauri::command]
pub async fn get_system_info() -> Result<serde_json::Value, String> {
    system::get_system_info().await
}

// ─── Workstation Features ─────────────────────────────────────

#[tauri::command]
pub async fn check_workstation_features() -> Result<system::WorkstationFeatures, String> {
    system::check_workstation_features().await
}

// ─── App Logs ─────────────────────────────────────────────────

#[tauri::command]
pub async fn run_app_diag_ps() -> Result<serde_json::Value, String> {
    system::run_app_diag_ps().await
}

// ─── Group Policy ─────────────────────────────────────────────

#[tauri::command]
pub async fn get_group_policy_results() -> Result<Vec<system::GpoResult>, String> {
    system::get_group_policy_results().await
}

#[tauri::command]
pub async fn run_gpupdate(
    state: State<'_, AppState>,
) -> Result<String, String> {
    check_authorized(&state)?;
    system::run_gpupdate().await
}

// ─── Windows Update ───────────────────────────────────────────

#[tauri::command]
pub async fn get_update_history() -> Result<Vec<system::WindowsUpdateInfo>, String> {
    system::get_update_history().await
}

// ─── Export file writers ──────────────────────────────────────

/// Write text content to a file path chosen by the frontend's save dialog.
/// Validates the path to prevent path-traversal before writing.
#[tauri::command]
pub async fn write_export_file(content: String, path: String) -> Result<(), String> {
    if !crate::is_safe_export_path(&path) {
        return Err("Export path must be absolute and must not contain '..'".to_string());
    }
    if let Some(parent) = std::path::Path::new(&path).parent() {
        tokio::fs::create_dir_all(parent).await.map_err(|e| e.to_string())?;
    }
    tokio::fs::write(&path, content).await.map_err(|e| e.to_string())
}

/// Write base64-encoded binary content to a file path.
/// Used for PDF exports where the content is binary (not valid UTF-8).
#[tauri::command]
pub async fn write_export_file_base64(base64_content: String, path: String) -> Result<(), String> {
    if !crate::is_safe_export_path(&path) {
        return Err("Export path must be absolute and must not contain '..'".to_string());
    }
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    let bytes = STANDARD
        .decode(base64_content.trim().as_bytes())
        .map_err(|e| format!("Invalid base64 content: {e}"))?;
    if let Some(parent) = std::path::Path::new(&path).parent() {
        tokio::fs::create_dir_all(parent).await.map_err(|e| e.to_string())?;
    }
    tokio::fs::write(&path, bytes).await.map_err(|e| e.to_string())
}

// ─── Software ─────────────────────────────────────────────────

#[tauri::command]
pub async fn get_installed_software() -> Result<Vec<system::InstalledSoftware>, String> {
    system::get_installed_software().await
}

// ─── Security Logs ────────────────────────────────────────────

#[tauri::command]
pub async fn get_security_logs() -> Result<serde_json::Value, String> {
    system::get_security_logs().await
}

// ─── Quick Fixes ──────────────────────────────────────────────

#[tauri::command]
pub async fn execute_fix(
    state: State<'_, AppState>,
    fix_id: String,
) -> Result<String, String> {
    check_authorized(&state)?;
    system::execute_fix(&fix_id).await
}