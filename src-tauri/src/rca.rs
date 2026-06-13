// src-tauri/src/rca.rs
//
// RCA (Root Cause Analysis) Agent — Phase 2 of the two-agent pipeline.
//
// This agent sits on top of the Log Triage Agent (triage.rs) and:
//   1. Takes triaged events + optional user complaint as input
//   2. Queries fix history DB for similar past fixes
//   3. Builds a structured LLM prompt with triage output + history context
//   4. Calls the multi-provider LLM with a strict JSON schema
//   5. Returns a structured RcaResult with root cause, severity, and fix manifest
//
// Architecture:
//   Triage Agent (Rust) → RCA Agent (LLM-powered) → React UI
//   - Triage runs entirely in Rust (no LLM cost)
//   - RCA uses the existing multi-provider LLM (llm.rs)
//   - Fix history DB provides "memory" of past fixes

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use tauri::Manager;

// ─── Types ───────────────────────────────────────────────────────

/// The complete result from the RCA Agent.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RcaResult {
    /// Unique ID for this analysis run
    pub rca_id: String,
    /// Summary of the triage input (not full events — too large)
    pub triage_summary: RcaTriageSummary,
    /// The user's complaint / symptom description (may be empty)
    pub user_complaint: String,
    /// One or more root-cause findings
    pub findings: Vec<RcaFinding>,
    /// Overall confidence (0.0 – 1.0)
    pub overall_confidence: f64,
    /// Duration of the RCA analysis in ms
    pub rca_duration_ms: u64,
    /// The LLM provider/model used
    pub model_used: String,
    /// Similar past fixes from history (for context)
    pub similar_past_fixes: Vec<RcaPastFix>,
}

/// Summary of the triage output (not the full event list).
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RcaTriageSummary {
    pub total_relevant_events: usize,
    pub total_filtered_noise: u32,
    pub top_event_ids: Vec<u32>,
    pub top_sources: Vec<String>,
    pub time_range_hours: u32,
    pub logs_scanned: Vec<String>,
}

/// A single root-cause finding with remediation.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RcaFinding {
    /// Short title (e.g. "Print Spooler stopped")
    pub title: String,
    /// Detailed description of the issue
    pub description: String,
    /// Root cause category (PERMISSIONS, NETWORK, DISK, SERVICE, etc.)
    pub root_cause_category: String,
    /// Severity: L1 (auto-fix), L2 (needs review), L3 (high impact), L4 (critical)
    pub severity: String,
    /// Confidence 0.0 – 1.0
    pub confidence: f64,
    /// The event IDs that triggered this finding
    pub related_event_ids: Vec<u32>,
    /// PowerShell fix command(s) to execute
    pub fix_commands: Vec<RcaFixCommand>,
    /// Whether this fix requires a reboot
    pub requires_reboot: bool,
    /// The fix_id from system.rs execute_fix() if one matches, empty otherwise
    pub matched_fix_id: String,
}

/// A single PowerShell fix command.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RcaFixCommand {
    /// The PowerShell command to execute
    pub command: String,
    /// Description of what this command does
    pub description: String,
    /// Whether this is a known safe fix from the library
    pub is_known_fix: bool,
    /// The fix_id if it matches a known fix (empty if custom)
    pub fix_id: String,
}

/// A past fix from history that is similar to the current issue.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RcaPastFix {
    pub machine: String,
    pub issue: String,
    pub command: String,
    pub result: String,
    pub level: String,
    pub created_at: String,
}

// ─── Known fix mapping ───────────────────────────────────────────
//
// Maps event IDs / error patterns to known fix IDs from system.rs execute_fix().
// This is used to match LLM output to executable fixes without re-parsing.

/// Known fix mappings: (event_id, source_pattern) → fix_id
const FIX_MAP: &[(u32, &str, &str)] = &[
    // DNS / Network
    (1014, "DNS", "flush_dns"),
    (1015, "DNS", "flush_dns"),
    (4227, "TCP", "reset_winsock"),
    (4231, "TCP", "reset_winsock"),
    // Print Spooler
    (7031, "Spooler", "restart_spooler"),
    (7034, "Spooler", "restart_spooler"),
    (7000, "Spooler", "restart_spooler"),
    // Disk
    (55,  "NTFS", "chkdsk"),
    (129, "Disk", "chkdsk"),
    (134, "Disk", "chkdsk"),
    // Windows Update
    (20,  "WindowsUpdateClient", "reset_windows_update"),
    // System Health
    (41,  "Kernel-Power", "sfc_scan"),
    (6008, "EventLog", "sfc_scan"),
];

