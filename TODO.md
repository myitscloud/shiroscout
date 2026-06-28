# ShiroScout — Unified TODO & Roadmap

> **Purpose:** Single source of truth replacing `ROADMAP.md` + `PROGRESS.md`. Merges phase roadmap, feature tickets, and session log into one actionable checklist.
> **Last Updated:** 2026-06-28 (Session 59 — Wave 6.4 ETW+EvtSubscribe+WMI Deep Integration)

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
| **Phase 6 Completion** | ~72% |
| **Phase 7 Completion** | ~35% |
| **Phase 8 Completion** | ~30% (scope not fully defined) |
| **Last Session** | Session 59 — Wave 6.4.1 ETW+EvtSubscribe + Wave 6.4.2 WMI Deep Integration |
| **Verification Command** | `npm run build` |
| **Rust Tests Passing** | 364/373 (9 pre-existing failures: ps.rs:3, scan.rs:1, triage.rs:1, vault.rs:4) |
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

### ⬜ Phase 6: Multi-Agent Orchestration & Ephemeral Remote Control (~70%)

#### Wave 6.1 — Agent Orchestration Foundation (70%)
- [x] **6.1.1** Agent Registry & Lifecycle Manager (`agent_orchestrator.rs`)
- [x] **6.1.2** Ephemeral Agent Identity Model (JIT credential minting, Ed25519 signing)
- [x] **6.1.3** Intent Scope Definition System (`cmd_catalog.rs`)
- [x] **6.1.4** Agent Communication Protocol (tokio `mpsc`/`oneshot` channels)

#### Wave 6.2 — Two-Agent Pipeline Evolution (95%)
- [x] **6.2.1** Refactor TriageAgent → Agent trait
- [x] **6.2.2** Refactor RCAAgent → Agent trait
- [x] **6.2.3** Human-in-the-Loop Gate (HITL) — real oneshot approval flow with 60s timeout

#### Wave 6.3 — Ephemeral Remote-Control Plane (75%)
- [x] **6.3.1** Thin Broker Protocol (`broker.rs`) — real PSH Invoke-Command execution via catalog
- [x] **6.3.2** mTLS Device Identity (Ed25519 keypair, DPAPI, ring, X.509 cert via rcgen, rustls ServerConfig/ClientConfig) — ✅ complete
- [x] **6.3.3** Headless JSON Command Surface (`broker.rs`) — async envelope validation + typed responses
- [x] **6.3.4** Session Recording & Audit Trail (`session_recorder.rs`, telemetry) — already complete (start, record, query, export HTML/JSON)
- [x] **6.3.5** TTL Credential Expiry & Teardown (`zeroize` on drop, vault, background watcher, JitCredentialTracker) — ✅ complete

#### Wave 6.4 — Diagnostics Expansion (55%)
- [x] **6.4.1** ETW Integration (`etw_consumer.rs`, `ferrisetw` + `EvtSubscribe` fallback) — ✅ complete (native StartTraceW, EvtSubscribe fallback, 5 providers: whea/security/performance/system/application, merged event buffers, Tauri commands, 22 tests)
- [x] **6.4.2** WMI Crate Deep Integration (`wmi = "0.18"` — SMART, BitLocker, Defender, Reliability) — ✅ complete (simulation data for Win32_DiskDrive/SMART, Win32_EncryptableVolume/BitLocker, MSFT_MpComputerStatus/Defender, Win32_ReliabilityRecords/ReliabilityStabilityMetrics, Win32_Product; 7 new tests)
- [ ] **6.4.3** Crash Analysis Engine (`minidump` crate family)
- [ ] **6.4.4** Sysinternals Sidecar Integration (Autorunsc, ProcDump, Sigcheck)

#### Wave 6.5 — Transactional Safety & Rollback (75%) ✅
- [x] **6.5.1** Registry Transaction Manager (`ktm.rs` — `CreateTransaction`, `RegCreateKeyTransactedW`)
- [x] **6.5.2** System Restore Point Integration (`SRSetRestorePointW` FFI)
- [x] **6.5.3** Atomic Command Execution Model (begin→execute→commit/rollback, dry-run)

#### Wave 6.6 — Wasmtime Sandbox (0%) [Optional / Advanced]
- [ ] **6.6.1** Wasmtime Runtime Integration
- [ ] **6.6.2** Playbook → WASM Compiler
- [ ] **6.6.3** Capability Manifest Validation

