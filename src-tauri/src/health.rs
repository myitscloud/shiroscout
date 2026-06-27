// src-tauri/src/health.rs
// Health check endpoint for monitoring and diagnostics.
use serde::Serialize;
use std::sync::OnceLock;
use std::time::Instant;

static START_TIME: OnceLock<Instant> = OnceLock::new();

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthStatus {
    pub status: String,
    pub ps_available: bool,
    pub vault_reachable: bool,
    pub uptime_seconds: u64,
    pub version: String,
}

pub fn init_health() {
    START_TIME.get_or_init(|| Instant::now());
}

#[tauri::command]
pub async fn health_check(
    app: tauri::AppHandle,
) -> Result<HealthStatus, String> {
    let app_state = app.state::<crate::AppState>();

    // Check PS availability
    let ps_check = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", "Write-Output 'ok'"])
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .and_then(|mut c| c.wait())
        .map(|s| s.success())
        .unwrap_or(false);

    // Check vault reachability
    let vault_ok = app_state.vault.try_lock().is_ok();

    let uptime = START_TIME.get().map(|t| t.elapsed().as_secs()).unwrap_or(0);

    let status = if ps_check && vault_ok {
        "ok"
    } else if ps_check || vault_ok {
        "degraded"
    } else {
        "error"
    };

    Ok(HealthStatus {
        status: status.to_string(),
        ps_available: ps_check,
        vault_reachable: vault_ok,
        uptime_seconds: uptime,
        version: env!("CARGO_PKG_VERSION").to_string(),
    })
}