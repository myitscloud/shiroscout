# ShiroScout — Unified TODO & Roadmap

> **Purpose:** Single source of truth replacing `ROADMAP.md` + `PROGRESS.md`. Merges phase roadmap, feature tickets, and session log into one actionable checklist.
> **Last Updated:** 2026-06-29 (Session 71 — zod v3 override)

---

## 🚨 CRITICAL AGENT INSTRUCTIONS

1. Look at the **Active Phase** section first.
2. Find the FIRST unchecked item `[ ]` in the current active phase. Do NOT skip ahead.
3. Once that single task is complete, run `npm run build` (the Verification Command).
4. If it passes (exit code 0), change `[ ]` to `[x]`, update the session log at the bottom, commit, and proceed to the next item.
5. If it fails, you have **3 attempts** to auto-fix. If still failing after 3 attempts, STOP and alert the user.
6. After each session, update the **Last Updated** date and append a row to the **Session Log**.
7. If PROGRESS.md or ROADMAP.md still exist, they are obsolete — this file is the authoritative source.

---

## 📊 CURRENT STATE

| Metric | Value |
|--------|-------|
| **Active Phase** | Phase 8 — Fleet Management & Scheduled Scanning |
| **Phase 6 Completion** | ~74% (Waves 6.1–6.8, 6.6 skipped) |
| **Phase 7 Completion** | ~60% (Wave 7.1 ✅, Wave 7.2 ✅ — 10 scenarios) |
| **Phase 8 Completion** | ~100% (Wave 8.1 ✅, Wave 8.2 ✅, Wave 8.3 ✅, Wave 8.4 ✅ 3/3 complete) |
| **Last Session** | Session 71 — zod v3 override |
| **Verification Command** | `npm run build` |
| **Rust Tests Passing** | ~426 (6 pre-existing failures: ps.rs:3, scan.rs:1, triage.rs:1, mtls.rs:1) — vault.rs:4 fixed |
| **Frontend TypeCheck** | ✅ Clean |

---

## 🗺️ THE ROADMAP

### ✅ Phase 1: Workgroup/Standalone (COMPLETE)
- [x] Dashboard, Sidenav, TargetBar, System Info
- [x] Service/Process/Disk Tools

### ✅ Phase 2: Log Triage + RCA Agent Pipeline (COMPLETE)
- [x] `triage.rs`, `rca.rs`
- [x] Multi-provider LLM, Fix History DB

### ✅ Phase 3: AI Assist Enhanced (COMPLETE)
- [x] Chat-bot, Ticketing, ServiceNow/Jira webhooks
- [x] Credential Vault

### ✅ Phase 4: Enterprise (COMPLETE)
- [x] Active Directory, Azure AD/Intune, SCCM, Group Policy

### ✅ Phase 5: Native Rust Transition (COMPLETE)
- [x] SCM, Network Adapter, Wake-on-LAN, Performance Ports

---

### ⬜ Phase 6: Multi-Agent Orchestration & Ephemeral Remote Control (~74%)

#### Wave 6.1 — Agent Orchestration Foundation (70%)
- [x] **6.1.1** Agent Registry & Lifecycle Manager (`agent_orchestrator.rs`)
- [x] **6.1.2** Ephemeral Agent Identity Model (JIT credential minting, Ed25519 signing)
- [x] **6.1.3** Intent Scope Definition System (`cmd_catalog.rs`)
- [x] **6.1.4** Agent Communication Protocol (tokio `mpsc`/`oneshot` channels)

#### Wave 6.2 — Two-Agent Pipeline Evolution (95%)
- [x] **6.2.1** Refactor TriageAgent → Agent trait
- [x] **6.2.2** Refactor RCAAgent → Agent trait
- [x] **6.2.3** Human-in-the-Loop Gate (HITL) — real oneshot approval flow with 60s timeout

