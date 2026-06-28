# ShiroScout — Unified Roadmap & Architecture Implementation Plan

> **Last Updated:** 2026-06-27  
> **Status:** Phase 6-8 — Multi-Agent Orchestration, Fleet Management & Enterprise Simulation  
> **Guiding Documents:** `docs/Remote-Agents-Implementation/ShiroScout-Architecture.md`, `docs/Remote-Agents-Implementation/ShiroScout Architecture Enhancement Recommendations.md`

---

## 📊 Executive Summary

ShiroScout is evolving from a monolithic Windows diagnostic Tauri app into a **distributed multi-agent diagnostic and remediation platform** with Zero Standing Privilege (ZSP), ephemeral agent identity, and Rust-native gatekeeping — all while remaining testable on a single development machine.

---

## ✅ COMPLETED PHASES (All 5 + Phase 6 foundation)

| Phase | Core Deliverables | Status |
|-------|-------------------|--------|
| **1** | Workgroup/Standalone — Dashboard, Sidenav, TargetBar, System Info, Service/Process/Disk Tools | ✅ |
| **2** | Log Triage + RCA Agent Pipeline — `triage.rs`, `rca.rs`, multi-provider LLM, Fix History DB | ✅ |
| **3** | AI Assist Enhanced — Chat-bot, Ticketing, ServiceNow/Jira webhooks, Credential Vault | ✅ |
| **4** | Enterprise — Active Directory, Azure AD/Intune, SCCM, Group Policy | ✅ |
| **5** | Native Rust Transition — SCM, Network Adapter, Wake-on-LAN, Performance Ports | ✅ |
| **6** | Multi-Agent Orchestration — Agent trait, orchestrator, JIT Ed25519, HITL gate, dashboard, broker, ETW/WMI, transactions | 🟡 ~50% |
| **7** | Simulation Framework — 6 scenarios, mock endpoints, agent configs | 🟡 ~70% |
| **8** | Fleet Management — Groups, batch commands, multi-PC orchestration | 🟡 ~30% |

---

## 🟡 PHASE 6: Multi-Agent Orchestration & Ephemeral Remote Control

> **Goal:** Transform ShiroScout into a distributed multi-agent system with JIT/ephemeral agent identity, Zero Standing Privilege, and testable simulation on a single machine.

### Wave 6.1 — Agent Orchestration Foundation (3 Sessions)

| # | Feature | Effort | Dependencies | Details |
|---|---------|--------|--------------|---------|
| 6.1.1 | **Agent Registry & Lifecycle Manager** (`agent_orchestrator.rs`) | Medium | `di.rs`, `auth.rs` | New Rust module. Registers agent types (Diagnostic, Remediation, RemoteControl, LLM). Manages spawn/kill/heartbeat/credential expiry. Each agent gets a UUID + TTL-bound token. |
| 6.1.2 | **Ephemeral Agent Identity Model** | Medium | `agent_orchestrator.rs`, `vault.rs` | Per-session JIT credential minting. Credential structure: `{ agent_id, session_id, intent_scope, ttl, issued_at, nonce }`. Stored in memory only (zeroize on drop). Signed by the orchestrator's Ed25519 key. |
| 6.1.3 | **Intent Scope Definition System** | Low | `cmd_catalog.rs` | Each agent is bound to an intent scope — a strict allowlist of commands/actions it may perform. Example: `DiagnosticAgent` scope = `[Get-Service, Get-Process, Get-EventLog]`. Serialized as a Capability struct. |
| 6.1.4 | **Agent Communication Protocol (Internal IPC)** | Medium | `tokio`, `oneshot` channels | Agents communicate through typed `AgentMessage<T>` enums over tokio `mpsc`/`oneshot` channels — NOT over raw PS strings. Message types: `CommandRequest`, `CommandResult`, `Heartbeat`, `CredentialRefresh`, `Escalate`. |

### Wave 6.2 — Two-Agent Pipeline Evolution (2 Sessions)

| # | Feature | Effort | Dependencies | Details |
|---|---------|--------|--------------|---------|
| 6.2.1 | **Refactor TriageAgent → Agent Trait** | Medium | `triage.rs` | Extract the existing triage logic into an `Agent` trait implementer. The trait requires: `fn intent_scope()`, `fn execute(CommandRequest) -> CommandResult`, `fn heartbeat()`. |
| 6.2.2 | **Refactor RCAAgent → Agent Trait** | Medium | `rca.rs` | Same refactor. The RCA agent wraps the LLM provider and is constrained by the same intent scope + JIT credential system. |
| 6.2.3 | **Human-in-the-Loop Gate (HITL)** | Medium | `auth.rs`, `rate_limiter.rs` | Before any destructive/remediation action, the orchestrator sends a `GateRequest` to the frontend. The operator must approve within a timeout window. This implements OWASP ASI03 protection. |

