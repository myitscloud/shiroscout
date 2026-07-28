## ⚪ Phase 18: Remote Control AI LLM Agents (In Planning)

> **Goal:** Autonomous AI agent(s) that diagnose and fix Windows machines. Users choose the model and pay their own API costs.
> **See full design:** `docs/remote-control-agents.md`

### 📊 Phase 18 Summary

| Wave | Title | Items | Status |
|------|-------|-------|--------|
| 18.1 | Agent Orchestration Foundation (Lab) | 6 | 🟢 6/6 |
| 18.2 | Single-Agent Role & Simulation Data | 6 | 🟢 6/6 |
| 18.3 | Noise Filter → Agent Pipeline | 4 | 🟢 4/4 |
| 18.4 | GUI: Button + Confirmation | 5 | 🟡 3/5 |
| 18.5 | GUI: Agent Status Dashboard | 6 | 🟢 6/6 |
| 18.6 | GUI: Results Panel + Chat Handoff | 4 | ⚪ 0/4 |
| **Total Phase 18** | **6 waves** | **31** | **🟡 23/31 (74%)** |

### 18.1 — Agent Orchestration Foundation (Lab) 🟢
- [x] **18.1.1** Extend agent_orchestrator.rs with AgentSpec, AgentStatus, AgentPhase types
- [x] **18.1.2** Implement in-process agent lifecycle (spawn → active → handoff → terminate)
- [x] **18.1.3** Create Agent trait with methods: diagnose(), plan_fixes(), execute_fixes(), validate()
- [x] **18.1.4** Wire tokio::spawn for async agent execution
- [x] **18.1.5** Create simulation/ directory with data and mock executor scaffolding
- [x] **18.1.6** cargo check + cargo test — agent lifecycle flows

### 18.2 — Single-Agent Role & Simulation Data 🟡
- [x] **18.2.1** Create remote-ctrl-agent.agent.yaml role file
- [x] **18.2.2** Create 3 pre-recorded NDJSON datasets (disk-failure, service-crash, normal-baseline)
- [x] **18.2.3** Create MockFixExecutor that logs and returns success based on scenario
- [x] **18.2.4** Create RealFixExecutor wrapper around existing fix_cmds.rs
- [x] **18.2.5** Wire role file → AgentSpec deserialization
- [x] **18.2.6** Create 3 scenario YAML files (basic-diagnostic, disk-failure, service-crash)

### 18.3 — Noise Filter → Agent Pipeline 🟢 4/4
- [x] **18.3.1** ✅ Already existed as optimize_telemetry_bundle — no change needed
- [x] **18.3.2** ✅ Modified spawn_remote_control_agent_background to accept raw_ndjson + baseline_ndjson + opts, call noise_filter::optimize() inline — `cargo check` passes
- [x] **18.3.4** ✅ Verification passed — `cargo check` (0 errors), `cargo test test_remote_control_agent_noise_filter_pipeline` ✅

### 18.4 — GUI: Button + Confirmation 🟡 3/5
- [x] **18.4.1** ✅ Add "GET REMOTE SUPPORT" button to AI Diagnostics page
- [x] **18.4.2** ✅ Create HITLGateDialog.tsx with scope summary, checkbox, confirm/cancel
- [x] **18.4.3** ✅ Add WCAG compliance: role="alertdialog", aria labels, focus trap, ESC
- [ ] **18.4.4** ⚪ Wire confirm → Tauri command spawn_agent() (deferred — requires 2-layer IPC)
- [x] **18.4.5** ✅ Wire cancel → close dialog, no action

### 18.5 — GUI: Agent Status Dashboard 🟢
- [x] **18.5.1** Create AgentDashboard.tsx component
- [x] **18.5.2** Implement all status states (Spawning, Diagnosing, Fixing, Validating, Handoff, Error)
- [x] **18.5.3** Live audit trail display (scrollable, newest first)
- [x] **18.5.4** Phase indicator, elapsed time, TTL countdown
- [x] **18.5.5** Cancel button during active phases
- [x] **18.5.6** Loading skeletons for each state

