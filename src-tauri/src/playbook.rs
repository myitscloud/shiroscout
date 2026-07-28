// src-tauri/src/playbook.rs
// Headless Playbook Execution Engine
//
// Defines the JSON API contract for structured diagnostic/remediation playbooks.
// Each playbook is a sequence of steps that execute via PS bridge (ps.rs),
// native Rust commands, or the command catalog (cmd_catalog.rs).
//
// API Contract:
//   Input:  { playbookId: String, variables: Option<HashMap<String,String>> }
//   Output: { playbookId, success, startedAt, completedAt, durationMs, steps: [...] }
//
// This is the execution layer for AI agent orchestration — LLM helpdesk bots
// call ShiroScout's playbook engine as a service via Tauri commands.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::Instant;

// ─── Types ─────────────────────────────────────────────────────

/// A single step within a playbook.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaybookStep {
    /// Unique step ID within the playbook (e.g. "check-free-space")
    pub id: String,
    /// Human-readable step name (e.g. "Check Free Space")
    pub name: String,
    /// Longer description of what this step does
    pub description: String,
    /// Execution type: "ps" (inline PowerShell), "native" (Rust command), "catalog" (registered catalog command)
    #[serde(rename = "type")]
    pub step_type: String,
    /// For "ps" type: the inline PowerShell script.
    /// For "catalog" type: the catalog command name (e.g. "get_drives").
    /// For "native" type: the Rust backend function reference.
    pub command: String,
    /// Whether the command string is inline PS (true) or a catalog/native reference (false)
    pub inline: bool,
    /// Optional timeout override for this step (seconds). Falls back to playbook default.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub timeout_secs: Option<u64>,
    /// Whether this step is required (failure aborts the playbook). Default: true.
    #[serde(default = "default_required")]
    pub required: bool,
    /// Optional condition expression (future: simple variable-based conditions)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub condition: Option<String>,
}

fn default_required() -> bool {
    true
}

/// A complete playbook definition.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaybookDefinition {
    /// Unique playbook identifier (kebab-case, e.g. "disk-health-check")
    pub id: String,
    /// Human-readable name
    pub name: String,
    /// Longer description
    pub description: String,
    /// Category: "Diagnostic", "Maintenance", "Troubleshooting", "Remediation"
    pub category: String,
    /// Ordered list of steps to execute
    pub steps: Vec<PlaybookStep>,
    /// Default timeout for the entire playbook (seconds)
    #[serde(default = "default_timeout")]
    pub timeout_secs: u64,
    /// Whether this playbook requires a remote target hostname
    #[serde(default)]
    pub requires_target: bool,
    /// Description of expected output fields (for UI display / AI consumption)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_schema: Option<serde_json::Value>,
}

fn default_timeout() -> u64 {
    60
}

/// A single step execution result.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StepResult {
    /// The step ID that was executed
    pub step_id: String,
    /// Step name (for display)
    pub name: String,
    /// Whether this step succeeded
    pub success: bool,
    /// Duration in milliseconds
    pub duration_ms: u64,
    /// Parsed output as JSON value (if any)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output: Option<serde_json::Value>,
    /// Raw stdout text (for debugging / display)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub raw_output: Option<String>,
    /// Error message if step failed
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    /// Warning messages (non-fatal issues)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warnings: Option<Vec<String>>,
}

/// The complete playbook execution result.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaybookResult {
    /// The playbook ID that was executed
    pub playbook_id: String,
    /// Whether the entire playbook succeeded (all required steps passed)
    pub success: bool,
    /// ISO 8601 timestamp when execution started
    pub started_at: String,
    /// ISO 8601 timestamp when execution completed
    pub completed_at: String,
    /// Total duration in milliseconds
    pub duration_ms: u64,
    /// Individual step results
    pub steps: Vec<StepResult>,
    /// Overall summary (generated from step results)
    pub summary: String,
    /// Any warnings that span the entire playbook
    #[serde(skip_serializing_if = "Option::is_none")]
    pub warnings: Option<Vec<String>>,
}

/// Input to execute a playbook.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaybookInput {
    /// The playbook ID to execute
    pub playbook_id: String,
    /// Optional variables to substitute into PS commands (e.g. { "target": "PC-01", "threshold": "90" })
    #[serde(skip_serializing_if = "Option::is_none")]
    pub variables: Option<HashMap<String, String>>,
}

// ─── Execution Engine ─────────────────────────────────────────

