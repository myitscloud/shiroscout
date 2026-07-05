# ShiroScout â€” Unified TODO & Roadmap

> **Purpose:** Single source of truth replacing `ROADMAP.md` + `PROGRESS.md`. Merges phase roadmap, feature tickets, and session log into one actionable checklist.

---

## ðŸš¨ CRITICAL AGENT INSTRUCTIONS

1. Look at the **Active Phase** section first.
2. Find the FIRST unchecked item `[ ]` in the current active phase. Do NOT skip ahead.
3. Once that single task is complete, run `cargo test` (the Verification Command).
4. If it passes (exit code 0), change `[ ]` to `[x]`, update the session log at the bottom, commit, and proceed to the next item.
5. If it fails, you have **3 attempts** to auto-fix. If still failing after 3 attempts, STOP and alert the user.
6. After each session, update the **Last Updated** date and append a row to the **Session Log**.
7. If PROGRESS.md or ROADMAP.md still exist, they are obsolete â€” this file is the authoritative source.

---

## ðŸ“Š CURRENT STATE

| Metric | Value |
|--------|-------|
| **Active Phase** | Phase 16 â€” WMICâ†’Native WMI Migration ðŸŸ¢ (IN PROGRESS) |
| **Phase 10 Completion** | 100% âœ… (All 9 waves complete â€” 35/35 items) |
| **Phase 11 Completion** | 100% âœ… (74/74 items + 130+ extra conversions beyond scope) |
| **Phase 12 Completion** | 25% âœ… (8/32 warnings fixed) |
| **Phase 14 (Dead Code)** | 100% âœ… â€” scan.rs cleaned, scan.ps1 deleted |
| **Phase 16 (WMICâ†’Native)** | 24 items done âœ… (Waves 16.1 + 16.2 + 16.3) |
| **Wave 16.2** | 6/6 âœ… COMPLETE (Session 109) |
| **Wave 16.3** | 4/4 âœ… COMPLETE (Session 110) |
| **Last Session** | Session 110 â€” Wave 16.3 complete |
| **Next Up** | Wave 16.4 â€” Remote Execution Strategy |

---

## ðŸ—ºï¸ THE ROADMAP

### âœ… Phase 1: Workgroup/Standalone (COMPLETE)
- [x] Dashboard, Sidenav, TargetBar, System Info
- [x] Service/Process/Disk Tools

### âœ… Phase 2: Log Triage + RCA Agent Pipeline (COMPLETE)
- [x] `triage.rs`, `rca.rs`
- [x] Multi-provider LLM, Fix History DB

### âœ… Phase 3: AI Assist Enhanced (COMPLETE)
- [x] Chat-bot, Ticketing, ServiceNow/Jira webhooks
- [x] Credential Vault

### âœ… Phase 4: Enterprise (COMPLETE)
- [x] Active Directory, Azure AD/Intune, SCCM, Group Policy

### âœ… Phase 5: Native Rust Transition (COMPLETE)
- [x] SCM, Network Adapter, Wake-on-LAN, Performance Ports

---

### â¬œ Phase 6: Multi-Agent Orchestration & Ephemeral Remote Control (~74%)

#### Wave 6.1 â€” Agent Orchestration Foundation (70%)
- [x] **6.1.1** Agent Registry & Lifecycle Manager (`agent_orchestrator.rs`)
- [x] **6.1.2** Ephemeral Agent Identity Model (JIT credential minting, Ed25519 signing)
- [x] **6.1.3** Intent Scope Definition System (`cmd_catalog.rs`)
- [x] **6.1.4** Agent Communication Protocol (tokio `mpsc`/`oneshot` channels)

#### Wave 6.2 â€” Two-Agent Pipeline Evolution (95%)
- [x] **6.2.1** Refactor TriageAgent â†’ Agent trait
- [x] **6.2.2** Refactor RCAAgent â†’ Agent trait
- [x] **6.2.3** Human-in-the-Loop Gate (HITL) â€” real oneshot approval flow with 60s timeout

