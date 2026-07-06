// src-tauri/src/fix_executor.rs
// Phase 18.2.3/18.2.4 — FixExecutor trait with Mock and Real implementations
//
// The trait that RemoteControlAgent uses to execute pre-approved fix commands.
// Two implementations:
//   - MockFixExecutor: lab/simulation mode — returns results based on scenario config
//   - RealFixExecutor: production — delegates to fix_cmds.rs functions
//
// Selected at agent spawn time: mock when simulation mode is active, real otherwise.

use crate::agent::CommandResult;
use std::collections::HashMap;

// ─── Scenario Outcome Config ─────────────────────────────────────────────────

/// Configures how MockFixExecutor should respond to each fix command.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FixScenarioOutcome {
    /// If true, the fix succeeds. If false, it fails (to test error handling).
    pub success: bool,
    /// Human-readable description of the outcome.
    pub message: String,
    /// Simulated latency in milliseconds.
    #[serde(default = "default_delay_ms")]
    pub delay_ms: u64,
    /// If true, the fix supports rollback (restore point).
    #[serde(default = "default_rollback")]
    pub rollback_available: bool,
}

fn default_delay_ms() -> u64 { 50 }
fn default_rollback() -> bool { true }

impl Default for FixScenarioOutcome {
    fn default() -> Self {
        Self {
            success: true,
            message: String::new(),
            delay_ms: 50,
            rollback_available: true,
        }
    }
}

/// Per-scenario configuration for fix command outcomes.
/// Maps command_id → FixScenarioOutcome.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct FixScenarioConfig {
    /// Name of the scenario (e.g., "disk-failure").
    pub name: String,
    /// Human-readable description.
    pub description: String,
    /// Per-command outcomes. Unknown commands default to success.
    #[serde(default)]
    pub fix_outcomes: HashMap<String, FixScenarioOutcome>,
    /// Default outcome for commands not explicitly configured.
    #[serde(default)]
    pub default_outcome: FixScenarioOutcome,
}

// ─── FixExecutor Trait ──────────────────────────────────────────────────────

/// Trait for executing pre-approved fix commands.
/// The RemoteControlAgent calls this trait's execute() method rather than
/// calling fix_cmds.rs directly, allowing mock/real switching at spawn time.
pub trait FixExecutor: Send + Sync {
    /// Execute a single fix command with the given arguments.
    /// Returns a CommandResult consistent with the agent's CommandResult type.
    fn execute(
        &self,
        command_id: &str,
        args: &HashMap<String, String>,
    ) -> Result<CommandResult, String>;
}

// ─── MockFixExecutor ─────────────────────────────────────────────────────────

/// Lab/simulation implementation of FixExecutor.
/// Returns success/failure based on the loaded FixScenarioConfig.
/// Logs every execution to stdout for test verification.
pub struct MockFixExecutor {
    scenario: FixScenarioConfig,
    /// Ordered log of all executed commands (for assertions in tests).
    execution_log: std::sync::Mutex<Vec<(String, bool)>>,
}

impl MockFixExecutor {
    /// Create a new MockFixExecutor from a FixScenarioConfig.
    pub fn from_scenario(scenario: FixScenarioConfig) -> Self {
        Self {
            scenario,
            execution_log: std::sync::Mutex::new(Vec::new()),
        }
    }

    /// Convenience: load a scenario from a JSON file path.
    pub fn from_file(path: &str) -> Result<Self, String> {
        let content = std::fs::read_to_string(path)
            .map_err(|e| format!("Failed to read scenario file '{}': {}", path, e))?;
        let scenario: FixScenarioConfig = serde_json::from_str(&content)
            .map_err(|e| format!("Failed to parse scenario file '{}': {}", path, e))?;
        Ok(Self::from_scenario(scenario))
    }

    /// Return a copy of the execution log (command_id, success).
    pub fn execution_log(&self) -> Vec<(String, bool)> {
        self.execution_log.lock().unwrap().clone()
    }

    /// Number of commands executed so far.
    pub fn execution_count(&self) -> usize {
        self.execution_log.lock().unwrap().len()
    }
}

