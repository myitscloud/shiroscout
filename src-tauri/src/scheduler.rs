// src-tauri/src/scheduler.rs
// Playbook Runbook Scheduler Backend
//
// Manages recurring and one-time scheduled playbooks, executing them headless
// in the background and auto-exporting report logs.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::collections::HashMap;
use tauri::Manager;
use tokio_cron_scheduler::{Job, JobScheduler};
use uuid::Uuid;
use chrono::Utc;

// ─── Types ─────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledJob {
    pub id: String,
    pub name: String,
    pub playbook_id: String,
    pub target_hostname: String,
    pub cron_expression: String, // e.g. "0 0 23 * * FRI" (Friday 11 PM) or "0 */5 * * * *" (Every 5 minutes)
    pub enabled: bool,
    pub last_run: Option<String>,
    pub last_run_success: Option<bool>,
    pub next_run: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SchedulerReportInfo {
    pub filename: String,
    pub playbook_id: String,
    pub job_name: String,
    pub timestamp: String,
    pub success: bool,
}

pub struct SchedulerStateInner {
    pub jobs: Vec<ScheduledJob>,
    pub scheduler: Option<JobScheduler>,
    // Maps Job ID -> tokio-cron-scheduler Job Uuid to allow dynamic deletion/toggle
    pub cron_job_ids: HashMap<String, Uuid>,
}

pub struct SchedulerState {
    pub inner: Arc<Mutex<SchedulerStateInner>>,
}

// ─── Path Helpers ──────────────────────────────────────────────

async fn get_scheduler_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    tokio::fs::create_dir_all(&app_dir).await.map_err(|e| e.to_string())?;
    Ok(app_dir)
}

async fn get_jobs_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = get_scheduler_dir(app).await?;
    Ok(dir.join("schedule.json"))
}

async fn get_reports_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = get_scheduler_dir(app).await?;
    let reports_path = dir.join("scheduler_reports");
    tokio::fs::create_dir_all(&reports_path).await.map_err(|e| e.to_string())?;
    Ok(reports_path)
}

// ─── Persistence ───────────────────────────────────────────────

async fn load_jobs_from_disk(app: &tauri::AppHandle) -> Result<Vec<ScheduledJob>, String> {
    let path = get_jobs_file_path(app).await?;
    if !path.exists() {
        return Ok(vec![]);
    }
    let content = tokio::fs::read_to_string(&path)
        .await
        .map_err(|e| format!("Failed to read schedule.json: {}", e))?;
    let jobs: Vec<ScheduledJob> = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse schedule.json: {}", e))?;
    Ok(jobs)
}

async fn save_jobs_to_disk(app: &tauri::AppHandle, jobs: &[ScheduledJob]) -> Result<(), String> {
    let path = get_jobs_file_path(app).await?;
    let content = serde_json::to_string_pretty(jobs)
        .map_err(|e| format!("Failed to serialize jobs: {}", e))?;
    tokio::fs::write(&path, content)
        .await
        .map_err(|e| format!("Failed to write schedule.json: {}", e))?;
    Ok(())
}

// ─── Scheduler Core Logic ──────────────────────────────────────

impl SchedulerState {
    pub fn new() -> Self {
        Self {
            inner: Arc::new(Mutex::new(SchedulerStateInner {
                jobs: vec![],
                scheduler: None,
                cron_job_ids: HashMap::new(),
            })),
        }
    }

    /// Initializes and starts the background scheduler
    pub async fn init(&self, app_handle: tauri::AppHandle) -> Result<(), String> {
        // Load existing jobs from disk
        let jobs = load_jobs_from_disk(&app_handle).await?;
        
        let scheduler = JobScheduler::new()
            .await
            .map_err(|e| format!("Failed to create JobScheduler: {}", e))?;

        {
            let mut inner = self.inner.lock().unwrap();
            inner.jobs = jobs;
            inner.scheduler = Some(scheduler);
        }

        // Register and spawn enabled jobs
        let enabled_jobs: Vec<ScheduledJob> = {
            let inner = self.inner.lock().unwrap();
            inner.jobs.iter().filter(|j| inner.jobs_contains_and_enabled(&j.id)).cloned().collect()
        };

        for job in enabled_jobs {
            if let Err(e) = self.register_cron_job(&job, app_handle.clone()).await {
                println!("[Scheduler] Error registering job '{}': {}", job.name, e);
            }
        }

        // Start the scheduler loop
        let scheduler_to_start = {
            let inner = self.inner.lock().unwrap();
            inner.scheduler.clone()
        };

        if let Some(s) = scheduler_to_start {
            s.start()
                .await
                .map_err(|e| format!("Failed to start scheduler loop: {}", e))?;
        }

        Ok(())
    }