/// Try to match a set of event IDs and sources to a known fix_id.
pub fn match_fix_id(event_ids: &[u32], sources: &[String]) -> String {
    for &(eid, src_pattern, fix_id) in FIX_MAP {
        if event_ids.contains(&eid) {
            for source in sources {
                if source.contains(src_pattern) {
                    return fix_id.to_string();
                }
            }
        }
    }
    String::new()
}

// ─── Prompt building ─────────────────────────────────────────────

/// Build the system prompt for the RCA Agent LLM call.
fn build_rca_system_prompt() -> String {
    r#"You are ShiroScout RCA, an expert Windows Systems Engineer with 15+ years of experience in desktop support and incident diagnostics.

Your role is to analyze filtered Windows Event Log data and a user's symptom description, then determine:
1. What is the root cause?
2. What PowerShell commands will fix it?
3. What severity level is this?

RULES:
- Only use evidence from the provided events. Do not hallucinate.
- Map each finding to a specific event ID when possible.
- For each finding, provide exact PowerShell commands that can be copy-pasted.
- Severity levels: L1 (safe auto-fix, well-known), L2 (needs technician review), L3 (high impact, senior approval), L4 (critical/destructive).
- If the user provided a symptom description, prioritize matching events to that symptom.
- If similar past fixes are provided, consider whether the same fix applies.
- Output ONLY valid JSON. No markdown, no explanations outside the JSON structure.

OUTPUT SCHEMA (strict JSON):
{
  "findings": [
    {
      "title": "Short descriptive title",
      "description": "Detailed explanation of the issue",
      "rootCauseCategory": "SERVICE|DISK|NETWORK|PERMISSIONS|UPDATE|SECURITY|HARDWARE|OTHER",
      "severity": "L1|L2|L3|L4",
      "confidence": 0.0-1.0,
      "relatedEventIds": [event_id_numbers],
      "fixCommands": [
        {
          "command": "PowerShell command here",
          "description": "What this command does",
          "isKnownFix": true/false,
          "fixId": "known_fix_id_or_empty"
        }
      ],
      "requiresReboot": true/false,
      "matchedFixId": "fix_id_or_empty"
    }
  ],
  "overallConfidence": 0.0-1.0,
  "summary": "One-sentence summary of the overall situation"
}

KNOWN FIX IDS (use these when applicable):
- flush_dns: Clear-DnsClientCache; ipconfig /flushdns
- clear_temp: Remove-Item temp files
- empty_recycle_bin: Clear-RecycleBin
- clear_prefetch: Remove-Item prefetch files
- disk_cleanup: cleanmgr
- release_renew_ip: ipconfig /release; ipconfig /renew
- flush_arp: arp -d *
- restart_nic: Restart-NetAdapter
- reset_winsock: netsh winsock reset
- reset_tcpip: netsh int ip reset
- sfc_scan: sfc /scannow
- dism_health: DISM /Online /Cleanup-Image /RestoreHealth
- chkdsk: chkdsk C: /f /r
- repair_wmi: winmgmt /salvagerepository
- reset_windows_update: net stop wuauserv; net stop bits; remove SoftwareDistribution; net start
- restart_spooler: Restart-Service Spooler -Force
- clear_print_queue: Get-PrintJob | Remove-PrintJob; Restart-Service Spooler
- renew_kerberos: klist purge
- register_dlls: regsvr32 on system32 dlls
- reset_ie: RunDll32.exe InetCpl.cpl,ResetIEtoDefaults
"#.to_string()
}