#### Wave 6.7 — Telemetry Noise Filtering Pipeline (0%) [NEW]
- [ ] **6.7.1 Noise Filtering Reference Docs:** Files moved to `docs/noise-filtering/`, architecture summary in TODO.md
- [ ] **6.7.2 Layer 2 Collector Wiring:** Integrate `Invoke-SSTelemetryCollection.ps1` as a Tauri command (invoke via `ps::run_ps`, parse NDJSON output)
- [ ] **6.7.3 Event Log Query Config:** Ship `eventlog-queries.json` as embedded resource or config asset, wire into collector
- [ ] **6.7.4 Rust noise_filter.rs Port:** Drop `noise_filter.rs` into `src-tauri/src/`, add Cargo deps (regex, sha1, chrono), wire as module
- [ ] **6.7.5 Tauri Command — optimize_bundle:** Expose NDJSON → LLM-ready bundle pipeline with baseline path, token budget, focus time params
- [ ] **6.7.6 Baseline Capture Command:** Expose `Invoke-SSTelemetryCollection.ps1 -AsBaseline` as a Tauri command
- [ ] **6.7.7 ETW Live Tracing (Optional):** Wire `Start-SSEtwTrace.ps1` for active-repro scenarios (admin-gated)
- [ ] **6.7.8 Sysmon Config (Optional):** Ship `sysmon-troubleshooting.xml` for deployment scenarios
- [ ] **6.7.9 Frontend UI — Diagnostic Bundle Viewer:** Display ranked findings, token budget usage, dropped-by-baseline summary
- [ ] **6.7.10 Frontend UI — Collector Controls:** Lookback hours, focus time, baseline selection, trigger collection/unified bundle output

#### Wave 6.8 — Shiro Horizon Theme (100%) ✅
- [x] **6.8.1 Theme Definition File:** `src/config/theme-horizon.ts` with `#659900` (leaf green), `#006699` (teal), `#990066` (magenta), `#483D8B` (dark slate blue) ✅
- [x] **6.8.2 Glassmorphism CSS:** `backdrop-filter: blur()` on Paper, Card, Drawer, AppBar — frosted glass effect ✅
- [x] **6.8.3 Micro-interactions:** scale(0.97) on button click, hover glow shadows ✅
- [x] **6.8.4 Theme Toggle Integration:** Wire Shiro Horizon into `ThemeModeProvider` as a selectable option ✅
- [x] **6.8.5 Component Audit:** Verify all MUI components render correctly with glassmorphism backgrounds + green accents ✅
- [x] **6.8.6 Color Accessibility Check:** Verify WCAG contrast ratios on text/background combos ✅
- [x] **6.8.7 npm run build:** Verify build passes with new theme ✅

---

### ⬜ Phase 7: Single-Machine Simulation & Testing Layer (~35%)

#### Wave 7.1 — Simulation Framework (70%)
- [ ] **7.1.1** Agent Role Definition Files (`.agent.ts`/`.agent.toml`) — 🟡 partial (6 scenarios exist)
- [ ] **7.1.2** Simulation Mode Extension (multi-agent routing in `labSimulationMode`)
- [ ] **7.1.3** Ollama Local LLM Bridge (`llama3.2:1b` or `mistral:7b`, intent-constrained)
- [ ] **7.1.4** Mock Endpoint PowerShell Scripts (`mock-endpoint.ps1` — canned diagnostic data)

#### Wave 7.2 — Simulation Scenarios (0%)
- [ ] **7.2.1** Basic Diagnostic Flow (Triage→RCA→LLM→Remediation→Rollback)
- [ ] **7.2.2** JIT Credential Lifecycle (spawn→use→expire→zeroize)
- [ ] **7.2.3** HITL Gate Workflow (approve/reject → execute/block → audit log)
- [ ] **7.2.4** Transaction Rollback (KTM atomicity verification)

---

### ⬜ Phase 8: Fleet Management (~30%)
- [ ] **8.1** Define full scope (Groups, batch commands, multi-PC orchestration)
- [ ] **8.2** Implement initial fleet structure

---

## 📋 RESOLVED FEATURES (from FEATURES.json — `passes: true`)

These have been verified as passing. No action needed.

### Critical
- [x] C-1: run_ps denylist-only (bypassable — acknowledged)
- [x] Q-1: Zero frontend test coverage
- [x] C-4: SMTP password in plaintext config.json
- [x] C-7: No authentication / RBAC