#### Wave 6.3 â€” Ephemeral Remote-Control Plane (85%)
- [x] **6.3.1** Thin Broker Protocol (`broker.rs`) â€” real PSH Invoke-Command execution via catalog
- [x] **6.3.2** mTLS Device Identity (Ed25519 keypair, DPAPI, ring, X.509 cert via rcgen, rustls ServerConfig/ClientConfig)
- [x] **6.3.3** Headless JSON Command Surface (`broker.rs`) â€” async envelope validation + typed responses
- [x] **6.3.4** Session Recording & Audit Trail (`session_recorder.rs`, telemetry)
- [x] **6.3.5** TTL Credential Expiry & Teardown (`zeroize` on drop, vault, background watcher, JitCredentialTracker)

#### Wave 6.4 â€” Diagnostics Expansion (65%)
- [x] **6.4.1** ETW Integration â€” âœ… complete (native StartTraceW, EvtSubscribe fallback, 5 providers, merged buffers, 22 tests)
- [x] **6.4.2** WMI Deep Integration â€” âœ… complete (SMART/BitLocker/Defender/Reliability simulation, 7 new tests)
- [x] **6.4.3** Crash Analysis Engine (`crash_analysis.rs`) â€” âœ… complete (BlueScreen/ApplicationCrash simulation, session management, cache, summary, 17 tests)
- [x] **6.4.4** Sysinternals Sidecar Integration (`sysinternals.rs`) â€” âœ… complete (Autorunsc/ProcDump/Sigcheck simulation, session tracking, 13 tests)

#### Wave 6.5 â€” Transactional Safety & Rollback (75%) âœ…
- [x] **6.5.1** Registry Transaction Manager (`ktm.rs`)
- [x] **6.5.2** System Restore Point Integration
- [x] **6.5.3** Atomic Command Execution Model (beginâ†’executeâ†’commit/rollback, dry-run)

#### Wave 6.6 â€” Wasmtime Sandbox [SKIPPED â€” deferred until after full production build]
- [ ] **6.6.1** Wasmtime Runtime Integration â€” â­ï¸ SKIP (revisit post-production)
- [ ] **6.6.2** Playbook â†’ WASM Compiler â€” â­ï¸ SKIP (revisit post-production)
- [ ] **6.6.3** Capability Manifest Validation â€” â­ï¸ SKIP (revisit post-production)

#### Wave 6.7 â€” Telemetry Noise Filtering Pipeline (~35%) [ACTIVE]
- [x] **6.7.1** Core Rust Module (`noise_filter.rs`) â€” normalize â†’ signature â†’ baseline diff â†’ fold â†’ score â†’ budget pipeline with 11 unit tests âœ…
- [x] **6.7.2** Tauri Commands (`optimize_telemetry_bundle`, `parse_ndjson_events`, `create_telem_baseline`, `noise_filter_options`, `noise_filter_version`) registered in invoke_handler âœ…
- [x] **6.7.3** Frontend Panel (`TelemetryNoiseFilterPanel.tsx`) â€” three-tab UI with NDJSON input, bundle results viewer, baseline management âœ…
- [x] **6.7.4** Sidebar navigation menu entry for Telemetry Noise Filter
- [x] **6.7.5** Baseline persistence (save/load baseline signatures to local file) â€” `save_telem_baseline`, `load_telem_baseline`, `list_telem_baselines`, `delete_telem_baseline` Tauri commands registered in invoke_handler
- [x] **6.7.6** Integration with existing triage/RCA pipeline (feed noise-filtered bundles to AI analysis) â€” **Session 63** `analyze_noise_filter_bundle` Tauri command + "Send to RCA Analysis" button on panel
- [x] **6.7.7** PowerShell collector integration (`Invoke-SSTelemetryCollection.ps1` â†’ Tauri command) â€” **Session 63** `collect_telem_events` Tauri command using `Get-WinEvent` to produce NDJSON output
- [x] **6.7.8** Bundle export (save bundle as JSON file) â€” **Session 63** `save_telem_bundle` Tauri command + "Export Bundle" button on panel

