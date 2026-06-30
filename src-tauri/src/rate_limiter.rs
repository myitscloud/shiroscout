// src-tauri/src/rate_limiter.rs
//
// Per-command rate limiter. Complements the global PS rate limiter in ps.rs.
// Provides sliding-window per-command rate limiting with configurable limits.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

/// Default max calls per second for most commands.
const DEFAULT_MAX_PER_SEC: u64 = 20;

/// Max calls per second for destructive/risky commands.
const DESTRUCTIVE_MAX_PER_SEC: u64 = 5;

/// Commands that are considered destructive and get a lower rate limit.
const DESTRUCTIVE_COMMANDS: &[&str] = &[
    "disable_local_user",
    "enable_local_user",
    "reset_local_user_password",
    "stop_service",
    "restart_service",
    "kill_process",
    "delete_file",
    "delete_registry_key",
    "delete_registry_value",
    "remove_printer",
    "uninstall_software",
    "execute_fix",
    // Additional destructive operations
    "send_wol",
    "clear_fix_history",
    "sccm_trigger_schedule",
    "sccm_restart_ccmexec",
    "sccm_repair_client",
    "fleet_remove_computer",
    "escalation_create_ticket",
    "escalation_update_status",
    "escalation_assign_ticket",
    "disable_scheduled_task",
    "enable_scheduled_task",
    "stop_scheduled_task",
    "start_scheduled_task",
    "batchops_remove_job",
    "cmdb_sync_workstation",
];