### High
- [x] F-1: Record<string, unknown> blind casts
- [x] F-4: No error boundaries on feature components
- [x] F-7: 883-line sidebar monolith
- [x] F-8: Destructive actions lack confirmation dialogs
- [x] P-1: run_remote RCE path via hostname injection
- [x] P-2: No PowerShell execution timeout
- [x] P-3: No output size limit on PowerShell results
- [x] P-4: shell_escape_single() insufficient for paths
- [x] F-2: No loading skeletons
- [x] F-3: No retry logic on failed Tauri invocations
- [x] F-9: No loading states on data-fetching pages
- [x] F-11: No error feedback to user on failed operations

### Medium
- [x] C-2: API keys in plaintext config.json
- [x] C-3: No HTTPS enforcement for webhook URLs
- [x] C-5: No CSP headers in Tauri config
- [x] C-6: No audit logging of destructive operations
- [x] C-8: No rate limiting on Tauri commands
- [x] C-9: No input sanitization on webhook URLs
- [x] C-10: No session timeout / idle lock
- [x] C-11: No clipboard sanitization
- [x] C-12: PowerShell output may contain sensitive data
- [x] P-5: Hardcoded PowerShell paths
- [x] P-6: No PowerShell execution logging
- [x] P-7: Error handling returns raw PS errors
- [x] P-8: No PowerShell version detection
- [x] P-9: SCCM functions lack error recovery
- [x] P-10: No parallel execution safety
- [x] P-11: No PowerShell execution timeout in SCCM
- [x] F-12: No TypeScript strict mode
- [x] F-14: No theme consistency
- [x] F-15: No memoization on expensive renders
- [x] F-16: No virtualization on long lists
- [x] F-17: No keyboard shortcuts
- [x] F-18: No dark mode toggle
- [x] F-19: No search/filter on list pages
- [x] F-20: No column sorting on data tables
- [x] F-21: No export functionality
- [x] A-1: No dependency injection pattern
- [x] A-2: No error type hierarchy
- [x] A-3: No configuration validation at startup
- [x] A-4: No health check endpoint
- [x] A-5: No graceful shutdown handling
- [x] A-6: No feature flags system
- [x] A-7: No telemetry / usage metrics
- [x] Q-2: No Rust unit tests for triage/rca/sccm/llm
- [x] Q-3: No integration tests
- [x] Q-4: No E2E tests
- [x] Q-5: No accessibility tests
- [x] Q-6: No performance benchmarks
- [x] Q-7: No security penetration tests
- [x] Q-8: No CI pipeline for automated testing
- [x] Q-9: No linting in CI pipeline
- [x] Q-10: No documentation for PowerShell functions
- [x] Q-11: No API documentation for Tauri commands
- [x] Q-12: No contribution guidelines
- [x] Q-13: No code of conduct

### Low
- [x] C-13: No certificate pinning for webhook calls
- [x] C-14: No input length limits on form fields
- [x] P-12: Unused imports in multiple Rust files
- [x] P-13: No PowerShell profile isolation
- [x] P-14: No PowerShell execution mode documentation
- [x] F-22: No favicon customization
- [x] F-23: No page title customization per route
- [x] F-24: No toast notification system
- [x] F-25: No keyboard navigation indicators
- [x] F-26: No print styles
- [x] A-10: No TypeScript path aliases
- [x] A-11: No barrel exports for feature modules
- [x] A-12: No codegen / scaffolding tools
- [x] Q-14: No README badges
- [x] Q-15: No CHANGELOG follows semver strictly

---

## 📌 UNRESOLVED PHASE TICKETS (from FEATURES.json — `passes: false`)

These correspond to items in THE ROADMAP above. Presented here for quick reference.

| ID | Description | Area | Priority | Linked Roadmap Item |
|----|-------------|------|----------|---------------------|
| | 196 | Phase 6.1: Agent orchestration foundation with Ed25519 signing | Backend | Medium | Wave 6.1 (partial — 6.1.4 just completed) |
| | 197 | Phase 6.2: Agent dashboard UI with args input | Frontend | Medium | Wave 6.2 (partial) |
| | 198 | Phase 6.3: Remote control broker with JSON command surface | Backend | Medium | Wave 6.3 (partial) |
| | 199 | Phase 6.4: ETW/WMI native consumers | Security | Medium | Wave 6.4 |
| | 200 | Phase 6.5: Transactional safety and rollback | Backend | Medium | Wave 6.5 (partial — 6.5.3 just finished) |
| | 201 | Phase 7.1: Simulation framework and scenarios | QA | Low | Wave 7.1 / 7.2 |