/// Build the user message for the RCA Agent LLM call.
fn build_rca_user_message(
    triage_summary: &RcaTriageSummary,
    relevant_events_json: &str,
    user_complaint: &str,
    similar_fixes: &[RcaPastFix],
) -> String {
    let mut parts = Vec::new();

    // Triage summary
    parts.push(format!(
        "TRIAGE SUMMARY:\n\
         - Logs scanned: {}\n\
         - Time range: {} hours\n\
         - Total relevant events: {}\n\
         - Filtered noise: {} events\n\
         - Top event IDs: {:?}\n\
         - Top sources: {:?}",
        triage_summary.logs_scanned.join(", "),
        triage_summary.time_range_hours,
        triage_summary.total_relevant_events,
        triage_summary.total_filtered_noise,
        triage_summary.top_event_ids,
        triage_summary.top_sources,
    ));

    // User complaint (if provided)
    if !user_complaint.is_empty() {
        parts.push(format!(
            "USER SYMPTOM DESCRIPTION:\n{}",
            user_complaint
        ));
    }

    // Relevant events (filtered, scored, PII-redacted)
    parts.push(format!(
        "RELEVANT EVENTS (passed triage filtering):\n{}",
        relevant_events_json
    ));

    // Similar past fixes (if any)
    if !similar_fixes.is_empty() {
        let mut fixes_str = String::from("SIMILAR PAST FIXES:\n");
        for (i, fix) in similar_fixes.iter().enumerate() {
            fixes_str.push_str(&format!(
                "{}. Machine: {} | Issue: {} | Command: {} | Result: {} | Level: {}\n",
                i + 1,
                fix.machine,
                fix.issue,
                fix.command,
                fix.result,
                fix.level,
            ));
        }
        parts.push(fixes_str);
    }

    parts.join("\n\n---\n\n")
}

// ─── Main RCA function ───────────────────────────────────────────

