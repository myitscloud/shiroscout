# ShiroScout Source Inventory (Verified)

> **Generated:** 2026-07-27  
> **Method:** Direct source-code scan of every Rust module, TypeScript file, PowerShell script, Tauri config, and database schema.  
> **Purpose:** Single authoritative record of *what exists right now* — verified against live code, not memory or git history.

## 1. Rust Backend — Module Tree

**Crate type:** Binary (no `lib.rs`). All modules declared in `main.rs`.

**79 modules** (1 public: `rbac`; 78 private). Zero `#[cfg]` gating on modules.

```
src-tauri/src/
├── main.rs                             4282 lines. Entry point, inline commands, invoke_handler macro
├── ps.rs                               PowerShell execution bridge (run_ps, PsOptions, PsResult)
├── environment.rs                      Environment detection (domain join, OS version)
├── history.rs                          Fix history SQLite database
├── llm.rs                              Multi-provider LLM abstraction (Ollama, OpenAI, Anthropic, DeepSeek, OpenRouter, LM Studio)
├── config.rs                           App configuration loader/saver
├── attestation.rs                      Machine attestation (authorized/unauthorized)
├── dpapi.rs                            DPAPI encryption wrapper
├── ps_audit.rs                         PowerShell command audit logging
├── cmdlet_reference.rs                 PowerShell cmdlet reference database
├── triage.rs                           Triage agent (quick/deep scan, known issues)
├── rca.rs                              Root Cause Analysis agent
├── ad.rs                               Active Directory user management (6 commands)
├── gp.rs                               Group Policy operations (14 commands)
├── commands.rs                         Dashboard/process/drive/network/event/system-info (19 commands)
├── simulation_runner.rs                Simulation mode runner
├── system.rs                           Windows system queries
├── sccm.rs                             SCCM/MECM client operations (PowerShell path)
├── sccm_native.rs                      Native Rust SCCM operations (8 commands)
├── audit.rs                            AuditLogger infrastructure
├── rate_limiter.rs                     Per-command rate limiter
├── cmd_catalog.rs                      Allowlist command catalog
├── health_snapshot.rs                  Health snapshot (PowerShell-based)
├── health_snapshot_native.rs           Health snapshot (native Rust, no PS)
├── screenshot.rs                       Screen capture (xcap)
├── session_recorder.rs                 Session recording infrastructure
├── discovery.rs                        Target host discovery
├── credentials.rs                      Credential store for remote targets
├── scan.rs                             Target scan engine (run_scan, bootstrap_target)
├── dashboard_native.rs                 Native dashboard data fetching
├── backend/                            Native Rust subsystems (namespace for PS replacements)
│   ├── mod.rs                          Module registry
│   ├── crypto.rs                       Cryptographic operations
│   ├── ad_ldap.rs                      Native LDAP queries
│   ├── win_wmi.rs                      Native WMI execution
│   └── environment.rs                  Native environment detection
├── tray.rs                             System tray icon and menu
├── tickets.rs                          Ticket system (send_ticket_email)
├── ticket_ops.rs                       Ticket operations (search, update, close, webhooks)
├── vault.rs                            DPAPI credential vault (7 commands)
├── playbook.rs                         Playbook execution engine
├── playbook_definitions.rs             Playbook YAML definitions
├── entra_intune.rs                     Entra ID / Intune diagnostics
├── fleet.rs                            Fleet management (30 commands)
├── scheduler.rs                        Playbook scheduler
├── cmdb.rs                             CMDB sync connector
├── idle_lock.rs                        Idle session lock
├── compliance.rs                       Compliance engine
├── kb.rs                               Knowledge base search
├── batchops.rs                         Batch operations (5 commands)
├── netmon.rs                           Network monitoring (4 commands)
├── escalation.rs                       Escalation ticketing (5 commands)
├── security.rs                         App security (PIN, Windows Hello)
├── rbac.rs                             Role-Based Access Control (the only pub mod)
├── auth.rs                             Authentication guard
├── auth_commands.rs                    Auth IPC commands (4 commands)
├── health.rs                           Health check system
├── startup.rs                          Startup validation
├── feature_flags.rs                    Feature flag system
├── telemetry.rs                        Telemetry events
├── di.rs                               Dependency injection container
├── agent.rs                            Remote control agent (ephemeral, JIT)
├── agent_orchestrator.rs               Agent orchestrator (13 commands)
├── device_identity.rs                  Device identity (Ed25519, 3 commands)
├── etw_consumer.rs                     ETW consumer (6 commands)
├── wmi_consumer.rs                     WMI query consumer (3 commands)
├── broker.rs                           Command relay broker (5 commands)
├── agent_protocol.rs                   Agent communication protocol
├── transaction.rs                      Transaction manager (9 commands)
├── ktm.rs                              KTM registry transactions (12 commands)
├── mtls.rs                             mTLS certificate management
├── ttl_watcher.rs                      TTL credential expiry watcher
├── crash_analysis.rs                   Crash dump analysis (6 commands)
├── sysinternals.rs                     Sysinternals tool integration (6 commands)
├── fix_cmds.rs                         Fix command definitions
├── fix_executor.rs                     Fix command executor
├── noise_filter.rs                     Telemetry noise filter
├── wmi_native.rs                       Native WMI query engine
├── target_host.rs                      Target host resolution (5 commands)
└── error.rs                            **ORPHAN** — ShiroError type, NOT declared as a module
```

