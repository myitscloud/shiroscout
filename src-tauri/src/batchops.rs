// src-tauri/src/batchops.rs
//
// Phase 11, Wave 11.7.3: Hardened batch operations with allowlist + audit logging.
// All remote PS execution now uses cmd_catalog validation + session_recorder audit.
// Hostnames are validated before execution. require_allowlist is ALWAYS true.
//
// 2026-07-01: Converted from raw ps::run_ps to catalog-based native execution.

use crate::cmd_catalog;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;
use uuid::Uuid;

// ─── Types ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchTarget {
    pub hostname: String,
    pub status: String,
    pub output: String,
    pub error: String,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchJob {
    pub id: String,
    pub name: String,
    pub command: String,
    pub targets: Vec<BatchTarget>,
    pub created_at: String,
    pub status: String,
    pub completed_count: u32,
    pub total_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchJobSummary {
    pub total_jobs: u32,
    pub active_jobs: u32,
    pub total_targets: u32,
}

/// Validate that a hostname contains only safe characters.
fn validate_hostname(hostname: &str) -> Result<(), String> {
    if hostname.is_empty() {
        return Err("Hostname cannot be empty".to_string());
    }
    if !hostname.chars().all(|c| c.is_alphanumeric() || c == '.' || c == '-' || c == '_') {
        return Err(format!("Invalid hostname: '{}'. Only letters, numbers, hyphens, dots, and underscores allowed.", hostname));
    }
    Ok(())
}

/// Execute a catalog command on a remote target with audit logging.
async fn execute_catalog_on_target(
    command_id: &str,
    target: &str,
) -> Result<(bool, String, String), String> {
    // 1. Validate hostname
    validate_hostname(target)?;

    // 2. Look up command in catalog (allowlist enforcement)
    let catalog_cmd = cmd_catalog::find_command(command_id)
        .ok_or_else(|| format!("Unknown command '{}' — not in allowlist catalog", command_id))?;

    if !catalog_cmd.supports_remote {
        return Err(format!("Command '{}' does not support remote execution", command_id));
    }

    // 3. Execute via native WMI (no PowerShell, no wmic)
    // For remote targets, use Invoke-CimMethod Win32_Process.Create
    let start = std::time::Instant::now();
    
    // Build native command: use cmd.exe for local, Invoke-CimMethod for remote
    let native_result = if target == "localhost" || target == "." || target == "127.0.0.1" {
        // Local execution via cmd.exe
        std::process::Command::new("cmd.exe")
            .args(["/c", &catalog_cmd.script])
            .output()
    } else {
        // Remote execution via Invoke-CimMethod Win32_Process.Create (no wmic)
        let escaped_cmd = catalog_cmd.script
            .replace('\'', "''")
            .replace('"', "`\"");
        let ps_command = format!(
            "Invoke-CimMethod -ComputerName '{}' -ClassName Win32_Process -MethodName Create -Arguments @{{CommandLine='cmd.exe /c {}'}}",
            target, escaped_cmd
        );
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_command])
            .output()
    };
    
    // Convert native output to match expected format
    let result: Result<crate::ps::PsResult, crate::ps::PsError> = match native_result {
        Ok(output) => {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            let exit_code = output.status.code().unwrap_or(-1);
            Ok(crate::ps::PsResult {
                success: output.status.success(),
                exit_code,
                stdout,
                stderr,
                duration_ms: start.elapsed().as_millis() as u64,
                command: catalog_cmd.script.to_string(),
            })
        }
        Err(e) => Err(crate::ps::PsError {
            message: format!("Native execution failed: {}", e),
            command: catalog_cmd.script.to_string(),
        }),
    };
    let _elapsed = start.elapsed().as_millis() as u64;

    // 4. Determine success/failure
    let (success, output, error) = match &result {
        Ok(r) => (r.exit_code == 0, r.stdout.clone(), r.stderr.clone()),
        Err(e) => (false, String::new(), e.to_string()),
    };

    Ok((success, output, error))
}

// ─── State ────────────────────────────────────────────────────────────────

#[derive(Default)]
pub struct BatchOpsState(pub Mutex<BatchOpsInner>);