/// Run the RCA Agent: analyze triaged events + user complaint via LLM.
///
/// # Arguments
/// * `triage_summary` - Summary of the triage output
/// * `relevant_events_json` - JSON string of the filtered, scored events
/// * `user_complaint` - Optional user symptom description
/// * `similar_fixes` - Similar past fixes from history
/// * `app_handle` - Tauri AppHandle for config loading
///
/// # Returns
/// * `RcaResult` - Structured root cause analysis with fix manifest
pub async fn run_rca(
    triage_summary: RcaTriageSummary,
    relevant_events_json: String,
    user_complaint: String,
    similar_fixes: Vec<RcaPastFix>,
    app_handle: tauri::AppHandle,
) -> Result<RcaResult, String> {
    let start = std::time::Instant::now();
    let rca_id = format!("rca-{}", chrono::Local::now().format("%Y%m%d-%H%M%S"));

    // Step 1: Build the LLM prompt
    let system_prompt = build_rca_system_prompt();
    let user_message = build_rca_user_message(
        &triage_summary,
        &relevant_events_json,
        &user_complaint,
        &similar_fixes,
    );

    // Step 2: Get the primary LLM provider
    let config_path = app_handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get app data dir: {}", e))?
        .join("config.json");

    let cfg = crate::load_config_from_path(&config_path).await?;
    let provider = crate::llm::build_primary_from_config(&cfg)
        .ok_or_else(|| "No primary LLM provider configured. Go to Settings → LLM Providers to enable one.".to_string())?;

    let model_used = provider.provider_id().to_string();

    // Step 3: Call the LLM
    let req = crate::llm::LlmRequest {
        messages: vec![
            crate::llm::LlmMessage {
                role: "system".to_string(),
                content: system_prompt,
            },
            crate::llm::LlmMessage {
                role: "user".to_string(),
                content: user_message,
            },
        ],
        max_tokens: Some(4096),
        temperature: Some(0.0),
        system: None, // system prompt already in messages
        json_schema: Some(rca_output_schema()),
    };

    let raw_response = provider.complete(&req).await.map_err(|e| {
        format!("RCA Agent: LLM call failed: {}", e)
    })?;

    // Step 4: Parse the LLM response
    let json_str = raw_response
        .content
        .trim()
        .trim_start_matches("```json")
        .trim_start_matches("```")
        .trim_end_matches("```")
        .trim();

    // Try to parse as our expected schema
    let parse_result: Result<RcaLlmOutput, String> = serde_json::from_str::<RcaLlmOutput>(json_str)
        .map_err(|e| format!("RCA Agent: Failed to parse LLM response as JSON: {}\nRaw: {}", e, json_str));

    let rca_duration_ms = start.elapsed().as_millis() as u64;

    match parse_result {
        Ok(llm_output) => {
            // Step 5: Post-process findings — match fix IDs, enrich with known fixes
            let mut findings: Vec<RcaFinding> = Vec::new();
            let mut total_confidence = 0.0_f64;

            for f in llm_output.findings {
                let matched_fix_id = if !f.matched_fix_id.is_empty() {
                    f.matched_fix_id.clone()
                } else {
                    // Try to match based on event IDs and sources
                    let sources: Vec<String> = triage_summary.top_sources
                        .iter()
                        .filter(|_s| f.related_event_ids.iter().any(|eid| {
                            triage_summary.top_event_ids.contains(eid)
                        }))
                        .cloned()
                        .collect();
                    match_fix_id(&f.related_event_ids, &sources)
                };

                let fix_commands: Vec<RcaFixCommand> = f.fix_commands.into_iter().map(|cmd| {
                    let is_known = !cmd.fix_id.is_empty();
                    RcaFixCommand {
                        command: cmd.command,
                        description: cmd.description,
                        is_known_fix: is_known,
                        fix_id: cmd.fix_id,
                    }
                }).collect();

                total_confidence += f.confidence;

                findings.push(RcaFinding {
                    title: f.title,
                    description: f.description,
                    root_cause_category: f.root_cause_category,
                    severity: f.severity,
                    confidence: f.confidence,
                    related_event_ids: f.related_event_ids,
                    fix_commands,
                    requires_reboot: f.requires_reboot,
                    matched_fix_id,
                });
            }

            let overall_confidence = if findings.is_empty() {
                0.0
            } else {
                total_confidence / findings.len() as f64
            };

            Ok(RcaResult {
                rca_id,
                triage_summary,
                user_complaint,
                findings,
                overall_confidence,
                rca_duration_ms,
                model_used,
                similar_past_fixes: similar_fixes,
            })
        }
        Err(_parse_err) => {
            // Fallback: return a minimal result with the error
            Ok(RcaResult {
                rca_id,
                triage_summary,
                user_complaint,
                findings: vec![RcaFinding {
                    title: "Analysis parse error".to_string(),
                    description: format!(
                        "The LLM returned a response that could not be parsed as structured JSON. \
                         Raw response excerpt: {}",
                        &raw_response.content[..raw_response.content.len().min(500)]
                    ),
                    root_cause_category: "OTHER".to_string(),
                    severity: "L2".to_string(),
                    confidence: 0.0,
                    related_event_ids: vec![],
                    fix_commands: vec![],
                    requires_reboot: false,
                    matched_fix_id: String::new(),
                }],
                overall_confidence: 0.0,
                rca_duration_ms,
                model_used,
                similar_past_fixes: similar_fixes,
            })
        }
    }
}

// ─── LLM Output Schema (internal) ────────────────────────────────

/// JSON schema for RCA output, used by Ollama's native structured-output engine
/// (the `format` parameter) to enforce valid JSON at the token-sampler level.
fn rca_output_schema() -> serde_json::Value {
    serde_json::json!({
        "type": "object",
        "properties": {
            "findings": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "title": { "type": "string" },
                        "description": { "type": "string" },
                        "rootCauseCategory": {
                            "type": "string",
                            "enum": ["SERVICE", "DISK", "NETWORK", "PERMISSIONS", "UPDATE", "SECURITY", "HARDWARE", "OTHER"]
                        },
                        "severity": {
                            "type": "string",
                            "enum": ["L1", "L2", "L3", "L4"]
                        },
                        "confidence": { "type": "number" },
                        "relatedEventIds": {
                            "type": "array",
                            "items": { "type": "integer" }
                        },
                        "fixCommands": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "command": { "type": "string" },
                                    "description": { "type": "string" },
                                    "isKnownFix": { "type": "boolean" },
                                    "fixId": { "type": "string" }
                                },
                                "required": ["command", "description"]
                            }
                        },
                        "requiresReboot": { "type": "boolean" },
                        "matchedFixId": { "type": "string" }
                    },
                    "required": ["title", "description", "rootCauseCategory", "severity", "confidence"]
                }
            },
            "overallConfidence": { "type": "number" },
            "summary": { "type": "string" }
        },
        "required": ["findings", "overallConfidence", "summary"]
    })
}