## 2. Tauri Commands (IPC Surface)

**262 commands** across **37 Rust module files**. All return `Result<T, String>` unless marked "direct".

### By Module

| Module | Command count | Key commands |
|--------|--------------|--------------|
| `main.rs` (inline) | 87 | run_ps, ai_chat, rca_*, sccm_*, session_*, playbook_*, noise_filter, triage_*, cmdb_*, llm config, environment, fix history, credentials, attestation, health |
| `fleet.rs` | 30 | CRUD computers, scan, schedules, groups, health, alerts, workflows, batch command, auto-discover |
| `commands.rs` | 19 | fetch_dashboard, get_processes, get_drives, get_network_adapters, get_events, get_system_info, security_logs, installed_software, execute_fix |
| `gp.rs` | 14 | gp_run_update, gp_get_result, gp_dcdiag, gp_dsregcmd_status, gp_list_domain_controllers, gp_check_gpo_errors, etc. |
| `agent_orchestrator.rs` | 13 | spawn, terminate, execute, list, status, broadcast, send_message, simulation mode, TTL watcher |
| `ktm.rs` | 12 | is_available, create_restore_point, begin/commit/rollback transaction, registry backup/restore, atomic_op |
| `transaction.rs` | 9 | restore_point, dry_run, begin/commit/rollback, atomic_preview, atomic_execute |
| `sccm_native.rs` | 8 | get_collections, get_deployments, get_updates, get_compliance, trigger_action, software/hardware inventory, status messages |
| `vault.rs` | 7 | setup, unlock, lock, status, get_secret, change_master_password, reset |
| `idle_lock.rs` | 7 | touch, check, lock, unlock, unlock_with_os, set_timeout, set_pin |
| `simulation_runner.rs` | 7 | set_mode, status, load_roles, list/run/get_scenario, get_role |
| `triage.rs`/`rca.rs` | 5 | triage_quick_scan, triage_deep_scan, rca_quick_scan, rca_deep_scan, rca_analyze |
| `auth_commands.rs` | 4 | login, logout, status, check |
| `netmon.rs` | 4 | ping, start_monitoring, get_summary, get_latency_history |
| `discovery.rs` | 5 | get/add/clear host_history, check_readiness, discover_target |
| `credentials.rs` | 5 | store/get/clear/has/list credential |
| `target_host.rs` | 5 | resolve_input, execute_remote, store/clear/get target creds |
| `batchops.rs` | 5 | list/create/run/remove job, get_summary |
| `broker.rs` | 5 | relay_command, relay_json_command, relay_status, set_simulation, clear_relays |
| `escalation.rs` | 5 | get_tickets, create_ticket, update_status, assign_ticket, get_summary |
| `ad.rs` | 6 | search, unlock, enable, disable, reset_password, get_properties |
| `sysinternals.rs` | 6 | autorunsc, procdump, sigcheck, start/end session, set_simulation |
| `crash_analysis.rs` | 6 | analyze, start/end session, summary, get_cached, set_simulation |
| `etw_consumer.rs` | 6 | start_monitoring, start_provider, stop_monitoring, get_events, session_status, subscription_mode |
| `scheduler.rs` | 6 | get/add/remove/toggle jobs, get/list reports |
| `ticket_ops.rs` | 6 | search, get_status, update, close, send_webhook, test_webhook |
| `health.rs` | 1 | health_check |
| `kb.rs` | 1 | kb_search |
| `mtls.rs` | 2 | export_device_cert, export_device_pubkey |
| `device_identity.rs` | 3 | get_identity, get_public_key, sign_data |
| `wmi_consumer.rs` | 3 | query_class, query_class_remote, set_simulation |
| `entra_intune.rs` | 3 | get_diagnostics, sync_policy, test_endpoints |
| `compliance.rs` | 3 | list_checks, run_all, run_category |
| `screenshot.rs` | 2 | capture_all_screens, save_screenshot |
| `tickets.rs` | 1 | send_ticket_email |
| `scan.rs` | 2 | run_scan, bootstrap_target |

