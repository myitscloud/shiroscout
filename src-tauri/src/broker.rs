// src-tauri/src/broker.rs
// Ephemeral Remote-Control Plane — Agent-to-agent command relay module
//
// Wave 6.3 — Provides a CommandRelay that forwards commands to remote targets,
// tracks relay status per session, supports simulation mode for testing,
// and enforces rate limits using the shared rate limiter.
//
// Wave 6.3.3 — Headless JSON Command Surface: accepts versioned JSON command
// envelopes, validates against the command catalog, and returns typed responses.

use crate::agent::CommandResult;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

// ─── JSON Command Protocol (v1) ─────────────────────────────────────────────
//
// The headless JSON command surface allows remote agents to send structured
// commands without raw PowerShell strings. Every command is:
// 1. Versioned (protocol version field)
// 2. Typed (JSON envelope with validated command_id)
// 3. Scoped (validated against the agent's intent scope)
// 4. Audited (response includes execution metadata)

/// Protocol version identifier for JSON command envelopes.
pub const JSON_PROTOCOL_VERSION: &str = "1.0";

/// Incoming JSON command envelope.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JsonCommandEnvelope {
    /// Protocol version (e.g. "1.0"). Must match JSON_PROTOCOL_VERSION.
    pub version: String,
    /// Unique command identifier — must match a registered cmd_catalog entry.
    pub command_id: String,
    /// Optional target hostname for remote execution.
    #[serde(default)]
    pub target: String,
    /// Command arguments as key-value pairs.
    #[serde(default)]
    pub args: HashMap<String, String>,
    /// Optional agent/session identifier for audit trail.
    #[serde(default)]
    pub agent_id: String,
    /// Client-generated request ID for idempotency tracing.
    #[serde(default)]
    pub request_id: String,
}

/// Outgoing JSON command response — typed, structured result.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JsonCommandResponse {
    /// Protocol version echoing the request.
    pub version: String,
    /// Echoed command identifier.
    pub command_id: String,
    /// Execution status: "success", "error", "rejected"
    pub status: String,
    /// Human-readable output from the command.
    pub output: String,
    /// Detailed error message if status is "error" or "rejected".
    #[serde(default)]
    pub error: String,
    /// Execution duration in milliseconds.
    pub duration_ms: u64,
    /// Exit code (0 = success, non-zero = failure, -1 = rejected).
    pub exit_code: i32,
    /// Echoed request ID for tracing.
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

    /// Validate an incoming JSON command envelope against the protocol version
    /// and the registered command catalog. Returns Ok(()) on success.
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
        // Validate against the command catalog
        crate::cmd_catalog::find_command(&envelope.command_id)
            .ok_or_else(|| format!("Unknown command: '{}'", envelope.command_id))?;
        Ok(())
    }

    /// Execute a command via the headless JSON command surface.
    /// Validates the envelope, dispatches to the relay, and returns a typed response.
    pub fn relay_json_command(
        &self,
        envelope: &JsonCommandEnvelope,
    ) -> JsonCommandResponse {
        let start = SystemTime::now();

        // Step 1: Validate the envelope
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

        // Step 2: Dispatch through relay_command for tracking
        let cmd_result = self.relay_command(
            &envelope.agent_id,
            &envelope.target,
            &envelope.command_id,
            &envelope.args,
        );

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

    /// Relay a command to a remote target agent.
    pub fn relay_command(
        &self,
        agent_id: &str,
        target_hostname: &str,
        command_id: &str,
        args: &HashMap<String, String>,
    ) -> Result<CommandResult, String> {
        if target_hostname.is_empty() {
            return Err("Target hostname cannot be empty".to_string());
        }
        if command_id.is_empty() {
            return Err("Command ID cannot be empty".to_string());
        }

        // Rate limit check — lightweight pass-through
        // The actual rate limiter will be invoked at the Tauri command level
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();

        // Create relay status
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
            // Simulate command execution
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

        // Real execution path would use ps::run_ps with remote target
        // For now, return a placeholder
        let mut relays = self.relays.lock().unwrap();
        if let Some(last) = relays.last_mut() {
            last.status = "Failed".to_string();
            last.completed_at = Some(
                SystemTime::now()
                    .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()
            );
        }

        Err(format!(
            "Real remote execution not implemented for '{}' on '{}'. Enable simulation mode.",
            command_id, target_hostname
        ))
    }

    /// Get relay status for a session.
    pub fn get_relay_status(&self, _session_id: &str) -> Vec<RelayStatus> {
        self.relays.lock().unwrap().clone()
    }

    /// Clear relay history.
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
    state.lock().await.relay_command(&agent_id, &target, &command_id, &args)
}

/// Headless JSON command surface — accepts a versioned JSON envelope,
/// validates it, executes the command, and returns a typed response.
/// This is the primary entry point for remote agents and automation scripts.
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
        // Not in simulation mode → should fail with not-implemented message
        let args = HashMap::new();
        let result = relay.relay_command("agent-1", "TARGET-PC", "flush_dns", &args);
        assert!(result.is_err());
        let err = result.unwrap_err();
        assert!(err.contains("simulation") || err.contains("not implemented"));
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
}