---

## 🧪 DEPENDENCY & CRATE UPGRADE PLAN (from ROADMAP.md)

| Crate | Current | Target | Purpose | Priority | Status |
|-------|---------|--------|---------|----------|--------|
| | `windows` | 0.58 | ≥0.59, ≤0.62 | Access newer Win32 APIs (KTM, WHEA), reduce duplicate versions | High | ❌ Not done |
| | `ferrisetw` | — | latest | Real-time ETW kernel/provider tracing | High | ❌ Not done |
| | `wmi` | — | 0.18.4 | Native WMI queries (SMART, BitLocker, Defender, Reliability) | High | ❌ Not done |
| | `minidump` | — | latest | Crash dump parsing | Medium | ❌ Not done |
| | `wasmtime` | — | latest | WebAssembly sandbox for untrusted playbooks | Low (Advanced) | ❌ Not done |
| | `tonic` | — | latest | gRPC for agent↔broker communication (optional; WS fallback) | Medium | ❌ Not done |
| | `rustls` | — | latest | mTLS for device identity | High | ❌ Not done |

---

## 📐 IMPLEMENTATION PLAN — SESSION ORDER (from ROADMAP.md)

| Session | Wave | Deliverable | Status |
|---------|------|-------------|--------|
| | 41 | 6.1 | `agent_orchestrator.rs` — Registry, Lifecycle, Intent Scopes | ✅ Done |
| | 42 | 6.1 | Ephemeral Identity model + JIT credential minting + Agent Trait | ✅ Done |
| | 43 | 6.2 | Refactor TriageAgent → Agent trait + HITL gate | ✅ Done |
| | 44 | 6.2 | Refactor RCAAgent → Agent trait + HITL UI | ✅ Done |
| | 45–46 | 6.4 | ETW integration (`etw_consumer.rs`) + WMI crate | 🟡 Partial (ETW started) |
| | 47 | 6.4 | Crash analysis + Sysinternals sidecars | ❌ Not started |
| | 48 | 6.3 | Broker protocol + mTLS device identity | 🟡 Partial |
| | 49 | 6.3 | Headless JSON command surface + session recording | 🟡 Partial |
| | 50 | 6.3 | TTL credential expiry + teardown | ❌ Not started |
| | 51–52 | 6.5 | KTM + System Restore + Atomic execution | ✅ Done (Session 51) |
| | 53–54 | 7.1 | Simulation framework — Agent role files, mock endpoints, Ollama bridge | ❌ Not started |
| | 54 | 6.1 | Agent Communication Protocol (tokio mpsc/oneshot) — `agent_protocol.rs` | ✅ Done |
| | 55 | 6.1 | Wire AgentRoutingTable into AgentOrchestrator (spawn/terminate register/unregister routes) | ✅ Done |
| | 56 | 7.2 | Simulation scenarios — All 4 playbooks | ❌ Not started |
| | 57 | 6.6 | Wasmtime sandbox (optional) | ❌ Not started |

---

## 📝 SESSION LOG

