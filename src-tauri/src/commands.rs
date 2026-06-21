// src-tauri/src/commands.rs
//
// Tauri command wrappers for system.rs — Issue #116
// All PowerShell scripts live in system.rs, never in the frontend.

use crate::dashboard_native;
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

/// Ultra-fast dashboard — uses sysinfo for ALL metrics in a single flat struct.
/// No PowerShell fallback. No nested types. One call, <1ms.
#[tauri::command]
pub async fn fetch_local_dashboard() -> Result<dashboard_native::DashboardData, String> {
    dashboard_native::fetch_local_dashboard().await
}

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

// ─── Remote Registry Browser (Item 3) ─────────────────────────

#[tauri::command]
pub async fn get_registry_keys(path: String) -> Result<Vec<system::RegistryKeyInfo>, String> {
    system::get_registry_keys(&path).await
}

#[tauri::command]
pub async fn get_registry_values(path: String) -> Result<Vec<system::RegistryValueInfo>, String> {
    system::get_registry_values(&path).await
}

#[tauri::command]
pub async fn set_registry_value(
    state: State<'_, AppState>,
    path: String,
    name: String,
    value: String,
    value_type: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::set_registry_value(&path, &name, &value, &value_type).await
}

#[tauri::command]
pub async fn delete_registry_value(
    state: State<'_, AppState>,
    path: String,
    name: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::delete_registry_value(&path, &name).await
}

#[tauri::command]
pub async fn delete_registry_key(
    state: State<'_, AppState>,
    path: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::delete_registry_key(&path).await
}

// ─── File Explorer Integration (Item 8) ───────────────────────

#[tauri::command]
pub async fn get_directory_contents(dir_path: String) -> Result<Vec<system::FileEntry>, String> {
    system::get_directory_contents(&dir_path).await
}

#[tauri::command]
pub async fn get_file_info(file_path: String) -> Result<system::FileInfoDetail, String> {
    system::get_file_info(&file_path).await
}

#[tauri::command]
pub async fn open_file_location(file_path: String) -> Result<String, String> {
    system::open_file_location(&file_path).await
}

#[tauri::command]
pub async fn delete_file(
    state: State<'_, AppState>,
    file_path: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::delete_file(&file_path).await
}

#[tauri::command]
pub async fn copy_file(
    state: State<'_, AppState>,
    source: String,
    destination: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::copy_file(&source, &destination).await
}

#[tauri::command]
pub async fn move_file(
    state: State<'_, AppState>,
    source: String,
    destination: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    system::move_file(&source, &destination).await
}