    /// Registers a single job into the tokio-cron-scheduler runtime
    async fn register_cron_job(&self, job: &ScheduledJob, app_handle: tauri::AppHandle) -> Result<(), String> {
        let scheduler = {
            let inner = self.inner.lock().unwrap();
            inner.scheduler.clone().ok_or("Scheduler not initialized")?
        };

        let job_id = job.id.clone();
        let job_name = job.name.clone();
        let pb_id = job.playbook_id.clone();
        let target = job.target_hostname.clone();
        let cron_expr = job.cron_expression.clone();
        let state_arc = self.inner.clone();

        // Build the asynchronous background job execution closure
        let cron_job = Job::new_async(cron_expr.as_str(), move |_uuid, _l| {
            let app_h = app_handle.clone();
            let state_h = state_arc.clone();
            let j_id = job_id.clone();
            let j_name = job_name.clone();
            let p_id = pb_id.clone();
            let t_host = target.clone();

            Box::pin(async move {
                println!("[Scheduler] Triggering scheduled job '{}' (Playbook: {}) on target '{}'", j_name, p_id, t_host);
                
                // Formulate the variables
                let mut variables = HashMap::new();
                variables.insert("target".to_string(), t_host.clone());

                let input = crate::playbook::PlaybookInput {
                    playbook_id: p_id.clone(),
                    variables: Some(variables),
                };

                // Execute the playbook headless
                let result = crate::playbook::execute_playbook(input, app_h.clone()).await;
                let success = result.success;
                let timestamp = Utc::now().to_rfc3339();

                // Save report log to scheduler_reports/ dir
                let reports_dir_res = get_reports_dir(&app_h).await;
                if let Ok(dir) = reports_dir_res {
                    let sanitized_pb_id = p_id.replace(|c: char| !c.is_alphanumeric() && c != '-', "_");
                    let sanitized_job_name = j_name.replace(|c: char| !c.is_alphanumeric() && c != '-', "_");
                    let filename = format!("report_{}_{}_{}.json", sanitized_pb_id, sanitized_job_name, Utc::now().timestamp());
                    let report_path = dir.join(&filename);
                    
                    if let Ok(json_report) = serde_json::to_string_pretty(&result) {
                        let _ = tokio::fs::write(report_path, json_report).await;
                    }
                }

                // Update job state in memory & disk
                let (jobs_copy, has_updated) = {
                    let mut inner = state_h.lock().unwrap();
                    if let Some(j) = inner.jobs.iter_mut().find(|x| x.id == j_id) {
                        j.last_run = Some(timestamp);
                        j.last_run_success = Some(success);
                        (inner.jobs.clone(), true)
                    } else {
                        (vec![], false)
                    }
                }; // Lock is completely dropped here before we await

                if has_updated {
                    let _ = save_jobs_to_disk(&app_h, &jobs_copy).await;
                }
            })
        })
        .map_err(|e| format!("Invalid cron expression '{}': {}", cron_expr, e))?;

        let cron_uuid = scheduler.add(cron_job)
            .await
            .map_err(|e| format!("Failed to add job to scheduler: {}", e))?;

        // Track the dynamic cron job Uuid so we can remove/stop it later
        let mut inner = self.inner.lock().unwrap();
        inner.cron_job_ids.insert(job.id.clone(), cron_uuid);

        Ok(())
    }

    /// Stops a registered cron job in the runtime scheduler
    async fn unregister_cron_job(&self, job_id: &str) -> Result<(), String> {
        let (cron_uuid, scheduler) = {
            let mut inner = self.inner.lock().unwrap();
            let uuid = inner.cron_job_ids.remove(job_id);
            let sched = inner.scheduler.clone();
            (uuid, sched)
        }; // Lock is completely dropped here before we await

        if let (Some(uuid), Some(scheduler)) = (cron_uuid, scheduler) {
            scheduler.remove(&uuid)
                .await
                .map_err(|e| format!("Failed to remove job from scheduler: {}", e))?;
        }
        Ok(())
    }
}

impl SchedulerStateInner {
    fn jobs_contains_and_enabled(&self, id: &str) -> bool {
        self.jobs.iter().any(|j| j.id == id && j.enabled)
    }
}

// ─── Tauri Commands ────────────────────────────────────────────

#[tauri::command]
pub async fn scheduler_get_jobs(
    state: tauri::State<'_, SchedulerState>,
) -> Result<Vec<ScheduledJob>, String> {
    let inner = state.inner.lock().unwrap();
    
    // Dynamically calculate next_run in memory using cron crate (re-exported by tokio-cron-scheduler)
    let mut jobs = inner.jobs.clone();
    for job in &mut jobs {
        if job.enabled {
            if let Ok(schedule) = cron::Schedule::try_from(job.cron_expression.as_str()) {
                let next = schedule.upcoming(chrono::Local).next();
                job.next_run = next.map(|n| n.to_rfc3339());
            }
        } else {
            job.next_run = None;
        }
    }
    
    Ok(jobs)
}