### Wave 6.3 — Ephemeral Remote-Control Plane (4 Sessions)

| # | Feature | Effort | Dependencies | Details |
|---|---------|--------|--------------|---------|
| 6.3.1 | **Thin Broker Protocol** (`broker.rs`) | High | `agent_orchestrator.rs` | The broker is a zero-privilege listener on the target endpoint. It does NOT store credentials. It authenticates the device (mTLS fingerprint), brokers an on-demand session, and hands off to a JIT-spawned execution identity. |
| 6.3.2 | **mTLS Device Identity** | High | `ring`, `dpapi.rs` | Each ShiroScout instance generates an Ed25519 keypair at first run. The public key becomes the device fingerprint. Stored via DPAPI. Mutual TLS handshake between broker and orchestrator. |
| 6.3.3 | **Headless JSON Command Surface** | Medium | `cmd_catalog.rs` | The remote-control plane accepts only versioned, typed JSON commands — no raw PowerShell. Commands are validated against the intent scope before execution. Response structure: `{ command_id, status, output, exit_code, duration_ms }`. |
| 6.3.4 | **Session Recording & Audit Trail** | Medium | `session_recorder.rs`, `telemetry.rs` | Every agent action is logged to an append-only, tamper-evident audit trail. The audit log includes: agent_id, intent_scope_used, command, timestamp, HITL approval (if any), result. |
| 6.3.5 | **TTL Credential Expiry & Teardown** | Medium | `vault.rs`, `credentials.rs` | When a session TTL expires OR the operator ends the session, all ephemeral credentials are zeroized. The broker returns to listening-only mode. No standing privilege remains. |

### Wave 6.4 — Diagnostics Expansion (3 Sessions)

| # | Feature | Effort | Dependencies | Details |
|---|---------|--------|--------------|---------|
| 6.4.1 | **ETW Integration** (`etw_consumer.rs`) | High | `ferrisetw` crate (add to Cargo.toml) | Real-time Event Tracing for Windows consumption. Subscribe to kernel/provider traces. Fallback to `EvtSubscribe`/`EvtNext` if `ferrisetw` is insufficient for production. Parses WHEA events, security audits, performance counters. |
| 6.4.2 | **WMI Crate Deep Integration** | Medium | Add `wmi = "0.18"` to Cargo.toml | Replace remaining WMI PowerShell queries with native `wmi` crate. Targets: SMART disk health (`Win32_DiskDrive`), BitLocker (`Win32_EncryptableVolume`), Reliability (`Win32_ReliabilityStabilityMetrics`), Defender (`Get-MpComputerStatus` via WMI). |
| 6.4.3 | **Crash Analysis Engine** | Medium | Add `minidump` crate family | Parse Windows crash dumps via `minidump` + `minidump-processor`. Integrate with the RCA pipeline for root cause analysis of application crashes. |
| 6.4.4 | **Sysinternals Sidecar Integration** | Medium | Tauri sidecar config | Bundle Autorunsc (autostart CSV export), ProcDump (crash dump), Sigcheck (signature verification) as Tauri sidecars. Execute headlessly and parse structured output. |

### Wave 6.5 — Transactional Safety & Rollback (2 Sessions)

| # | Feature | Effort | Dependencies | Details |
|---|---------|--------|--------------|---------|
| 6.5.1 | **Registry Transaction Manager** (`ktm.rs`) | High | `windows-rs` KTM features | Use `CreateTransaction` + `RegCreateKeyTransactedW` + `RegRestoreKeyW` for atomic registry operations. Implements the Windows Kernel Transaction Manager pattern. Rollback on failure. |
| 6.5.2 | **System Restore Point Integration** | Medium | `SRSetRestorePointW` FFI | Before any destructive remediation action, create a System Restore Point. Layer explicit registry/file backups on top (since System Restore is not a complete rollback mechanism). |
| 6.5.3 | **Atomic Command Execution Model** | Medium | `ktm.rs`, `startup.rs` | Every remediation command is wrapped in a transaction. If the command fails mid-execution, the transaction is rolled back atomically. Dry-run mode for preview before actual execution. |

### Wave 6.6 — Wasmtime Sandbox (Optional / Advanced) (3 Sessions)

