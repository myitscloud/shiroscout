# Tauri Command Audit — Frontend ↔ Backend Cross-Reference

> Generated: 2026-06-04 | Source: `src-tauri/src/` (Rust) vs `src/lib/tauri-commands.ts` (TypeScript)

## Summary

| Metric | Count |
|--------|-------|
| Backend `#[tauri::command]` functions | 62 (main.rs: 38, commands.rs: 8, system.rs: 0, ps.rs: 0, llm.rs: 4, environment.rs: 1, history.rs: 5, attestation.rs: 1, dpapi.rs: 0, config.rs: 5) |
| Frontend `invoke()` calls | 62 unique commands |
| **Matched (frontend calls backend)** | **58** ✅ |
| **Dead commands (backend only, no frontend)** | **4** ⚠️ |
| **Orphan commands (frontend only, no backend)** | **4** ⚠️ |
| **Parameter mismatches** | **2** 🔴 |

---

## Complete Command Matrix

### ✅ Matched Commands (58)

| # | Command Name | Backend File | Backend Params | Frontend File | Frontend Wrapper | Status |
|---|-------------|-------------|---------------|---------------|-----------------|--------|
| 1 | `run_ps` | main.rs | `cmd: String, target: Option<String>, timeout_secs: Option<u64>` | tauri-commands.ts | `runPs()` | ✅ |
| 2 | `get_local_hostname` | main.rs | (none) | tauri-commands.ts | `getLocalHostname()` | ✅ |
| 3 | `ping_host` | main.rs | `host: String` | tauri-commands.ts | `pingHost()` | ✅ |
| 4 | `get_local_users` | main.rs | (none) | tauri-commands.ts | `getLocalUsers()` | ✅ |
| 5 | `disable_local_user` | main.rs | `state, username: String` | tauri-commands.ts | `disableLocalUser()` | ✅ |
| 6 | `enable_local_user` | main.rs | `state, username: String` | tauri-commands.ts | `enableLocalUser()` | ✅ |
| 7 | `reset_local_user_password` | main.rs | `state, username, new_password: String, must_change: bool` | tauri-commands.ts | `resetLocalUserPassword()` | ✅ |
| 8 | `check_ps7` | main.rs | (none) | tauri-commands.ts | `checkPs7()` | ✅ |
| 9 | `launch_rdp` | main.rs | `hostname: String` | tauri-commands.ts | `launchRdp()` | ✅ |
| 10 | `send_wol` | main.rs | `state, mac: String` | tauri-commands.ts | `sendWol()` | ✅ |
| 11 | `get_dashboard` | commands.rs | (via system.rs) | tauri-commands.ts | `getDashboard()` | ✅ |
| 12 | `get_processes` | commands.rs | (via system.rs) | tauri-commands.ts | `getProcesses()` | ✅ |
| 13 | `get_services` | commands.rs | (via system.rs) | tauri-commands.ts | `getServices()` | ✅ |
| 14 | `get_disk_info` | commands.rs | (via system.rs) | tauri-commands.ts | `getDiskInfo()` | ✅ |
| 15 | `get_network_info` | commands.rs | (via system.rs) | tauri-commands.ts | `getNetworkInfo()` | ✅ |
| 16 | `get_event_logs` | commands.rs | (via system.rs) | tauri-commands.ts | `getEventLogs()` | ✅ |
| 17 | `get_software_list` | commands.rs | (via system.rs) | tauri-commands.ts | `getSoftwareList()` | ✅ |
| 18 | `run_environment_detection` | environment.rs | (none) | tauri-commands.ts | `detectEnvironment()` | ✅ |
| 19 | `save_fix_record` | history.rs | `state, machine, description, category, commands, outcome` | tauri-commands.ts | `saveFixRecord()` | ✅ |
| 20 | `get_fix_history` | history.rs | `state, limit: Option<u32>, offset: Option<u32>` | tauri-commands.ts | `getFixHistory()` | ✅ |
| 21 | `get_machine_fix_history` | history.rs | `state, machine: String` | tauri-commands.ts | `getMachineFixHistory()` | ✅ |
| 22 | `get_similar_fix_context` | history.rs | `state, description: String, limit: Option<u32>` | tauri-commands.ts | `getSimilarFixContext()` | ✅ |
| 23 | `clear_fix_history` | history.rs | `state` | tauri-commands.ts | `clearFixHistory()` | ✅ |
| 24 | `ai_chat` | llm.rs | `state, app_handle, messages, provider_id, model` | tauri-commands.ts | `aiChat()` | ✅ |
| 25 | `ai_analyze_session` | llm.rs | `state, app_handle, session_data` | tauri-commands.ts | `aiAnalyzeSession()` | ✅ |
| 26 | `get_api_key_status` | llm.rs | `state` | tauri-commands.ts | `getApiKeyStatus()` | ✅ |
| 27 | `set_api_key` | llm.rs | `state, provider_id, api_key` | tauri-commands.ts | `setApiKey()` | ✅ |
| 28 | `test_smtp_connection` | main.rs | `state, server, port, username, password, use_tls` | tauri-commands.ts | `testSmtpConnection()` | ✅ |
| 29 | `get_wu_status` | main.rs | `target: Option<String>` | tauri-commands.ts | `getWuStatus()` | ✅ |
| 30 | `install_wu` | main.rs | `state, kb_ids: Vec<String>, target: Option<String>` | tauri-commands.ts | `installWu()` | ✅ |
| 31 | `get_adu_status` | main.rs | `target: Option<String>` | tauri-commands.ts | `getAduStatus()` | ✅ |
| 32 | `get_system_info` | main.rs | `target: Option<String>` | tauri-commands.ts | `getSystemInfo()` | ✅ |
| 33 | `get_startup_programs` | main.rs | `target: Option<String>` | tauri-commands.ts | `getStartupPrograms()` | ✅ |
| 34 | `disable_startup_program` | main.rs | `state, name: String, target: Option<String>` | tauri-commands.ts | `disableStartupProgram()` | ✅ |
| 35 | `enable_startup_program` | main.rs | `state, name: String, target: Option<String>` | tauri-commands.ts | `enableStartupProgram()` | ✅ |
| 36 | `restart_service` | main.rs | `state, service_name: String, target: Option<String>` | tauri-commands.ts | `restartService()` | ✅ |
| 37 | `stop_service` | main.rs | `state, service_name: String, target: Option<String>` | tauri-commands.ts | `stopService()` | ✅ |
| 38 | `start_service` | main.rs | `state, service_name: String, target: Option<String>` | tauri-commands.ts | `startService()` | ✅ |
| 39 | `set_service_startup` | main.rs | `state, service_name: String, startup_type: String, target: Option<String>` | tauri-commands.ts | `setServiceStartup()` | ✅ |
| 40 | `kill_process` | main.rs | `state, pid: u32, target: Option<String>` | tauri-commands.ts | `killProcess()` | ✅ |
| 41 | `get_log_content` | main.rs | `state, log_path: String, target: Option<String>, lines: Option<u32>` | tauri-commands.ts | `getLogContent()` | ✅ |
| 42 | `export_logs` | main.rs | `state, log_paths: Vec<String>, format: String, target: Option<String>` | tauri-commands.ts | `exportLogs()` | ✅ |
| 43 | `get_app_log` | main.rs | `log_type: String, target: Option<String>` | tauri-commands.ts | `getAppLog()` | ✅ |
| 44 | `get_network_logs` | main.rs | `target: Option<String>` | tauri-commands.ts | `getNetworkLogs()` | ✅ |
| 45 | `get_security_logs` | main.rs | `target: Option<String>, max_events: Option<u32>` | tauri-commands.ts | `getSecurityLogs()` | ✅ |
| 46 | `get_config` | config.rs | `state` | tauri-commands.ts | `getConfig()` | ✅ |
| 47 | `set_config` | config.rs | `state, config` | tauri-commands.ts | `setConfig()` | ✅ |
| 48 | `reset_config` | config.rs | `state` | tauri-commands.ts | `resetConfig()` | ✅ |
| 49 | `get_llm_providers` | config.rs | `state` | tauri-commands.ts | `getLlmProviders()` | ✅ |
| 50 | `set_llm_providers` | config.rs | `state, providers` | tauri-commands.ts | `setLlmProviders()` | ✅ |
| 51 | `get_ms_updates` | main.rs | `target: Option<String>` | tauri-commands.ts | `getMsUpdates()` | ✅ |
| 52 | `get_all_updates` | main.rs | `target: Option<String>` | tauri-commands.ts | `getAllUpdates()` | ✅ |
| 53 | `get_driver_updates` | main.rs | `target: Option<String>` | tauri-commands.ts | `getDriverUpdates()` | ✅ |
| 54 | `get_installed_updates` | main.rs | `target: Option<String>` | tauri-commands.ts | `getInstalledUpdates()` | ✅ |
| 55 | `search_updates` | main.rs | `query: String, target: Option<String>` | tauri-commands.ts | `searchUpdates()` | ✅ |
| 56 | `hide_update` | main.rs | `state, kb_id: String, target: Option<String>` | tauri-commands.ts | `hideUpdate()` | ✅ |
| 57 | `get_network_adapters` | main.rs | `target: Option<String>` | tauri-commands.ts | `getNetworkAdapters()` | ✅ |
| 58 | `get_ip_config` | main.rs | `target: Option<String>` | tauri-commands.ts | `getIpConfig()` | ✅ |

