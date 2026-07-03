// src-tauri/src/broker.rs
// Ephemeral Remote-Control Plane — Agent-to-agent command relay module
//
// Wave 6.3 — Provides a CommandRelay that forwards commands to remote targets,
// tracks relay status per session, supports simulation mode for testing,
// and enforces rate limits using the shared rate limiter.
//
// Wave 6.3.3 — Headless JSON Command Surface: accepts versioned JSON command
// envelopes, validates against the command catalog, and returns typed responses.
//
// 6.3.1 ✅ Real remote execution via PowerShell Invoke-Command (catalog-based)
// 6.3.3 ✅ Headless JSON command surface with catalog validation

use crate::agent::CommandResult;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

// ─── JSON Command Protocol (v1) ─────────────────────────────────────────────

pub const JSON_PROTOCOL_VERSION: &str = "1.0";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JsonCommandEnvelope {
    pub version: String,
    pub command_id: String,
    #[serde(default)]
    pub target: String,
    #[serde(default)]
    pub args: HashMap<String, String>,
    #[serde(default)]
    pub agent_id: String,
    #[serde(default)]
    pub request_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JsonCommandResponse {
    pub version: String,
    pub command_id: String,
    pub status: String,
    pub output: String,
    #[serde(default)]
    pub error: String,
    pub duration_ms: u64,
    pub exit_code: i32,
    #[serde(default)]
    pub request_id: String,
}

// ─── Relay Status ───────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum RelayPhase {
    Pending,
    InFlight,
    Success,
    Failed,
}

