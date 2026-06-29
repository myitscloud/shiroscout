use crate::ps::{self, PsOptions};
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

    // Update status to running in store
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

        let result = ps::run_ps(
            &job.command,
            PsOptions {
                target: Some(target.hostname.clone()),
                timeout_secs: Some(30),
             require_allowlist: false},
        )
        .await;

        let elapsed = start.elapsed().as_millis() as u64;
        target.duration_ms = elapsed;

        match result {
            Ok(res) if res.exit_code == 0 => {
                target.status = "success".into();
                target.output = res.stdout;
                total_success += 1;
            }
            Ok(res) => {
                target.status = "error".into();
                target.error = res.stderr;
                total_fail += 1;
            }
            Err(e) => {
                target.status = "error".into();
                target.error = e.to_string();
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

    // Persist final state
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