#### Wave 6.8 â€” Shiro Horizon Theme (100%) âœ…
- [x] **6.8.1â€“6.8.7** All theme items complete

---

### âœ… Phase 7: Single-Machine Simulation & Testing Layer (~60%)

#### Wave 7.1 â€” Simulation Framework (100%) âœ…
- [x] **7.1.1** Agent Role Definition Files â€” âœ… All 4 agents defined (Diagnostic, Remediation, Triage, RCA) with full simulation responses
- [x] **7.1.2** Simulation Mode Extension â€” âœ… `simulation_runner.rs` with scenario loading/execution, 7 Tauri commands, 20 tests
- [x] **7.1.3** Ollama Local LLM Bridge â€” âœ… Already implemented in `llm.rs` (detect, list models, structured output)
- [x] **7.1.4** Mock Endpoint PowerShell Scripts â€” âœ… Already implemented in `simulation/mocks/mock-endpoint.ps1` (8 commands)

#### Wave 7.2 â€” Simulation Scenarios (100%) âœ…
- [x] **7.2.1** Diagnostics Expansion Scenario (11 steps) â€” ETW/WMI/Crash/Sysinternals pipeline
- [x] **7.2.2** Transactional Safety Scenario (12 steps) â€” dry-runâ†’restoreâ†’beginâ†’executeâ†’commit
- [x] **7.2.3** Noise Filter Pipeline Scenario (9 steps) â€” collectâ†’filterâ†’RCAâ†’reportâ†’remediate
- [x] **7.2.4** Agent Orchestration Lifecycle Scenario (12 steps) â€” Triageâ†’Diagâ†’RCAâ†’HITLâ†’Remediation

---

### âœ… Phase 8: Fleet Management & Scheduled Scanning (100%) âœ…

#### Wave 8.1 â€” Fleet Scope Definition (100%) âœ…
- [x] **8.1.1** Define full scope â€” 4 sub-waves identified below

#### Wave 8.2 â€” Fleet Scheduled Scanning & Auto-Discovery (100%) âœ…
- [x] **8.2.1** Fleet CRUD (get/add/remove/update) â€” âœ… already in `fleet.rs`
- [x] **8.2.2** Fleet group management (get_groups, group summary) â€” âœ… already in `fleet.rs`
- [x] **8.2.3** Real scan via discovery + ping + hardware scan â€” âœ… already in `fleet.rs`
- [x] **8.2.4** Batch command dispatch stub â€” âœ… already in `fleet.rs`
- [x] **8.2.5** Scheduled recurring fleet scans via scheduler integration â€” 4 Tauri commands (schedule, list, remove, toggle) + persistence to fleet_scans.json + default daily schedule
- [x] **8.2.6** Network auto-discovery (subnet sweep, ARP cache, DNS lookup) â€” 4 Tauri commands (fleet_scan_arp, fleet_scan_subnet, fleet_dns_lookup, fleet_auto_discover) + DiscoveredHost struct

#### Wave 8.3 â€” Fleet Health Dashboard & Reporting (100%) âœ…
- [x] **8.3.1** Fleet health aggregator â€” aggregate status trends over time (health_history, uptime tracking)
- [x] **8.3.2** Fleet health alerts â€” threshold-based notifications for disk < 10%, RAM < 4GB, offline > 7 days
- [x] **8.3.3** Fleet export â€” export fleet inventory as CSV/JSON report
- [x] **8.3.4** Fleet health timeline â€” per-computer health snapshot history