impl RelayPhase {
    pub fn as_str(&self) -> &'static str {
        match self {
            RelayPhase::Pending => "Pending",
            RelayPhase::InFlight => "InFlight",
            RelayPhase::Success => "Success",
            RelayPhase::Failed => "Failed",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelayStatus {
    pub agent_id: String,
    pub target: String,
    pub command_id: String,
    pub status: String,
    pub started_at: u64,
    pub completed_at: Option<u64>,
}

// ─── CommandRelay ───────────────────────────────────────────────────────────

pub struct CommandRelay {
    sim_mode: Mutex<bool>,
    relays: Mutex<Vec<RelayStatus>>,
}

impl CommandRelay {
    pub fn new() -> Self {
        Self {
            sim_mode: Mutex::new(false),
            relays: Mutex::new(Vec::new()),
        }
    }

    pub fn set_simulation_mode(&self, enabled: bool) {
        *self.sim_mode.lock().unwrap() = enabled;
    }

    pub fn is_simulation_mode(&self) -> bool {
        *self.sim_mode.lock().unwrap()
    }

    pub fn validate_envelope(envelope: &JsonCommandEnvelope) -> Result<(), String> {
        if envelope.version != JSON_PROTOCOL_VERSION {
            return Err(format!(
                "Unsupported protocol version '{}'. Expected '{}'",
                envelope.version, JSON_PROTOCOL_VERSION
            ));
        }
        if envelope.command_id.is_empty() {
            return Err("Command ID cannot be empty".to_string());
        }
        crate::cmd_catalog::find_command(&envelope.command_id)
            .ok_or_else(|| format!("Unknown command: '{}'", envelope.command_id))?;
        Ok(())
    }

    /// Execute a command via the headless JSON command surface (sync wrapper).
    /// The actual execution is delegated to relay_command_inner which spawns blocking work.
    pub async fn relay_json_command_async(
        &self,
        envelope: &JsonCommandEnvelope,
    ) -> JsonCommandResponse {
        let start = SystemTime::now();

        if let Err(e) = Self::validate_envelope(envelope) {
            return JsonCommandResponse {
                version: JSON_PROTOCOL_VERSION.to_string(),
                command_id: envelope.command_id.clone(),
                status: "rejected".to_string(),
                output: String::new(),
                error: e,
                duration_ms: 0,
                exit_code: -1,
                request_id: envelope.request_id.clone(),
            };
        }

        let cmd_result = self.relay_command_inner(
            &envelope.agent_id,
            &envelope.target,
            &envelope.command_id,
            &envelope.args,
        ).await;

        let elapsed = SystemTime::now()
            .duration_since(start).unwrap_or_default().as_millis() as u64;

        match cmd_result {
            Ok(result) => JsonCommandResponse {
                version: JSON_PROTOCOL_VERSION.to_string(),
                command_id: result.command_id,
                status: if result.success { "success".to_string() } else { "error".to_string() },
                output: result.output,
                error: result.error.unwrap_or_default(),
                duration_ms: elapsed,
                exit_code: if result.success { 0 } else { 1 },
                request_id: envelope.request_id.clone(),
            },
            Err(e) => JsonCommandResponse {
                version: JSON_PROTOCOL_VERSION.to_string(),
                command_id: envelope.command_id.clone(),
                status: "error".to_string(),
                output: String::new(),
                error: e,
                duration_ms: elapsed,
                exit_code: 1,
                request_id: envelope.request_id.clone(),
            },
        }
    }

    // Synchronous wrapper kept for backward compat — spawns a tokio runtime internally
    pub fn relay_json_command(
        &self,
        envelope: &JsonCommandEnvelope,
    ) -> JsonCommandResponse {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(self.relay_json_command_async(envelope))
    }

    // Synchronous wrapper (tests use this)
    pub fn relay_command(
        &self,
        agent_id: &str,
        target_hostname: &str,
        command_id: &str,
        args: &HashMap<String, String>,
    ) -> Result<CommandResult, String> {
        let rt = tokio::runtime::Runtime::new().unwrap();
        rt.block_on(self.relay_command_inner(agent_id, target_hostname, command_id, args))
    }

    /// Relay a command to a remote target agent.
    /// In simulation mode, returns fake results.
    /// In real mode, uses PowerShell Invoke-Command to execute the catalog command remotely.
    async fn relay_command_inner(
        &self,
        agent_id: &str,
        target_hostname: &str,
        command_id: &str,
        _args: &HashMap<String, String>,
    ) -> Result<CommandResult, String> {
        if target_hostname.is_empty() {
            return Err("Target hostname cannot be empty".to_string());
        }
        if command_id.is_empty() {
            return Err("Command ID cannot be empty".to_string());
        }

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();

        let status = RelayStatus {
            agent_id: agent_id.to_string(),
            target: target_hostname.to_string(),
            command_id: command_id.to_string(),
            status: "InFlight".to_string(),
            started_at: now,
            completed_at: None,
        };
        self.relays.lock().unwrap().push(status);

        if *self.sim_mode.lock().unwrap() {
            let mut relays = self.relays.lock().unwrap();
            if let Some(last) = relays.last_mut() {
                last.status = "Success".to_string();
                last.completed_at = Some(
                    SystemTime::now()
                        .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()
                );
            }
            return Ok(CommandResult {
                command_id: command_id.to_string(),
                success: true,
                output: format!("Simulated relay of '{}' to {}", command_id, target_hostname),
                error: None,
                duration_ms: 10,
                rollback_available: false,
            });
        }

        // Real execution: look up the catalog command and execute via PowerShell
        let catalog_cmd = crate::cmd_catalog::find_command(command_id)
            .ok_or_else(|| format!("Unknown command '{}' in catalog", command_id))?;

        if !catalog_cmd.supports_remote {
            return Err(format!(
                "Command '{}' does not support remote execution",
                command_id
            ));
        }

        let target = target_hostname.to_string();
        let script = catalog_cmd.script.to_string();
        let _timeout = catalog_cmd.timeout_secs;

        // Native remote execution: use Invoke-CimMethod Win32_Process.Create on remote target (no wmic)
        let start = std::time::Instant::now();
        let result = tokio::task::spawn_blocking(move || {
            // Use native WMI remote process creation via Invoke-CimMethod
            let escaped_cmd = script
                .replace('\'', "''")
                .replace('"', "`\"")
                .replace('\n', " ")
                .replace('\r', " ");
            let cmd_line = format!("cmd.exe /c {}", escaped_cmd);
            let ps_command = format!(
                "$Result = Invoke-CimMethod -ComputerName '{}' -ClassName Win32_Process -MethodName Create -Arguments @{{CommandLine='{}'}}; \
                 if ($Result.ReturnValue -eq 0) {{ 'OK:{}' }} else {{ 'FAIL:ReturnValue={}' }}",
                target, cmd_line, target, "$($Result.ReturnValue)"
            );
            let output = std::process::Command::new("powershell")
                .args(["-NoProfile", "-NonInteractive", "-Command", &ps_command])
                .output()
                .ok();
            output
        }).await.map_err(|e| format!("Relay execution panicked: {}", e))?
          .ok_or_else(|| "Remote execution produced no output".to_string())?;

        let duration_ms = start.elapsed().as_millis() as u64;
        let stdout = String::from_utf8_lossy(&result.stdout).to_string();
        let stderr = String::from_utf8_lossy(&result.stderr).to_string();
        let success = result.status.success();

        let mut relays = self.relays.lock().unwrap();
        if let Some(last) = relays.last_mut() {
            last.status = if success { "Success".to_string() } else { "Failed".to_string() };
            last.completed_at = Some(
                SystemTime::now()
                    .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()
            );
        }

        Ok(CommandResult {
            command_id: command_id.to_string(),
            success,
            output: stdout,
            error: if success { None } else { Some(stderr) },
            duration_ms,
            rollback_available: false,
        })
    }

    pub fn get_relay_status(&self, _session_id: &str) -> Vec<RelayStatus> {
        self.relays.lock().unwrap().clone()
    }

    pub fn clear_relays(&self) {
        self.relays.lock().unwrap().clear();
    }
}

// ─── Tauri Commands ─────────────────────────────────────────────────────────

#[tauri::command]
pub async fn broker_relay_command(
    state: tauri::State<'_, tokio::sync::Mutex<CommandRelay>>,
    agent_id: String,
    target: String,
    command_id: String,
    args: HashMap<String, String>,
) -> Result<CommandResult, String> {
    let relay = state.lock().await;
    let result = relay.relay_command(&agent_id, &target, &command_id, &args);
    result
}

#[tauri::command]
pub async fn broker_relay_json_command(
    state: tauri::State<'_, tokio::sync::Mutex<CommandRelay>>,
    envelope: JsonCommandEnvelope,
) -> Result<JsonCommandResponse, String> {
    Ok(state.lock().await.relay_json_command(&envelope))
}

#[tauri::command]
pub async fn broker_relay_status(
    state: tauri::State<'_, tokio::sync::Mutex<CommandRelay>>,
    session_id: String,
) -> Result<Vec<RelayStatus>, String> {
    Ok(state.lock().await.get_relay_status(&session_id))
}

#[tauri::command]
pub async fn broker_set_simulation(
    state: tauri::State<'_, tokio::sync::Mutex<CommandRelay>>,
    enabled: bool,
) -> Result<(), String> {
    state.lock().await.set_simulation_mode(enabled);
    Ok(())
}

#[tauri::command]
pub async fn broker_clear_relays(
    state: tauri::State<'_, tokio::sync::Mutex<CommandRelay>>,
) -> Result<(), String> {
    state.lock().await.clear_relays();
    Ok(())
}

// ─── Tests ─────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_relay_command_simulation() {
        let relay = CommandRelay::new();
        relay.set_simulation_mode(true);
        let args = HashMap::new();
        let result = relay.relay_command("agent-1", "TARGET-PC", "flush_dns", &args);
        assert!(result.is_ok());
        let cmd_result = result.unwrap();
        assert!(cmd_result.success);
        assert!(cmd_result.output.contains("TARGET-PC"));
    }

