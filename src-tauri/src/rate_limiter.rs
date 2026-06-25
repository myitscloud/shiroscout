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