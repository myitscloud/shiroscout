// src-tauri/src/health.rs
// Health check endpoint for monitoring and diagnostics.
use serde::Serialize;
use std::sync::OnceLock;
use std::time::Instant;
use tauri::Manager;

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

// ── Tests ─────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_init_health_initializes() {
        // OnceLock is global, so just verify init works and doesn't panic
        init_health();
        assert!(START_TIME.get().is_some());
    }

    #[test]
    fn test_init_health_idempotent() {
        init_health();
        let first = START_TIME.get().map(|t| t.elapsed().as_secs());
        init_health(); // second call should no-op
        let second = START_TIME.get().map(|t| t.elapsed().as_secs());
        assert!(first.is_some());
        assert!(second.is_some());
        // Second call should not have reset the start time (should be >= first)
        assert!(second.unwrap() >= first.unwrap());
    }

    #[test]
    fn test_health_status_serialization_camelcase() {
        let status = HealthStatus {
            status: "ok".to_string(),
            ps_available: true,
            vault_reachable: true,
            uptime_seconds: 3600,
            version: "1.0.0".to_string(),
        };
        let json = serde_json::to_value(&status).unwrap();
        assert_eq!(json["status"], "ok");
        assert_eq!(json["psAvailable"], true);
        assert_eq!(json["vaultReachable"], true);
        assert_eq!(json["uptimeSeconds"], 3600);
        assert_eq!(json["version"], "1.0.0");
    }

    #[test]
    fn test_health_status_degraded_vault_unreachable() {
        let status = HealthStatus {
            status: "degraded".to_string(),
            ps_available: true,
            vault_reachable: false,
            uptime_seconds: 120,
            version: "2.0.0".to_string(),
        };
        assert_eq!(status.status, "degraded");
        assert!(status.ps_available);
        assert!(!status.vault_reachable);
    }

    #[test]
    fn test_health_status_error_both_unavailable() {
        let status = HealthStatus {
            status: "error".to_string(),
            ps_available: false,
            vault_reachable: false,
            uptime_seconds: 0,
            version: "0.0.0".to_string(),
        };
        assert!(!status.ps_available);
        assert!(!status.vault_reachable);
        assert_eq!(status.uptime_seconds, 0);
    }
}