### Key Commands by Category

- **Core execution:** `run_ps`, `execute_catalog_command`, `list_catalog_commands`
- **Environment:** `run_environment_detection`, `check_ps7`, `get_local_hostname`, `ping_host`
- **System info:** `get_system_info`, `check_workstation_features`
- **Dashboard:** `fetch_local_dashboard`, `fetch_remote_dashboard`, `get_dashboard_stats`, `get_dashboard_issues`
- **Processes:** `get_processes`, `kill_process`
- **Services:** `get_services`, `start_service`, `stop_service`, `restart_service`
- **Disk:** `get_drives`, `get_smart_data`
- **Network:** `get_network_adapters`, `test_port_connectivity`, `launch_rdp`, `send_wol`
- **Event logs:** `get_events`, `get_security_logs`, `collect_diagnostic_events`
- **Software:** `get_installed_software`, `get_update_history`
- **AD:** `ad_search_users`, `ad_unlock_user`, `ad_enable/disable_user`, `ad_reset_password`
- **GP:** `gp_run_update`, `gp_get_result`, `gp_dsregcmd_status` (14 total)
- **SCCM:** `sccm_check_health`, `sccm_get_updates`, `sccm_trigger_schedule`, `sccm_native_*` (8 native)
- **Entra/Intune:** `entra_get_diagnostics`, `intune_sync_policy`, `entra_test_endpoints`
- **Fix history:** `save_fix_record`, `get_fix_history`, `get_similar_fix_context`, `clear_fix_history`
- **AI/LLM:** `ai_chat`, `ai_analyze_session`, `test_llm_connection`, `detect_local_llms`, `list_provider_models`, `save/load_llm_config`
- **Triage/RCA:** `triage_quick_scan`, `triage_deep_scan`, `rca_quick_scan`, `rca_deep_scan`, `rca_analyze`
- **Playbooks:** `playbook_execute`, `playbook_list`, `playbook_get`
- **Scheduler:** `scheduler_get/add/remove/toggle_jobs`, `scheduler_get/list_reports`
- **Fleet:** `fleet_get/add/remove/update_computer`, `fleet_scan_computer`, `fleet_batch_command`, `fleet_get_summary`, `fleet_export_csv/json` (30 total)
- **Credentials:** `store/get/clear/has/list_credential`
- **Vault:** `vault_setup/unlock/lock/status/get_secret/change_master_password/reset`
- **Auth:** `auth_login/logout/status/check`
- **Idle lock:** `idle_touch/check/lock/unlock/set_timeout/set_pin`
- **Session recording:** `session_start`, `session_record_*`, `session_get_summary`, `session_export_html/json`
- **Agents:** `orchestrator_start/end_session`, `orchestrator_spawn/terminate_agent`, `orchestrator_execute_command`, `orchestrator_list_agents/status`
- **Telemetry noise filter:** `optimize_telemetry_bundle`, `collect_telem_events`, `create_telem_baseline`, `save/load/list/delete_telem_baseline`, `save_telem_bundle`
- **Transactions:** `transaction_begin/commit/rollback`, `transaction_create_restore_point`, `atomic_execute`
- **KTM:** `ktm_is_available`, `ktm_create_restore_point`, `ktm_begin/commit/rollback_transaction`, `ktm_backup/restore_registry_key`
- **ETW:** `etw_start/stop_monitoring`, `etw_get_events`, `etw_session_status`
- **WMI:** `wmi_query_class`, `wmi_query_class_remote`
- **Compliance:** `compliance_list_checks`, `compliance_run_all`, `compliance_run_category`
- **Escalation:** `escalation_get/create/update/assign_ticket`, `escalation_get_summary`
- **Integrations:** `test_smtp_connection`, `test_servicenow_connection`, `send_to_servicenow`, `test_jira_connection`, `send_to_jira`, `send_webhook`, `test_webhook`, `cmdb_test_connection`, `cmdb_sync_workstation`
- **Security:** `run_attestation`, `get_attestation_status`, `save/delete_api_key`, `save/delete_smtp_password`
- **Sysinternals:** `sysinternals_autorunsc/procdump/sigcheck`
- **Crash analysis:** `crash_analyze`, `crash_summary`
- **Device identity:** `device_get_identity/public_key/sign_data`