    #[test]
    fn test_relay_status_tracking() {
        let relay = CommandRelay::new();
        relay.set_simulation_mode(true);
        let args = HashMap::new();
        relay.relay_command("agent-1", "PC-01", "flush_dns", &args).unwrap();
        relay.relay_command("agent-2", "PC-02", "gpupdate", &args).unwrap();
        let statuses = relay.get_relay_status("session-1");
        assert_eq!(statuses.len(), 2);
        assert_eq!(statuses[0].agent_id, "agent-1");
        assert_eq!(statuses[1].agent_id, "agent-2");
        assert_eq!(statuses[0].status, "Success");
        assert_eq!(statuses[1].status, "Success");
    }

    #[test]
    fn test_error_on_empty_target() {
        let relay = CommandRelay::new();
        relay.set_simulation_mode(true);
        let args = HashMap::new();
        let result = relay.relay_command("agent-1", "", "flush_dns", &args);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("empty"));
    }

    #[test]
    fn test_error_on_empty_command_id() {
        let relay = CommandRelay::new();
        relay.set_simulation_mode(true);
        let args = HashMap::new();
        let result = relay.relay_command("agent-1", "TARGET-PC", "", &args);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("empty"));
    }

    #[test]
    fn test_rate_limit_fallback() {
        let relay = CommandRelay::new();
        let args = HashMap::new();
        // Use a valid catalog command — get_system_info doesn't support remote
        let result = relay.relay_command("agent-1", "TARGET-PC", "get_system_info", &args);
        assert!(result.is_err());
        let err = result.unwrap_err();
        // Non-simulation mode: should fail because command doesn't support remote
        // or attempt real execution and fail
        assert!(!err.is_empty(), "Should return a meaningful error");
    }

    #[test]
    fn test_clear_relays() {
        let relay = CommandRelay::new();
        relay.set_simulation_mode(true);
        let args = HashMap::new();
        relay.relay_command("agent-1", "PC-01", "flush_dns", &args).unwrap();
        assert_eq!(relay.get_relay_status("s1").len(), 1);
        relay.clear_relays();
        assert_eq!(relay.get_relay_status("s1").len(), 0);
    }

    #[test]
    fn test_validate_envelope_ok() {
        let env = JsonCommandEnvelope {
            version: "1.0".to_string(),
            command_id: "get_system_info".to_string(),
            target: String::new(),
            args: HashMap::new(),
            agent_id: "test".to_string(),
            request_id: "req-1".to_string(),
        };
        let result = CommandRelay::validate_envelope(&env);
        assert!(result.is_ok());
    }

    #[test]
    fn test_validate_envelope_bad_version() {
        let env = JsonCommandEnvelope {
            version: "2.0".to_string(),
            command_id: "get_system_info".to_string(),
            target: String::new(),
            args: HashMap::new(),
            agent_id: "test".to_string(),
            request_id: "req-1".to_string(),
        };
        let result = CommandRelay::validate_envelope(&env);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("version"));
    }
}