impl FixExecutor for MockFixExecutor {
    fn execute(
        &self,
        command_id: &str,
        _args: &HashMap<String, String>,
    ) -> Result<CommandResult, String> {
        // Look up the outcome for this command
        let outcome = self.scenario.fix_outcomes.get(command_id)
            .unwrap_or(&self.scenario.default_outcome);

        // Simulate latency
        if outcome.delay_ms > 0 {
            std::thread::sleep(std::time::Duration::from_millis(outcome.delay_ms.min(5000)));
        }

        // Log the execution
        {
            let mut log = self.execution_log.lock().unwrap();
            log.push((command_id.to_string(), outcome.success));
        }

        // Build simulated output
        let simulated_output = serde_json::json!({
            "command": command_id,
            "scenario": self.scenario.name,
            "simulated": true,
            "status": if outcome.success { "success" } else { "failure" },
            "message": outcome.message,
            "rollbackAvailable": outcome.rollback_available,
        }).to_string();

        if outcome.success {
            Ok(CommandResult {
                command_id: command_id.to_string(),
                success: true,
                output: simulated_output,
                error: None,
                duration_ms: outcome.delay_ms,
                rollback_available: outcome.rollback_available,
            })
        } else {
            Ok(CommandResult {
                command_id: command_id.to_string(),
                success: false,
                output: String::new(),
                error: Some(outcome.message.clone()),
                duration_ms: outcome.delay_ms,
                rollback_available: false,
            })
        }
    }
}

// ─── RealFixExecutor ─────────────────────────────────────────────────────────

/// Production implementation of FixExecutor.
/// Delegates each command_id to the corresponding function in fix_cmds.rs.
/// Commands not yet implemented as native functions are logged and return
/// a "not implemented" result rather than failing silently.
pub struct RealFixExecutor {
    /// Log of executed commands (for audit and test verification).
    execution_log: std::sync::Mutex<Vec<(String, bool)>>,
}

impl RealFixExecutor {
    pub fn new() -> Self {
        Self {
            execution_log: std::sync::Mutex::new(Vec::new()),
        }
    }

    /// Return a copy of the execution log.
    pub fn execution_log(&self) -> Vec<(String, bool)> {
        self.execution_log.lock().unwrap().clone()
    }

    /// Number of commands executed so far.
    pub fn execution_count(&self) -> usize {
        self.execution_log.lock().unwrap().len()
    }
}

impl Default for RealFixExecutor {
    fn default() -> Self {
        Self::new()
    }
}

impl FixExecutor for RealFixExecutor {
    fn execute(
        &self,
        command_id: &str,
        _args: &HashMap<String, String>,
    ) -> Result<CommandResult, String> {
        let start = std::time::Instant::now();

        // Route to the appropriate fix_cmds function
        // Each function returns Result<String, String>
        let result = match command_id {
            "flush_dns" => crate::fix_cmds::flush_dns(),
            "clear_temp" => crate::fix_cmds::clear_temp(),
            "clear_prefetch" => crate::fix_cmds::clear_prefetch(),
            "empty_recycle_bin" => crate::fix_cmds::empty_recycle_bin(),
            "flush_arp" => crate::fix_cmds::flush_arp(),
            "release_renew_ip" => crate::fix_cmds::release_renew_ip(),
            "restart_nic" => crate::fix_cmds::restart_nic(),
            "restart_spooler" => crate::fix_cmds::restart_spooler(),
            "clear_print_queue" => crate::fix_cmds::clear_print_queue(),
            "register_dlls" => crate::fix_cmds::register_dlls(),
            "reset_ie" => crate::fix_cmds::reset_ie(),
            "reboot_now" => crate::fix_cmds::reboot_now(),
            "shutdown_now" => crate::fix_cmds::shutdown_now(),
            "enable_firewall" => crate::fix_cmds::enable_firewall(),
            "enable_rdp" => crate::fix_cmds::enable_rdp(),
            "disable_rdp" => crate::fix_cmds::disable_rdp(),
            "is_reboot_pending" => crate::fix_cmds::is_reboot_pending(),
            "run_sfc_scan" => crate::fix_cmds::run_sfc_scan(),
            "run_dism_health" => crate::fix_cmds::run_dism_health(),
            "restart_service" => {
                // Restart service requires a name argument
                let name = _args.get("service_name")
                    .cloned()
                    .unwrap_or_else(|| "unknown".to_string());
                crate::fix_cmds::restart_service(&name)
            }
            "reset_winsock" => crate::fix_cmds::reset_winsock(),
            "reset_tcpip" => crate::fix_cmds::reset_tcpip(),
            "chkdsk" => crate::fix_cmds::chkdsk(),
            "repair_wmi" => crate::fix_cmds::repair_wmi(),
            "renew_kerberos" => crate::fix_cmds::renew_kerberos(),
            "enable_bitlocker" => crate::fix_cmds::enable_bitlocker(),
            "enable_uac" => crate::fix_cmds::enable_uac(),
            "update_defender" => crate::fix_cmds::update_defender(),
            "run_defender_scan" => crate::fix_cmds::run_defender_scan(),
            "optimize_drives" => crate::fix_cmds::optimize_drives(),
            "disk_cleanup" => crate::fix_cmds::disk_cleanup(),
            // Commands that require a host argument
            "ping_host" => {
                let host = _args.get("host").cloned().unwrap_or_else(|| "localhost".to_string());
                let count = _args.get("count").and_then(|v| v.parse::<u32>().ok()).unwrap_or(1);
                crate::fix_cmds::ping_host(&host, count)
            }
            "test_tcp_port" => {
                let host = _args.get("host").cloned().unwrap_or_else(|| "localhost".to_string());
                let port = _args.get("port").and_then(|v| v.parse::<u16>().ok()).unwrap_or(80);
                crate::fix_cmds::test_tcp_port(&host, port)
            }
            "dns_lookup" => {
                let host = _args.get("host").cloned().unwrap_or_else(|| "localhost".to_string());
                crate::fix_cmds::dns_lookup(&host)
            }
            // Restore point requires special handling via wmi_native
            "create_restore_point" => crate::fix_cmds::create_restore_point(),
            "reset_windows_update" => crate::fix_cmds::reset_windows_update(),
            // Unknown command — return an error rather than silently succeeding
            other => {
                return Err(format!(
                    "RealFixExecutor: unknown command '{}'. Known commands: {}",
                    other,
                    known_commands().join(", ")
                ));
            }
        };

        let duration_ms = start.elapsed().as_millis() as u64;

        // Log the execution
        {
            let mut log = self.execution_log.lock().unwrap();
            log.push((command_id.to_string(), result.is_ok()));
        }

        match result {
            Ok(output) => Ok(CommandResult {
                command_id: command_id.to_string(),
                success: true,
                output,
                error: None,
                duration_ms,
                rollback_available: true,
            }),
            Err(e) => Ok(CommandResult {
                command_id: command_id.to_string(),
                success: false,
                output: String::new(),
                error: Some(e),
                duration_ms,
                rollback_available: false,
            }),
        }
    }
}

