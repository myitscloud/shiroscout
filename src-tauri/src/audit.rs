// src-tauri/src/audit.rs
// Enterprise audit logging for destructive operations.
//
// Every destructive Tauri command (user disable, service stop, registry write,
// file delete, etc.) MUST call `log_audit_event` before executing.
//
// Audit logs are written to:
//   %APPDATA%/ShiroScout/audit/YYYY-MM-DD.jsonl
//
// Each line is a JSON object with timestamp, user, command, target, and result.
// Logs are rotated daily and retained for 90 days.

use chrono::Local;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;


// ─── Audit Event ──────────────────────────────────────────────

/// Severity level of an audit event.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum AuditSeverity {
    /// Informational — read-only operations, config changes
    Info,
    /// Warning — potentially risky operations (e.g. service restart)
    Warning,
    /// Critical — destructive operations (e.g. user disable, file delete)
    Critical,
}

impl std::fmt::Display for AuditSeverity {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AuditSeverity::Info => write!(f, "info"),
            AuditSeverity::Warning => write!(f, "warning"),
            AuditSeverity::Critical => write!(f, "critical"),
        }
    }
}

/// A single audit log entry.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditEvent {
    /// ISO 8601 timestamp of the event
    pub timestamp: String,
    /// Severity level
    pub severity: String,
    /// Tauri command name (e.g. "disable_local_user")
    pub command: String,
    /// Human-readable description of what was done
    pub action: String,
    /// Target resource (e.g. username, service name, file path)
    pub target: String,
    /// Result: "success" | "failure" | "blocked"
    pub result: String,
    /// Error message if result is "failure" or "blocked"
    pub error: Option<String>,
    /// Duration of the operation in milliseconds
    pub duration_ms: u64,
    /// Source IP or identifier (always "local" for desktop app)
    pub source: String,
}

// ─── Audit Logger ─────────────────────────────────────────────

/// Thread-safe audit logger that writes to daily JSONL files.
pub struct AuditLogger {
    /// Path to the audit log directory
    log_dir: PathBuf,
    /// Current date string (YYYY-MM-DD) for rotation detection
    current_date: Mutex<String>,
    /// Cached file handle (reopened on date change)
    #[expect(dead_code)]
    file: Mutex<Option<tokio::fs::File>>,
}

impl AuditLogger {
    /// Create a new AuditLogger that writes to `base_dir/audit/`.
    pub fn new(base_dir: PathBuf) -> Self {
        let audit_dir = base_dir.join("audit");
        // Ensure the audit directory exists
        std::fs::create_dir_all(&audit_dir).ok();
        let today = Local::now().format("%Y-%m-%d").to_string();

        Self {
            log_dir: audit_dir,
            current_date: Mutex::new(today),
            file: Mutex::new(None),
        }
    }

    /// Log an audit event synchronously (called from Tauri commands).
    /// Opens a new file handle each time to avoid holding locks across await points.
    pub fn log_event(&self, event: AuditEvent) {
        let today = Local::now().format("%Y-%m-%d").to_string();
        let log_path = self.log_dir.join(format!("{}.jsonl", today));

        let json = match serde_json::to_string(&event) {
            Ok(j) => j,
            Err(e) => {
                eprintln!("[AUDIT] Failed to serialize audit event: {e}");
                return;
            }
        };

        // Write synchronously to avoid async lifetime issues
        use std::io::Write;
        match std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&log_path)
        {
            Ok(mut file) => {
                if let Err(e) = writeln!(file, "{}", json) {
                    eprintln!("[AUDIT] Failed to write audit log: {e}");
                }
            }
            Err(e) => {
                eprintln!("[AUDIT] Failed to open audit log file: {e}");
            }
        }

