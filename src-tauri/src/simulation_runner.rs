// src-tauri/src/simulation_runner.rs
// Wave 7.1.2 — Simulation Mode Extension
//
// Provides runtime loading of agent role definitions and scenario execution
// for the simulation framework. Loads JSON role files from disk, validates
// scenario steps, and provides Tauri commands for the frontend.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;

use crate::agent::{
    AgentRoleDefinition, AgentType, SimulationMode, SimulationResponse,
};

// ─── Scenario Types ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioAgentRef {
    pub agent_type: AgentType,
    #[serde(default)]
    pub ttl_seconds: u64,
    #[serde(default)]
    pub role_file: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioStep {
    pub step: u32,
    pub description: String,
    pub action: String,
    #[serde(default)]
    pub agent_type: Option<String>,
    #[serde(default)]
    pub agent_id: Option<String>,
    #[serde(default)]
    pub command: Option<String>,
    #[serde(default)]
    pub expected_status: Option<String>,
    #[serde(default)]
    pub expected_success: Option<bool>,
    #[serde(default)]
    pub expected_result: Option<String>,
    #[serde(default)]
    pub params: Option<HashMap<String, String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScenarioDefinition {
    pub name: String,
    pub description: String,
    #[serde(default)]
    pub agents: Vec<ScenarioAgentRef>,
    pub steps: Vec<ScenarioStep>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioExecutionReport {
    pub scenario_name: String,
    pub total_steps: usize,
    pub completed_steps: usize,
    pub failed_steps: usize,
    pub status: ScenarioStatus,
    pub steps: Vec<StepResult>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum ScenarioStatus {
    Pending,
    Running,
    Completed,
    Failed(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StepResult {
    pub step: u32,
    pub description: String,
    pub action: String,
    pub success: bool,
    pub output: String,
    pub error: Option<String>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SimulationRunnerStatus {
    pub mode: String,
    pub scenario: Option<String>,
    pub loaded_roles: Vec<String>,
    pub available_scenarios: Vec<String>,
    pub last_execution: Option<ScenarioExecutionReport>,
}

// ─── Simulation Runner ───────────────────────────────────────────────────────

pub struct SimulationRunner {
    mode: Mutex<SimulationMode>,
    loaded_roles: Mutex<HashMap<String, AgentRoleDefinition>>,
    scenario_base_path: Mutex<String>,
    agent_role_base_path: Mutex<String>,
    last_execution: Mutex<Option<ScenarioExecutionReport>>,
}

impl SimulationRunner {
    pub fn new() -> Self {
        Self {
            mode: Mutex::new(SimulationMode::Off),
            loaded_roles: Mutex::new(HashMap::new()),
            scenario_base_path: Mutex::new("simulation/scenarios".to_string()),
            agent_role_base_path: Mutex::new("simulation/agents".to_string()),
            last_execution: Mutex::new(None),
        }
    }

    pub fn set_mode(&self, mode: SimulationMode) {
        *self.mode.lock().unwrap() = mode;
    }

    pub fn mode(&self) -> SimulationMode {
        self.mode.lock().unwrap().clone()
    }

    #[allow(dead_code)]
    pub fn is_active(&self) -> bool {
        *self.mode.lock().unwrap() != SimulationMode::Off
    }

    /// Load an agent role definition from a JSON file
    pub fn load_agent_role(&self, path: &str) -> Result<AgentRoleDefinition, String> {
        let content = std::fs::read_to_string(path)
            .map_err(|e| format!("Failed to read role file '{}': {}", path, e))?;
        let role: AgentRoleDefinition = serde_json::from_str(&content)
            .map_err(|e| format!("Failed to parse role file '{}': {}", path, e))?;

        let mut roles = self.loaded_roles.lock().unwrap();
        roles.insert(role.name.clone(), role.clone());
        Ok(role)
    }

    /// Load a scenario definition from a JSON file
    pub fn load_scenario(&self, path: &str) -> Result<ScenarioDefinition, String> {
        let content = std::fs::read_to_string(path)
            .map_err(|e| format!("Failed to read scenario file '{}': {}", path, e))?;
        let scenario: ScenarioDefinition = serde_json::from_str(&content)
            .map_err(|e| format!("Failed to parse scenario file '{}': {}", path, e))?;
        Ok(scenario)
    }

    /// Load all agent roles from the agent roles directory
    pub fn load_all_agent_roles(&self) -> Vec<String> {
        let base_path = self.agent_role_base_path.lock().unwrap().clone();
        let mut loaded = Vec::new();

        if let Ok(entries) = std::fs::read_dir(&base_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) == Some("json") {
                    if let Ok(role) = self.load_agent_role(path.to_str().unwrap_or("")) {
                        loaded.push(role.name);
                    }
                }
            }
        }
        loaded
    }

    /// List available scenario files in the scenarios directory
    pub fn list_available_scenarios(&self) -> Vec<String> {
        let base_path = self.scenario_base_path.lock().unwrap().clone();
        let mut scenarios = Vec::new();

        if let Ok(entries) = std::fs::read_dir(&base_path) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|s| s.to_str()) == Some("json") {
                    if let Some(name) = path.file_stem().and_then(|s| s.to_str()) {
                        // Strip the .scenario suffix from files named like "xxx.scenario.json"
                        let cleaned = name.strip_suffix(".scenario").unwrap_or(name).to_string();
                        scenarios.push(cleaned);
                    }
                }
            }
        }
        scenarios.sort();
        scenarios
    }

    /// Get a simulation response for a given agent type and command
    #[allow(dead_code)]
    pub fn get_simulation_response(
        &self,
        agent_type: &str,
        command: &str,
    ) -> Option<SimulationResponse> {
        let roles = self.loaded_roles.lock().unwrap();
        for role in roles.values() {
            if role.agent_type.as_str() == agent_type {
                return role.simulation_responses.get(command).cloned();
            }
        }
        None
    }

    /// Run a scenario and return an execution report
    pub fn run_scenario(&self, scenario_name: &str) -> ScenarioExecutionReport {
        // Build path from scenario name
        let base_path = self.scenario_base_path.lock().unwrap().clone();
        let scenario_path = format!("{}/{}.scenario.json", base_path, scenario_name);

        let scenario = match self.load_scenario(&scenario_path) {
            Ok(s) => s,
            Err(e) => {
                let report = ScenarioExecutionReport {
                    scenario_name: scenario_name.to_string(),
                    total_steps: 0,
                    completed_steps: 0,
                    failed_steps: 0,
                    status: ScenarioStatus::Failed(e.clone()),
                    steps: vec![],
                    duration_ms: 0,
                };
                *self.last_execution.lock().unwrap() = Some(report.clone());
                return report;
            }
        };

        // Ensure agent roles referenced by the scenario are loaded
        for agent_ref in &scenario.agents {
            if let Some(role_file) = &agent_ref.role_file {
                // Resolve relative to the simulation/ directory (parent of scenarios/ and agents/)
                let resolved = if let Some(scenarios_parent) = Path::new(&base_path).parent() {
                    let joined = scenarios_parent.join(role_file);
                    // Normalize path (strip .. components)
                    let mut normalized = std::path::PathBuf::new();
                    for component in joined.components() {
                        match component {
                            std::path::Component::ParentDir => {
                                normalized.pop();
                            }
                            other => {
                                normalized.push(other);
                            }
                        }
                    }
                    normalized
                } else {
                    Path::new(role_file).to_path_buf()
                };

                let path_str = resolved.to_string_lossy().to_string();
                if let Err(e) = self.load_agent_role(&path_str) {
                    eprintln!("Warning: could not load role {}: {}", path_str, e);
                }
            }
        }

        // Execute each step
        let start = std::time::Instant::now();
        let mut step_results = Vec::new();
        let mut completed = 0usize;
        let mut failed = 0usize;

        for step in &scenario.steps {
            let step_start = std::time::Instant::now();
            let (success, output, error) = match step.action.as_str() {
                "spawn_agent" | "spawn" => {
                    let agent_type = step.agent_type.as_deref().unwrap_or("unknown");
                    self.handle_spawn_agent(agent_type)
                }
                "execute_command" | "execute" => {
                    let command = step.command.as_deref().unwrap_or("");
                    let agent_type = step.agent_id.as_deref().unwrap_or("unknown");
                    let params = step.params.clone().unwrap_or_default();
                    self.handle_execute_command(agent_type, command, &params)
                }
                "end_session" | "terminate" => {
                    // In simulation, this always succeeds
                    (true, "Session ended, all agents terminated".to_string(), None)
                }
                _ => {
                    (false, String::new(), Some(format!("Unknown action: {}", step.action)))
                }
            };

            let duration = step_start.elapsed().as_millis() as u64;

            if success {
                completed += 1;
            } else {
                failed += 1;
            }

            step_results.push(StepResult {
                step: step.step,
                description: step.description.clone(),
                action: step.action.clone(),
                success,
                output,
                error,
                duration_ms: duration,
            });
        }

        let total_duration = start.elapsed().as_millis() as u64;

        let status = if failed == 0 {
            ScenarioStatus::Completed
        } else {
            ScenarioStatus::Failed(format!("{} of {} steps failed", failed, scenario.steps.len()))
        };

        let report = ScenarioExecutionReport {
            scenario_name: scenario_name.to_string(),
            total_steps: scenario.steps.len(),
            completed_steps: completed,
            failed_steps: failed,
            status,
            steps: step_results,
            duration_ms: total_duration,
        };

        *self.last_execution.lock().unwrap() = Some(report.clone());
        report
    }

    /// Get the status of the simulation runner
    pub fn status(&self) -> SimulationRunnerStatus {
        let loaded_roles: Vec<String> = {
            let roles = self.loaded_roles.lock().unwrap();
            roles.keys().cloned().collect()
        };

        SimulationRunnerStatus {
            mode: self.mode().to_string(),
            scenario: None,
            loaded_roles,
            available_scenarios: self.list_available_scenarios(),
            last_execution: self.last_execution.lock().unwrap().clone(),
        }
    }

    // ── Internal Step Handlers ────────────────────────────────────────────

    fn handle_spawn_agent(&self, agent_type: &str) -> (bool, String, Option<String>) {
        let roles = self.loaded_roles.lock().unwrap();
        for role in roles.values() {
            if role.agent_type.as_str() == agent_type {
                return (true, format!("Agent '{}' spawned successfully", role.name), None);
            }
        }

        // If not found, try matching by name
        for role in roles.values() {
            if role.name == agent_type {
                return (true, format!("Agent '{}' spawned successfully", role.name), None);
            }
        }

        (false, String::new(), Some(format!("No role definition found for agent type '{}'", agent_type)))
    }

    fn handle_execute_command(
        &self,
        agent_type: &str,
        command: &str,
        _params: &HashMap<String, String>,
    ) -> (bool, String, Option<String>) {
        let roles = self.loaded_roles.lock().unwrap();

        // Find the role
        let role = roles.values().find(|r| {
            r.agent_type.as_str() == agent_type || r.name == agent_type
        });

        match role {
            Some(r) => {
                if let Some(response) = r.simulation_responses.get(command) {
                    // Simulate response delay
                    if response.delay_ms > 0 {
                        std::thread::sleep(std::time::Duration::from_millis(
                            response.delay_ms.min(100), // cap at 100ms in test
                        ));
                    }
                    (response.success, response.output.clone(), None)
                } else {
                    // Command not found for this agent
                    (
                        false,
                        String::new(),
                        Some(format!(
                            "Command '{}' not defined for agent type '{}'",
                            command, agent_type
                        )),
                    )
                }
            }
            None => (
                false,
                String::new(),
                Some(format!("No role loaded for agent type '{}'", agent_type)),
            ),
        }
    }
}

// ─── Tauri Commands ──────────────────────────────────────────────────────────

#[tauri::command]
pub async fn sim_set_mode(
    state: tauri::State<'_, tokio::sync::Mutex<SimulationRunner>>,
    mode: String,
) -> Result<String, String> {
    let sim_mode = match mode.as_str() {
        "off" => SimulationMode::Off,
        "agents-only" | "agents_only" => SimulationMode::AgentsOnly,
        "full" => SimulationMode::Full,
        _ => return Err(format!("Invalid simulation mode: '{}'. Use 'off', 'agents-only', or 'full'", mode)),
    };

    let runner = state.lock().await;
    runner.set_mode(sim_mode.clone());
    Ok(format!("Simulation mode set to '{}'", sim_mode))
}

#[tauri::command]
pub async fn sim_status(
    state: tauri::State<'_, tokio::sync::Mutex<SimulationRunner>>,
) -> Result<SimulationRunnerStatus, String> {
    let runner = state.lock().await;
    Ok(runner.status())
}

#[tauri::command]
pub async fn sim_load_roles(
    state: tauri::State<'_, tokio::sync::Mutex<SimulationRunner>>,
) -> Result<Vec<String>, String> {
    let runner = state.lock().await;
    Ok(runner.load_all_agent_roles())
}

#[tauri::command]
pub async fn sim_list_scenarios(
    state: tauri::State<'_, tokio::sync::Mutex<SimulationRunner>>,
) -> Result<Vec<String>, String> {
    let runner = state.lock().await;
    Ok(runner.list_available_scenarios())
}

#[tauri::command]
pub async fn sim_run_scenario(
    state: tauri::State<'_, tokio::sync::Mutex<SimulationRunner>>,
    scenario_name: String,
) -> Result<ScenarioExecutionReport, String> {
    let runner = state.lock().await;
    let report = runner.run_scenario(&scenario_name);

    if matches!(report.status, ScenarioStatus::Failed(_)) {
        // Return the report even on failure so the frontend can display it
        return Ok(report);
    }
    Ok(report)
}

#[tauri::command]
pub async fn sim_get_scenario(
    state: tauri::State<'_, tokio::sync::Mutex<SimulationRunner>>,
    scenario_name: String,
) -> Result<ScenarioDefinition, String> {
    let runner = state.lock().await;
    let base_path = format!("simulation/scenarios/{}.scenario.json", scenario_name);
    runner.load_scenario(&base_path)
}

#[tauri::command]
pub async fn sim_get_role(
    state: tauri::State<'_, tokio::sync::Mutex<SimulationRunner>>,
    role_name: String,
) -> Result<AgentRoleDefinition, String> {
    let runner = state.lock().await;
    let roles = runner.loaded_roles.lock().unwrap();
    roles.get(&role_name).cloned().ok_or_else(|| format!("Role '{}' not loaded", role_name))
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    fn test_runner() -> SimulationRunner {
        let manifest_dir = env!("CARGO_MANIFEST_DIR");
        let runner = SimulationRunner::new();

        // Override paths to be relative to workspace root (parent of manifest dir)
        let workspace_root = std::path::Path::new(manifest_dir).parent().unwrap();
        let scenario_path = workspace_root.join("simulation/scenarios");
        let agent_path = workspace_root.join("simulation/agents");

        *runner.scenario_base_path.lock().unwrap() = scenario_path.to_string_lossy().to_string();
        *runner.agent_role_base_path.lock().unwrap() = agent_path.to_string_lossy().to_string();

        runner.set_mode(SimulationMode::AgentsOnly);

        // Load agent roles from the simulation directory
        let role_paths = vec![
            agent_path.join("diagnostic-agent.agent.json"),
            agent_path.join("remediation-agent.agent.json"),
            agent_path.join("triage-agent.agent.json"),
            agent_path.join("rca-agent.agent.json"),
        ];

        for path in &role_paths {
            let path_str = path.to_string_lossy().to_string();
            let _ = runner.load_agent_role(&path_str);
        }

        runner
    }

    #[test]
    fn test_runner_initial_state() {
        let runner = SimulationRunner::new();
        assert_eq!(runner.mode(), SimulationMode::Off);
        assert!(!runner.is_active());
    }

    #[test]
    fn test_set_mode() {
        let runner = SimulationRunner::new();
        runner.set_mode(SimulationMode::AgentsOnly);
        assert_eq!(runner.mode(), SimulationMode::AgentsOnly);
        assert!(runner.is_active());

        runner.set_mode(SimulationMode::Off);
        assert!(!runner.is_active());
    }

    fn workspace_agent_path() -> std::path::PathBuf {
        let manifest_dir = env!("CARGO_MANIFEST_DIR");
        std::path::Path::new(manifest_dir).parent().unwrap().join("simulation/agents")
    }

    fn workspace_scenario_path() -> std::path::PathBuf {
        let manifest_dir = env!("CARGO_MANIFEST_DIR");
        std::path::Path::new(manifest_dir).parent().unwrap().join("simulation/scenarios")
    }

    #[test]
    fn test_load_agent_role() {
        let runner = SimulationRunner::new();
        let path = workspace_agent_path().join("diagnostic-agent.agent.json");
        let path_str = path.to_string_lossy().to_string();
        let result = runner.load_agent_role(&path_str);
        assert!(result.is_ok(), "Failed to load diagnostic agent role: {:?}", result.err());
        let role = result.unwrap();
        assert_eq!(role.name, "DiagnosticAgent");
        assert!(role.simulation_responses.contains_key("get_system_info"));
    }

    #[test]
    fn test_load_all_agent_roles() {
        let manifest_dir = env!("CARGO_MANIFEST_DIR");
        let workspace_root = std::path::Path::new(manifest_dir).parent().unwrap();
        let agent_path = workspace_root.join("simulation/agents");
        let runner = SimulationRunner::new();
        *runner.agent_role_base_path.lock().unwrap() = agent_path.to_string_lossy().to_string();
        let loaded = runner.load_all_agent_roles();
        assert!(!loaded.is_empty(), "Should have loaded at least one role");
        assert!(loaded.contains(&"DiagnosticAgent".to_string()));
        assert!(loaded.contains(&"RemediationAgent".to_string()));
        assert!(loaded.contains(&"TriageAgent".to_string()));
        assert!(loaded.contains(&"RCAAgent".to_string()));
    }

    #[test]
    fn test_list_available_scenarios() {
        let manifest_dir = env!("CARGO_MANIFEST_DIR");
        let workspace_root = std::path::Path::new(manifest_dir).parent().unwrap();
        let scenario_path = workspace_root.join("simulation/scenarios");
        let runner = SimulationRunner::new();
        *runner.scenario_base_path.lock().unwrap() = scenario_path.to_string_lossy().to_string();
        let scenarios = runner.list_available_scenarios();
        assert!(!scenarios.is_empty(), "Should find scenario files");
        assert!(scenarios.contains(&"basic-diagnostic".to_string()));
    }

    #[test]
    fn test_load_scenario() {
        let path = workspace_scenario_path().join("basic-diagnostic.scenario.json");
        let path_str = path.to_string_lossy().to_string();
        let runner = SimulationRunner::new();
        let result = runner.load_scenario(&path_str);
        assert!(result.is_ok(), "Failed to load scenario: {:?}", result.err());
        let scenario = result.unwrap();
        assert_eq!(scenario.name, "Basic Diagnostic Flow");
        assert!(!scenario.steps.is_empty());
    }

    #[test]
    fn test_get_simulation_response() {
        let runner = test_runner();
        let response = runner.get_simulation_response("Diagnostic", "get_system_info");
        assert!(response.is_some());
        assert!(response.unwrap().success);
    }

    #[test]
    fn test_get_simulation_response_unknown_command() {
        let runner = test_runner();
        let response = runner.get_simulation_response("Diagnostic", "nonexistent_command");
        assert!(response.is_none());
    }

    #[test]
    fn test_run_scenario_basic_diagnostic() {
        let runner = test_runner();
        let report = runner.run_scenario("basic-diagnostic");
        assert_eq!(report.total_steps, 8);
        assert_eq!(report.completed_steps, 8);
        assert_eq!(report.failed_steps, 0);
        assert_eq!(report.status, ScenarioStatus::Completed);
    }

    #[test]
    fn test_run_scenario_ad_diagnostic() {
        let runner = test_runner();
        let report = runner.run_scenario("ad-diagnostic");
        assert_eq!(report.total_steps, 7);
        assert_eq!(report.completed_steps, 7);
        assert_eq!(report.failed_steps, 0);
    }

    #[test]
    fn test_run_scenario_network_diagnostic() {
        let runner = test_runner();
        let report = runner.run_scenario("network-diagnostic");
        assert_eq!(report.total_steps, 8);
        assert_eq!(report.completed_steps, 8);
        assert_eq!(report.failed_steps, 0);
    }

    #[test]
    fn test_run_scenario_sccm_diagnostic() {
        let runner = test_runner();
        let report = runner.run_scenario("sccm-diagnostic");
        assert_eq!(report.total_steps, 7);
        assert_eq!(report.completed_steps, 7);
        assert_eq!(report.failed_steps, 0);
    }

    #[test]
    fn test_run_scenario_remote_triage() {
        let runner = test_runner();
        let report = runner.run_scenario("remote-triage");
        assert_eq!(report.total_steps, 4);
        assert_eq!(report.completed_steps, 4);
        assert_eq!(report.failed_steps, 0);
    }

    #[test]
    fn test_run_scenario_playbook_maintenance() {
        let runner = test_runner();
        let report = runner.run_scenario("playbook-maintenance");
        // playbook-maintenance now has 6 steps (added verification step)
        assert_eq!(report.total_steps, 6);
        assert_eq!(report.completed_steps, 6);
        assert_eq!(report.failed_steps, 0);
    }

    #[test]
    fn test_run_nonexistent_scenario() {
        let runner = test_runner();
        let report = runner.run_scenario("nonexistent");
        assert!(matches!(report.status, ScenarioStatus::Failed(_)));
    }

    #[test]
    fn test_runner_status() {
        let runner = test_runner();
        let status = runner.status();
        assert_eq!(status.mode, "agents-only");
        assert!(status.loaded_roles.contains(&"DiagnosticAgent".to_string()));
        assert!(status.available_scenarios.contains(&"basic-diagnostic".to_string()));
    }

    #[test]
    fn test_handle_spawn_agent() {
        let runner = test_runner();
        let (success, output, _) = runner.handle_spawn_agent("Diagnostic");
        assert!(success);
        assert!(output.contains("DiagnosticAgent"));

        // Unknown agent type
        let (success, _, error) = runner.handle_spawn_agent("UnknownAgent");
        assert!(!success);
        assert!(error.is_some());
    }

    #[test]
    fn test_handle_execute_command_valid() {
        let runner = test_runner();
        let params = HashMap::new();
        let (success, output, _) =
            runner.handle_execute_command("Diagnostic", "get_system_info", &params);
        assert!(success);
        assert!(output.contains("Windows 11"));
    }

    #[test]
    fn test_handle_execute_command_unknown() {
        let runner = test_runner();
        let params = HashMap::new();
        let (success, _, error) =
            runner.handle_execute_command("Diagnostic", "nonexistent", &params);
        assert!(!success);
        assert!(error.is_some());
    }

    #[test]
    fn test_run_scenario_diagnostics_expansion() {
        let runner = test_runner();
        let report = runner.run_scenario("diagnostics-expansion");
        assert_eq!(report.total_steps, 11);
        assert_eq!(report.completed_steps, 11);
        assert_eq!(report.failed_steps, 0);
        assert_eq!(report.status, ScenarioStatus::Completed);
    }

    #[test]
    fn test_run_scenario_transactional_safety() {
        let runner = test_runner();
        let report = runner.run_scenario("transactional-safety");
        assert_eq!(report.total_steps, 12);
        assert_eq!(report.completed_steps, 12);
        assert_eq!(report.failed_steps, 0);
        assert_eq!(report.status, ScenarioStatus::Completed);
    }

    #[test]
    fn test_run_scenario_noise_filter_pipeline() {
        let runner = test_runner();
        let report = runner.run_scenario("noise-filter-pipeline");
        assert_eq!(report.total_steps, 9);
        assert_eq!(report.completed_steps, 9);
        assert_eq!(report.failed_steps, 0);
        assert_eq!(report.status, ScenarioStatus::Completed);
    }

    #[test]
    fn test_run_scenario_agent_orchestration_lifecycle() {
        let runner = test_runner();
        let report = runner.run_scenario("agent-orchestration-lifecycle");
        assert_eq!(report.total_steps, 12);
        assert_eq!(report.completed_steps, 12);
        assert_eq!(report.failed_steps, 0);
        assert_eq!(report.status, ScenarioStatus::Completed);
    }

    #[test]
    fn test_all_scenarios_loaded_correctly() {
        let manifest_dir = env!("CARGO_MANIFEST_DIR");
        let workspace_root = std::path::Path::new(manifest_dir).parent().unwrap();
        let scenario_path = workspace_root.join("simulation/scenarios");
        let runner = SimulationRunner::new();
        *runner.scenario_base_path.lock().unwrap() = scenario_path.to_string_lossy().to_string();
        let scenarios = runner.list_available_scenarios();
        let expected = vec![
            "ad-diagnostic",
            "agent-orchestration-lifecycle",
            "basic-diagnostic",
            "diagnostics-expansion",
            "network-diagnostic",
            "noise-filter-pipeline",
            "playbook-maintenance",
            "remote-triage",
            "sccm-diagnostic",
            "transactional-safety",
        ];

        for s in expected {
            assert!(scenarios.contains(&s.to_string()), "Missing expected scenario: {}", s);
        }
    }
}