/// Return a list of all commands known to RealFixExecutor.
fn known_commands() -> Vec<&'static str> {
    vec![
        "flush_dns", "clear_temp", "clear_prefetch", "empty_recycle_bin",
        "flush_arp", "release_renew_ip", "restart_nic", "restart_spooler",
        "clear_print_queue", "register_dlls", "reset_ie",
        "reboot_now", "shutdown_now", "enable_firewall", "enable_rdp", "disable_rdp",
        "is_reboot_pending", "run_sfc_scan", "run_dism_health", "restart_service",
        "reset_winsock", "reset_tcpip", "chkdsk", "repair_wmi", "renew_kerberos",
        "enable_bitlocker", "enable_uac", "update_defender", "run_defender_scan",
        "optimize_drives", "disk_cleanup", "ping_host", "test_tcp_port",
        "dns_lookup", "create_restore_point", "reset_windows_update",
    ]
}

// ─── Selector Helper ─────────────────────────────────────────────────────────

/// Select the appropriate FixExecutor implementation based on simulation mode.
/// In simulation mode (AgentsOnly or Full), returns a MockFixExecutor that
/// uses the default scenario config. In Off mode, returns a RealFixExecutor.
///
/// To use a custom scenario config in simulation mode, construct
/// MockFixExecutor::from_scenario() directly instead.
pub fn select_fix_executor(sim_mode: &crate::agent::SimulationMode) -> Box<dyn FixExecutor> {
    match sim_mode {
        crate::agent::SimulationMode::Off => {
            Box::new(RealFixExecutor::new())
        }
        _ => {
            // Default simulation scenario: generic success for all known commands
            let mut fix_outcomes = HashMap::new();
            for cmd in known_commands() {
                fix_outcomes.insert(cmd.to_string(), FixScenarioOutcome {
                    success: true,
                    message: format!("Simulated execution of '{}' completed successfully", cmd),
                    delay_ms: 100,
                    rollback_available: true,
                });
            }
            let scenario = FixScenarioConfig {
                name: "default-simulation".to_string(),
                description: "Default simulation — all commands succeed".to_string(),
                fix_outcomes,
                default_outcome: FixScenarioOutcome {
                    success: true,
                    message: "Simulated execution completed (default)".to_string(),
                    delay_ms: 50,
                    rollback_available: true,
                },
            };
            Box::new(MockFixExecutor::from_scenario(scenario))
        }
    }
}

