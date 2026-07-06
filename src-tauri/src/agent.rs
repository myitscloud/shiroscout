// src-tauri/src/agent.rs
// Agent trait & core types — Wave 6.1 Agent Orchestration Foundation
//
// Defines the Agent trait that all agents (Diagnostic, Remediation, RemoteControl,
// LLM, Triage, RCA) must implement. Also defines the intent scope system,
// JIT credential model, and agent lifecycle states.

use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

// ─── Agent Identity ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
pub struct AgentId(pub String);

impl AgentId {
    pub fn new() -> Self {
        Self(uuid::Uuid::new_v4().to_string())
    }
}

impl std::fmt::Display for AgentId {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}", self.0)
    }
}

// ─── Agent Types ─────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "PascalCase")]
pub enum AgentType {
    Diagnostic,
    Remediation,
    RemoteControl,
    #[serde(rename = "LLM")]
    Llm,
    Triage,
    #[serde(rename = "RCA")]
    Rca,
}

impl AgentType {
    pub fn as_str(&self) -> &'static str {
        match self {
            AgentType::Diagnostic => "Diagnostic",
            AgentType::Remediation => "Remediation",
            AgentType::RemoteControl => "RemoteControl",
            AgentType::Llm => "LLM",
            AgentType::Triage => "Triage",
            AgentType::Rca => "RCA",
        }
    }
}


// ─── Intent Scope ────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AllowedAction {
    pub command_id: String,
    pub description: String,
    pub requires_gate: bool,
    pub min_permission: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntentScope {
    pub name: String,
    pub allowed_actions: Vec<AllowedAction>,
    pub allow_raw_ps: bool,
}

impl IntentScope {
    pub fn allows(&self, command_id: &str) -> bool {
        self.allowed_actions.iter().any(|a| a.command_id == command_id)
    }

    pub fn requires_gate(&self, command_id: &str) -> bool {
        self.allowed_actions
            .iter()
            .any(|a| a.command_id == command_id && a.requires_gate)
    }

    pub fn diagnostic_scope() -> Self {
        Self {
            name: "diagnostic".to_string(),
            allowed_actions: vec![
                AllowedAction { command_id: "get_system_info".into(), description: "Gather system information".into(), requires_gate: false, min_permission: "ReadOnly".into() },
                AllowedAction { command_id: "get_services".into(), description: "List Windows services".into(), requires_gate: false, min_permission: "ReadOnly".into() },
                AllowedAction { command_id: "get_processes".into(), description: "List running processes".into(), requires_gate: false, min_permission: "ReadOnly".into() },
                AllowedAction { command_id: "get_event_logs".into(), description: "Query Windows Event Log".into(), requires_gate: false, min_permission: "ReadOnly".into() },
                AllowedAction { command_id: "get_disk_info".into(), description: "Get disk/volume information".into(), requires_gate: false, min_permission: "ReadOnly".into() },
                AllowedAction { command_id: "get_network_adapters".into(), description: "List network adapters".into(), requires_gate: false, min_permission: "ReadOnly".into() },
            ],
            allow_raw_ps: false,
        }
    }

    pub fn maintenance_scope() -> Self {
        Self {
            name: "maintenance".to_string(),
            allowed_actions: vec![
                AllowedAction { command_id: "flush_dns".into(), description: "Flush DNS cache".into(), requires_gate: false, min_permission: "Maintenance".into() },
                AllowedAction { command_id: "clear_temp".into(), description: "Clear temporary files".into(), requires_gate: false, min_permission: "Maintenance".into() },
                AllowedAction { command_id: "restart_service".into(), description: "Restart a Windows service".into(), requires_gate: true, min_permission: "Maintenance".into() },
                AllowedAction { command_id: "ipconfig_renew".into(), description: "Renew DHCP lease".into(), requires_gate: false, min_permission: "Maintenance".into() },
                AllowedAction { command_id: "gpupdate".into(), description: "Run Group Policy update".into(), requires_gate: false, min_permission: "Maintenance".into() },
            ],
            allow_raw_ps: false,
        }
    }

    pub fn destructive_scope() -> Self {
        Self {
            name: "destructive".to_string(),
            allowed_actions: vec![
                AllowedAction { command_id: "stop_service".into(), description: "Stop a Windows service".into(), requires_gate: true, min_permission: "Destructive".into() },
                AllowedAction { command_id: "delete_file".into(), description: "Delete a file or folder".into(), requires_gate: true, min_permission: "Destructive".into() },
                AllowedAction { command_id: "disable_user".into(), description: "Disable an AD user account".into(), requires_gate: true, min_permission: "Destructive".into() },
                AllowedAction { command_id: "reset_user_password".into(), description: "Reset AD user password".into(), requires_gate: true, min_permission: "Destructive".into() },
                AllowedAction { command_id: "reboot_system".into(), description: "Reboot the target system".into(), requires_gate: true, min_permission: "Destructive".into() },
            ],
            allow_raw_ps: false,
        }
    }
}