### 18.6 — GUI: Results Panel + Chat Handoff ⚪
- [ ] **18.6.1** Create Results Panel component (summary bar, finding cards, rollback button)
- [ ] **18.6.2** Format agent output as chat handoff message in chat context
- [ ] **18.6.3** Implement "Undo all changes" → restore point rollback
- [ ] **18.6.4** Chat continues after handoff with agent context as system message

---

## ⏩ Phase 19: Full Multi-Agent Remote Control (Planned)

> **Goal:** Production-ready multi-agent system with 5–6 specialized agents, full observability, cost tracking, policy-as-code, and enterprise security.
> **See full design:** `docs/remote-control-agents.md`

### 📊 Phase 19 Summary

| Wave | Title | Items | Status |
|------|-------|-------|--------|
| 19.1 | Multi-Agent Registry & Routing | 6 | ⚪ 0/6 |
| 19.2 | GUI: Agent Configurator | 5 | ⚪ 0/5 |
| 19.3 | GUI: API Key Manager | 5 | ⚪ 0/5 |
| 19.4 | GUI: Logs & Analytics Dashboard | 6 | ⚪ 0/6 |
| 19.5 | Policy-as-Code & HITL | 5 | ⚪ 0/5 |
| 19.6 | Cost Tracking & Budget Alerts | 5 | ⚪ 0/5 |
| **Total Phase 19** | **6 waves** | **32** | **⚪ 0%** |

### 19.1 — Multi-Agent Registry & Routing ⚪
- [ ] **19.1.1** Create production agent.rs with Agent Registry (spawn, terminate, list, heartbeat)
- [ ] **19.1.2** Implement orchestrator routing: decompose → delegate → aggregate
- [ ] **19.1.3** Create all 6 agent role files (orchestrator, diagnostics, remediation, validation, security, reporting)
- [ ] **19.1.4** Implement agent-to-agent communication (tokio::mpsc or gRPC)
- [ ] **19.1.5** Agent identity: UUID per session + per agent
- [ ] **19.1.6** TTL enforcement: heartbeat, expiry, forced kill

### 19.2 — GUI: Agent Configurator ⚪
- [ ] **19.2.1** Create /settings/remote-agents route and AgentConfigurator component
- [ ] **19.2.2** Per-agent settings: enable/disable, model override, TTL, intent scope
- [ ] **19.2.3** Global defaults panel
- [ ] **19.2.4** Intelligence level presets (Conservative / Standard / Expert)
- [ ] **19.2.5** Reset to defaults button

### 19.3 — GUI: API Key Manager ⚪
- [ ] **19.3.1** Create API Key Manager component in Settings
- [ ] **19.3.2** Add key form: provider, alias, key (masked), base URL override
- [ ] **19.3.3** Key assignment to agent roles
- [ ] **19.3.4** Verify button (test key with lightweight API call)
- [ ] **19.3.5** Store/retrieve keys via vault.rs DPAPI encryption

### 19.4 — GUI: Logs & Analytics Dashboard ⚪
- [ ] **19.4.1** Create /analytics/remote-agents route
- [ ] **19.4.2** Session list with filters (date, status, machine)
- [ ] **19.4.3** Session detail view: per-agent breakdown
- [ ] **19.4.4** Cost analytics charts (tokens/day, cost per agent, cost per user)
- [ ] **19.4.5** Health dashboard (failure rate, common diagnoses, error rate)
- [ ] **19.4.6** Export to CSV / JSON

### 19.5 — Policy-as-Code & HITL ⚪
- [ ] **19.5.1** Create config/agent-policy.yaml schema and parser
- [ ] **19.5.2** Implement policy evaluation engine in Rust
- [ ] **19.5.3** Wire Security Agent to evaluate every remediation action before execution
- [ ] **19.5.4** Implement HITL gate: pause → UI dialog → resume/deny/modify
- [ ] **19.5.5** HITL timeout: if no response in 60s, deny and log