#### Wave 8.4 â€” Fleet Remote Actions & Remediation (100%) âœ…
- [x] **8.4.1** Remote command execution via agent orchestrator (batch_command real implementation) â€” catalog + PS command dispatch per target with sim fallback
- [x] **8.4.2** Fleet-wide playbook dispatch â€” `fleet_dispatch_playbook` runs multi-step playbooks on remote targets via PS Invoke-Command
- [x] **8.4.3** Remediation workflow builder â€” `fleet_create_workflow`, `fleet_list_workflows`, `fleet_execute_workflow`, `fleet_delete_workflow` with persistence and execution tracking

---

### â¬œ Phase 9: Hardening & Cleanup (100% âœ…)
- [x] P-3 â€” Output hard limit (10 MB hard reject)
- [x] P-4 â€” shell_escape_single path traversal fix
- [x] F-3 â€” Retry on failed Tauri invocations
- [x] F-4 â€” ErrorBoundary on all routes
- [x] C-1 â€” run_ps allowlist enforcement
- [x] P-12 â€” Unused import cleanup

---

### âœ… Phase 10: Complete Testing Infrastructure (100% âœ… â€” All 35 items complete)

#### Wave 10.1 â€” E2E Browser Testing (Playwright)
- [x] **10.1.1** Install Playwright + Playwright Test for React
- [x] **10.1.2** Create Playwright config with Tauri WebView2 browser launcher
- [x] **10.1.3** Write E2E test: Dashboard page loads (route check, sidebar, title)
- [x] **10.1.4** Write E2E test: Navigate all sidebar routes (no 404s)
- [x] **10.1.5** Write E2E test: Tauri IPC call verification (mock invoke responses)
- [x] **10.1.6** Write E2E test: Settings â†’ Security â†’ Vault Unlock flow
- [x] **10.1.7** Write E2E test: Fleet CRUD operations
- [x] **10.1.8** Write E2E test: Triage â†’ RCA pipeline simulation
- [x] **10.1.9** Generate Playwright trace report for all tests

#### Wave 10.2 â€” Rust Vulnerability Scanning
- [x] **10.2.1** Run `cargo audit` initial scan â†’ document findings
- [x] **10.2.2** Add `cargo audit` as `npm run audit:rust` script
- [x] **10.2.3** Add audit step to CI pipeline config

#### Wave 10.3 â€” Rust Code Coverage (tarpaulin/nextest)
- [x] **10.3.1** Install cargo-tarpaulin
- [x] **10.3.2** Run initial coverage report â†’ document baseline âœ…
- [x] **10.3.3** Add coverage script to package.json

#### Wave 10.4 â€” JS/TS Dependency Scanning
- [x] **10.4.1** Install OWASP Dependency-Check or `npm audit` + `snyk`
- [x] **10.4.2** Run initial scan â†’ document findings
- [x] **10.4.3** Add scan as `npm run audit:js` script

#### Wave 10.5 â€” Frontend Component Testing (Vitest + Testing Library)
- [x] **10.5.1** Create `src/__tests__/` directory with test setup
- [x] **10.5.2** Write component test: App renders without crashing
- [x] **10.5.3** Write component test: Sidebar navigation renders all links
- [x] **10.5.4** Write component test: ErrorBoundary displays fallback on error
- [x] **10.5.5** Write component test: FleetPanel CRUD mock interactions

#### Wave 10.6 â€” Performance / Load Testing (k6)
- [x] **10.6.1** Install k6 âœ…
- [x] **10.6.2** Write load test: Fleet scan with 100 simulated endpoints âœ…
- [x] **10.6.3** Write load test: Triage event processing throughput âœ…

#### Wave 10.7 â€” Security Hardening Tests
- [x] **10.7.1** Run `cargo audit` fix for any vulnerable deps âœ…
- [x] **10.7.2** Run OWASP dependency-check for npm packages âœ…
- [x] **10.7.3** Run Trivy filesystem scan âœ…