/// The expected JSON structure from the LLM.
#[derive(Debug, Deserialize)]
#[allow(dead_code)]
struct RcaLlmOutput {
    findings: Vec<RcaLlmFinding>,
    #[serde(rename = "overallConfidence")]
    overall_confidence: Option<f64>,
    summary: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RcaLlmFinding {
    title: String,
    description: String,
    #[serde(rename = "rootCauseCategory")]
    root_cause_category: String,
    severity: String,
    confidence: f64,
    #[serde(rename = "relatedEventIds")]
    related_event_ids: Vec<u32>,
    #[serde(rename = "fixCommands")]
    fix_commands: Vec<RcaLlmFixCommand>,
    #[serde(rename = "requiresReboot")]
    requires_reboot: bool,
    #[serde(rename = "matchedFixId")]
    matched_fix_id: String,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
struct RcaLlmFixCommand {
    command: String,
    description: String,
    #[serde(rename = "isKnownFix")]
    is_known_fix: bool,
    #[serde(rename = "fixId")]
    fix_id: String,
}

// ─── Convenience: Full pipeline (Triage + RCA) ───────────────────

/// Run the full two-agent pipeline: Triage → RCA.
///
/// This is the primary entry point for the frontend. It:
/// 1. Runs the Log Triage Agent to filter noise and score events
/// 2. Builds a triage summary
/// 3. Queries fix history for similar past fixes
/// 4. Runs the RCA Agent to analyze and map to fixes
/// 5. Returns the complete RcaResult
pub async fn run_full_pipeline(
    log_names: &[&str],
    hours_back: u32,
    user_complaint: String,
    app_handle: tauri::AppHandle,
) -> Result<RcaResult, String> {
    let pipeline_start = std::time::Instant::now();

    // Step 1: Run Triage Agent
    let triage_result = crate::triage::run_triage(log_names, hours_back, 60).await?;

    // Step 2: Build triage summary
    let top_event_ids: Vec<u32> = triage_result.relevant_events
        .iter()
        .map(|e| e.event_id)
        .collect::<std::collections::BTreeSet<_>>()
        .into_iter()
        .take(20)
        .collect();

    let mut source_counts: HashMap<String, u32> = HashMap::new();
    for event in &triage_result.relevant_events {
        *source_counts.entry(event.source.clone()).or_insert(0) += 1;
    }
    let mut source_vec: Vec<(String, u32)> = source_counts.into_iter().collect();
    source_vec.sort_by_key(|b| std::cmp::Reverse(b.1));
    let top_sources: Vec<String> = source_vec.into_iter().take(10).map(|(s, _)| s).collect();

    let triage_summary = RcaTriageSummary {
        total_relevant_events: triage_result.relevant_events.len(),
        total_filtered_noise: triage_result.filtered_noise.filtered_out_count,
        top_event_ids,
        top_sources,
        time_range_hours: triage_result.time_range_hours,
        logs_scanned: triage_result.logs_scanned.clone(),
    };

    // Step 3: Query fix history for similar past fixes
    let similar_fixes = query_similar_fixes(&triage_result.relevant_events).await;

    // Step 4: Serialize relevant events for the LLM prompt
    let events_json = serde_json::to_string(&triage_result.relevant_events)
        .map_err(|e| format!("Failed to serialize triage events: {}", e))?;

    // Step 5: Run RCA Agent
    let mut rca_result = run_rca(
        triage_summary,
        events_json,
        user_complaint,
        similar_fixes,
        app_handle,
    )
    .await?;

    // Add pipeline duration
    let pipeline_duration_ms = pipeline_start.elapsed().as_millis() as u64;
    rca_result.rca_duration_ms = pipeline_duration_ms;

    Ok(rca_result)
}

/// Query fix history for similar past fixes based on triage events.
pub async fn query_similar_fixes(events: &[crate::triage::TriageEvent]) -> Vec<RcaPastFix> {
    // Extract keywords from event sources and messages
    let mut keywords = Vec::new();
    for event in events.iter().take(10) {
        keywords.push(event.source.clone());
        // Extract short keywords from message
        for word in event.message.split_whitespace().take(5) {
            if word.len() > 3 && !word.contains('*') {
                keywords.push(word.to_string());
            }
        }
    }
    let issue_keywords = keywords.join(" ");
    let event_ids: Vec<i32> = events.iter().map(|e| e.event_id as i32).collect();

    // Query history (best-effort — errors are silently ignored)
    match crate::history::get_similar_fixes(&issue_keywords, &event_ids, 5) {
        Ok(records) => records.into_iter().map(|r| RcaPastFix {
            machine: r.machine,
            issue: r.issue,
            command: r.command,
            result: r.result,
            level: r.level,
            created_at: r.created_at,
        }).collect(),
        Err(_) => vec![],
    }
}

// ─── Tests ───────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_match_fix_id_dns() {
        let fix = match_fix_id(&[1014], &["Microsoft-Windows-DNS-Client".to_string()]);
        assert_eq!(fix, "flush_dns");
    }

