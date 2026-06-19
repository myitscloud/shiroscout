// src-tauri/src/session_recorder.rs
//
// Enterprise Session Recording System.
//
// Automatically records every PowerShell command, health snapshot, and system
// snapshot during a ShiroScout session. At the end, the tech can export a
// comprehensive HTML report (or JSON) for ticketing/audit.
//
// Storage: SQLite database at %APPDATA%/ShiroScout/sessions.db
//   - session_log: append-only log of all events during the session
//   - Each row is a JSON blob with type, timestamp, and typed payload
//
// Architecture:
//   Frontend (auto via safeInvoke hook)
//     → record_ps_command / record_health_snapshot / record_system_snapshot
//     → session_recorder::record_event()
//     → SQLite append
//
//   Frontend (on Export button click)
//     → export_session(format)
//     → session_recorder::generate_report()
//     → standalone HTML file (or JSON) saved to disk

use chrono::Local;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;

// ─── Event Types ──────────────────────────────────────────────

/// The type of session event being recorded.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
#[allow(dead_code)]
pub enum SessionEventType {
    /// Session started (app launch)
    SessionStart,
    /// System snapshot captured (CPU, RAM, GPU, OS, etc.)
    SystemSnapshot,
    /// Health snapshot captured (Desktop Health results)
    HealthSnapshot,
    /// PowerShell command executed
    PsCommand,
    /// Fix applied via Fix Library
    FixApplied,
}

/// A single session event, stored as a JSON blob in SQLite.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionEvent {
    /// ISO 8601 timestamp
    pub timestamp: String,
    /// Event type discriminator
    pub event_type: String,
    /// Session ID (UUID generated on app launch)
    pub session_id: String,
    /// PC name
    pub computer_name: String,
    /// The typed payload as a JSON value
    pub payload: serde_json::Value,
}