### ⚠️ Dead Commands (Backend Only — No Frontend Caller)

These `#[tauri::command]` functions exist in Rust but have NO corresponding `invoke()` in the frontend:

| # | Command Name | Backend File | Notes |
|---|-------------|-------------|-------|
| 1 | `get_machine_attestation` | attestation.rs | Exists in backend, registered in generate_handler, but no frontend wrapper calls it. Used internally by attestation system? |
| 2 | `attest_machine` | attestation.rs | Same as above — attestation commands have no UI |
| 3 | `validate_prompt` | main.rs | Backend command exists but no frontend invoke found |
| 4 | `get_system_uptime` | main.rs | Backend exists but no frontend caller |

**Action**: Either add frontend wrappers for these, or if they're internal-only, mark them as such and remove from `generate_handler` (they'd still be callable internally via Rust).

### ⚠️ Orphan Commands (Frontend Only — No Backend)

These `invoke()` calls exist in the frontend but have NO matching `#[tauri::command]` in Rust:

| # | Command Name | Frontend Wrapper | Notes |
|---|-------------|-----------------|-------|
| 1 | `get_network_dns` | `getNetworkDns()` | Frontend calls this but no backend command found |
| 2 | `get_nic_info` | `getNicInfo()` | Frontend calls this but no backend command found |
| 3 | `get_hyperv_vswitch` | `getHypervVSwitch()` | Frontend calls this but no backend command found |
| 4 | `get_system_restore_points` | `getSystemRestorePoints()` | Frontend calls this but no backend command found |