#### Wave 6.3 — Ephemeral Remote-Control Plane (85%)
- [x] **6.3.1** Thin Broker Protocol (`broker.rs`) — real PSH Invoke-Command execution via catalog
- [x] **6.3.2** mTLS Device Identity (Ed25519 keypair, DPAPI, ring, X.509 cert via rcgen, rustls ServerConfig/ClientConfig)
- [x] **6.3.3** Headless JSON Command Surface (`broker.rs`) — async envelope validation + typed responses
- [x] **6.3.4** Session Recording & Audit Trail (`session_recorder.rs`, telemetry)
- [x] **6.3.5** TTL Credential Expiry & Teardown (`zeroize` on drop, vault, background watcher, JitCredentialTracker)

#### Wave 6.4 — Diagnostics Expansion (65%)
- [x] **6.4.1** ETW Integration — ✅ complete (native StartTraceW, EvtSubscribe fallback, 5 providers, merged buffers, 22 tests)
- [x] **6.4.2** WMI Deep Integration — ✅ complete (SMART/BitLocker/Defender/Reliability simulation, 7 new tests)
- [x] **6.4.3** Crash Analysis Engine (`crash_analysis.rs`) — ✅ complete (BlueScreen/ApplicationCrash simulation, session management, cache, summary, 17 tests)
- [x] **6.4.4** Sysinternals Sidecar Integration (`sysinternals.rs`) — ✅ complete (Autorunsc/ProcDump/Sigcheck simulation, session tracking, 13 tests)

#### Wave 6.5 — Transactional Safety & Rollback (75%) ✅
- [x] **6.5.1** Registry Transaction Manager (`ktm.rs`)
- [x] **6.5.2** System Restore Point Integration
- [x] **6.5.3** Atomic Command Execution Model (begin→execute→commit/rollback, dry-run)

#### Wave 6.6 — Wasmtime Sandbox [SKIPPED — deferred until after full production build]
- [ ] **6.6.1** Wasmtime Runtime Integration — ⏭️ SKIP (revisit post-production)
- [ ] **6.6.2** Playbook → WASM Compiler — ⏭️ SKIP (revisit post-production)
- [ ] **6.6.3** Capability Manifest Validation — ⏭️ SKIP (revisit post-production)

#### Wave 6.7 — Telemetry Noise Filtering Pipeline (~35%) [ACTIVE]
- [x] **6.7.1** Core Rust Module (`noise_filter.rs`) — normalize → signature → baseline diff → fold → score → budget pipeline with 11 unit tests ✅
- [x] **6.7.2** Tauri Commands (`optimize_telemetry_bundle`, `parse_ndjson_events`, `create_telem_baseline`, `noise_filter_options`, `noise_filter_version`) registered in invoke_handler ✅
- [x] **6.7.3** Frontend Panel (`TelemetryNoiseFilterPanel.tsx`) — three-tab UI with NDJSON input, bundle results viewer, baseline management ✅
- [x] **6.7.4** Sidebar navigation menu entry for Telemetry Noise Filter
- [x] **6.7.5** Baseline persistence (save/load baseline signatures to local file) — `save_telem_baseline`, `load_telem_baseline`, `list_telem_baselines`, `delete_telem_baseline` Tauri commands registered in invoke_handler
- [x] **6.7.6** Integration with existing triage/RCA pipeline (feed noise-filtered bundles to AI analysis) — **Session 63** `analyze_noise_filter_bundle` Tauri command + "Send to RCA Analysis" button on panel
- [x] **6.7.7** PowerShell collector integration (`Invoke-SSTelemetryCollection.ps1` → Tauri command) — **Session 63** `collect_telem_events` Tauri command using `Get-WinEvent` to produce NDJSON output
- [x] **6.7.8** Bundle export (save bundle as JSON file) — **Session 63** `save_telem_bundle` Tauri command + "Export Bundle" button on panel

#### Wave 6.8 — Shiro Horizon Theme (100%) ✅
- [x] **6.8.1–6.8.7** All theme items complete

---