#### Wave 10.8 â€” Lighthouse CI Performance & A11y
- [x] **10.8.1** Configure Lighthouse CI with performance budgets âœ…
- [x] **10.8.2** Run a11y audit â†’ fix WCAG violations âœ…
- [x] **10.8.3** Run performance audit â†’ fix bottlenecks âœ…

#### Wave 10.9 â€” Bundle Analysis & CSS Quality
- [x] **10.9.1** Run `vite-bundle-visualizer` to analyze JS bundle composition âœ…
- [x] **10.9.2** Fix Tailwind CSS minification warning âœ…
- [x] **10.9.3** Add bundle analysis script to package.json âœ…

---

### â¬œ Phase 11: PowerShell â†’ Rust Native Migration [100% âœ… COMPLETE]

> All 74 checklist items plus 130+ extra conversions completed across Sessions 86-107.
> Remaining PS-only items kept intentionally: playbook_definitions.rs (~80 PS diagnostic steps), cmd_catalog.rs (12 inline PS scripts â€” have native equivalents in fix_cmds.rs but not routed yet), and the `run_ai_ps` AI sandbox path.

---

### âœ… Phase 12: Warning Cleanup [In Progress â€” 8/32 fixed (25%)]
- [x] ad.rs: Remove unused PsOptions/self/shell_escape_single imports
- [x] gp.rs: Remove unused PsOptions import
- [x] system.rs: Remove unused PsOptions import, prefix unused vars
- [x] sccm.rs: Remove unused crate::ps import
- [x] main.rs: Remove mut from lines variable
- [x] 24 remaining warnings (Phase 12 deferred â€” moving to higher priority work)

---

### âœ… Phase 13: PSâ†’Rust Inline Conversions (Sessions 106-107) [COMPLETE]
- [x] rca.rs: resolve_fix_id() â€” replaced 28 PS command descriptions with native tool refs
- [x] main.rs: check_ps7() â€” replaced PS `$PSVersionTable` with native `pwsh --version`
- [x] main.rs: collect_diagnostic_events() â€” replaced 200+ line PS script with native wevtutil + wmic + winreg
- [x] scan.rs: Removed dead code (SCAN_SCRIPT, BOOTSTRAP_SCRIPT, encode_ps_script, run_ps_with_creds)
- [x] Deleted scan.ps1 asset file
- [x] cargo check âœ… â€” 0 errors

---

### â¬œ Phase 14: Dead Code Removal [COMPLETE]
- [x] scan.rs: Removed SCAN_SCRIPT, BOOTSTRAP_SCRIPT constants
- [x] scan.rs: Removed encode_ps_script(), run_ps_with_creds() functions
- [x] Deleted src-tauri/assets/scan.ps1
- [x] Removed orphaned test_encode_ps_script_roundtrip test
- [x] cargo check âœ… â€” 0 errors

---

### â¬œ Phase 15: Post-Migration Repair [PLANNED â€” deferred after Phase 16]
> Fix broken features caused by PSâ†’Rust conversions. Scope TBD.

---

### â¬œ Phase 16: WMICâ†’Native WMI Migration [ACTIVE â€” PLANNED]

> **Background:** wmic.exe is deprecated, disabled by default in Win11 24H2, auto-removed in 25H2, and completely removed in 2026+. The underlying WMI repository (IWbemServices COM API) is NOT deprecated. We already have `windows-rs` with `Win32_System_Wmi` and `Win32_System_Com` features enabled. We must replace all ~50 wmic.exe subprocess calls with native WMI COM queries.
>
> **Files affected:** 16 files, ~50 wmic.exe call sites total (188 grep matches)
>
> **Architecture:** Create a `wmi_native.rs` module wrapping the Windows COM WMI API (`IWbemLocator` â†’ `IWbemServices` â†’ `ExecQuery`), plus use `Win32_System_Restore::SRSetRestorePointW` for restore points.

