# ShiroScout Core Memory

## 1. Architectural Truths & Data Structures
> CRITICAL: Consult this section before creating new IPC commands or data models.

- **Rust -> React IPC:** All Tauri commands return `Result<T, String>`. The frontend must handle the `catch` block.
- **PowerShell Execution:** Handled via `src-tauri/src/ps_runner.rs`. Always use parameterized inputs.
- **Secret Storage:** DPAPI is fully implemented in `vault.rs`. Do not write new caching logic for API keys.
- **Noise Filter Pipeline:** Layer 2 (Invoke-SSTelemetryCollection.ps1) collects -> Layer 3 (noise_filter.rs) optimizes -> Bundle goes to AI agents. The TelemetryNoiseFilterPanel.tsx is the UI over Layers 2+3.
- **Remote Control AI Agents:** Agents are ephemeral (JIT, TTL-bounded). They receive noise-filtered Bundles, never raw event data. Role files in YAML define intent_scope. See `docs/remote-control-agents.md`.
- **Agent Role Files:** YAML format, stored in `simulation/agents/` (lab) or `config/agents/` (prod). Schema: name, role, model, ttl_seconds, intent_scope, permission_mode, prompt.
- **Baseline Storage:** NDJSON + meta.json in `config/baselines/<name>.*`. Captured from a known-good machine, used by noise_filter.rs to subtract expected events.
- **API Key Management:** Keys are user-provided and stored via vault.rs DPAPI. Never stored in config files, logs, or transmitted outside the app.

## 2. Hard-Won Lessons (The "Do Not Do" List)
> CRITICAL: These are previously attempted solutions that FAILED. Do not repeat these mistakes.

- **WMI vs CIM:** Do NOT use `Get-WmiObject`. It hangs on newer Windows builds. Always use `Get-CimInstance`.
- **Tauri CSP:** If Vite fails to load assets, do NOT edit the CSP in `tauri.conf.json`. The issue is usually a missing `localhost` mapping in the Vite config.
- **Dependency Conflicts:** Keep the `windows-rs` crate version locked. Updating it arbitrarily breaks the FFI bindings for system diagnostics.
- **LLM Raw Access:** Never give an AI agent raw PowerShell access (C6 violation). Agents can only call pre-approved commands from `cmd_catalog.rs`. The LLM chooses; it does not invent.
- **Telemetry Noise Filter UI:** The existing panel is functionally complete but UX-heavy for L1-L3 techs. Default to one-click "Analyze This PC" mode; hide advanced knobs behind an expandable section. Techs want answers in <30 seconds.

## 3. Completed Phases (Archived Log)
> Brief summaries of completed work. Move old TODO.md session logs here during the Handoff Ritual.
> Full session-granular history (sessions 1–90) is in `docs/PHASE-HISTORY.md`.