/// Execute a single playbook step and return a StepResult.
async fn execute_step(
    step: &PlaybookStep,
    _variables: &HashMap<String, String>,
    _timeout_secs: u64,
    app_handle: &tauri::AppHandle,
) -> StepResult {
    let start = Instant::now();
    let step_id = step.id.clone();
    let step_name = step.name.clone();

    match step.step_type.as_str() {
        "ps" | "catalog" => {
            // Get the script to execute: for "ps" inline or catalog
            let script = if step.step_type == "ps" && step.inline {
                step.command.clone()
            } else {
                crate::cmd_catalog::find_command(&step.command)
                    .map(|c| c.script.to_string())
                    .unwrap_or_default()
            };

            if script.is_empty() {
                let duration_ms = start.elapsed().as_millis() as u64;
                return StepResult {
                    step_id,
                    name: step_name,
                    success: false,
                    duration_ms,
                    output: None,
                    raw_output: None,
                    error: Some(format!(
                        "No script found for step type '{}', command '{}'",
                        step.step_type, step.command
                    )),
                    warnings: None,
                };
            }

            // Native execution via cmd.exe /c
            let result = tokio::task::spawn_blocking(move || {
                std::process::Command::new("cmd")
                    .args(["/c", &script])
                    .output()
            }).await.unwrap_or_else(|_| {
                // Run a fake failing command to get a valid ExitStatus
                let fake = std::process::Command::new("cmd")
                    .args(["/c", "exit 1"])
                    .output()
                    .unwrap_or_else(|_| std::process::Output {
                        status: std::process::ExitStatus::default(),
                        stdout: Vec::new(),
                        stderr: Vec::new(),
                    });
                Ok(std::process::Output {
                    status: fake.status,
                    stdout: Vec::new(),
                    stderr: b"Task panicked during execution".to_vec(),
                })
            });

            let duration_ms = start.elapsed().as_millis() as u64;
            let success = result.as_ref().map(|r| r.status.success()).unwrap_or(false);
            let stdout = result.as_ref().map(|r| String::from_utf8_lossy(&r.stdout).to_string()).unwrap_or_default();
            let stderr = result.as_ref().map(|r| String::from_utf8_lossy(&r.stderr).to_string()).unwrap_or_default();

            let output: Option<serde_json::Value> =
                if stdout.trim().is_empty() {
                    None
                } else {
                    serde_json::from_str(stdout.trim()).ok()
                };

            let mut warnings: Option<Vec<String>> = None;
            if !stderr.is_empty() {
                warnings = Some(vec![stderr.clone()]);
            }

            StepResult {
                step_id,
                name: step_name,
                success,
                duration_ms,
                output,
                raw_output: Some(stdout),
                error: if success { None } else { Some(stderr) },
                warnings,
            }
        }
        "native" => {
            let _ = app_handle;
            let duration_ms = start.elapsed().as_millis() as u64;
            StepResult {
                step_id,
                name: step_name,
                success: false,
                duration_ms,
                output: None,
                raw_output: None,
                error: Some(format!(
                    "Native step type not yet implemented for command '{}'",
                    step.command
                )),
                warnings: None,
            }
        }
        other => {
            let duration_ms = start.elapsed().as_millis() as u64;
            StepResult {
                step_id,
                name: step_name,
                success: false,
                duration_ms,
                output: None,
                raw_output: None,
                error: Some(format!("Unknown step type: '{}'", other)),
                warnings: None,
            }
        }
    }
}

/// Execute a complete playbook.
pub async fn execute_playbook(
    input: PlaybookInput,
    app_handle: tauri::AppHandle,
) -> PlaybookResult {
    let started_at = now_iso8601();
    let start = Instant::now();

    let pb_id = input.playbook_id.clone();
    let definition = match crate::playbook_definitions::find_playbook(&pb_id) {
        Some(def) => def,
        None => {
            let completed_at = now_iso8601();
            let duration_ms = start.elapsed().as_millis() as u64;
            return PlaybookResult {
                playbook_id: input.playbook_id,
                success: false,
                started_at,
                completed_at,
                duration_ms,
                steps: vec![],
                summary: format!("Playbook '{}' not found", pb_id),
                warnings: Some(vec![format!(
                    "Unknown playbook ID: {}. Use list_playbooks to see available playbooks.",
                    pb_id
                )]),
            };
        }
    };

    let variables = input.variables.unwrap_or_default();
    let mut step_results: Vec<StepResult> = Vec::with_capacity(definition.steps.len());
    let mut overall_warnings: Vec<String> = Vec::new();
    let mut stopped_early = false;

    for step in &definition.steps {
        if stopped_early {
            break;
        }

        let result = execute_step(step, &variables, definition.timeout_secs, &app_handle).await;

        if !result.success && step.required {
            stopped_early = true;
            overall_warnings.push(format!(
                "Playbook stopped early at step '{}': required step failed",
                step.id
            ));
        }

        step_results.push(result);
    }

    let completed_at = now_iso8601();
    let duration_ms = start.elapsed().as_millis() as u64;

    let all_required_succeeded = step_results
        .iter()
        .zip(definition.steps.iter())
        .all(|(result, step)| {
            if step.required { result.success } else { true }
        });

    let total_steps = step_results.len();
    let succeeded = step_results.iter().filter(|r| r.success).count();
    let failed = total_steps - succeeded;
    let summary = if all_required_succeeded && failed == 0 {
        format!(
            "✅ {} — All {} steps completed successfully",
            definition.name, total_steps
        )
    } else if stopped_early {
        format!(
            "⚠️ {} — Stopped early: {}/{} steps completed (required step failed)",
            definition.name, succeeded, total_steps
        )
    } else {
        format!(
            "⚠️ {} — {}/{} steps succeeded, {} failed",
            definition.name, succeeded, total_steps, failed
        )
    };

    let warnings = if overall_warnings.is_empty() { None } else { Some(overall_warnings) };

    PlaybookResult {
        playbook_id: input.playbook_id,
        success: all_required_succeeded,
        started_at,
        completed_at,
        duration_ms,
        steps: step_results,
        summary,
        warnings,
    }
}

/// Get an ISO 8601 timestamp string for the current time.
fn now_iso8601() -> String {
    // chrono is available in Cargo.toml — use it directly
    chrono::Utc::now().to_rfc3339()
}