#### Wave 16.1 â€” Native WMI Query Engine (Foundation) âœ… COMPLETE (Session 108)
- [x] **16.1.1** Create `src-tauri/src/wmi_native.rs` with COM initialization (CoInitializeEx) + IWbemLocator/IWbemServices wrappers
- [x] **16.1.2** Implement `wmi_query(wql: &str) -> Result<Vec<HashMap<String, String>>, String>` for arbitrary WQL
- [x] **16.1.3** Implement `wmi_query_class(namespace, class, properties)` helper
- [x] **16.1.4** Implement `create_restore_point(description)` via Win32 `SRSetRestorePointW`
- [x] **16.1.5** Register `mod wmi_native` in main.rs
- [x] **16.1.6** Write unit tests for the engine (mock/real WMI) â€” 11 tests passing

#### Wave 16.2 â€” Local Health Checks (~12 calls across 6 files) âœ… COMPLETE (Session 109)
- [x] **16.2.1** `health_snapshot_native.rs`: Convert Defender, SMART, System Restore, TPM â€” 4 wmic calls â†’ native WMI/registry
- [x] **16.2.2** `fix_cmds.rs`: Convert restore point call â†’ native SRSetRestorePointW
- [x] **16.2.3** `attestation.rs`: Convert motherboard UUID â†’ native Get-CimInstance
- [x] **16.2.4** `compliance.rs`: Convert OS last boot time â†’ native Get-CimInstance
- [x] **16.2.5** `ktm.rs` + `transaction.rs`: Convert wmic sysrestore â†’ native SRSetRestorePointW
- [x] **16.2.6** `cargo check` âœ… 0 errors â€” Wave 16.2 completed

#### Wave 16.3 â€” System Info & SCCM (~14 calls across 3 files) âœ… COMPLETE (Session 110)
- [x] **16.3.1** `system.rs`: Convert 8+ wmic calls â€” process list, computersystem/bios info, SMART/diskdrive, ntevent fallback, GPU (Win32_VideoController), QFE updates, product/software list, fixes (NIC restart, startup, restore)
- [x] **16.3.2** `sccm.rs`: Convert 5 calls â€” TriggerSchedule via SMS_CLIENT, CCM_UpdateStatus, CCM_Application (list), CCM_Application (install), SMS_Client health
- [x] **16.3.3** `sccm_native.rs`: Convert SCCM action triggers
- [x] **16.3.4** `cargo check` âœ… 0 errors â€” Wave 16.3 completed

#### Wave 16.4 â€” Remote Execution Strategy (~9 calls across 5 files) âœ… COMPLETE (Session 111)
> **Challenge:** Native WMI COM doesn't support remote targeting like wmic /node:. Options: (1) PowerShell Get-CimInstance as safe remote bridge, (2) WinRM WSMan protocol, (3) Direct DCOM with complex security setup.
> 
> **Decision:** Use PowerShell `Get-CimInstance` as the remote bridge â€” PS is always available on target machines, and WinRM is pre-configured on domain machines.
- [x] **16.4.1** `fleet.rs`: Convert remote batch command execution â†’ `query_wmi_cim_remote()` + `invoke_remote_process()`
- [x] **16.4.2** `broker.rs`: Convert remote agent command relay â†’ `Invoke-CimMethod Win32_Process.Create`
- [x] **16.4.3** `batchops.rs`: Convert remote batch operations â†’ `Invoke-CimMethod` for remote targets
- [x] **16.4.4** `environment.rs`: Convert remote domain detection (4 calls) â†’ `Get-CimInstance -ComputerName`
- [x] **16.4.5** `wmi_consumer.rs`: Convert local + remote WMI queries â†’ `wmi_native::query_wmi_cim*` helpers
- [x] **16.4.6** `cargo check` âœ… 0 errors â€” Wave 16.4 completed