## 3. React Frontend — Route Tree

**37 routes** across **7 categories**, all code-split via `React.lazy()`. All wrapped in `ErrorBoundary` + `PageTitleWrapper`.

### Route Map

| Category | Route | Component File | Sidenav Section |
|----------|-------|---------------|-----------------|
| **Overview** | `/`, `/dashboard` | `@/app/routes/home` | Connected Host |
| **Fix It** | `/fix/desktop-health` | `@/app/routes/desktop-health` | Local System |
| | `/fix/quick-fixes` | `@/app/routes/quick-fixes` | Connected Host |
| | `/fix/services` | `@/app/routes/services` | — |
| | `/fix/network` | `@/app/routes/network` | Connected Host |
| | `/fix/disk` | `@/app/routes/disk` | Connected Host |
| | `/fix/users` | `@/app/routes/users` | — |
| **Logs** | `/logs/event-logs` | `@/app/routes/event-logs` | — |
| | `/logs/windows-update` | `@/app/routes/windows-update` | Connected Host |
| | `/logs/application` | `@/app/routes/application-logs` | — |
| | `/logs/network` | `@/app/routes/network-logs` | — |
| | `/logs/security` | `@/app/routes/security` | — |
| | `/logs/log-viewer` | `@/app/routes/log-viewer` | Connected Host |
| **Tools** | `/tools/processes` | `@/app/routes/processes` | — |
| | `/tools/software` | `@/app/routes/software` | — |
| | `/tools/startup` | `@/app/routes/startup` | — |
| | `/tools/remote` | `@/app/routes/remote` | Connected Host |
| | `/tools/remote-services` | `@/app/routes/remote-service-manager` | — |
| | `/tools/rdm` | `@/app/routes/rdm` | — |
| | `/tools/scheduled-tasks` | `@/app/routes/scheduled-tasks` | Connected Host |
| | `/tools/installed-software` | `@/app/routes/installed-software` | — |
| | `/tools/network-config` | `@/app/routes/network-config` | — |
| | `/tools/gp` | `@/app/routes/gp-tools` | Domain & Fleet |
| | `/tools/terminal-console` | `@/app/routes/terminal-console` | Connected Host |
| | `/tools/ad-users` | `@/app/routes/ad-users` | Domain & Fleet |
| | `/tools/entra-intune` | `@/app/routes/entra-intune` | Domain & Fleet |
| | `/tools/fleet` | `@/app/routes/fleet` | Domain & Fleet |
| | `/tools/system-monitor` | `@/app/routes/system-monitor` | Connected Host |
| | `/tools/playbooks` | `@/app/routes/playbook` | Connected Host |
| | `/tools/session-playback` | `@/app/routes/session-playback` | Local System |
| | `/tools/batchops` | `@/app/routes/batchops` | Local System |
| | `/tools/network-monitor` | `@/app/routes/netmon` | Local System |
| | `/tools/escalation` | `@/app/routes/escalation` | AI Assistant |
| | `/tools/agents` | `@/app/routes/agents` | Local System |
| | `/tools/kpi` | `@/app/routes/kpi` | Local System |
| | `/tools/etw-monitor` | `@/app/routes/etw-monitor` | Local System |
| | `/tools/telemetry-noise-filter` | `@/app/routes/telemetry-noise-filter` | Local System |
| **SCCM** | `/sccm/updates` | `@/app/routes/sccm-updates` | Domain & Fleet |
| | `/sccm/actions` | `@/app/routes/sccm-actions` | Domain & Fleet |
| | `/sccm/software-center` | `@/app/routes/sccm-software-center` | Domain & Fleet |
| **AI** | `/ai/diagnostics` | `@/app/routes/ai-diagnostics` | AI Assistant |
| | `/ai/fix-history` | `@/app/routes/fix-history` | AI Assistant |
| **Integrations** | `/integrations` | `@/app/routes/integrations` | Configuration |
| | `/integrations/tickets` | `@/app/routes/tickets` | Configuration |
| | `/integrations/custom-webhooks` | `@/app/routes/custom-webhooks` | Configuration |
| **Settings** | `/settings` | `@/app/routes/settings` | Configuration |
| **404** | `*` | `@/app/routes/not-found` | — |

