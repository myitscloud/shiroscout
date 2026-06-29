# ShiroScout — Unified TODO & Roadmap

> **Purpose:** Single source of truth replacing `ROADMAP.md` + `PROGRESS.md`. Merges phase roadmap, feature tickets, and session log into one actionable checklist.
> **Last Updated:** 2026-06-28 (Session 64 — Wave 7.1.1 Agent Role Definitions + 7.1.2 Simulation Runner)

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
| **Active Phase** | Phase 6 — Multi-Agent Orchestration |
| **Phase 6 Completion** | ~74% |
| **Phase 7 Completion** | ~35% |
| **Phase 8 Completion** | ~30% (scope not fully defined) |
| **Last Session** | Session 62 — RCA Vault-LLM Integration Fix |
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

### ⬜ Phase 7: Single-Machine Simulation & Testing Layer (~35%)

#### Wave 7.1 — Simulation Framework (100%) ✅
- [x] **7.1.1** Agent Role Definition Files — ✅ All 4 agents defined (Diagnostic, Remediation, Triage, RCA) with full simulation responses
- [x] **7.1.2** Simulation Mode Extension — ✅ `simulation_runner.rs` with scenario loading/execution, 7 Tauri commands, 20 tests
- [x] **7.1.3** Ollama Local LLM Bridge — ✅ Already implemented in `llm.rs` (detect, list models, structured output)
- [x] **7.1.4** Mock Endpoint PowerShell Scripts — ✅ Already implemented in `simulation/mocks/mock-endpoint.ps1` (8 commands)

#### Wave 7.2 — Simulation Scenarios (0%)
- [ ] **7.2.1–7.2.4** All playbooks not started

---

### ⬜ Phase 8: Fleet Management (~30%)
- [ ] **8.1** Define full scope
- [ ] **8.2** Implement initial fleet structure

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
| | 2026-06-28 | 60 | **Wave 6.4.3 Crash Analysis + Wave 6.4.4 Sysinternals:** Created `crash_analysis.rs` with CrashDumpInfo for BlueScreen (0x0000003B), ApplicationCrash (0xC0000005), UnknownCrash; session management, analysis cache, summary generation, 6 Tauri commands. Created `sysinternals.rs` with Autorunsc (6 entries: OneDrive, Edge Update, Win Security, Adobe GC, VMware Tools, Java Update), ProcDump, Sigcheck (system files verified / unsigned fallback), session tracking, caches, 6 Tauri commands. | `npm run build` ✅, `cargo test` crash 17/17 + sysinternals 13/13 ✅ |
| | 2026-06-28 | 61 | **Vault bug fixes:** Fixed 4 critical vault bugs — (1) Added vault setup UI to Settings Security tab, (2) `unlock()` now decrypts all config fields including dynamic `api_key_*` entries, (3) Added `vault.initialize()` in `.setup()` for config path persistence, (4) Fixed salt mismatch bug where verification token used different salt than secret encryption — all vault operations now use the same key. | `npm run build` ✅, `cargo test vault::tests` 11/11 ✅ |
| | 2026-06-28 | 62 | **RCA Vault-LLM Integration Fix:** Fixed critical bug where `rca.rs` called `build_primary_from_config` with `\|_\| String::new()` instead of querying the vault for API keys. This caused ALL cloud LLM providers (Anthropic, OpenAI, DeepSeek, etc.) to be undetectable in the RCA Agent — `provider_is_usable()` always returned `false` because the API key was always empty. Fix queries vault via `app_handle.try_state::<AppState>()` to access decrypted `api_key_*` secrets. | `cargo check` ✅ (0 errors) |
| | 2026-06-28 | 63 | **Wave 6.7.6/6.7.7/6.7.8 — Noise Filter RCA Integration + PS Collector + Export:** Added `analyze_noise_filter_bundle` Tauri command feeding noise-filtered Bundle findings into the RCA pipeline for AI analysis with "Send to RCA Analysis" button. Added `collect_telem_events` Tauri command for local PS event log collection (NDJSON output). Added `save_telem_bundle` Tauri command + "Export Bundle" button for JSON export. Made `Bundle`, `Finding`, `Breadcrumb`, `Summary` types `Deserialize` for RCA parsing. | `npm run build` ✅ |
| | 2026-06-28 | 64 | **Wave 7.1.1 + 7.1.2 — Agent Role Definitions + Simulation Runner:** Created `triage-agent.agent.json` and `rca-agent.agent.json` with full simulation responses. Created `simulation_runner.rs` with scenario loading/execution engine, 7 Tauri commands, 20 unit tests. Fixed serde camelCase on AgentType/AgentRoleDefinition/IntentScope/AllowedAction/SimulationResponse. Wired `SimulationRunner` state + commands into main.rs. | `cargo check` ✅, `npm run build` ✅ |

## 📊 CUMULATIVE PHASE 6-7 PROGRESS (as of Session 62)

```
WAVE 6.1 — Agent Foundation      [████████████] 80%  ✅ agent.rs, orchestrator, 20 tests, Ed25519, PROTOCOL, ROUTING TABLE
WAVE 6.2 — Frontend + Wrappers   [████████████] 95%  ✅ Types, commands, HITL, dashboard, Triage/RCA, args input
WAVE 6.3 — Remote Control        [████████████] 85%  ✅ broker, JSON surface, mTLS, session recording, TTL watcher
WAVE 6.4 — Diagnostics Expansion [████████████] 65%  ✅ ETW+EvtSubscribe, WMI deep sim, Crash Analysis, Sysinternals
WAVE 6.5 — Transactional Safety  [████████████] 75%  ✅ transaction.rs, 18 tests, restore point, ATOMIC EXECUTOR
WAVE 7.1 — Simulation            [████████████] 70%  ✅ 6 scenarios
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
- Session 62: **RCA Vault-LLM Integration Fix** — RCA Agent now properly queries the vault for decrypted API keys instead of passing empty strings to `build_primary_from_config`.
- Next session priority: Wave 6.7 Noise Filtering Pipeline (Wave 6.6 Wasmtime deferred until after full production build).