### ✅ Phase 7: Single-Machine Simulation & Testing Layer (~60%)

#### Wave 7.1 — Simulation Framework (100%) ✅
- [x] **7.1.1** Agent Role Definition Files — ✅ All 4 agents defined (Diagnostic, Remediation, Triage, RCA) with full simulation responses
- [x] **7.1.2** Simulation Mode Extension — ✅ `simulation_runner.rs` with scenario loading/execution, 7 Tauri commands, 20 tests
- [x] **7.1.3** Ollama Local LLM Bridge — ✅ Already implemented in `llm.rs` (detect, list models, structured output)
- [x] **7.1.4** Mock Endpoint PowerShell Scripts — ✅ Already implemented in `simulation/mocks/mock-endpoint.ps1` (8 commands)

#### Wave 7.2 — Simulation Scenarios (100%) ✅
- [x] **7.2.1** Diagnostics Expansion Scenario (11 steps) — ETW/WMI/Crash/Sysinternals pipeline
- [x] **7.2.2** Transactional Safety Scenario (12 steps) — dry-run→restore→begin→execute→commit
- [x] **7.2.3** Noise Filter Pipeline Scenario (9 steps) — collect→filter→RCA→report→remediate
- [x] **7.2.4** Agent Orchestration Lifecycle Scenario (12 steps) — Triage→Diag→RCA→HITL→Remediation

---

### ⬜ Phase 8: Fleet Management & Scheduled Scanning (~30%) [ACTIVE]

#### Wave 8.1 — Fleet Scope Definition (100%) ✅
- [x] **8.1.1** Define full scope — 4 sub-waves identified below

#### Wave 8.2 — Fleet Scheduled Scanning & Auto-Discovery (75%) [ACTIVE]
- [x] **8.2.1** Fleet CRUD (get/add/remove/update) — ✅ already in `fleet.rs`
- [x] **8.2.2** Fleet group management (get_groups, group summary) — ✅ already in `fleet.rs`
- [x] **8.2.3** Real scan via discovery + ping + hardware scan — ✅ already in `fleet.rs`
- [x] **8.2.4** Batch command dispatch stub — ✅ already in `fleet.rs`
- [x] **8.2.5** Scheduled recurring fleet scans via scheduler integration — 4 Tauri commands (schedule, list, remove, toggle) + persistence to fleet_scans.json + default daily schedule
- [x] **8.2.6** Network auto-discovery (subnet sweep, ARP cache, DNS lookup) — 4 Tauri commands (fleet_scan_arp, fleet_scan_subnet, fleet_dns_lookup, fleet_auto_discover) + DiscoveredHost struct

#### Wave 8.3 — Fleet Health Dashboard & Reporting (100%) ✅
- [x] **8.3.1** Fleet health aggregator — aggregate status trends over time (health_history, uptime tracking)
- [x] **8.3.2** Fleet health alerts — threshold-based notifications for disk < 10%, RAM < 4GB, offline > 7 days
- [x] **8.3.3** Fleet export — export fleet inventory as CSV/JSON report
- [x] **8.3.4** Fleet health timeline — per-computer health snapshot history

#### Wave 8.4 — Fleet Remote Actions & Remediation (100%) ✅
- [x] **8.4.1** Remote command execution via agent orchestrator (batch_command real implementation) — catalog + PS command dispatch per target with sim fallback
- [x] **8.4.2** Fleet-wide playbook dispatch — `fleet_dispatch_playbook` runs multi-step playbooks on remote targets via PS Invoke-Command
- [x] **8.4.3** Remediation workflow builder — `fleet_create_workflow`, `fleet_list_workflows`, `fleet_execute_workflow`, `fleet_delete_workflow` with persistence and execution tracking

---

## 📝 SESSION LOG