| # | Feature | Effort | Dependencies | Details |
|---|---------|--------|--------------|---------|
| 6.6.1 | **Wasmtime Runtime Integration** | High | Add `wasmtime` crate | Execute untrusted community playbooks in a WebAssembly sandbox. The playbook is compiled to WASM, validated, and run with restricted capabilities (no network, no filesystem outside temp). |
| 6.6.2 | **Playbook → WASM Compiler** | High | `wasmtime`, LLVM toolchain | Create a build pipeline that compiles approved playbooks into WASM modules. Each module declares its required capabilities (capability manifest). |
| 6.6.3 | **Capability Manifest Validation** | Medium | — | Before executing a WASM playbook, validate its capability manifest against the operator's intent. Deny execution if capabilities exceed the intent scope. |

---

## 🟢 PHASE 7: Single-Machine Simulation & Testing Layer

> **Goal:** Test the entire multi-agent architecture on a single development machine without requiring remote endpoints.

### Wave 7.1 — Simulation Framework (2 Sessions)

| # | Feature | Effort | Details |
|---|---------|--------|---------|
| 7.1.1 | **Agent Role Definition Files** | Low | Create `.agent.ts` or `.agent.toml` files that define each agent's behavior, intent scope, and canned responses. These serve as the "script" for simulation. Example: `agents/diagnostic-agent.agent.ts` defines that a `Get-Service` command returns a fixed JSON list. |
| 7.1.2 | **Simulation Mode Extension** | Medium | Extend the existing `labSimulationMode` to support multi-agent scenarios. When simulation mode is active, the agent orchestrator routes commands to mock agents instead of real endpoints. Configuration via `simulation_config.json`. |
| 7.1.3 | **Ollama Local LLM Bridge** | Low | The LLM agent in simulation mode connects to Ollama running locally (`http://localhost:11434`). Use a small model like `llama3.2:1b` or `mistral:7b`. The response is constrained by the agent's intent scope — the LLM can only request actions from its allowlist. |
| 7.1.4 | **Mock Endpoint PowerShell Scripts** | Medium | Create PowerShell `mock-endpoint.ps1` scripts that respond to diagnostic commands with canned, realistic data. The mock endpoint simulates a remote workstation: returns fake event logs, service states, disk health, etc. No real Windows APIs are called. |

### Wave 7.2 — Simulation Scenarios (2 Sessions)

| # | Scenario | Purpose | Steps |
|---|----------|---------|-------|
| 7.2.1 | **Basic Diagnostic Flow** | Verify Triage → RCA pipeline works through agents | 1. Operator selects "Triage Target" → 2. Orchestrator spawns DiagnosticAgent → 3. Agent queries mock endpoint → 4. Results flow to RCAAgent → 5. LLM suggests fix → 6. Operator approves → 7. RemediationAgent executes via transaction → 8. Rollback on failure |
| 7.2.2 | **JIT Credential Lifecycle** | Verify ephemeral identity works | 1. Orchestrator spawns agent → 2. Agent receives TTL-bound credentials → 3. Agent executes commands → 4. TTL expires → 5. Credentials zeroized → 6. Any subsequent command is denied |
| 7.2.3 | **HITL Gate Workflow** | Verify approval flow | 1. RemediationAgent requests destructive action → 2. Orchestrator sends GateRequest to UI → 3. Operator approves/rejects → 4. Action executes or is blocked → 5. Audit trail logged |
| 7.2.4 | **Transaction Rollback** | Verify KTM atomicity | 1. RemediationAgent starts registry transaction → 2. Mid-execution, a step fails → 3. Transaction is rolled back → 4. Registry is verified to be in original state |

---

## 🔧 DEPENDENCY & CRATE UPGRADE PLAN

| Crate | Current | Target | Purpose | Priority |
|-------|---------|--------|---------|----------|
| `windows` | 0.58 | ≥0.59, ≤0.62 | Access newer Win32 APIs (KTM, WHEA), reduce duplicate versions | High |
| `ferrisetw` | — | latest | Real-time ETW kernel/provider tracing | High |
| `wmi` | — | 0.18.4 | Native WMI queries (SMART, BitLocker, Defender, Reliability) | High |
| `minidump` | — | latest | Crash dump parsing | Medium |
| `wasmtime` | — | latest | WebAssembly sandbox for untrusted playbooks | Low (Advanced) |
| `tonic` | — | latest | gRPC for agent↔broker communication (optional; WS fallback) | Medium |
| `rustls` | — | latest | mTLS for device identity | High |

---

## 🧪 SINGLE-MACHINE TESTING ARCHITECTURE