#[tauri::command]
pub async fn scheduler_add_job(
    app: tauri::AppHandle,
    state: tauri::State<'_, SchedulerState>,
    name: String,
    playbook_id: String,
    target_hostname: String,
    cron_expression: String,
) -> Result<(), String> {
    // Validate cron expression first
    if cron::Schedule::try_from(cron_expression.as_str()).is_err() {
        return Err(format!("Invalid cron expression: '{}'. Correct format example: '0 0 23 * * FRI' (Friday at 11 PM)", cron_expression));
    }

    let job_id = Uuid::new_v4().to_string();
    let new_job = ScheduledJob {
        id: job_id,
        name,
        playbook_id,
        target_hostname,
        cron_expression,
        enabled: true,
        last_run: None,
        last_run_success: None,
        next_run: None,
    };

    // Save in memory list
    {
        let mut inner = state.inner.lock().unwrap();
        inner.jobs.push(new_job.clone());
    }

    // Register inside scheduler loop
    state.register_cron_job(&new_job, app.clone()).await?;

    // Save updated list to schedule.json
    let jobs = {
        let inner = state.inner.lock().unwrap();
        inner.jobs.clone()
    };
    save_jobs_to_disk(&app, &jobs).await?;

    Ok(())
}

#[tauri::command]
pub async fn scheduler_remove_job(
    app: tauri::AppHandle,
    state: tauri::State<'_, SchedulerState>,
    id: String,
) -> Result<(), String> {
    // Unregister first
    state.unregister_cron_job(&id).await?;

    // Remove from in-memory list
    {
        let mut inner = state.inner.lock().unwrap();
        inner.jobs.retain(|j| j.id != id);
    }

    // Save to disk
    let jobs = {
        let inner = state.inner.lock().unwrap();
        inner.jobs.clone()
    };
    save_jobs_to_disk(&app, &jobs).await?;

    Ok(())
}

#[tauri::command]
pub async fn scheduler_toggle_job(
    app: tauri::AppHandle,
    state: tauri::State<'_, SchedulerState>,
    id: String,
    enabled: bool,
) -> Result<(), String> {
    // First, find the job
    let mut target_job = None;
    {
        let mut inner = state.inner.lock().unwrap();
        if let Some(job) = inner.jobs.iter_mut().find(|j| j.id == id) {
            job.enabled = enabled;
            target_job = Some(job.clone());
        }
    }

    let job = target_job.ok_or_else(|| format!("Job '{}' not found", id))?;

    if enabled {
        // Register in scheduler runtime
        state.register_cron_job(&job, app.clone()).await?;
    } else {
        // Remove from scheduler runtime
        state.unregister_cron_job(&id).await?;
    }

    // Save to disk
    let jobs = {
        let inner = state.inner.lock().unwrap();
        inner.jobs.clone()
    };
    save_jobs_to_disk(&app, &jobs).await?;

    Ok(())
}

#[tauri::command]
pub async fn scheduler_get_reports(
    app: tauri::AppHandle,
) -> Result<Vec<SchedulerReportInfo>, String> {
    let dir = get_reports_dir(&app).await?;
    let mut reports = vec![];
    let mut entries = tokio::fs::read_dir(dir)
        .await
        .map_err(|e| format!("Failed to read reports directory: {}", e))?;

    while let Ok(Some(entry)) = entries.next_entry().await {
        let path = entry.path();
        if path.is_file() && path.extension().and_then(|s| s.to_str()) == Some("json") {
            let filename = entry.file_name().to_string_lossy().to_string();
            
            // Read and parse report metadata to return structured summary
            if let Ok(content) = tokio::fs::read_to_string(&path).await {
                if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
                    let playbook_id = json.get("playbookId").and_then(|v| v.as_str()).unwrap_or("unknown").to_string();
                    let success = json.get("success").and_then(|v| v.as_bool()).unwrap_or(false);
                    let timestamp = json.get("completedAt").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    
                    // Parse job name from filename: report_<playbook_id>_<job_name>_<timestamp>.json
                    let parts: Vec<&str> = filename.split('_').collect();
                    let job_name = if parts.len() >= 4 {
                        parts[2].to_string()
                    } else {
                        "scheduled_run".to_string()
                    };

                    reports.push(SchedulerReportInfo {
                        filename,
                        playbook_id,
                        job_name,
                        timestamp,
                        success,
                    });
                }
            }
        }
    }

    // Sort by timestamp descending
    reports.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));

    Ok(reports)
}

#[tauri::command]
pub async fn scheduler_get_report_details(
    app: tauri::AppHandle,
    filename: String,
) -> Result<serde_json::Value, String> {
    let dir = get_reports_dir(&app).await?;
    let path = dir.join(filename);
    if !path.exists() {
        return Err("Report file not found".to_string());
    }

    let content = tokio::fs::read_to_string(&path)
        .await
        .map_err(|e| format!("Failed to read report details: {}", e))?;
    let json: serde_json::Value = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse report details: {}", e))?;
    
    Ok(json)
}