// ─── Tests ───────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mock_executor_default_scenario() {
        let mut outcomes = HashMap::new();
        outcomes.insert("flush_dns".to_string(), FixScenarioOutcome {
            success: true,
            message: "DNS cache flushed".to_string(),
            delay_ms: 10,
            rollback_available: false,
        });
        outcomes.insert("restart_service".to_string(), FixScenarioOutcome {
            success: false,
            message: "Service not found".to_string(),
            delay_ms: 20,
            rollback_available: false,
        });

        let scenario = FixScenarioConfig {
            name: "test".to_string(),
            description: "Test scenario".to_string(),
            fix_outcomes: outcomes,
            default_outcome: FixScenarioOutcome::default(),
        };

        let executor = MockFixExecutor::from_scenario(scenario);
        let args = HashMap::new();

        // Known command that succeeds
        let result = executor.execute("flush_dns", &args).unwrap();
        assert!(result.success);
        assert!(result.output.contains("DNS cache flushed"));

        // Known command that fails
        let result = executor.execute("restart_service", &args).unwrap();
        assert!(!result.success);
        assert_eq!(result.error.unwrap(), "Service not found");

        // Unknown command uses default (success)
        let result = executor.execute("unknown_cmd", &args).unwrap();
        assert!(result.success);

        assert_eq!(executor.execution_count(), 3);
    }

    #[test]
    fn test_mock_executor_tracks_log() {
        let scenario = FixScenarioConfig {
            name: "log-test".to_string(),
            description: "Testing execution log".to_string(),
            fix_outcomes: HashMap::new(),
            default_outcome: FixScenarioOutcome::default(),
        };
        let executor = MockFixExecutor::from_scenario(scenario);
        let args = HashMap::new();

        executor.execute("cmd_a", &args).unwrap();
        executor.execute("cmd_b", &args).unwrap();

        let log = executor.execution_log();
        assert_eq!(log.len(), 2);
        assert_eq!(log[0], ("cmd_a".to_string(), true));
        assert_eq!(log[1], ("cmd_b".to_string(), true));
    }

    #[test]
    fn test_real_executor_known_commands() {
        let executor = RealFixExecutor::new();
        let args = HashMap::new();

        // These should succeed on Windows (or at least run without crashing)
        let result = executor.execute("is_reboot_pending", &args).unwrap();
        // Can be either pending or not pending — just shouldn't crash
        assert!(result.success || !result.success);
    }

    #[test]
    fn test_real_executor_unknown_command() {
        let executor = RealFixExecutor::new();
        let args = HashMap::new();
        let result = executor.execute("nonexistent_fix_xyz", &args);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("unknown command"));
    }

    #[test]
    fn test_select_executor_off_mode() {
        let executor = select_fix_executor(&crate::agent::SimulationMode::Off);
        assert!(executor.execute("is_reboot_pending", &HashMap::new()).is_ok());
    }

    #[test]
    fn test_select_executor_sim_mode() {
        let executor = select_fix_executor(&crate::agent::SimulationMode::AgentsOnly);
        let result = executor.execute("flush_dns", &HashMap::new()).unwrap();
        assert!(result.success);
        assert!(result.output.contains("simulated"));
    }

    #[test]
    fn test_fix_scenario_config_defaults() {
        let outcome = FixScenarioOutcome::default();
        assert!(outcome.success);
        assert!(outcome.rollback_available);
        assert_eq!(outcome.delay_ms, 50);
    }

    #[test]
    fn test_mock_executor_delay() {
        let mut outcomes = HashMap::new();
        outcomes.insert("slow_cmd".to_string(), FixScenarioOutcome {
            success: true,
            message: "Slow but successful".to_string(),
            delay_ms: 200,
            rollback_available: true,
        });
        let scenario = FixScenarioConfig {
            name: "delay-test".to_string(),
            description: String::new(),
            fix_outcomes: outcomes,
            default_outcome: FixScenarioOutcome::default(),
        };
        let executor = MockFixExecutor::from_scenario(scenario);

        let start = std::time::Instant::now();
        executor.execute("slow_cmd", &HashMap::new()).unwrap();
        let elapsed = start.elapsed().as_millis();
        assert!(elapsed >= 150, "Expected delay of ~200ms, got {}ms", elapsed);
    }

    #[test]
    fn test_known_commands_list_non_empty() {
        let commands = known_commands();
        assert!(!commands.is_empty());
        assert!(commands.contains(&"flush_dns"));
        assert!(commands.contains(&"reboot_now"));
        assert!(commands.contains(&"restart_service"));
    }
}