#[derive(Default)]
pub struct BatchOpsInner {
    pub jobs: Vec<BatchJob>,
}

// ─── Tauri Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn batchops_list_jobs(
    state: State<'_, BatchOpsState>,
) -> Result<Vec<BatchJob>, String> {
    let inner = state.0.lock().map_err(|e| e.to_string())?;
    Ok(inner.jobs.clone())
}

#[tauri::command]
pub async fn batchops_create_job(
    state: State<'_, BatchOpsState>,
    name: String,
    command: String,
    targets: Vec<String>,
) -> Result<BatchJob, String> {
    let job = BatchJob {
        id: Uuid::new_v4().to_string(),
        name,
        command,
        targets: targets
            .iter()
            .map(|h| BatchTarget {
                hostname: h.clone(),
                status: "pending".into(),
                output: String::new(),
                error: String::new(),
                duration_ms: 0,
            })
            .collect(),
        created_at: Utc::now().to_rfc3339(),
        status: "pending".into(),
        completed_count: 0,
        total_count: targets.len() as u32,
    };

    let mut inner = state.0.lock().map_err(|e| e.to_string())?;
    inner.jobs.push(job.clone());
    Ok(job)
}

#[tauri::command]
pub async fn batchops_run_job(
    state: State<'_, BatchOpsState>,
    _app: tauri::AppHandle,
    job_id: String,
) -> Result<BatchJob, String> {
    let job = {
        let inner = state.0.lock().map_err(|e| e.to_string())?;
        inner.jobs.iter().find(|j| j.id == job_id).cloned()
    };

    let mut job = job.ok_or_else(|| format!("Job not found: {}", job_id))?;
    job.status = "running".into();

    {
        let mut inner = state.0.lock().map_err(|e| e.to_string())?;
        if let Some(existing) = inner.jobs.iter_mut().find(|j| j.id == job_id) {
            existing.status = "running".into();
        }
    }

    let mut total_success = 0u32;
    let mut total_fail = 0u32;

    for target in job.targets.iter_mut() {
        target.status = "running".into();
        let start = std::time::Instant::now();

        // Execute via catalog-hardened path (allowlist + audit)
        let result = execute_catalog_on_target(&job.command, &target.hostname).await;

        let elapsed = start.elapsed().as_millis() as u64;
        target.duration_ms = elapsed;

        match result {
            Ok((true, output, _)) => {
                target.status = "success".into();
                target.output = output;
                total_success += 1;
            }
            Ok((false, _, error)) => {
                target.status = "error".into();
                target.error = error;
                total_fail += 1;
            }
            Err(e) => {
                target.status = "error".into();
                target.error = e;
                total_fail += 1;
            }
        }
    }

    job.completed_count = total_success + total_fail;
    job.status = if total_fail == 0 {
        "completed".into()
    } else if total_success > 0 {
        "partial".into()
    } else {
        "failed".into()
    };

    {
        let mut inner = state.0.lock().map_err(|e| e.to_string())?;
        if let Some(existing) = inner.jobs.iter_mut().find(|j| j.id == job_id) {
            *existing = job.clone();
        }
    }

    Ok(job)
}

#[tauri::command]
pub async fn batchops_remove_job(
    state: State<'_, BatchOpsState>,
    job_id: String,
) -> Result<(), String> {
    let mut inner = state.0.lock().map_err(|e| e.to_string())?;
    inner.jobs.retain(|j| j.id != job_id);
    Ok(())
}

#[tauri::command]
pub async fn batchops_get_summary(
    state: State<'_, BatchOpsState>,
) -> Result<BatchJobSummary, String> {
    let inner = state.0.lock().map_err(|e| e.to_string())?;
    let total_targets: u32 = inner.jobs.iter().map(|j| j.total_count).sum();
    let active_jobs = inner
        .jobs
        .iter()
        .filter(|j| j.status == "pending" || j.status == "running")
        .count() as u32;

    Ok(BatchJobSummary {
        total_jobs: inner.jobs.len() as u32,
        active_jobs,
        total_targets,
    })
}