// ─── JIT Credential Model ────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentCredentials {
    pub agent_id: AgentId,
    pub session_id: String,
    pub intent_scope: IntentScope,
    pub issued_at: u64,
    pub ttl_seconds: u64,
    pub nonce: String,
    pub orchestrator_signature: Option<String>,
}

impl AgentCredentials {
    pub fn is_expired(&self) -> bool {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        now.saturating_sub(self.issued_at) >= self.ttl_seconds
    }

    pub fn remaining_ttl(&self) -> u64 {
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        self.ttl_seconds.saturating_sub(now.saturating_sub(self.issued_at))
    }
}

// ─── Agent Lifecycle States ──────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum AgentStatus {
    Pending,
    Spawning,
    Active,
    Expiring,
    Handoff,
    Terminated,
    Error,
}

impl AgentStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            AgentStatus::Pending => "Pending",
            AgentStatus::Spawning => "Spawning",
            AgentStatus::Active => "Active",
            AgentStatus::Expiring => "Expiring",
            AgentStatus::Handoff => "Handoff",
            AgentStatus::Terminated => "Terminated",
            AgentStatus::Error => "Error",
        }
    }
}

// ─── Agent Phase (active sub-states) ─────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum AgentPhase {
    Diagnosing,
    Fixing,
    Validating,
}

impl AgentPhase {
    pub fn as_str(&self) -> &'static str {
        match self {
            AgentPhase::Diagnosing => "Diagnosing",
            AgentPhase::Fixing => "Fixing",
            AgentPhase::Validating => "Validating",
        }
    }
}

// ─── AgentSpec (configuration struct) ─────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentSpec {
    pub id: String,
    pub role: AgentType,
    pub intent_scope_names: Vec<String>,
    pub ttl_seconds: u32,
    pub issued_at: u64,
    pub status: AgentStatus,
    pub phase: Option<AgentPhase>,
}