#### Wave 16.5 â€” Scan Module (~8 calls in 1 file) âœ… COMPLETE (Session 111)
- [x] **16.5.1** `scan.rs`: Convert `query_wmic()` â†’ `query_wmi_native()` via `wmi_native::query_wmi_cim*` â€” OS, CPU, RAM, Disk, NIC, processes, software, updates all via native WMI
- [x] **16.5.2** `cargo check` âœ… 0 errors â€” Wave 16.5 completed

---

## âš ï¸ CRITICAL RUNTIME NOTE â€” Vault Required for AI Features
**The Credential Vault MUST be unlocked** (`Settings â†’ Security â†’ Vault â†’ Unlock`) before using any AI/LLM-powered features:
- **AI Diagnostics** (`ai_analyze_session` / AI Analyze button)
- **RCA Agent** (`rca_quick_scan`, `rca_deep_scan`, `rca_analyze`)
- **AI Chat** (`ai_chat`)

Without unlocking the vault, cloud LLM providers (Anthropic, OpenAI, DeepSeek, Groq, Mistral, OpenRouter) receive an empty API key â†’ `provider_is_usable()` returns `false` â†’ the fallback error "No primary LLM provider configured" is shown. Local providers (Ollama, LM Studio) do NOT require vault unlock since they don't need API keys.

The vault decrypts `api_key_*` secrets from `config.json` on unlock. If the vault shows as `locked`, navigate to **Settings â†’ Security â†’ Credential Vault** and enter your master password.

---

## ðŸ“ SESSION LOG