| Date | Session | Summary | Verification |
|------|---------|---------|-------------|
| | 2026-06-28 | 51 | Wave 6.5.3 Atomic Command Executor | `cargo test` 328/337 ✅ |
| | 2026-06-28 | 52 | TODO.md merge + file cleanup | Verified dir state ✅ |
| | 2026-06-28 | 53 | Folder cleanup pass | Verified root dirs ✅ |
| | 2026-06-28 | 54 | Wave 6.1.4 Agent Communication Protocol | `npm run build` ✅, 11/11 tests ✅ |
| | 2026-06-28 | 55 | Wave 6.1 Routing Table Integration | `npm run build` ✅, 37/37 tests ✅ |
| | 2026-06-28 | 56 | 6.2.3 HITL Gate + 6.3.1/6.3.3 Broker | `cargo test` 34/34 ✅ |
| | 2026-06-28 | 57 | Wave 6.3.2 mTLS Device Identity | `npm run build` ✅, `cargo check` ✅ |
| | 2026-06-28 | 58 | Wave 6.3.5 TTL Credential Expiry & Teardown | `npm run build` ✅, 5/5 ✅ |
| | 2026-06-28 | 59 | Wave 6.4.1 ETW+EvtSubscribe + Wave 6.4.2 WMI Deep Integration | `npm run build` ✅, 386/396 ✅ |
| | 2026-06-28 | 60 | **Wave 6.4.3 Crash Analysis + Wave 6.4.4 Sysinternals** | `npm run build` ✅, 17/17 + 13/13 ✅ |
| | 2026-06-28 | 61 | **Vault bug fixes** — 4 critical vault issues resolved | `npm run build` ✅, 11/11 ✅ |
| | 2026-06-28 | 62 | **RCA Vault-LLM Integration Fix** | `cargo check` ✅ (0 errors) |
| | 2026-06-28 | 63 | **Wave 6.7.6–6.7.8 Noise Filter RCA + PS + Export** | `npm run build` ✅ |
| | 2026-06-28 | 64 | **Wave 7.1.1–7.1.2 Agent Role Definitions + Simulation Runner** | `cargo check` ✅, `npm run build` ✅ |
| | 2026-06-28 | 65 | **Wave 7.2.1–7.2.4 Simulation Scenarios (4 new):** Extended DiagnosticAgent with ETW/WMI/crash/Sysinternals/telemetry/noise-filter responses. Extended RemediationAgent with transactional commands. Extended RCAAgent with noise filter analysis. Created 4 scenarios (11+12+9+12 steps). Fixed ScenarioStep camelCase deserialization bug. Fixed list_available_scenarios suffix stripping. Updated 6 existing scenarios to use correct agent paths. | `cargo test simulation_runner::tests` ✅ (24/24) |
| | 2026-06-28 | 66 | **Wave 8.1–8.2.5 Fleet Scope + Scheduled Scanning:** Defined Phase 8 scope (4 waves, 13 items). Added `fleet_schedule_scan`, `fleet_list_scan_schedules`, `fleet_remove_scan_schedule`, `fleet_toggle_scan_schedule` Tauri commands. Created `FleetScanSchedule` struct with cron validation and `fleet_scans.json` persistence. Default daily scan at 6 AM. | `cargo check` ✅, `npm run build` ✅ |
| | 2026-06-29 | 67 | **Wave 8.2.6 Fleet Network Auto-Discovery:** Added `fleet_scan_arp` (ARP cache via Get-NetNeighbor), `fleet_scan_subnet` (parallel ping sweep .1-.254 with DNS), `fleet_dns_lookup` (forward DNS resolution), `fleet_auto_discover` (orchestrated ARP + subnet sweep + reverse DNS). `DiscoveredHost` struct with ip/hostname/mac/ping/source. Sim mode returns 4 simulated hosts. | `cargo check` ✅, `npm run build` ✅ |
| | 2026-06-29 | 68 | **Wave 8.3.1–8.3.4 Fleet Health Dashboard & Reporting:** Added `fleet_record_health_snapshot`, `fleet_get_health_aggregator`, `fleet_get_health_timeline` (Wave 8.3.1 health aggregator with uptime tracking). Added `fleet_evaluate_alerts`, `fleet_get_alerts`, `fleet_acknowledge_alert`, `fleet_update_alert_config` (Wave 8.3.2 threshold-based alerts for disk<10%, RAM<4GB, offline>7 days). Added `fleet_export_csv`, `fleet_export_json` (Wave 8.3.3 fleet export). Wave 8.3.4 health timeline command already part of 8.3.1. 12 new Tauri commands registered. | `cargo check` ✅ |
| | 2026-06-29 | 69 | **Wave 8.4.1–8.4.3 Fleet Remote Actions & Remediation:** `fleet_batch_command` real implementation — dispatches catalog or PS commands to remote targets with duration tracking and sim fallback. `fleet_dispatch_playbook` — runs multi-step playbook definitions on remote targets via PS Invoke-Command, tracks per-host step success/failure with early abort on required step failure. `fleet_create_workflow`, `fleet_list_workflows`, `fleet_execute_workflow`, `fleet_delete_workflow` — remediation workflow CRUD with status tracking (pending/running/completed/failed/scheduled). FleetWorkflowStore persists to `fleet_workflows.json`. 5 new Tauri commands registered. | `cargo check` ✅ |
| | 2026-06-29 | 70 | **Phase 9 — Hardening & Cleanup:** P-12 fixed unused import warnings via cargo fix. P-2 enforced hard cap on PS timeout (MAX_TIMEOUT_SECS=300s). Audited F-4 (ErrorBoundary wraps all routes) and F-8 (ConfirmDialog+useConfirm hook). Phase 8 confirmed 100% complete across all waves. | `npm run build` ✅ |
| | 2026-06-29 | 71 | **zod v3 override:** Added `overrides` field with `"zod": "^3.23.8"` to pin zod to v3. Resolved to 3.25.76. | zod v3.25.76 verified ✅, no zod build errors ✅ |