```
┌──────────────────────────────────────────────────────────┐
│                    Development Machine                    │
│                                                          │
│  ┌────────────────────┐   ┌──────────────────────────┐  │
│  │   ShiroScout Tauri │   │   Ollama (localhost)     │  │
│  │   (Full App)       │   │   ┌──────────────────┐   │  │
│  │                    │   │   │ llama3.2:1b      │   │  │
│  │  ┌────────┐        │   │   │ or mistral:7b    │   │  │
│  │  │ Agent  │──HTTP──┼───┼──>│ (constrained by  │   │  │
│  │  │ Orche- │        │   │   │  intent scope)   │   │  │
│  │  │ strator│        │   │   └──────────────────┘   │  │
│  │  └───┬────┘        │   └──────────────────────────┘  │
│  │      │             │                                 │
│  │      ▼             │                                 │
│  │  ┌──────────────┐  │                                 │
│  │  │ Agent Role   │  │  ┌─────────────────────────┐   │
│  │  │ Definitions  │  │  │ Mock Endpoint (PS)      │   │
│  │  │ (.agent.ts)  │  │  │ Returns canned data     │   │
│  │  └──────────────┘  │  │ for every diagnostic    │   │
│  │      │             │  │ command                 │   │
│  │      ▼             │  └─────────────────────────┘   │
│  │  ┌──────────────┐  │                                 │
│  │  │ Simulation   │  │  ┌─────────────────────────┐   │
│  │  │ Mode Switch  │──┼──>│ Agent Lifecycle        │   │
│  │  │ (UI toggle)  │  │  │ (TTL, zeroize, audit)  │   │
│  │  └──────────────┘  │  └─────────────────────────┘   │
│  └────────────────────┘                                 │
└──────────────────────────────────────────────────────────┘
```

**How it works on a single machine:**
1. ShiroScout runs normally as a Tauri desktop app
2. A "Simulation Mode" toggle in the UI switches from live endpoints to mock agents
3. Agent role `.agent.ts` files define each agent's behavior and canned responses
4. Ollama runs locally, providing LLM responses constrained by the agent's intent scope
5. Mock PowerShell scripts (`mock-endpoint.ps1`) respond with realistic fake data — no real Windows APIs touched
6. The full agent lifecycle (spawn, JIT credential, execute, TTL expire, zeroize, audit) runs in-process
7. Docker is **not required** — everything runs on bare metal Windows

---

## 📋 IMPLEMENTATION PLAN (Session Order)

| Session | Wave | Deliverable | Verification |
|---------|------|-------------|-------------|
| **41** | 6.1 | `agent_orchestrator.rs` — Registry, Lifecycle, Intent Scopes | `cargo test agent_orchestrator` |
| **42** | 6.1 | Ephemeral Identity model + JIT credential minting + Agent Trait | Unit tests for credential lifecycle |
| **43** | 6.2 | Refactor TriageAgent → Agent trait + HITL gate | Existing triage tests still pass |
| **44** | 6.2 | Refactor RCAAgent → Agent trait + HITL UI | `cargo test rca` + frontend gate test |
| **45–46** | 6.4 | ETW integration (`etw_consumer.rs`) + WMI crate | Parse test ETL files, WMI unit tests |
| **47** | 6.4 | Crash analysis + Sysinternals sidecars | Parse sample minidump |
| **48** | 6.3 | Broker protocol + mTLS device identity | Mutual TLS handshake test |
| **49** | 6.3 | Headless JSON command surface + session recording | End-to-end command flow test |
| **50** | 6.3 | TTL credential expiry + teardown | Zeroize verification test |
| **51** | 6.5 | KTM transaction manager + System Restore | Registry transaction rollback test |
| **52** | 6.5 | Atomic command execution model + dry-run | Dry-run vs actual execution test |
| **53–54** | **7.1** | **Simulation framework** — Agent role files, mock endpoints, Ollama bridge | Full simulation scenario runs |
| **55** | **7.2** | **Simulation scenarios** — All 4 playbooks | Automated simulation test suite |
| **56** | 6.6 | Wasmtime sandbox (optional) | WASM playbook execution test |

---

## 🔴 KNOWN RISKS & MITIGATIONS