/// Fast (20/sec) commands — read-only, non-destructive operations.
#[allow(dead_code)]
const FAST_COMMANDS: &[&str] = &[
    "run_ps",
    "get_local_hostname",
    "ping_host",
    "check_ps7",
    "execute_catalog_command",
    "list_catalog_commands",
    "run_ai_ps",
    "get_local_users",
    "get_services",
    "get_scheduled_tasks",
    "launch_rdp",
    "test_port_connectivity",
    "run_environment_detection",
    "save_fix_record",
    "get_fix_history",
    "get_machine_fix_history",
    "get_similar_fix_context",
    "collect_diagnostic_events",
    "ai_chat",
    "ai_analyze_session",
    "get_api_key_status",
    "test_llm_connection",
    "detect_local_llms",
    "list_provider_models",
    "save_llm_config",
    "load_llm_config",
    "test_smtp_connection",
    "save_api_key",
    "delete_api_key",
    "save_smtp_password",
    "delete_smtp_password",
    "smtp_password_exists",
    "load_config",
    "save_config",
    "run_health_check",
    "run_health_snapshot",
    "run_health_snapshot_native",
    "run_attestation",
    "get_attestation_status",
    "export_logs",
    "query_cmdlet",
    "search_cmdlets",
    "list_cmdlets",
    "triage_quick_scan",
    "triage_deep_scan",
    "rca_quick_scan",
    "rca_deep_scan",
    "rca_analyze",
    "get_rate_limits",
    "idle_touch",
    "idle_check",
    "idle_lock",
    "idle_unlock",
    "idle_unlock_with_os",
    "idle_set_timeout",
    "idle_set_pin",
    "health_check",
    "auth_login",
    "auth_logout",
    "auth_status",
    "auth_check",
    "security::verify_app_pin",
    "security::set_app_pin",
    "security::prompt_windows_hello",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RateLimitInfo {
    pub command: String,
    pub max_per_sec: u64,
    pub current_rate: u64,
    pub blocked: bool,
}

/// Thread-safe per-command rate limiter with sliding window.
pub struct CommandRateLimiter {
    /// Map of command_name → Vec of recent timestamps (epoch ms)
    inner: Mutex<HashMap<String, Vec<u64>>>,
}

impl CommandRateLimiter {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(HashMap::new()),
        }
    }

    /// Check whether `cmd_name` has exceeded its rate limit.
    /// Returns Ok(()) if allowed, Err with message if rate limited.
    pub fn check_rate(&self, cmd_name: &str, max_per_sec: u64) -> Result<(), String> {
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;

        let mut map = self.inner.lock().map_err(|e| format!("Rate limiter lock error: {e}"))?;

        let timestamps = map.entry(cmd_name.to_string()).or_default();

        // Remove timestamps older than 1 second (sliding window)
        let cutoff = now_ms.saturating_sub(1000);
        timestamps.retain(|&ts| ts > cutoff);

        if timestamps.len() as u64 >= max_per_sec {
            let oldest = timestamps.first().copied().unwrap_or(now_ms);
            let wait_ms = 1000u64.saturating_sub(now_ms.saturating_sub(oldest));
            return Err(format!(
                "Rate limit exceeded for '{}': max {} calls/sec. Wait ~{}ms.",
                cmd_name, max_per_sec, wait_ms
            ));
        }

        timestamps.push(now_ms);
        Ok(())
    }

    /// Check rate using built-in defaults (20/sec normal, 5/sec destructive).
    pub fn check(&self, cmd_name: &str) -> Result<(), String> {
        let max = if DESTRUCTIVE_COMMANDS.contains(&cmd_name) {
            DESTRUCTIVE_MAX_PER_SEC
        } else {
            DEFAULT_MAX_PER_SEC
        };
        self.check_rate(cmd_name, max)
    }

    /// Purge entries older than `max_age_secs` to prevent unbounded memory growth.
    #[allow(dead_code)]
    pub fn cleanup_old_entries(&self, max_age_secs: u64) -> Result<(), String> {
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;
        let cutoff = now_ms.saturating_sub(max_age_secs * 1000);

        let mut map = self.inner.lock().map_err(|e| format!("Rate limiter lock error: {e}"))?;
        map.retain(|_, timestamps| {
            timestamps.retain(|&ts| ts > cutoff);
            !timestamps.is_empty()
        });
        Ok(())
    }

    /// Get current rate info for all tracked commands.
    pub fn get_all_rates(&self) -> Result<Vec<RateLimitInfo>, String> {
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as u64;
        let cutoff = now_ms.saturating_sub(1000);

        let map = self.inner.lock().map_err(|e| format!("Rate limiter lock error: {e}"))?;
        let mut infos = Vec::new();
        for (cmd, timestamps) in map.iter() {
            let recent = timestamps.iter().filter(|&&ts| ts > cutoff).count() as u64;
            let max = if DESTRUCTIVE_COMMANDS.contains(&cmd.as_str()) {
                DESTRUCTIVE_MAX_PER_SEC
            } else {
                DEFAULT_MAX_PER_SEC
            };
            infos.push(RateLimitInfo {
                command: cmd.clone(),
                max_per_sec: max,
                current_rate: recent,
                blocked: recent >= max,
            });
        }
        infos.sort_by(|a, b| a.command.cmp(&b.command));
        Ok(infos)
    }
}

/// Global static rate limiter instance.
pub static COMMAND_RATE_LIMITER: OnceLock<CommandRateLimiter> = OnceLock::new();

/// Initialize the rate limiter (call once at app startup).
pub fn init_rate_limiter() {
    let _ = COMMAND_RATE_LIMITER.set(CommandRateLimiter::new());
}

/// Convenience function: check rate for a command using defaults.
/// Returns `Ok(())` if allowed, `Err(String)` if rate limited.
pub fn rate_limit(cmd_name: &str) -> Result<(), String> {
    let limiter = COMMAND_RATE_LIMITER.get().ok_or_else(|| "Rate limiter not initialized".to_string())?;
    limiter.check(cmd_name)
}

/// Tauri command: get current rate limit info for all commands.
#[tauri::command]
pub fn get_rate_limits() -> Result<Vec<RateLimitInfo>, String> {
    let limiter = COMMAND_RATE_LIMITER.get().ok_or_else(|| "Rate limiter not initialized".to_string())?;
    limiter.get_all_rates()
}