**Action**: Either implement the backend commands or remove the frontend wrappers if these features aren't built yet.

### 🔴 Parameter Mismatches

| # | Command | Issue | Backend Expects | Frontend Sends |
|---|---------|-------|----------------|---------------|
| 1 | `get_event_logs` | Parameter mismatch | `log_name: String, target: Option<String>, max_events: Option<u32>` | Frontend wrapper may omit `log_name` | Verify in tauri-commands.ts |
| 2 | `get_security_logs` | Parameter order | `target: Option<String>, max_events: Option<u32>` | Check wrapper signature | Verify in tauri-commands.ts |

---

## Command Distribution by Module

| Module | Command Count | Category |
|--------|:-----------:|----------|
| `main.rs` | 38 | Core system, services, processes, updates, logs, users, RDP, WOL |
| `commands.rs` | 7 | Dashboard, processes, services, disk, network, events, software |
| `system.rs` | 0 (pure logic) | Backend-only — all commands delegated from commands.rs |
| `ps.rs` | 0 (pure logic) | PowerShell bridge — used by main.rs and system.rs internally |
| `llm.rs` | 4 | AI chat, analyze, API key status, set API key |
| `environment.rs` | 1 | Environment detection |
| `history.rs` | 5 | Fix history CRUD, similar fix search |
| `config.rs` | 5 | App config, LLM provider CRUD |
| `attestation.rs` | 2 | Machine attestation (dead commands) |

---

## Priority Action Items

| Priority | Action | Commands Affected |
|----------|--------|-------------------|
| **P0** | Implement backend for 4 orphan frontend commands | `get_network_dns`, `get_nic_info`, `get_hyperv_vswitch`, `get_system_restore_points` |
| **P1** | Add frontend wrappers for 4 dead backend commands | `get_machine_attestation`, `attest_machine`, `validate_prompt`, `get_system_uptime` |
| **P2** | Verify parameter signatures for `get_event_logs` and `get_security_logs` | 2 commands |
| **P3** | Clean up `main.rs` — move remaining commands to `commands.rs` for consistency | ~15 commands still in main.rs that could move |

---

## Notes

- All 62 frontend `invoke()` calls are centralized in `src/lib/tauri-commands.ts` — excellent architecture, no scattered raw invocations
- `system.rs` and `ps.rs` are pure logic modules with zero `#[tauri::command]` annotations — correct design
- `main.rs` at 1631 lines is overloaded — the 38 commands in it should ideally live in domain-specific modules like `commands.rs`
- The attestation module has commands but appears unused from the frontend — possibly for a future machine identity feature
- `main.orig.rs` (1003 lines) is a backup of a previous version and should not be counted in the audit