    #[test]
    fn test_match_fix_id_spooler() {
        let fix = match_fix_id(&[7031], &["Spooler".to_string()]);
        assert_eq!(fix, "restart_spooler");
    }

    #[test]
    fn test_match_fix_id_disk() {
        let fix = match_fix_id(&[55], &["NTFS".to_string()]);
        assert_eq!(fix, "chkdsk");
    }

    #[test]
    fn test_match_fix_id_no_match() {
        let fix = match_fix_id(&[9999], &["Unknown".to_string()]);
        assert_eq!(fix, "");
    }

    #[test]
    fn test_match_fix_id_multiple_sources() {
        let fix = match_fix_id(
            &[41, 6008],
            &["Microsoft-Windows-Kernel-Power".to_string(), "EventLog".to_string()],
        );
        assert_eq!(fix, "sfc_scan");
    }

    #[test]
    fn test_build_rca_system_prompt() {
        let prompt = build_rca_system_prompt();
        assert!(prompt.contains("ShiroScout RCA"));
        assert!(prompt.contains("flush_dns"));
        assert!(prompt.contains("restart_spooler"));
        assert!(prompt.contains("OUTPUT SCHEMA"));
    }

    #[test]
    fn test_build_rca_user_message_with_complaint() {
        let summary = RcaTriageSummary {
            total_relevant_events: 5,
            total_filtered_noise: 100,
            top_event_ids: vec![7031, 7034],
            top_sources: vec!["Spooler".to_string()],
            time_range_hours: 24,
            logs_scanned: vec!["System".to_string(), "Application".to_string()],
        };
        let msg = build_rca_user_message(
            &summary,
            r#"[{"eventId":7031,"source":"Spooler"}]"#,
            "Printer is not working",
            &[],
        );
        assert!(msg.contains("TRIAGE SUMMARY"));
        assert!(msg.contains("Printer is not working"));
        assert!(msg.contains("RELEVANT EVENTS"));
    }

    #[test]
    fn test_build_rca_user_message_with_similar_fixes() {
        let summary = RcaTriageSummary {
            total_relevant_events: 2,
            total_filtered_noise: 50,
            top_event_ids: vec![41],
            top_sources: vec!["Kernel-Power".to_string()],
            time_range_hours: 12,
            logs_scanned: vec!["System".to_string()],
        };
        let fixes = vec![RcaPastFix {
            machine: "PC-001".to_string(),
            issue: "Unexpected shutdown".to_string(),
            command: "sfc /scannow".to_string(),
            result: "Success".to_string(),
            level: "L2".to_string(),
            created_at: "2026-06-01".to_string(),
        }];
        let msg = build_rca_user_message(
            &summary,
            r#"[{"eventId":41}]"#,
            "",
            &fixes,
        );
        assert!(msg.contains("SIMILAR PAST FIXES"));
        assert!(msg.contains("PC-001"));
        assert!(msg.contains("sfc /scannow"));
    }
}