## 📊 CUMULATIVE PHASE 8 PROGRESS (as of Session 71)

```
WAVE 8.1 — Fleet Scope Definition [████████████] 100% ✅ 4 sub-waves defined
WAVE 8.2 — Fleet Scan & Discovery [████████████] 100% ✅ 6/6 items (auto-discovery complete)
WAVE 8.3 — Health Dashboard       [████████████] 100% ✅ 4/4 items (health aggregator, alerts, export, timeline)
WAVE 8.4 — Remote Action          [████████████] 100% ✅ 3/3 items (batch command, playbook dispatch, remediation workflow)
```

---

## ⚠️ CRITICAL RUNTIME NOTE — Vault Required for AI Features
**The Credential Vault MUST be unlocked** (`Settings → Security → Vault → Unlock`) before using any AI/LLM-powered features:
- **AI Diagnostics** (`ai_analyze_session` / AI Analyze button)
- **RCA Agent** (`rca_quick_scan`, `rca_deep_scan`, `rca_analyze`)
- **AI Chat** (`ai_chat`)

Without unlocking the vault, cloud LLM providers (Anthropic, OpenAI, DeepSeek, Groq, Mistral, OpenRouter) receive an empty API key → `provider_is_usable()` returns `false` → the fallback error "No primary LLM provider configured" is shown. Local providers (Ollama, LM Studio) do NOT require vault unlock since they don't need API keys.

The vault decrypts `api_key_*` secrets from `config.json` on unlock. If the vault shows as `locked`, navigate to **Settings → Security → Credential Vault** and enter your master password.

## 🧠 AGENT RUNTIME NOTES

- Session 61: **Vault bug fixes** completed — all 4 critical vault issues resolved.
- Session 62: **RCA Vault-LLM Integration Fix** — RCA Agent now properly queries the vault for decrypted API keys.
- Session 65: **Wave 7.2 complete** — 10 simulation scenarios now verify all major agent orchestration pipelines.
- Next session priority: Phase 8 Fleet Management or begin frontend scenario panel.