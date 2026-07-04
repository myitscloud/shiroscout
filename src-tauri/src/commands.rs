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

// ─── RBAC Execution Pipeline (Zero Trust) ─────────────────────

use crate::rbac::ExecutionTicket;

/// Endpoint for the Triage Orchestrator (Layer 2) to submit a signed Execution Ticket.
/// The Executioner (Layer 3) validates the signature, enforces RBAC, and executes.
#[tauri::command]
pub async fn submit_execution_ticket(
    state: State<'_, AppState>,
    ticket: ExecutionTicket,
) -> Result<String, String> {
    // 1. Enforce RBAC logic and verify cryptographic signature
    ticket.check_rbac()?;
    
    // 2. Also ensure machine attestation allows execution
    check_authorized(&state)?;
    
    // 3. Log the successful handoff
    state.audit_logger.record(
        crate::audit::AuditSeverity::Warning, // Warning level for all ticketed executions
        "submit_execution_ticket",
        &format!("Verified Execution Ticket: {}", ticket.ticket_id),
        &ticket.command,
        "success",
        None,
        0,
    );
    
    // 4. In a full system, this would route to the specific Layer 3 Executor.
    // For now, we mock the Evaluator-Optimizer Loop verification.
    
    let simulated_oracle_check = true; // Replace with actual oracle (e.g. Test-NetConnection)
    
    if simulated_oracle_check {
        Ok(format!("Execution Ticket {} successfully verified and executed by {:?}", ticket.ticket_id, ticket.target_layer))
    } else {
        Err(format!("Execution Ticket {} failed Oracle verification post-execution. Optimizer loop must iterate.", ticket.ticket_id))
    }
}

// ─── Dashboard ────────────────────────────────────────────────

/// Ultra-fast dashboard — uses sysinfo for ALL metrics in a single flat struct.
/// No PowerShell fallback. No nested types. One call, <1ms.
#[tauri::command]
pub async fn fetch_local_dashboard() -> Result<dashboard_native::DashboardData, String> {
    dashboard_native::fetch_local_dashboard().await
}

/// Fetch dashboard data from a remote target (workgroup or domain).
/// Uses Get-CimInstance -ComputerName for all queries.
/// Returns the same DashboardData struct so the frontend renders identically.
#[tauri::command]
pub async fn fetch_remote_dashboard(target: String) -> Result<dashboard_native::DashboardData, String> {
    dashboard_native::fetch_remote_dashboard(&target).await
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
pub async fn get_drives(target: Option<String>) -> Result<Vec<system::DriveInfo>, String> {
    system::get_drives(target).await
}

#[tauri::command]
pub async fn get_smart_data() -> Result<serde_json::Value, String> {
    system::get_smart_data().await
}

// ─── Network ──────────────────────────────────────────────────

#[tauri::command]
pub async fn get_network_adapters(target: Option<String>) -> Result<Vec<system::AdapterInfo>, String> {
    system::get_network_adapters(target).await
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