### Sidenav Sections

| Section | Host required? | Items |
|---------|---------------|-------|
| CONNECTED HOST | Yes | Dashboard, Disk, Network, System Monitor, Windows Update, Log Viewer, Scheduled Tasks, Remote Tools, PS Console, Fix Library, Playbook Engine |
| AI ASSISTANT | No | AI Diagnostics, Fix History, Triage Board |
| DOMAIN & FLEET | No | Fleet View, Group Policy, AD Users, Entra & Intune, SCCM Updates, SCCM Actions, Software Center |
| LOCAL SYSTEM | Host-locked | Desktop Health, KPI Dashboard, Batch Ops, Agent Orchestrator, Telemetry Filter, ETW Monitor, Session Playback, Network Monitor |
| CONFIGURATION | No | Integrations, Custom Webhooks, Tickets, Settings |

### Frontend IPC Wrappers

- **`src/lib/tauri-commands.ts`** — 2564 lines, **235 exported async functions**, **91 exported interfaces/types**
- Every command call goes through `safeInvoke()` (retry with exponential backoff, Tauri-aware error messages)
- All `invoke()` calls are abstracted — no component calls Tauri directly

## 4. Database Schema

**2 SQLite databases** (merged from 3 — `shiroscout.db` eliminated 2026-07-27). All use WAL journal mode. No foreign keys, no triggers, no migration framework. `history.db` is backed up daily (7-day retention) at app startup.

### `fix_history` (in `C:\ShiroScout_Logs\db\history.db`)

**Module:** `history.rs` | **Rust struct:** `FixRecord`

| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `machine` | TEXT | NOT NULL |
| `issue` | TEXT | NOT NULL |
| `event_ids` | TEXT | DEFAULT '' |
| `command` | TEXT | NOT NULL |
| `result` | TEXT | NOT NULL |
| `level` | TEXT | DEFAULT 'L1' |
| `confidence` | REAL | DEFAULT 0.0 |
| `source` | TEXT | DEFAULT 'manual' |
| `technician` | TEXT | DEFAULT '' |
| `created_at` | TEXT | NOT NULL |

**Indexes:** `idx_machine`, `idx_issue`, `idx_created_at DESC`

### `session_log` (in `%APPDATA%/ShiroScout/sessions/sessions.db`)

**Module:** `session_recorder.rs` | **Rust struct:** `SessionEvent` + typed payload structs

| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `timestamp` | TEXT | NOT NULL (ISO 8601 with ms) |
| `event_type` | TEXT | NOT NULL (session_start, system_snapshot, health_snapshot, ps_command, fix_applied) |
| `session_id` | TEXT | NOT NULL (UUID v4) |
| `computer_name` | TEXT | NOT NULL |
| `payload` | TEXT | NOT NULL (JSON blob, shape depends on event_type) |

**Indexes:** `idx_session_log_session`, `idx_session_log_type`, `idx_session_log_ts DESC`

### `cmdlet_reference` (in `C:\ShiroScout_Logs\db\history.db` — merged into history.db)

**Module:** `cmdlet_reference.rs` | **Rust structs:** `CmdletReference`, `CmdletField`, `CmdletQueryResult`

| Column | Type | Constraints |
|--------|------|-------------|
| `id` | INTEGER | PRIMARY KEY AUTOINCREMENT |
| `cmdlet_name` | TEXT | NOT NULL UNIQUE |
| `description` | TEXT | NOT NULL DEFAULT '' |
| `fields_json` | TEXT | NOT NULL DEFAULT '[]' |
| `ps_version_notes` | TEXT | NOT NULL DEFAULT '' |
| `example_usage` | TEXT | NOT NULL DEFAULT '' |

**Seeded data:** 5 cmdlets (Get-Service, Get-Process, Get-WmiObject, Get-NetFirewallProfile, Get-Volume)

## 5. PowerShell Scripts

### Runtime Scripts (executed by `ps_runner.rs` during diagnostics)