### 19.6 — Cost Tracking & Budget Alerts ⚪
- [ ] **19.6.1** Token counter wrapper around all LLM API calls
- [ ] **19.6.2** Cost estimator (tokens × model pricing)
- [ ] **19.6.3** Budget tracking: per-key, per-month
- [ ] **19.6.4** Budget alert: webhook/email when threshold exceeded
- [ ] **19.6.5** Display cost in session detail and analytics dashboard

---

## 🧪 Phase 20: Microsoft 365 Lab Kit — Validation Environment

> **Goal:** Provision the [Windows 11 + Microsoft 365 Deployment Lab Kit](https://www.microsoft.com/en-us/evalcenter/evaluate-windows-11-microsoft-365-lab-kit) and validate ShiroScout against domain-joined, Entra-joined, and Autopilot/Intune-managed clients.
> **Lab contents:** Windows 11 Enterprise 25H2, Windows Server 2025, Configuration Manager 2509, Microsoft 365 E5 trials, step-by-step lab guides.
> **Host requirements:** Hyper-V role, 150 GB free disk, 16 GB RAM (32 GB recommended), 64-bit Windows 10/11.

### 📊 Phase 20 Summary

| # | Wave | Items | Status |
|---|------|-------|--------|
| 20.1 | Lab Environment Setup | 1 | ⚪ 0/1 |
| 20.2 | Domain / Hybrid / Azure AD Configuration | 1 | ⚪ 0/1 |
| 20.3 | Local Domain-Joined Clients | 1 | ⚪ 0/1 |
| 20.4 | Entra ID-Joined Clients | 1 | ⚪ 0/1 |
| 20.5 | Autopilot / Intune-Managed Clients | 1 | ⚪ 0/1 |
| 20.6 | ShiroScout Validation on Domain Clients | 1 | ⚪ 0/1 |
| **Total** | **6 waves** | **6** | **⚪ 0%** |

### 20.1 — Lab Environment Setup ⚪
- [ ] **20.1.0** Download and provision the Windows 11 + M365 Lab Kit (Hyper-V VMs: DC, CMG, management workstation, client PCs)

### 20.2 — Domain / Hybrid / Azure AD Configuration ⚪
- [ ] **20.2.0** Configure domain controller, hybrid Azure AD Connect, and M365 E5 tenant integration per lab guides

### 20.3 — Local Domain-Joined Clients ⚪
- [ ] **20.3.0** Provision client PCs domain-joined to the on-premises AD; verify GPO application, user logon, and network discovery

### 20.4 — Entra ID-Joined Clients ⚪
- [ ] **20.4.0** Configure client PCs as Entra ID–joined (Azure AD join); verify SSO, Conditional Access, and remote diagnostics reachability

### 20.5 — Autopilot / Intune-Managed Clients ⚪
- [ ] **20.5.0** Enroll client PCs via Windows Autopilot and manage through Intune; verify policy push, compliance, and app deployment

### 20.6 — ShiroScout Validation on Domain Clients ⚪
- [ ] **20.6.0** Run ShiroScout against all three client types (domain-joined, Entra-joined, Intune-managed); verify diagnostics, AD queries, GP results, fleet scanning, SCCM client checks, and remote execution

---

## 📋 Session Log

| Date | # | Summary | Verification |
|------|---|---------|-------------|
| 2026-07-01 | 91 | 8 SCCM Native WMI items (Wave 11.4 complete) | ✅ 544 tests |
| 2026-07-01 | 92 | 8 PS2Rust items — Wave 11.6 | ✅ 544 tests |
| 2026-07-01 | 93 | 8 PS2Rust — hardening + SC Manager | ✅ 544 tests |
| 2026-07-01 | 94 | 8 PS2Rust — system.rs + gp.rs native | ✅ 544 tests |
| 2026-07-01 | 95 | 8 PS2Rust — Wave 11.9 all 8 items | ✅ 544 tests |
| 2026-07-01 | 96 | Wave 11.10 completed | ✅ 544 tests |
| 2026-07-01 | 97 | 8 PS→Rust extra conversions | ✅ 544 tests |
| 2026-07-01 | 98 | 8 PS→Rust fallback removals | ✅ cargo check ✅ |
| 2026-07-01 | 99 | 8 PS→Rust: system.rs + sccm.rs | ✅ 544 tests |
| 2026-07-01 | 100 | 8 PS→Rust: ad.rs + system.rs | ✅ 544 tests |
| 2026-07-01 | 101 | 8 PS→Rust: system + ad + wmi_consumer | ✅ 544 tests |
| 2026-07-02 | 102 | 8 PS→Rust: fleet + broker + playbook + transaction + ad | ✅ cargo check ✅ |
| 2026-07-02 | 103 | 9 PS→Rust: discovery, health, ktm, transaction, sccm, batchops, wmi_consumer | ✅ cargo check ✅ |
| 2026-07-02 | 104 | 8 PS→Rust: scan.rs native, health_snapshot 100%, fleet.rs | ✅ cargo check 0 errors |
| 2026-07-02 | 105 | Warning Cleanup: ad.rs, gp.rs, system.rs, sccm.rs, main.rs | ✅ cargo check 0 errors |
| 2026-07-02 | 106 | PS→Rust inline: rca.rs, check_ps7(), collect_diagnostic_events() | ✅ cargo check 0 errors |
| 2026-07-02 | 107 | Dead code removal: scan.rs stripped, scan.ps1 deleted | ✅ cargo check 0 errors |
| 2026-07-02 | 108 | Phase 16 WMI: wmi_native.rs COM engine + 11 tests | ✅ cargo check 0 errors |
| 2026-07-02 | 109 | Phase 16 WMI: health_snapshot/attestation/compliance/ktm | ✅ cargo check 0 errors, test pass |
| 2026-07-02 | 110 | Phase 16 WMI: system.rs → all wmic → native | ✅ cargo check 0 errors |
| 2026-07-02 | 111 | Phase 16 WMI: Waves 16.4+16.5 — remote + scan | ✅ cargo check 0 errors |
| 2026-07-02 | 112 | Phase 17 — Unified Connection Layer (TypeScript) | ✅ npm run build |
| 2026-07-02 | 113 | FIX: Dual hostname bug | ✅ npm run build |
| 2026-07-03 | 114 | BUILD REPAIR: Fixed 3 cargo compile errors E0277 | ✅ cargo check 0 errors |
| 2026-07-03 | 115 | Bug fixes: ScreenCapture annotations + Export Report path | ✅ cargo check 0 errors, npm run build ✅ |
| 2026-07-03 | 116 | DCOM REMOTE WMI ARCHITECTURE: Two-tier scaffold | ✅ cargo check 0 errors |
| 2026-07-03 | 117 | BUG FIX: Network page IP config — merged Win32_NetworkAdapter + Config | ✅ cargo check 0 errors ✅ npm run build |
| 2026-07-05 | **118** | Charter updates: AGENTS.md §2, SESSION_PROTOCOL.md §3 for Windows-native | Pending |
| 2026-07-05 | **120** | Phase 18.1-18.2: RemoteControlAgent struct, lifecycle, tokio::spawn wiring, role YAML, 3 NDJSON datasets | ✅ cargo check 0 errors, committed & pushed |
| 2026-07-05 | **121** | Phase 18.3: Noise Filter → Agent Pipeline — wired spawn fn, imports, integration tests; BLOCKED by pre-existing main.rs generate_handler! macro error | 🟡 cargo check blocked by pre-existing main.rs error; agent_orchestrator.rs compiles clean (minor warnings); needs main.rs build repair |
| 2026-07-05 | **122** | Phase 18.3.4 + 18.4.1-18.4.3: HITLGateDialog w/ WCAG, GET REMOTE SUPPORT button, pipeline verification | ✅ cargo check 0 errors, cargo test ✅, npm run typecheck ✅, npm run build ✅ |