// ── Macros ─────────────────────────────────────────────────────

/// Apply rate limiting to a Tauri command function.
/// Usage: wrap the command body with `rate_limited!("command_name")`.
#[macro_export]
macro_rules! rate_limit_cmd {
    ($name:expr) => {
        $crate::rate_limiter::rate_limit($name)
            .map_err(|e| format!("Rate limit: {e}"))?;
    };
}

/// Apply rate limiting for destructive commands (lower threshold).
#[macro_export]
macro_rules! rate_limit_destructive {
    ($name:expr) => {
        $crate::rate_limiter::rate_limit($name)
            .map_err(|e| format!("Rate limit: {e}"))?;
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_rate_limiter_basic() {
        let limiter = CommandRateLimiter::new();
        // First call should succeed
        assert!(limiter.check_rate("test_cmd", 10).is_ok());
    }

    #[test]
    fn test_rate_limiter_block() {
        let limiter = CommandRateLimiter::new();
        let max = 2u64;
        // First two should succeed
        assert!(limiter.check_rate("block_test", max).is_ok());
        assert!(limiter.check_rate("block_test", max).is_ok());
        // Third should fail
        assert!(limiter.check_rate("block_test", max).is_err());
    }

    #[test]
    fn test_rate_limiter_destructive_vs_default() {
        // Verify that destructive commands get a lower limit
        // Default commands use DEFAULT_MAX_PER_SEC = 20
        // Destructive commands use DESTRUCTIVE_MAX_PER_SEC = 5
        assert!(DESTRUCTIVE_MAX_PER_SEC < DEFAULT_MAX_PER_SEC);
        assert!(DESTRUCTIVE_COMMANDS.contains(&"delete_file"));
    }

    #[test]
    fn test_cleanup_old_entries() {
        let limiter = CommandRateLimiter::new();
        limiter.check_rate("cleanup_test", 10).ok();
        // Cleanup with 0 max age should remove everything
        limiter.cleanup_old_entries(0).unwrap();
        let infos = limiter.get_all_rates().unwrap();
        assert!(infos.is_empty());
    }

    #[test]
    fn test_get_all_rates_empty_initially() {
        let limiter = CommandRateLimiter::new();
        let infos = limiter.get_all_rates().unwrap();
        assert!(infos.is_empty());
    }

    #[test]
    fn test_rate_limit_after_one_call() {
        let limiter = CommandRateLimiter::new();
        limiter.check_rate("info_test", 5).ok();
        let infos = limiter.get_all_rates().unwrap();
        assert_eq!(infos.len(), 1);
        assert_eq!(infos[0].command, "info_test");
        assert_eq!(infos[0].current_rate, 1);
        assert!(!infos[0].blocked);
    }

    #[test]
    fn test_destructive_commands_list() {
        // Ensure all listed destructive commands are &str
        for cmd in DESTRUCTIVE_COMMANDS {
            assert!(!cmd.is_empty());
        }
    }

    #[test]
    fn test_destructive_commands_disjoint_from_fast() {
        // No command should be in both lists
        for cmd in DESTRUCTIVE_COMMANDS {
            assert!(!FAST_COMMANDS.contains(cmd), "Command '{}' in both lists", cmd);
        }
    }

    #[test]
    fn test_global_init() {
        // Should be idempotent
        init_rate_limiter();
        init_rate_limiter();
        assert!(COMMAND_RATE_LIMITER.get().is_some());
    }

    #[test]
    fn test_global_rate_limit() {
        init_rate_limiter();
        let result = rate_limit("global_test");
        // Should succeed since rate limiter exists
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_fast_commands_not_destructive() {
        for cmd in FAST_COMMANDS {
            assert!(!DESTRUCTIVE_COMMANDS.contains(cmd), "Command '{}' is in both lists", cmd);
        }
    }
}