- **Phase 1 (Workgroup/Standalone):** Dashboard, Sidenav, TargetBar, System Info, Service Manager, Process Manager, Disk Tools, Local User Management, Software Inventory, Startup Manager, Event Log Viewer, PS runner, Session log/export, Command Palette. _Sessions: Pre–10_
- **Phase 2 (Log Triage + RCA Agent Pipeline):** triage.rs (Rust event scoring), rca.rs (LLM RCA), two-agent pipeline, multi-provider LLM (Anthropic, OpenAI, DeepSeek, OpenRouter, Ollama, LM Studio), Fix History DB (SQLite), known fix mapping, severity L1–L4, batch execution, AI Diagnostics UI, AD user management, Group Policy viewer, PS console, Device Manager, File Explorer, Network Config, Performance Monitor, Registry Browser, RDM, Scheduled Tasks, Security Logs, Remote Service Manager. _Sessions: 10–11_
- **Phase 3 (AI Assist Enhanced):** LLM/RAG integration, auto-diagnose engine, severity classification, auto-fix L1, chat-bot UI, file upload (.evtx/.log/.txt), conversation history, ticket creation (ServiceNow/Jira/Webhook), Credential Vault (DPAPI), Playbook Engine (20 playbooks), Template Editor (23 variables), Wake-on-LAN, Runbook Scheduler. _Sessions: 11–11b_
- **Phase 4 (Enterprise Modules):** Active Directory (ad.rs + LDAP), Azure AD/Entra ID diagnostics, Intune, SCCM client (28 tests), GPO diagnostics, Lab Simulation Mode, Fleet View, CMDB sync (Snipe-IT/ServiceNow). _Sessions: 12–14_
- **Phase 5 (Native Rust Transition):** get_services (SCM APIs), get_network_adapters (GetAdaptersAddresses), get_processes (sysinfo, <5ms), kill_process, get_drives, Wake-on-LAN (native UDP), dashboard data (sysinfo + winreg), screen capture (xcap). _Sessions: 15–18_
- **Phase 6 (Multi-Agent Orchestration):** Agent Registry, two-agent pipeline (Triage→RCA, HITL gate), ephemeral remote-control plane (Broker, mTLS, session recording, TTL), ETW consumer, WMI deep integration, crash analysis, Sysinternals sidecar, Telemetry Noise Filter (full pipeline), Shiro Horizon Theme (5 presets). _Sessions: 44–64_
- **Phase 7 (Simulation & Testing):** Agent definitions, Runner, Ollama bridge, mocks, 4 scenarios (diagnostics, transactions, noise filter, orchestration). _Sessions: 64–66_
- **Phase 8 (Fleet Management):** Fleet CRUD, groups, scheduled scanning, network auto-discovery, health dashboard/reporting, batch commands, playbook dispatch, remediation workflows, CSV/JSON export. _Sessions: 66–69_
- **Phase 9 (Hardening & Cleanup):** P-3 output hard limit (10 MB), P-4 shell_escape path fix, F-3 retry logic, F-4 ErrorBoundary, C-1 run_ps allowlist, P-12 unused import cleanup. _Sessions: 70–75_
- **Phase 10 (Testing Infrastructure):** Playwright E2E (Vault Unlock, Fleet CRUD, Triage→RCA), Rust cargo audit, cargo-tarpaulin coverage, OWASP/npm audit, Vitest component tests, k6 load testing, Lighthouse CI, a11y audit. _Sessions: 77–85_
- **Phase 11 (PS→Rust Migration):** 74 planned + 130+ extra conversions. All PowerShell runtime scripts replaced with native Rust equivalents (fix_cmds.rs, system.rs native, sccm_native.rs, wmi_native.rs, backend/ namespace). 544 tests passing. _Sessions: 87–107_
- **Phase 12 (Warning Cleanup):** 8/32 warnings fixed across ad.rs, gp.rs, system.rs, sccm.rs, main.rs. _Session: 105_
- **Phase 13 (Inline Conversions):** rca.rs, check_ps7(), collect_diagnostic_events() converted to native Rust. _Session: 106_
- **Phase 14 (Dead Code Removal):** scan.rs stripped, scan.ps1 deleted, dead modules removed. _Session: 107_
- **Phase 15 (Post-Migration Repair):** Not started.
- **Phase 16 (WMIC→Native WMI):** wmi_native.rs COM engine, all system.rs wmic calls replaced, remote WMI via Get-CimInstance -ComputerName, health_snapshot/attestation/compliance/ktm converted. _Sessions: 108–111_
- **Phase 17 (Unified Connection Layer):** target_host.rs with hostname resolution, credential store, remote execution, ConnectionInput sidebar. _Sessions: 112–117_
- **Phase 18 (Remote Control AI Agents — Lab):** AgentOrchestrator with lifecycle (spawn→active→handoff→terminate), FixExecutor trait, role YAML files, 3 NDJSON datasets, 3 scenarios, noise filter→agent pipeline, HITLGateDialog (WCAG), AgentDashboard (all phases, audit trail, TTL countdown, cancel). _23/31 items complete (74%). Sessions: 119–123_