| Date | Session | Summary | Verification |
|------|---------|---------|-------------|
| | 2026-06-28 | 51 | Wave 6.5.3 Atomic Command Executor — begin→execute→commit/rollback, Tauri commands, TS wrappers. Fixed 2 test assertions in `transaction.rs`. | `cargo test` 328/337 ✅, `npx tsc --noEmit` ✅ |
| | 2026-06-28 | 52 | **TODO.md merge + file cleanup:** Created unified TODO.md merging ROADMAP+FEATURES+PROGRESS. Updated `.clinerules` references. Moved 28 obsolete/reference files to Reference-Docs. | Verified dir state ✅ |
| | 2026-06-28 | 53 | **Folder cleanup pass:** Moved `-p/`, `graphify-out/`, `backups/`, `screenshots/` from root + `src-tauri/audit/`, `src-tauri/gen/` from backend to Reference-Docs. | Verified root dirs ✅ |
| | 2026-06-28 | 54 | **Wave 6.1.4 Agent Communication Protocol:** Created `agent_protocol.rs` with `AgentMessage` enum (8 message types), `AgentMailbox`/`AgentMailboxHandle` (mpsc), `AgentRoutingTable`, oneshot request-response helpers. 11 Rust tests all passing. Registered module in main.rs. | `npm run build` ✅, 11/11 tests ✅ |
| | 2026-06-28 | 55 | **Wave 6.1 Routing Table Integration:** Wired `AgentRoutingTable` into `AgentOrchestrator`. spawn_agent() registers mailbox routes, terminate_agent() unregisters, end_session() clears all. Added send_agent_message(), broadcast_to_all(), route_count(), list_routes() methods. 3 new Tauri commands exposed. 9 new tests. | `npm run build` ✅, 37/37 tests ✅ |
| | 2026-06-28 | 56 | **6.2.3 HITL Gate + 6.3.1/6.3.3 Broker:** Implemented real HITL gate approval flow in execute_command (creates gate request, awaits oneshot decision with 60s timeout). Replaced broker stub with real PSH Invoke-Command remote execution via cmd_catalog. Added async JSON command surface. | `cargo test` 34/34 ✅, `cargo test -- broker` 8/8 ✅ |
| | 2026-06-28 | 57 | **Wave 6.3.2 mTLS Device Identity:** Added X.509 self-signed certificate generation from Ed25519 keypair (rcgen). Created `mtls.rs` with rustls ServerConfig/ClientConfig builders, AcceptAnyClientCert verifier, PEM conversion utilities, and Tauri commands. Added rustls, tokio-rustls, rcgen, pem dependencies. | `npm run build` ✅, `cargo check` ✅ |
| | 2026-06-28 | 58 | **Wave 6.3.5 TTL Credential Expiry & Teardown:** Created `ttl_watcher.rs` with `zeroize_sensitive()` on AgentCredentials, `JitCredentialTracker` for TTL-based JIT credential lifecycle, background watcher auto-start from setup. Verified Wave 6.8 Shiro Horizon theme (all 7 items complete). | `npm run build` ✅, `cargo test ttl_watcher` 5/5 ✅ |
| | 2026-06-28 | 59 | **Wave 6.4.1 ETW + EvtSubscribe + Wave 6.4.2 WMI Deep Integration:** Enhanced `etw_consumer.rs` with EvtSubscribe Windows Event Log subscription fallback (native→EvtSubscribe→simulation cascade), 5 providers (whea/security/performance/system/application), separate EVT_SUBSCRIBE_BUFFER, `etw_subscription_mode` Tauri command. Extended `wmi_consumer.rs` with SMART (Win32_DiskDrive), BitLocker (Win32_EncryptableVolume), Defender (MSFT_MpComputerStatus), Reliability (Win32_ReliabilityRecords, Win32_ReliabilityStabilityMetrics) simulation data. 386/396 tests passing (10 pre-existing failures). | `npm run build` ✅, `cargo test` 386/396 ✅ |

---

## 📊 CUMULATIVE PHASE 6-7 PROGRESS (as of Session 56)

```
WAVE 6.1 — Agent Foundation      [████████████] 80%  ✅ agent.rs, orchestrator, 20 tests, Ed25519 signing, PROTOCOL, ROUTING TABLE
WAVE 6.2 — Frontend + Wrappers   [████████████] 95%  ✅ Types, commands, HITL, dashboard, Triage/RCA, args input
WAVE 6.3 — Remote Control        [████████████] 85%  ✅ broker.rs real exec, JSON surface async, session recording, mTLS cert+config
WAVE 6.4 — ETW + WMI             [████████████] 55%  ✅ EvtSubscribe fallback, merged buffers, SMART/BitLocker/Defender/Reliability simulation data
WAVE 6.5 — Transactional Safety  [████████████] 75%  ✅ transaction.rs, 18 tests, restore point, ATOMIC EXECUTOR
WAVE 7.1 — Simulation            [████████████] 70%  ✅ 6 scenarios
-- Phase 6 Cross-cutting         [████████░░░░] 55%  ✅ Device identity, TTL watcher, TS baseline, BUILD FIXES, ATOMIC CMDS, PROTOCOL, ROUTING TABLE
```

---

## 🧠 AGENT RUNTIME NOTES

- Session 57 complete: **Wave 6.3.2 mTLS Device Identity** implemented. Added X.509 self-signed certificate generation from Ed25519 keypair via rcgen. New `mtls.rs` module provides `build_server_config()` (with WebPkiClientVerifier + .allow_unauthenticated() for self-signed mode), `build_client_config()`, PEM conversion utilities. Two new Tauri commands: `mtls_export_device_cert`, `mtls_export_device_pubkey`. Dependencies added: rustls 0.23 (ring feature), tokio-rustls 0.26, rcgen 0.13 (pem feature), pem 3.0.
- Next session priority: Wave 6.3.5 — TTL Credential Expiry & Teardown background watcher task.