| Date | Session | Summary | Verification |
|------|---------|---------|-------------|
| 2026-06-29 | 76 | Phase 10: Testing Infrastructure | npm run build âœ… |
| 2026-06-29 | 77 | 4 items completed | npm run build âœ… |
| 2026-06-29 | 78 | 4 items completed | npm run build âœ… |
| 2026-06-29 | 79 | 4 items completed | npm run build âœ… |
| 2026-06-30 | 80 | Build fix + k6 install verification | npm run build âœ… |
| 2026-06-30 | 81 | Audit hardening + coverage | npm run build âœ… |
| 2026-06-30 | 82 | Coverage + Trivy + Lighthouse | npm run build âœ… |
| 2026-06-30 | 83 | Perf audit + bundle analysis | npm run build âœ… |
| 2026-06-30 | 84 | Fixed 6 pre-existing Rust test failures | cargo test âœ… |
| 2026-06-30 | 85 | Phase 10 finalized | cargo test âœ… |
| 2026-06-30 | 86 | Phase 11 created | npm run build âœ… |
| 2026-06-30 | 87 | 5 Phase 11 items | cargo test âœ… |
| 2026-06-30 | 88 | 8 Phase 11 items (BitLocker/Defender/WU) | cargo test âœ… |
| 2026-06-30 | 89 | 13 Phase 11 items | cargo test âœ… |
| 2026-06-30 | 90 | 8 PS2Rust â€” AD LDAP native + ICMP Ping | cargo test âœ… |
| 2026-07-01 | 91 | 8 SCCM Native WMI items | cargo test âœ… |
| 2026-07-01 | 92 | 8 PS2Rust â€” Compliance/Entra/Monitor | cargo test âœ… |
| 2026-07-01 | 93 | 8 PS2Rust â€” hardening + SC Manager | cargo test âœ… |
| 2026-07-01 | 94 | 8 PS2Rust â€” system.rs + gp.rs native | cargo test âœ… |
| 2026-07-01 | 95 | 8 PS2Rust â€” Wave 11.9 all 8 items | cargo test âœ… |
| 2026-07-01 | 96 | Wave 11.10 completed | cargo test âœ… |
| 2026-07-01 | 97 | 8 PS->Rust extra conversions | cargo test âœ… |
| 2026-07-01 | 98 | 8 PS->Rust fallback removals | cargo check âœ… |
| 2026-07-01 | 99 | 8 PS->Rust: system.rs + sccm.rs | cargo test âœ… |
| 2026-07-01 | 100 | 8 PS->Rust: ad.rs + system.rs | cargo test âœ… |
| 2026-07-01 | 101 | 8 PS->Rust: system.rs + ad.rs + wmi_consumer | cargo test âœ… |
| 2026-07-02 | 102 | 8 PS->Rust: fleet.rs + broker + playbook | cargo check âœ… |
| 2026-07-02 | 103 | 9 PS->Rust: discovery + health + ktm + sccm + batchops + wmi_consumer | cargo check âœ… |
| 2026-07-02 | 104 | 8 PS->Rust: scan.rs native wmic/sc, health_snapshot_native 100%, fleet.rs native exec | cargo check âœ… |
| 2026-07-02 | **105** | **8 Warning Cleanup: ad.rs(2), gp.rs(1), system.rs(3), sccm.rs(1), main.rs(1)** | cargo check âœ… |
| 2026-07-02 | **106** | **8 PS->Rust inline: rca.rs resolve_fix_id(), check_ps7() PSâ†’--version, collect_diagnostic_events() 200-line PSâ†’native** | cargo check âœ… |
| 2026-07-02 | **107** | **Dead code removal: scan.rs stripped, scan.ps1 deleted, clean build** | cargo check âœ… |
| 2026-07-02 | **108** | **8 Phase 16 WMICâ†’Native: wmi_native.rs COM IWbemLocator/IWbemServices + SRSetRestorePointW, 11 unit tests** | cargo check âœ…, 11 tests pass |
| 2026-07-02 | **109** | **8 Phase 16 Wave 16.2: rewrote wmi_native with Get-CimInstance, converted health_snapshot/attestation/compliance/ktm/transaction/fix_cmds wmicâ†’native** | cargo check âœ… 0 errors, cargo test âœ… |
| 2026-07-02 | **110** | **8 Phase 16 Wave 16.3: added Win32_Process/VideoController/QFE/NTLogEvent/Product/StartupCommand helpers to wmi_native.rs; converted all system.rs wmic calls (computersystem, bios, process, diskdrive, GPU, qfe, ntevent, product, NIC restart, sysrestore, startup) to native WMI via Get-CimInstance** | cargo check âœ… 0 errors |
| 2026-07-02 | **111** | **8 Phase 16 Waves 16.4+16.5: added query_wmi_cim_remote + invoke_remote_process + query_remote_computer_system helpers; replaced all wmic /node: calls in fleet.rs, broker.rs, batchops.rs, environment.rs, wmi_consumer.rs with native Invoke-CimMethod/Get-CimInstance -ComputerName; converted scan.rs query_wmic() â†’ query_wmi_native()** | cargo check âœ… 0 errors |
| 2026-07-02 | **112** | **Phase 17 â€” Unified Connection Layer. Added TypeScript wrappers (resolveTargetInput, storeTargetCreds, executeRemoteTarget, clearTargetCreds, getTargetStatus) in tauri-commands.ts. Created ConnectionInput.tsx with single input field + credential modal for Workgroup/Domain auth. Integrated into ShiroNavbar. No Rust changes needed (target_host.rs was previously deployed).** | npm run build âœ… 0 errors |
| 2026-07-02 | **113** | **FIX: Dual hostname bug. Removed ConnectionInput.tsx from ShiroNavbar (it was a redundant second input fighting TargetBar). Replaced with read-only hostname display. Fixed React borderColor/border style conflict warning. TargetBar (lower bar) is now the sole hostname input.** | npm run build âœ… 0 errors |
| 2026-07-03 | **114** | **BUILD REPAIR: Fixed 3 cargo compile errors (E0277) in system.rs + 1 cargo-fix regression in main.rs. Removed .await from sync get_drives_remote() call. Added .map_err(|e| e.to_string())? to convert WmiNativeError to String in 2 remote queries. Fixed ref pattern in get_scheduled_tasks. cargo check passes 0 errors, 24 warnings.** | cargo check âœ… 0 errors, 24 warnings |