        // Update current date
        if let Ok(mut date) = self.current_date.lock() {
            *date = today;
        }
    }

    /// Convenience method to create and log an audit event in one call.
    #[expect(clippy::too_many_arguments)]
    pub fn record(
        &self,
        severity: AuditSeverity,
        command: &str,
        action: &str,
        target: &str,
        result: &str,
        error: Option<String>,
        duration_ms: u64,
    ) {
        let event = AuditEvent {
            timestamp: Local::now().format("%Y-%m-%dT%H:%M:%S%.3f").to_string(),
            severity: severity.to_string(),
            command: command.to_string(),
            action: action.to_string(),
            target: target.to_string(),
            result: result.to_string(),
            error,
            duration_ms,
            source: "local".to_string(),
        };
        self.log_event(event);
    }

    /// Clean up audit logs older than `retention_days` (default: 90).
    #[allow(dead_code)]
    pub fn cleanup_old_logs(&self, retention_days: u64) {
        let cutoff = Local::now() - chrono::Duration::days(retention_days as i64);
        let cutoff_str = cutoff.format("%Y-%m-%d").to_string();

        if let Ok(entries) = std::fs::read_dir(&self.log_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if let Some(stem) = path.file_stem() {
                    let date_str = stem.to_string_lossy();
                    // Only match YYYY-MM-DD format files
                    if date_str.len() == 10
                        && date_str.chars().filter(|&c| c == '-').count() == 2
                        && date_str.as_ref() < cutoff_str.as_str()
                    {
                        let _ = std::fs::remove_file(&path);
                    }
                }
            }
        }
    }
}

// ─── Tests ────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn test_audit_event_serialization() {
        let event = AuditEvent {
            timestamp: "2026-06-11T01:00:00.000".to_string(),
            severity: "critical".to_string(),
            command: "disable_local_user".to_string(),
            action: "Disabled local user account".to_string(),
            target: "jdoe".to_string(),
            result: "success".to_string(),
            error: None,
            duration_ms: 150,
            source: "local".to_string(),
        };
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("\"command\":\"disable_local_user\""));
        assert!(json.contains("\"target\":\"jdoe\""));
        assert!(json.contains("\"result\":\"success\""));

        // Round-trip
        let deserialized: AuditEvent = serde_json::from_str(&json).unwrap();
        assert_eq!(deserialized.command, event.command);
        assert_eq!(deserialized.target, event.target);
    }

    #[test]
    fn test_audit_logger_creates_file() {
        let dir = std::env::temp_dir().join("shiroscout-audit-test");
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();

        let logger = AuditLogger::new(dir.clone());
        logger.record(
            AuditSeverity::Info,
            "test_command",
            "Test audit entry",
            "test-target",
            "success",
            None,
            0,
        );

        // Check that a log file was created
        let today = Local::now().format("%Y-%m-%d").to_string();
        let log_path = dir.join("audit").join(format!("{}.jsonl", today));
        assert!(log_path.exists(), "Audit log file should exist");

        // Verify content
        let content = fs::read_to_string(&log_path).unwrap();
        assert!(content.contains("test_command"));
        assert!(content.contains("test-target"));

        // Cleanup
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn test_audit_severity_display() {
        assert_eq!(AuditSeverity::Info.to_string(), "info");
        assert_eq!(AuditSeverity::Warning.to_string(), "warning");
        assert_eq!(AuditSeverity::Critical.to_string(), "critical");
    }

    #[test]
    fn test_audit_event_with_error() {
        let event = AuditEvent {
            timestamp: "2026-06-11T01:00:00.000".to_string(),
            severity: "critical".to_string(),
            command: "delete_file".to_string(),
            action: "Deleted file".to_string(),
            target: "C:\\malware.exe".to_string(),
            result: "failure".to_string(),
            error: Some("Access denied".to_string()),
            duration_ms: 50,
            source: "local".to_string(),
        };
        let json = serde_json::to_string(&event).unwrap();
        assert!(json.contains("\"error\":\"Access denied\""));
    }

    #[test]
    fn test_cleanup_old_logs() {
        let dir = std::env::temp_dir().join("shiroscout-audit-cleanup-test");
        let _ = fs::remove_dir_all(&dir);
        let audit_dir = dir.join("audit");
        fs::create_dir_all(&audit_dir).unwrap();

        // Create an old log file (simulate 100 days ago)
        let old_date = (Local::now() - chrono::Duration::days(100))
            .format("%Y-%m-%d")
            .to_string();
        let old_path = audit_dir.join(format!("{}.jsonl", old_date));
        fs::write(&old_path, "old entry\n").unwrap();

        // Create a recent log file
        let today = Local::now().format("%Y-%m-%d").to_string();
        let recent_path = audit_dir.join(format!("{}.jsonl", today));
        fs::write(&recent_path, "recent entry\n").unwrap();

        let logger = AuditLogger::new(dir.clone());
        logger.cleanup_old_logs(90);

        // Old file should be deleted, recent should remain
        assert!(!old_path.exists(), "Old audit log should be cleaned up");
        assert!(recent_path.exists(), "Recent audit log should remain");

        // Cleanup
        let _ = fs::remove_dir_all(&dir);
    }
}