// ─── Typed Payloads ───────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionStartPayload {
    pub os_version: String,
    pub os_caption: String,
    pub logged_user: String,
    pub domain: String,
    pub manufacturer: String,
    pub model: String,
    pub serial: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemSnapshotPayload {
    pub cpu_name: String,
    pub cpu_cores: u32,
    pub cpu_threads: u32,
    pub cpu_use_pct: f64,
    pub total_ram_gb: f64,
    pub used_ram_gb: f64,
    pub gpu_name: String,
    pub gpu_vram_mb: u32,
    pub disk_total_gb: f64,
    pub disk_used_gb: f64,
    pub os_name: String,
    pub os_version: String,
    pub os_arch: String,
    pub bios_ver: String,
    pub bios_date: String,
    pub ipv4: String,
    pub mac: String,
    pub uptime: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthSnapshotPayload {
    pub total_checks: u32,
    pub passed: u32,
    pub failed: u32,
    pub findings: Vec<HealthFindingPayload>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthFindingPayload {
    pub category: String,
    pub title: String,
    pub description: String,
    pub severity: String,
    pub current_value: String,
    pub recommended_value: String,
    pub passed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PsCommandPayload {
    pub command: String,
    pub command_truncated: String,
    pub duration_ms: u64,
    pub exit_code: i32,
    pub success: bool,
    pub output_summary: String,
    pub page: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FixAppliedPayload {
    pub fix_id: String,
    pub command: String,
    pub description: String,
    pub success: bool,
    pub duration_ms: u64,
    pub output_summary: String,
}

// ─── Session Recorder ─────────────────────────────────────────

/// Thread-safe session recorder backed by SQLite.
pub struct SessionRecorder {
    /// Path to the sessions database
    db_path: PathBuf,
    /// Cached computer name (set once at session start)
    computer_name: Mutex<String>,
    /// Current session ID (UUID, set once at session start)
    session_id: Mutex<String>,
    /// SQLite connection (lazily initialized)
    conn: Mutex<Option<Connection>>,
}

impl SessionRecorder {
    /// Create a new SessionRecorder. Database is created lazily on first event.
    pub fn new(app_data_dir: PathBuf) -> Self {
        let db_dir = app_data_dir.join("sessions");
        let db_path = db_dir.join("sessions.db");
        Self {
            db_path,
            computer_name: Mutex::new(String::new()),
            session_id: Mutex::new(String::new()),
            conn: Mutex::new(None),
        }
    }

    /// Initialize the database and schema. Called on first event.
    fn ensure_db(&self) -> Result<(), String> {
        let mut conn_guard = self.conn.lock().map_err(|e| format!("Lock error: {e}"))?;
        if conn_guard.is_some() {
            return Ok(());
        }

        // Ensure directory exists
        if let Some(parent) = self.db_path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| format!("Failed to create sessions dir: {e}"))?;
        }

        let conn = Connection::open(&self.db_path).map_err(|e| format!("Failed to open sessions DB: {e}"))?;
        conn.execute_batch("PRAGMA journal_mode=WAL;")
            .map_err(|e| format!("Failed to set WAL mode: {e}"))?;

        conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS session_log (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp   TEXT    NOT NULL,
                event_type  TEXT    NOT NULL,
                session_id  TEXT    NOT NULL,
                computer_name TEXT  NOT NULL,
                payload     TEXT    NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_session_log_session
                ON session_log(session_id);
            CREATE INDEX IF NOT EXISTS idx_session_log_type
                ON session_log(event_type);
            CREATE INDEX IF NOT EXISTS idx_session_log_ts
                ON session_log(timestamp DESC);"
        ).map_err(|e| format!("Failed to create session_log table: {e}"))?;

        *conn_guard = Some(conn);
        Ok(())
    }

    /// Start a new session. Call this once on app launch.
    #[allow(clippy::too_many_arguments)]
    pub fn start_session(
        &self,
        computer_name: &str,
        os_version: &str,
        os_caption: &str,
        logged_user: &str,
        domain: &str,
        manufacturer: &str,
        model: &str,
        serial: &str,
    ) -> Result<String, String> {
        self.ensure_db()?;

        let session_id = uuid_v4();
        let _timestamp = Local::now().format("%Y-%m-%dT%H:%M:%S%.3f").to_string();

        // Cache computer name and session ID
        {
            let mut cn = self.computer_name.lock().map_err(|e| format!("Lock error: {e}"))?;
            *cn = computer_name.to_string();
        }
        {
            let mut sid = self.session_id.lock().map_err(|e| format!("Lock error: {e}"))?;
            *sid = session_id.clone();
        }

        let payload = SessionStartPayload {
            os_version: os_version.to_string(),
            os_caption: os_caption.to_string(),
            logged_user: logged_user.to_string(),
            domain: domain.to_string(),
            manufacturer: manufacturer.to_string(),
            model: model.to_string(),
            serial: serial.to_string(),
        };

        self.insert_event(&session_id, computer_name, "session_start", &payload)?;

        Ok(session_id)
    }

    /// Record a system snapshot (CPU, RAM, GPU, etc.).
    pub fn record_system_snapshot(&self, payload: &SystemSnapshotPayload) -> Result<(), String> {
        let (session_id, computer_name) = self.get_session_info()?;
        self.insert_event(&session_id, &computer_name, "system_snapshot", payload)
    }

    /// Record a health snapshot (Desktop Health results).
    pub fn record_health_snapshot(&self, payload: &HealthSnapshotPayload) -> Result<(), String> {
        let (session_id, computer_name) = self.get_session_info()?;
        self.insert_event(&session_id, &computer_name, "health_snapshot", payload)
    }

    /// Record a PowerShell command execution.
    pub fn record_ps_command(&self, payload: &PsCommandPayload) -> Result<(), String> {
        let (session_id, computer_name) = self.get_session_info()?;
        self.insert_event(&session_id, &computer_name, "ps_command", payload)
    }

    /// Record a fix applied via Fix Library.
    pub fn record_fix_applied(&self, payload: &FixAppliedPayload) -> Result<(), String> {
        let (session_id, computer_name) = self.get_session_info()?;
        self.insert_event(&session_id, &computer_name, "fix_applied", payload)
    }

    /// Get the current session ID.
    pub fn get_session_id(&self) -> Result<String, String> {
        let sid = self.session_id.lock().map_err(|e| format!("Lock error: {e}"))?;
        Ok(sid.clone())
    }

    /// Get the current computer name.
    pub fn get_computer_name(&self) -> Result<String, String> {
        let cn = self.computer_name.lock().map_err(|e| format!("Lock error: {e}"))?;
        Ok(cn.clone())
    }

    // ─── Internal ──────────────────────────────────────────────

    fn get_session_info(&self) -> Result<(String, String), String> {
        let sid = self.session_id.lock().map_err(|e| format!("Lock error: {e}"))?;
        let cn = self.computer_name.lock().map_err(|e| format!("Lock error: {e}"))?;
        if sid.is_empty() {
            return Err("Session not started. Call start_session first.".to_string());
        }
        Ok((sid.clone(), cn.clone()))
    }

    fn insert_event<T: Serialize>(
        &self,
        session_id: &str,
        computer_name: &str,
        event_type: &str,
        payload: &T,
    ) -> Result<(), String> {
        self.ensure_db()?;

        let timestamp = Local::now().format("%Y-%m-%dT%H:%M:%S%.3f").to_string();
        let payload_json = serde_json::to_string(payload)
            .map_err(|e| format!("Failed to serialize payload: {e}"))?;

        let conn_guard = self.conn.lock().map_err(|e| format!("Lock error: {e}"))?;
        if let Some(ref conn) = *conn_guard {
            conn.execute(
                "INSERT INTO session_log (timestamp, event_type, session_id, computer_name, payload)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![timestamp, event_type, session_id, computer_name, payload_json],
            ).map_err(|e| format!("Failed to insert session event: {e}"))?;
        }

        Ok(())
    }

    /// Query all events for the current session.
    pub fn query_session_events(&self) -> Result<Vec<SessionEvent>, String> {
        self.ensure_db()?;
        let session_id = self.get_session_id()?;

        let conn_guard = self.conn.lock().map_err(|e| format!("Lock error: {e}"))?;
        let conn = conn_guard.as_ref().ok_or("Database not initialized")?;

        let mut stmt = conn
            .prepare("SELECT timestamp, event_type, session_id, computer_name, payload FROM session_log WHERE session_id = ?1 ORDER BY id ASC")
            .map_err(|e| format!("Failed to prepare query: {e}"))?;

        let events = stmt
            .query_map(params![session_id], |row| {
                let payload_str: String = row.get(4)?;
                Ok(SessionEvent {
                    timestamp: row.get(0)?,
                    event_type: row.get(1)?,
                    session_id: row.get(2)?,
                    computer_name: row.get(3)?,
                    payload: serde_json::from_str(&payload_str).unwrap_or(serde_json::Value::Null),
                })
            })
            .map_err(|e| format!("Failed to query session events: {e}"))?
            .filter_map(|r| r.ok())
            .collect();

        Ok(events)
    }

    /// Get a summary of the current session.
    pub fn get_session_summary(&self) -> Result<SessionSummary, String> {
        let events = self.query_session_events()?;
        let computer_name = self.get_computer_name()?;

        let mut start_time = String::new();
        let mut ps_count = 0u32;
        let mut fix_count = 0u32;
        let mut health_count = 0u32;
        let mut health_passed = 0u32;
        let mut health_failed = 0u32;

        for event in &events {
            match event.event_type.as_str() {
                "session_start" => start_time = event.timestamp.clone(),
                "ps_command" => ps_count += 1,
                "fix_applied" => fix_count += 1,
                "health_snapshot" => {
                    health_count += 1;
                    if let Ok(payload) = serde_json::from_value::<HealthSnapshotPayload>(event.payload.clone()) {
                        health_passed = payload.passed;
                        health_failed = payload.failed;
                    }
                }
                _ => {}
            }
        }

        Ok(SessionSummary {
            computer_name,
            session_start: start_time,
            total_ps_commands: ps_count,
            total_fixes_applied: fix_count,
            total_health_snapshots: health_count,
            health_passed,
            health_failed,
            total_events: events.len() as u32,
        })
    }
}

// ─── Session Summary ──────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionSummary {
    pub computer_name: String,
    pub session_start: String,
    pub total_ps_commands: u32,
    pub total_fixes_applied: u32,
    pub total_health_snapshots: u32,
    pub health_passed: u32,
    pub health_failed: u32,
    pub total_events: u32,
}

// ─── Report Generation ────────────────────────────────────────

/// Generate a standalone HTML report from session events.
pub fn generate_html_report(events: &[SessionEvent], summary: &SessionSummary) -> Result<String, String> {
    let mut sections = String::new();

    // ── Header ──
    sections.push_str(&format!(
        r#"<div class="header">
            <h1>🛡️ ShiroScout Session Report</h1>
            <div class="meta">
                <span>PC: <strong>{}</strong></span>
                <span>Session: <strong>{}</strong></span>
                <span>Events: <strong>{}</strong></span>
            </div>
        </div>"#,
        html_escape(&summary.computer_name),
        html_escape(&summary.session_start),
        summary.total_events,
    ));

    // ── Summary Stats ──
    sections.push_str(&format!(
        r#"<div class="stats">
            <div class="stat-card">📟 {} PS Commands</div>
            <div class="stat-card">🔧 {} Fixes Applied</div>
            <div class="stat-card">✅ {} / {} Health Checks Passed</div>
        </div>"#,
        summary.total_ps_commands,
        summary.total_fixes_applied,
        summary.health_passed,
        summary.health_passed + summary.health_failed,
    ));

    // ── System Configuration ──
    for event in events {
        if event.event_type == "system_snapshot" {
            if let Ok(payload) = serde_json::from_value::<SystemSnapshotPayload>(event.payload.clone()) {
                sections.push_str(r#"<h2>📋 System Configuration</h2><table class="kv">"#);
                sections.push_str(&kv_row("OS", &payload.os_name));
                sections.push_str(&kv_row("OS Version", &payload.os_version));
                sections.push_str(&kv_row("Architecture", &payload.os_arch));
                sections.push_str(&kv_row("CPU", &format!("{} ({} cores, {} threads)", payload.cpu_name, payload.cpu_cores, payload.cpu_threads)));
                sections.push_str(&kv_row("CPU Usage", &format!("{:.1}%", payload.cpu_use_pct)));
                sections.push_str(&kv_row("RAM", &format!("{:.1} GB / {:.1} GB used", payload.used_ram_gb, payload.total_ram_gb)));
                sections.push_str(&kv_row("GPU", &payload.gpu_name));
                sections.push_str(&kv_row("GPU VRAM", &format!("{} MB", payload.gpu_vram_mb)));
                sections.push_str(&kv_row("Disk", &format!("{:.1} GB / {:.1} GB used", payload.disk_used_gb, payload.disk_total_gb)));
                sections.push_str(&kv_row("BIOS", &format!("{} ({})", payload.bios_ver, payload.bios_date)));
                sections.push_str(&kv_row("IP Address", &payload.ipv4));
                sections.push_str(&kv_row("MAC Address", &payload.mac));
                sections.push_str(&kv_row("Uptime", &payload.uptime));
                sections.push_str("</table>");
            }
            break;
        }
    }

    // ── Health Snapshots ──
    for event in events {
        if event.event_type == "health_snapshot" {
            if let Ok(payload) = serde_json::from_value::<HealthSnapshotPayload>(event.payload.clone()) {
                sections.push_str(&format!(
                    r#"<h2>🏥 Desktop Health — Full Diagnostic Scan</h2>
                    <p class="timestamp">Snapshot taken at {} — {} total checks · <strong style="color:#3fb950">{} passed</strong> · <strong style="color:#f85149">{} failed</strong></p>
                    <table class="health">
                    <tr><th>Status</th><th>Check Name</th><th>Result</th><th>Category</th></tr>"#,
                    html_escape(&event.timestamp),
                    payload.passed + payload.failed,
                    payload.passed,
                    payload.failed,
                ));

                for finding in &payload.findings {
                    let (icon, sev_label, sev_color) = if finding.passed {
                        ("🟢", "PASS", "#3fb950")
                    } else if finding.severity == "L2" {
                        ("🟡", "CAUTION", "#d29922")
                    } else if finding.severity == "L3" {
                        ("🔴", "WARNING", "#f85149")
                    } else {
                        ("🔴", "FAIL", "#f85149")
                    };
                    let row_class = if finding.passed { "pass" } else { "fail" };
                    let desc = if finding.description.is_empty() {
                        String::new()
                    } else {
                        format!(r#"<div class="hint">{}</div>"#, html_escape(&finding.description))
                    };
                    let arrow = if finding.passed { "✓" } else { "→" };
                    sections.push_str(&format!(
                        r#"<tr class="{}"><td class="icon">{}</td><td class="title">{}<span class="sev-badge" style="color:{}">{}</span>{}</td><td class="value">{}{} {}</td><td class="category">{}</td></tr>"#,
                        row_class,
                        icon,
                        html_escape(&finding.title),
                        sev_color,
                        sev_label,
                        desc,
                        html_escape(&finding.current_value),
                        arrow,
                        html_escape(&finding.recommended_value),
                        html_escape(&finding.category),
                    ));
                }
                sections.push_str("</table>");
            }
        }
    }

    // ── Activity Log ──
    if summary.total_ps_commands > 0 {
        sections.push_str(&format!(
            r#"<h2>📜 Activity Log ({} commands)</h2>
            <table class="activity">
            <tr><th>Time</th><th>Command</th><th>Result</th><th>Duration</th></tr>"#,
            summary.total_ps_commands,
        ));

        for event in events {
            if event.event_type == "ps_command" {
                if let Ok(payload) = serde_json::from_value::<PsCommandPayload>(event.payload.clone()) {
                    let time = &event.timestamp[11..23]; // HH:MM:SS.mmm
                    let status_icon = if payload.success { "✅" } else { "❌" };
                    let cmd_display = if payload.command.len() > 80 {
                        format!("{}…", &payload.command[..80])
                    } else {
                        payload.command.clone()
                    };
                    let page_label = if payload.page.is_empty() { String::new() } else { format!(r#" <span class="page-badge">{}</span>"#, html_escape(&payload.page)) };
                    sections.push_str(&format!(
                        r#"<tr class="{}"><td>{}</td><td><code>{}</code>{}</td><td>{}</td><td>{}ms</td></tr>"#,
                        if payload.success { "ok" } else { "err" },
                        html_escape(time),
                        html_escape(&cmd_display),
                        page_label,
                        status_icon,
                        payload.duration_ms,
                    ));
                }
            }
        }
        sections.push_str("</table>");
    }

    // ── Fixes Applied ──
    if summary.total_fixes_applied > 0 {
        sections.push_str(&format!(
            r#"<h2>🔧 Fixes Applied ({})</h2><table class="activity">
            <tr><th>Time</th><th>Fix</th><th>Result</th><th>Duration</th></tr>"#,
            summary.total_fixes_applied,
        ));

        for event in events {
            if event.event_type == "fix_applied" {
                if let Ok(payload) = serde_json::from_value::<FixAppliedPayload>(event.payload.clone()) {
                    let time = &event.timestamp[11..23];
                    let status_icon = if payload.success { "✅" } else { "❌" };
                    sections.push_str(&format!(
                        r#"<tr class="{}"><td>{}</td><td><code>{}</code></td><td>{}</td><td>{}ms</td></tr>"#,
                        if payload.success { "ok" } else { "err" },
                        html_escape(time),
                        html_escape(&payload.fix_id),
                        status_icon,
                        payload.duration_ms,
                    ));
                }
            }
        }
        sections.push_str("</table>");
    }

    // ── Wrap in full HTML document ──
    let html = format!(
        r#"<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>ShiroScout Session Report - {}</title>
<style>
* {{ margin: 0; padding: 0; box-sizing: border-box; }}
body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f1117; color: #e1e4e8; padding: 2rem; max-width: 1200px; margin: 0 auto; }}
h1 {{ font-size: 1.8rem; margin-bottom: 0.5rem; color: #58a6ff; }}
h2 {{ font-size: 1.3rem; margin: 2rem 0 1rem; padding-bottom: 0.5rem; border-bottom: 1px solid #30363d; color: #f0f6fc; }}
.header {{ margin-bottom: 1.5rem; }}
.meta {{ display: flex; gap: 2rem; color: #8b949e; font-size: 0.9rem; }}
.meta strong {{ color: #e1e4e8; }}
.stats {{ display: flex; gap: 1rem; margin: 1.5rem 0; flex-wrap: wrap; }}
.stat-card {{ background: #161b22; border: 1px solid #30363d; border-radius: 8px; padding: 1rem 1.5rem; font-size: 1rem; color: #f0f6fc; }}
.timestamp {{ color: #8b949e; font-size: 0.85rem; margin-bottom: 0.5rem; }}
table {{ width: 100%; border-collapse: collapse; margin-bottom: 1rem; }}
table.kv td {{ padding: 0.4rem 0.8rem; border-bottom: 1px solid #21262d; }}
table.kv td:first-child {{ color: #8b949e; width: 200px; font-weight: 500; }}
table.kv td:last-child {{ color: #e1e4e8; }}
table.health td {{ padding: 0.5rem 0.8rem; border-bottom: 1px solid #21262d; }}
table.health tr.pass td {{ color: #3fb950; }}
table.health tr.fail td {{ color: #f85149; }}
table.health td.icon {{ width: 30px; text-align: center; font-size: 1.1rem; }}
table.health td.title {{ font-weight: 500; padding-right: 1rem; }}
table.health td.title .sev-badge {{ display: inline-block; margin-left: 6px; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; border: 1px solid currentColor; border-radius: 3px; padding: 0 4px; opacity: 0.8; }}
table.health td.title .hint {{ font-size: 0.75rem; color: #8b949e; font-weight: 400; margin-top: 2px; }}
table.health td.value {{ color: #e1e4e8; font-family: 'Cascadia Code', 'Fira Code', monospace; font-size: 0.85rem; white-space: nowrap; }}
table.health td.category {{ color: #484f58; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.03em; }}
table.health th {{ text-align: left; padding: 0.5rem 0.8rem; border-bottom: 2px solid #30363d; color: #8b949e; font-weight: 600; font-size: 0.8rem; text-transform: uppercase; }}
table.activity th {{ text-align: left; padding: 0.5rem 0.8rem; border-bottom: 2px solid #30363d; color: #8b949e; font-weight: 600; font-size: 0.85rem; text-transform: uppercase; }}
table.activity td {{ padding: 0.4rem 0.8rem; border-bottom: 1px solid #21262d; font-size: 0.9rem; }}
table.activity tr.ok td {{ color: #e1e4e8; }}
table.activity tr.err td {{ color: #f85149; }}
table.activity code {{ font-family: 'Cascadia Code', 'Fira Code', monospace; font-size: 0.85rem; color: #79c0ff; }}
.footer {{ margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #30363d; color: #8b949e; font-size: 0.8rem; text-align: center; }}
@media print {{ body {{ background: white; color: black; }} h1 {{ color: #0366d6; }} table.activity th {{ color: #586069; }} table.kv td:first-child {{ color: #586069; }} .stat-card {{ background: #f6f8fa; border-color: #d1d5da; }} }}
</style>
</head>
<body>
{}
<div class="footer">Generated by ShiroScout on {}</div>
</body>
</html>"#,
        html_escape(&summary.computer_name),
        sections,
        Local::now().format("%Y-%m-%d %H:%M:%S"),
    );

    Ok(html)
}

/// Generate a JSON report from session events.
pub fn generate_json_report(events: &[SessionEvent], summary: &SessionSummary) -> Result<String, String> {
    #[derive(Serialize)]
    struct JsonReport<'a> {
        report_type: &'a str,
        generated_at: String,
        summary: &'a SessionSummary,
        events: &'a [SessionEvent],
    }

    let report = JsonReport {
        report_type: "shiroscout_session_report",
        generated_at: Local::now().format("%Y-%m-%dT%H:%M:%S%.3f").to_string(),
        summary,
        events,
    };

    serde_json::to_string_pretty(&report)
        .map_err(|e| format!("Failed to serialize JSON report: {e}"))
}

// ─── Helpers ──────────────────────────────────────────────────

fn html_escape(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn kv_row(key: &str, value: &str) -> String {
    format!("<tr><td>{}</td><td>{}</td></tr>", html_escape(key), html_escape(value))
}

/// Generate a simple UUID v4 (no external dependency needed).
fn uuid_v4() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let nanos = now.as_nanos();
    // Use lower 64 bits for the UUID
    let low = nanos as u64;
    let high = (nanos >> 64) as u64;
    let time_low = (low & 0xFFFFFFFF) as u32;
    let time_mid = ((low >> 32) & 0xFFFF) as u16;
    let time_hi_and_version = (((low >> 48) & 0x0FFF) as u16) | 0x4000;
    let clock_seq_hi_and_reserved = (((high >> 48) & 0x3FFF) as u16) | 0x8000;
    let node_low = (high & 0xFFFFFFFF) as u32;
    let node_high = ((high >> 32) & 0xFFFF) as u16;
    format!(
        "{:08x}-{:04x}-{:04x}-{:04x}-{:04x}{:08x}",
        time_low,
        time_mid,
        time_hi_and_version,
        clock_seq_hi_and_reserved,
        node_high,
        node_low,
    )
}

// ─── Tests ────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn create_test_recorder() -> (SessionRecorder, std::path::PathBuf) {
        use std::sync::atomic::{AtomicU32, Ordering};
        static COUNTER: AtomicU32 = AtomicU32::new(0);
        let pid = std::process::id();
        let counter = COUNTER.fetch_add(1, Ordering::SeqCst);
        let dir = std::env::temp_dir().join(format!("shiroscout-session-test-{pid}-{counter}"));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let recorder = SessionRecorder::new(dir.clone());
        (recorder, dir)
    }

    #[test]
    fn test_start_session() {
        let (recorder, dir) = create_test_recorder();
        let sid = recorder.start_session("PC-001", "10.0.22631", "Windows 11 Pro", "tech1", "WORKGROUP", "Dell", "Latitude 5420", "ABC123").unwrap();
        assert!(!sid.is_empty());
        assert_eq!(recorder.get_session_id().unwrap(), sid);
        assert_eq!(recorder.get_computer_name().unwrap(), "PC-001");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_record_ps_command() {
        let (recorder, dir) = create_test_recorder();
        recorder.start_session("PC-001", "10.0.22631", "Windows 11 Pro", "tech1", "WORKGROUP", "Dell", "Latitude 5420", "ABC123").unwrap();

        recorder.record_ps_command(&PsCommandPayload {
            command: "Get-Process".to_string(),
            command_truncated: "Get-Process".to_string(),
            duration_ms: 150,
            exit_code: 0,
            success: true,
            output_summary: "Process list retrieved".to_string(),
            page: "dashboard".to_string(),
        }).unwrap();

        let events = recorder.query_session_events().unwrap();
        assert_eq!(events.len(), 2); // session_start + ps_command
        assert_eq!(events[1].event_type, "ps_command");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_record_health_snapshot() {
        let (recorder, dir) = create_test_recorder();
        recorder.start_session("PC-001", "10.0.22631", "Windows 11 Pro", "tech1", "WORKGROUP", "Dell", "Latitude 5420", "ABC123").unwrap();

        recorder.record_health_snapshot(&HealthSnapshotPayload {
            total_checks: 14,
            passed: 12,
            failed: 2,
            findings: vec![
                HealthFindingPayload {
                    category: "SECURITY".to_string(),
                    title: "Firewall".to_string(),
                    description: "Firewall is active".to_string(),
                    severity: "L1".to_string(),
                    current_value: "On".to_string(),
                    recommended_value: "On".to_string(),
                    passed: true,
                },
                HealthFindingPayload {
                    category: "SECURITY".to_string(),
                    title: "BitLocker".to_string(),
                    description: "BitLocker is not enabled".to_string(),
                    severity: "L2".to_string(),
                    current_value: "Off".to_string(),
                    recommended_value: "On".to_string(),
                    passed: false,
                },
            ],
        }).unwrap();

        let events = recorder.query_session_events().unwrap();
        assert_eq!(events.len(), 2);
        assert_eq!(events[1].event_type, "health_snapshot");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_record_system_snapshot() {
        let (recorder, dir) = create_test_recorder();
        recorder.start_session("PC-001", "10.0.22631", "Windows 11 Pro", "tech1", "WORKGROUP", "Dell", "Latitude 5420", "ABC123").unwrap();

        recorder.record_system_snapshot(&SystemSnapshotPayload {
            cpu_name: "Intel Core i7-12700K".to_string(),
            cpu_cores: 12,
            cpu_threads: 20,
            cpu_use_pct: 15.5,
            total_ram_gb: 32.0,
            used_ram_gb: 12.5,
            gpu_name: "NVIDIA RTX 3070".to_string(),
            gpu_vram_mb: 8192,
            disk_total_gb: 512.0,
            disk_used_gb: 278.0,
            os_name: "Windows 11 Pro".to_string(),
            os_version: "10.0.22631".to_string(),
            os_arch: "64-bit".to_string(),
            bios_ver: "1.14.0".to_string(),
            bios_date: "2024-03-15".to_string(),
            ipv4: "192.168.1.100".to_string(),
            mac: "00:1A:2B:3C:4D:5E".to_string(),
            uptime: "2 days 4 hours".to_string(),
        }).unwrap();

        let events = recorder.query_session_events().unwrap();
        assert_eq!(events.len(), 2);
        assert_eq!(events[1].event_type, "system_snapshot");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_record_fix_applied() {
        let (recorder, dir) = create_test_recorder();
        recorder.start_session("PC-001", "10.0.22631", "Windows 11 Pro", "tech1", "WORKGROUP", "Dell", "Latitude 5420", "ABC123").unwrap();

        recorder.record_fix_applied(&FixAppliedPayload {
            fix_id: "enable_firewall".to_string(),
            command: "Set-NetFirewallProfile -All -Enabled True".to_string(),
            description: "Enable Windows Firewall".to_string(),
            success: true,
            duration_ms: 1200,
            output_summary: "Firewall enabled successfully".to_string(),
        }).unwrap();

        let events = recorder.query_session_events().unwrap();
        assert_eq!(events.len(), 2);
        assert_eq!(events[1].event_type, "fix_applied");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_get_session_summary() {
        let (recorder, dir) = create_test_recorder();
        recorder.start_session("PC-001", "10.0.22631", "Windows 11 Pro", "tech1", "WORKGROUP", "Dell", "Latitude 5420", "ABC123").unwrap();

        recorder.record_ps_command(&PsCommandPayload {
            command: "Get-Process".to_string(),
            command_truncated: "Get-Process".to_string(),
            duration_ms: 150,
            exit_code: 0,
            success: true,
            output_summary: "Process list retrieved".to_string(),
            page: "dashboard".to_string(),
        }).unwrap();

        recorder.record_health_snapshot(&HealthSnapshotPayload {
            total_checks: 14,
            passed: 12,
            failed: 2,
            findings: vec![],
        }).unwrap();

        let summary = recorder.get_session_summary().unwrap();
        assert_eq!(summary.computer_name, "PC-001");
        assert_eq!(summary.total_ps_commands, 1);
        assert_eq!(summary.total_health_snapshots, 1);
        assert_eq!(summary.health_passed, 12);
        assert_eq!(summary.health_failed, 2);
        assert!(!summary.session_start.is_empty());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_html_report_generation() {
        let (recorder, dir) = create_test_recorder();
        recorder.start_session("PC-001", "10.0.22631", "Windows 11 Pro", "tech1", "WORKGROUP", "Dell", "Latitude 5420", "ABC123").unwrap();

        recorder.record_ps_command(&PsCommandPayload {
            command: "Get-Process".to_string(),
            command_truncated: "Get-Process".to_string(),
            duration_ms: 150,
            exit_code: 0,
            success: true,
            output_summary: "Process list retrieved".to_string(),
            page: "dashboard".to_string(),
        }).unwrap();

        let events = recorder.query_session_events().unwrap();
        let summary = recorder.get_session_summary().unwrap();
        let html = generate_html_report(&events, &summary).unwrap();

        assert!(html.contains("ShiroScout Session Report"));
        assert!(html.contains("PC-001"));
        assert!(html.contains("Get-Process"));
        assert!(html.contains("<!DOCTYPE html>"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_json_report_generation() {
        let (recorder, dir) = create_test_recorder();
        recorder.start_session("PC-001", "10.0.22631", "Windows 11 Pro", "tech1", "WORKGROUP", "Dell", "Latitude 5420", "ABC123").unwrap();

        let events = recorder.query_session_events().unwrap();
        let summary = recorder.get_session_summary().unwrap();
        let json = generate_json_report(&events, &summary).unwrap();

        assert!(json.contains("shiroscout_session_report"));
        assert!(json.contains("PC-001"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_error_before_session_start() {
        let (recorder, dir) = create_test_recorder();
        let result = recorder.record_ps_command(&PsCommandPayload {
            command: "Get-Process".to_string(),
            command_truncated: "Get-Process".to_string(),
            duration_ms: 150,
            exit_code: 0,
            success: true,
            output_summary: "".to_string(),
            page: "test".to_string(),
        });
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Session not started"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_html_escape() {
        assert_eq!(html_escape("<script>"), "&lt;script&gt;");
        assert_eq!(html_escape("a & b"), "a &amp; b");
        assert_eq!(html_escape("\"quote\""), "&quot;quote&quot;");
        assert_eq!(html_escape("'single'"), "&#39;single&#39;");
    }





    #[test]
    fn test_uuid_v4_format() {
        let uuid = uuid_v4();
        assert_eq!(uuid.len(), 36);
        assert_eq!(uuid.chars().filter(|&c| c == '-').count(), 4);
        // Check version nibble (4xxx)
        assert_eq!(&uuid[14..15], "4");
    }

}
