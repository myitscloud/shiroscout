// src-tauri/src/idle_lock.rs
//
// Idle Session Lock — auto-locks the ShiroScout UI after a period of inactivity.
// Frontend calls idle_touch() on any user interaction.
// A background task checks every 5 seconds and auto-locks if idle timeout exceeded.
// Lock can be released by entering the correct PIN.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::Emitter;
use tauri::Manager;

/// Default idle timeout in seconds (10 minutes).
const DEFAULT_TIMEOUT_SECS: u64 = 600;

/// Default unlock PIN.
#[allow(dead_code)]
const DEFAULT_PIN: &str = "0000";

// ─── State ─────────────────────────────────────────────────────

pub struct IdleLockState {
    /// Epoch ms of last user activity.
    last_activity: AtomicU64,
    /// Idle timeout in seconds before auto-lock.
    timeout_secs: Mutex<u64>,
    /// Whether the session is currently locked.
    locked: AtomicBool,
}

impl IdleLockState {
    pub fn new() -> Self {
        Self {
            last_activity: AtomicU64::new(now_ms()),
            timeout_secs: Mutex::new(DEFAULT_TIMEOUT_SECS),
            locked: AtomicBool::new(false),
        }
    }

    /// Record user activity — call this on any interaction.
    pub fn record_activity(&self) {
        self.last_activity.store(now_ms(), Ordering::Release);
    }

    /// Check if the user has been idle longer than the timeout.
    pub fn check_idle(&self) -> bool {
        let elapsed = now_ms().saturating_sub(self.last_activity.load(Ordering::Acquire));
        let timeout = self.timeout_secs.lock().map(|g| *g).unwrap_or(DEFAULT_TIMEOUT_SECS);
        elapsed > timeout * 1000
    }

    /// Get seconds since last activity.
    pub fn idle_secs(&self) -> u64 {
        let elapsed = now_ms().saturating_sub(self.last_activity.load(Ordering::Acquire));
        elapsed / 1000
    }

    pub fn is_locked(&self) -> bool {
        self.locked.load(Ordering::Acquire)
    }

    pub fn lock(&self) {
        self.locked.store(true, Ordering::Release);
    }

    pub fn unlock(&self) {
        self.locked.store(false, Ordering::Release);
        self.record_activity();
    }

    pub fn set_timeout(&self, secs: u64) {
        if let Ok(mut t) = self.timeout_secs.lock() {
            *t = secs.max(30); // minimum 30 seconds
        }
    }

    pub fn get_timeout(&self) -> u64 {
        self.timeout_secs.lock().map(|g| *g).unwrap_or(DEFAULT_TIMEOUT_SECS)
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

// ─── Background idle checker ───────────────────────────────────

/// Spawn a tokio task that checks every 5 seconds for idle timeout.
/// When idle exceeds the timeout, auto-locks and emits "idle:lock" event.
pub fn spawn_idle_checker(app_handle: tauri::AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(5));
        loop {
            interval.tick().await;

            // We use a stored reference via the app's state system.
            // The checker accesses the state through the app handle.
            if let Some(state) = app_handle.try_state::<IdleLockState>() {
                if !state.is_locked() && state.check_idle() {
                    state.lock();
                    let _ = app_handle.emit("idle:lock", serde_json::json!({
                        "idleSecs": state.idle_secs(),
                        "timeoutSecs": state.get_timeout(),
                        "timestamp": now_ms(),
                    }));
                }
            }
        }
    });
}

// ─── Tauri Commands ───────────────────────────────────────────

/// Record user activity (call from frontend on any click/keypress).
#[tauri::command]
pub fn idle_touch(state: tauri::State<'_, IdleLockState>) -> Result<(), String> {
    state.record_activity();
    Ok(())
}

/// Check current idle/lock status.
#[tauri::command]
pub fn idle_check(state: tauri::State<'_, IdleLockState>) -> Result<IdleStatus, String> {
    Ok(IdleStatus {
        idle: state.check_idle(),
        locked: state.is_locked(),
        idle_secs: state.idle_secs(),
        timeout_secs: state.get_timeout(),
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IdleStatus {
    pub idle: bool,
    pub locked: bool,
    pub idle_secs: u64,
    pub timeout_secs: u64,
}

/// Manually lock the session.
#[tauri::command]
pub fn idle_lock(state: tauri::State<'_, IdleLockState>, app: tauri::AppHandle) -> Result<(), String> {
    state.lock();
    let _ = app.emit("idle:lock", serde_json::json!({
        "idleSecs": state.idle_secs(),
        "timeoutSecs": state.get_timeout(),
        "timestamp": now_ms(),
        "source": "manual",
    }));
    Ok(())
}

/// Unlock the session by verifying PIN.
#[tauri::command]
pub async fn idle_unlock(
    state: tauri::State<'_, IdleLockState>,
    pin: String,
    app: tauri::AppHandle,
) -> Result<bool, String> {
    // Hash the input pin to compare with the one in config
    use sha2::{Sha256, Digest};
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    let mut hasher = Sha256::new();
    hasher.update(pin.as_bytes());
    let input_hash = STANDARD.encode(hasher.finalize());

    let config_path = app.path().app_data_dir()
        .map_err(|e| e.to_string())?
        .join("config.json");
        
    let config: crate::config::AppConfig = crate::load_config_from_path(&config_path)
        .await
        .map_err(|e| e.to_string())?;

    let valid = if let Some(stored_hash) = config.app_pin {
        stored_hash == input_hash
    } else {
        // If no PIN set, default "0000" hash is used
        let mut def_hasher = Sha256::new();
        def_hasher.update(b"0000");
        let def_hash = STANDARD.encode(def_hasher.finalize());
        input_hash == def_hash
    };

    if valid {
        state.unlock();
        let _ = app.emit("idle:unlock", serde_json::json!({
            "timestamp": now_ms(),
        }));
        Ok(true)
    } else {
        Ok(false)
    }
}

/// Reset PIN / Unlock via Windows OS Authentication
#[tauri::command]
pub async fn idle_unlock_with_os(
    state: tauri::State<'_, IdleLockState>,
    app: tauri::AppHandle,
) -> Result<bool, String> {
    let authed = crate::security::prompt_windows_hello().await?;
    if authed {
        state.unlock();
        let _ = app.emit("idle:unlock", serde_json::json!({
            "timestamp": now_ms(),
        }));
        Ok(true)
    } else {
        Ok(false)
    }
}

/// Set idle timeout in seconds.
#[tauri::command]
pub fn idle_set_timeout(state: tauri::State<'_, IdleLockState>, secs: u64) -> Result<(), String> {
    state.set_timeout(secs);
    Ok(())
}

/// Set or change the unlock PIN.
#[tauri::command]
pub async fn idle_set_pin(app: tauri::AppHandle, pin: String) -> Result<(), String> {
    if pin.len() < 4 || pin.len() > 10 {
        return Err("PIN must be 4-10 characters".to_string());
    }
    crate::security::set_app_pin(app, pin).await
}