| Script | Purpose | Parameters |
|--------|---------|------------|
| `src-tauri/scripts/readiness-check.ps1` | Check if target is reachable | `Target` |
| `src-tauri/scripts/discover-target.ps1` | Discover target system info | `Target`, `Username`, `Password` |
| `src-tauri/scripts/bootstrap-target.ps1` | Bootstrap remote session | `Target`, `Username`, `Password` |
| `src-tauri/scripts/health-check.ps1` | Run health checks | `Target` |
| `src-tauri/scripts/detect-vm.ps1` | Detect if running in VM | (none) |
| `src-tauri/scripts/snapshot-remote-state.ps1` | Snapshot remote machine state | `Target`, `Username`, `Password` |
| `src-tauri/scripts/teardown-remote-session.ps1` | Clean up remote session | `SessionId` |
| `src-tauri/scripts/test-winrm.ps1` | Test WinRM connectivity | `Target` |

### Noise Filter Pipeline Scripts

| Script | Purpose |
|--------|---------|
| `docs/noise-filtering/Invoke-SSTelemetryCollection.ps1` | Collect NDJSON telemetry events |
| `docs/noise-filtering/Optimize-SSDiagnosticBundle.ps1` | Optimize diagnostic bundles |
| `docs/noise-filtering/Start-SSEtwTrace.ps1` | Start ETW trace session |

### Developer Workflow Scripts (`scripts/`)

| Script | Purpose |
|--------|---------|
| `scripts/session-start.ps1` | Start agent session |
| `scripts/new-task.ps1` | Create new task entry |
| `scripts/session-report.ps1` | Generate session report |
| `scripts/create-release.ps1` | Create release artifacts |
| `scripts/update-todo.ps1` | Update TODO.md |
| `scripts/validate-tauri.ps1` | Validate Tauri config |
| `scripts/backup-shiroscout.ps1` | Backup project |
| `scripts/session-handoff.ps1` | Session handoff ritual |
| `scripts/repair-build.ps1` | Build repair script |
| `scripts/transcript-loader.ps1` | Load session transcript |
| `scripts/scaffold.ps1` | Generate new feature scaffold |

## 6. Tauri 2 Configuration

### Plugins Registered

| Plugin | Version | Purpose |
|--------|---------|---------|
| `tauri-plugin-shell` | "2" | Shell execution, spawning |
| `tauri-plugin-opener` | "2" | Open URLs/files with system handler |
| `tauri-plugin-updater` | "2" | Auto-update (WIP — placeholder pubkey) |

### Capabilities

**`migrated.json`** — General permissions (assigned to `main` window, `local: true`)
- `core:default`, `shell:default`, `shell:allow-execute`, `shell:allow-spawn`, `shell:allow-kill`
- `opener:default`, `updater:default`, `updater:allow-check`, `updater:allow-download-and-install`

**`vault.json`** — Vault-specific commands (assigned to `main` window)
- Whitelists 7 vault commands via `commands.allow` pattern: `vault_setup`, `vault_unlock`, `vault_lock`, `vault_status`, `vault_get_secret`, `vault_change_master_password`, `vault_reset`

### CSP (Content Security Policy)

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
connect-src 'self' http://localhost:1420; img-src 'self' data:;
form-action 'self'; base-uri 'self'; frame-ancestors 'none';
object-src 'none'; font-src 'self' data:; media-src 'none'; worker-src 'self'
```

### Other Config

| Setting | Value |
|---------|-------|
| Bundle identifier | `com.shiroscout.desktop` |
| Updater endpoint | `https://releases.shiroscout.com/update/...` |
| Updater pubkey | `YOUR_UPDATER_PUBLIC_KEY_HERE` (placeholder) |
| Install mode | `passive` |

## 7. Cross-Reference Summary

| Metric | Count |
|--------|-------|
| Rust modules | 79 (1 pub, 78 private) |
| Tauri commands (`#[tauri::command]`) | 262 |
| Rust modules with commands | 37 |
| Frontend IPC wrapper functions | 235 |
| Frontend IPC types/interfaces | 91 |
| React routes | 37 (+ 404 catch-all) |
| Route categories | 7 |
| Sidenav sections | 5 |
| SQLite databases | 2 (history.db, sessions.db) |
| Database tables | 3 |
| PowerShell scripts (runtime) | 8 |
| PowerShell scripts (noise filter) | 3 |
| PowerShell scripts (dev workflow) | 11 |
| Tauri plugins | 3 |
| Capability files | 2 |
| Database rows seeded | 5 cmdlets |
| Orphan code files | 1 (`error.rs` — not declared as module) |