| Risk | Severity | Mitigation |
|------|----------|------------|
| `ferrisetw` is WIP; may not be production-ready | High | Implement `EvtSubscribe`/`EvtNext` fallback (already in windows-rs feature set). Document in code: "fallback to native Win32 Event Log API." |
| KTM has known non-atomic outcomes (Project Zero #42451576) | High | Layer explicit registry backup (`RegSaveKeyExW`) on top of KTM. Do not rely solely on KTM for rollback. |
| Wasmtime adds 10MB+ to binary size | Medium | Make WASM support a feature flag (`wasm-sandbox`). Ship without it by default. |
| Tauri 2 migration is not in scope | Medium | Stay on Tauri 1 for now. The multi-process isolation benefits of Tauri 2 can be addressed in a future Phase 8. |
| No existing test infrastructure for agent orchestration | Medium | Build simulation layer FIRST (Wave 7.1) before production agent code (Wave 6.3). Test-driven development. |
| Ollama may have high RAM usage for LLM responses | Low | Use `llama3.2:1b` (1B params, ~2GB RAM) for development. The simulation mode can also use a mock LLM that returns predefined responses without Ollama. |

---

## 📐 VISUAL ARCHITECTURE — Phase 6 Target State

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        ShiroScout Tauri Application                          │
│                                                                              │
│  ┌──────────────┐    ┌──────────────────────────────────────────────────┐   │
│  │  Frontend     │    │              Rust Backend                        │   │
│  │  (React 18)   │    │                                                  │   │
│  │               │    │  ┌────────────────────────────────────────────┐  │   │
│  │  • Agent UI   │    │  │        Agent Orchestrator                  │  │   │
│  │  • HITL Gates │────┼──>│  ┌──────────┐ ┌──────────┐ ┌──────────┐ │  │   │
│  │  • Simulation │    │  │  │Diagnostic│ │Remediate│ │RemoteCtrl│ │  │   │
│  │    Toggle     │    │  │  │Agent     │ │Agent    │ │Agent     │ │  │   │
│  │  • Audit View │    │  │  └──────────┘ └──────────┘ └──────────┘ │  │   │
│  └──────────────┘    │  │  ┌──────────┐ ┌──────────────────────┐   │  │   │
│                      │  │  │LLM Agent │ │  Triage/RCA Agents   │   │  │   │
│                      │  │  │(Ollama)  │ │  (Existing, wrapped) │   │  │   │
│                      │  │  └──────────┘ └──────────────────────┘   │  │   │
│                      │  └────────────────────────────────────────────┘  │   │
│                      │                                                  │   │
│                      │  ┌────────┐ ┌──────────┐ ┌──────────────────┐   │   │
│                      │  │  ETW   │ │  WMI     │ │  Transaction     │   │   │
│                      │  │Consumer│ │  Crate   │ │  Manager (KTM)   │   │   │
│                      │  └────────┘ └──────────┘ └──────────────────┘   │   │
│                      │                                                  │   │
│                      │  ┌────────┐ ┌──────────┐ ┌──────────────────┐   │   │
│                      │  │  JIT   │ │  Audit   │ │  Sidecar Runner  │   │   │
│                      │  │Vault   │ │  Logger  │ │  (Sysinternals)  │   │   │
│                      │  └────────┘ └──────────┘ └──────────────────┘   │   │
│                      └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
         │
         │ mTLS / JSON Commands
         ▼
┌──────────────────────────────────────────────────────┐
│              Target Endpoint (or Mock)                 │
│                                                        │
│  ┌──────────────┐    ┌──────────────────────────────┐ │
│  │ Zero-Priv    │    │  JIT-Spawned Execution Agent │ │
│  │ Broker       │────>  • TTL-bound credentials    │ │
│  │ (listener)   │    │  • Intent-scoped allowlist  │ │
│  └──────────────┘    │  • Session recording        │ │
│                      │  • Zeroized on teardown     │ │
│                      └──────────────────────────────┘ │
└──────────────────────────────────────────────────────┘
```

---

## 🔑 KEY METRICS & SUCCESS CRITERIA

| Metric | Current | Target (End of Phase 6) |
|--------|---------|------------------------|
| Rust backend modules | 55 files | ~65 files (+10 new) |
| Frontend test files | 8 files | 15+ files |
| Rust unit test modules | 27 modules | 35+ modules |
| Agent types | 2 (Triage, RCA) | 6 (Diagnostic, Remediation, RemoteCtrl, LLM, Triage, RCA) |
| Simulation scenarios | 0 | 4 automated playbooks |
| Transaction rollback coverage | None | Every destructive command |
| JIT credential lifecycle | None | Full spawn→use→expire→zeroize |
| ETW event sources | 0 | WHEA + Security + Performance |
| Build verification | cargo check only | Full: cargo test + npm run typecheck + npx vitest run |

---

> **Next Session Priority:** Begin Wave 6.1 — `agent_orchestrator.rs` with Agent Registry, Lifecycle Manager, and Intent Scope definitions. Pair with Wave 7.1 simulation scaffolding so all agent code is testable from day one.