// ─── Agent Messages ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandRequest {
    pub command_id: String,
    pub args: std::collections::HashMap<String, String>,
    pub requester: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResult {
    pub command_id: String,
    pub success: bool,
    pub output: String,
    pub error: Option<String>,
    pub duration_ms: u64,
    pub rollback_available: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GateRequest {
    pub request_id: String,
    pub agent_id: String,
    pub command_id: String,
    pub command_args: std::collections::HashMap<String, String>,
    pub risk_level: String,
    pub rollback_plan: String,
    pub expires_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GateDecision {
    pub request_id: String,
    pub approved: bool,
    pub approved_by: Option<String>,
    pub reason: Option<String>,
    pub decided_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditEntry {
    pub timestamp: String,
    pub agent_id: String,
    pub session_id: String,
    pub command_id: String,
    pub result: String,
    pub duration_ms: u64,
    pub approved_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentDescriptor {
    pub agent_id: String,
    pub agent_type: String,
    pub status: String,
    pub intent_scope_name: String,
    pub ttl_seconds: u64,
    pub remaining_ttl: u64,
    pub issued_at: u64,
    pub command_count: u64,
    pub human_readable_type: String,
}

// ─── Agent Trait ─────────────────────────────────────────────────────────────

#[async_trait::async_trait]
pub trait Agent: Send + Sync {
    fn agent_id(&self) -> &AgentId;
    fn agent_type(&self) -> AgentType;
    fn status(&self) -> AgentStatus;
    fn credentials(&self) -> &AgentCredentials;

    /// Returns the current phase (Diagnosing/Fixing/Validating) if the agent
    /// supports multi-phase lifecycle. Returns None for simple agents.
    fn phase(&self) -> Option<AgentPhase> { None }

    /// Sets the current phase. Does nothing by default; override in agents
    /// that support multi-phase lifecycle.
    fn set_phase(&mut self, _phase: AgentPhase) {}

    async fn execute(&mut self, request: CommandRequest) -> CommandResult;
    fn heartbeat(&self) -> bool;
    fn terminate(&mut self);

    fn describe(&self) -> AgentDescriptor {
        let creds = self.credentials();
        AgentDescriptor {
            agent_id: creds.agent_id.to_string(),
            agent_type: self.agent_type().as_str().to_string(),
            status: self.status().as_str().to_string(),
            intent_scope_name: creds.intent_scope.name.clone(),
            ttl_seconds: creds.ttl_seconds,
            remaining_ttl: creds.remaining_ttl(),
            issued_at: creds.issued_at,
            command_count: 0,
            human_readable_type: format!("{} Agent", self.agent_type().as_str()),
        }
    }

    // ─── Phase 18: Remote Control Agent Lifecycle Methods ───────────────────────

    /// Analyze a diagnostic bundle and produce a structured diagnosis.
    /// Receives noise-filtered Bundle as input; returns diagnosis JSON.
    async fn diagnose(&mut self, _bundle_json: String) -> Result<String, String> {
        Err("diagnose() not implemented by this agent type".to_string())
    }

    /// Plan remediation actions based on the diagnosis.
    /// Returns a vector of command IDs from cmd_catalog that should be executed.
    async fn plan_fixes(&mut self, _diagnosis_json: String) -> Result<Vec<String>, String> {
        Err("plan_fixes() not implemented by this agent type".to_string())
    }

    /// Execute a single pre-approved fix command.
    /// Returns the command result.
    async fn execute_fix(&mut self, _command_id: String, _args: std::collections::HashMap<String, String>) -> Result<CommandResult, String> {
        Err("execute_fix() not implemented by this agent type".to_string())
    }

    /// Validate that a fix took effect by re-running relevant diagnostics.
    /// Returns true if the issue appears resolved.
    async fn validate(&mut self, _fix_command_id: String) -> Result<bool, String> {
        Err("validate() not implemented by this agent type".to_string())
    }
}

// ─── Simulation / Agent Role Definitions ─────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentRoleDefinition {
    pub name: String,
    pub agent_type: AgentType,
    pub intent_scope: IntentScope,
    pub ttl_seconds: u64,
    pub simulation_responses: std::collections::HashMap<String, SimulationResponse>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SimulationResponse {
    pub success: bool,
    pub output: String,
    pub delay_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SimulationConfig {
    pub mode: SimulationMode,
    pub scenario: Option<String>,
    pub agent_roles_path: Option<String>,
    pub mock_endpoint_script: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum SimulationMode {
    Off,
    AgentsOnly,
    Full,
}

impl std::fmt::Display for SimulationMode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SimulationMode::Off => write!(f, "off"),
            SimulationMode::AgentsOnly => write!(f, "agents-only"),
            SimulationMode::Full => write!(f, "full"),
        }
    }
}



// ─── Role File Deserialization (Phase 18.2.5) ────────────────────────────────

/// Deserialize a role file JSON into an AgentSpec configuration.
/// This is the standalone entry point for loading agent role definitions
/// outside the SimulationRunner context (e.g., from the orchestrator at spawn time).
///
/// The role file format matches AgentRoleDefinition with:
/// - name → AgentSpec.id
/// - agentType → AgentSpec.role (AgentType)
/// - ttl_seconds → AgentSpec.ttl_seconds
/// - intent_scope → defines the set of allowed command IDs (stored as names)
/// - simulation_responses → used by MockFixExecutor, not part of AgentSpec
pub fn deserialize_role_file(path: &str) -> Result<AgentSpec, String> {
    let content = std::fs::read_to_string(path)
        .map_err(|e| format!("Failed to read role file '{}': {}", path, e))?;
    let role_def: AgentRoleDefinition = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse role file '{}': {}", path, e))?;

    // Build intent_scope_names from the role definition allowed_actions
    let intent_scope_names: Vec<String> = role_def.intent_scope.allowed_actions
        .iter()
        .map(|a| a.command_id.clone())
        .collect();

    Ok(AgentSpec {
        id: role_def.name,
        role: role_def.agent_type,
        intent_scope_names,
        ttl_seconds: role_def.ttl_seconds as u32,
        issued_at: std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs(),
        status: AgentStatus::Pending,
        phase: None,
    })
}

#[cfg(test)]
mod deserialize_tests {
    use super::*;

    #[test]
    fn test_deserialize_role_file_remote_ctrl() {
        let manifest_dir = env!("CARGO_MANIFEST_DIR");
        let role_path = std::path::Path::new(manifest_dir)
            .parent()
            .unwrap()
            .join("simulation/agents/remote-ctrl-agent.agent.json");
        let path_str = role_path.to_string_lossy().to_string();

        let spec = deserialize_role_file(&path_str).unwrap();
        assert_eq!(spec.id, "RemoteControlAgent");
        assert_eq!(spec.role, AgentType::RemoteControl);
        assert_eq!(spec.ttl_seconds, 600);
        assert!(!spec.intent_scope_names.is_empty());
        assert!(spec.intent_scope_names.contains(&"diagnose".to_string()));
        assert!(spec.intent_scope_names.contains(&"flush_dns".to_string()));
        assert_eq!(spec.status, AgentStatus::Pending);
        assert!(spec.phase.is_none());
    }

    #[test]
    fn test_deserialize_role_file_diagnostic() {
        let manifest_dir = env!("CARGO_MANIFEST_DIR");
        let role_path = std::path::Path::new(manifest_dir)
            .parent()
            .unwrap()
            .join("simulation/agents/diagnostic-agent.agent.json");
        let path_str = role_path.to_string_lossy().to_string();

        let spec = deserialize_role_file(&path_str).unwrap();
        assert_eq!(spec.id, "DiagnosticAgent");
        assert_eq!(spec.role, AgentType::Diagnostic);
        assert!(spec.intent_scope_names.contains(&"get_system_info".to_string()));
    }

    #[test]
    fn test_deserialize_role_file_not_found() {
        let result = deserialize_role_file("nonexistent-file.json");
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("nonexistent-file"));
    }

    #[test]
    fn test_deserialize_role_file_invalid_json() {
        let temp_path = std::env::temp_dir().join("test_invalid_role.json");
        std::fs::write(&temp_path, "not valid json").unwrap();
        let result = deserialize_role_file(temp_path.to_str().unwrap());
        assert!(result.is_err());
        std::fs::remove_file(&temp_path).ok();
    }
}
