# ShiroScout Architecture

> **Canonical reference for how ShiroScout is built.** Verified against live source code.
> Environment doctrine lives in the charter (`AGENTS.md` §2). All verification runs natively on Windows 11.

## Target Platform

| Property | Value |
|----------|-------|
| OS | Windows 11 (x64, builds ≥ 22000) |
| Rust target | `x86_64-pc-windows-msvc` only |
| Shell | PowerShell 7.x (`pwsh.exe`) |
| WebView2 | Bundled with Windows 11 |

## Technology Stack

| Layer | Technology | Config file |
|-------|-----------|-------------|
| Frontend | React 18 + TypeScript (strict) + Vite | `package.json`, `vite.config.ts` |
| Desktop shell | Tauri 2 | `src-tauri/tauri.conf.json` |
| Native backend | Rust (`windows-rs`, `sysinfo`, `rusqlite`, `tokio`) | `src-tauri/Cargo.toml` |
| Automation fallback | PowerShell 7.x | `src-tauri/scripts/*.ps1` |
| Local databases | SQLite via rusqlite (3 databases) | Created at runtime |
| Secret storage | DPAPI via `winapi`/`windows-rs` | `vault.rs` |
| LLM providers | Ollama, OpenAI, Anthropic, DeepSeek, OpenRouter, LM Studio | `llm.rs` |

## Directory Layout

```
shiroscout/
├── src/                          React 18 + TypeScript frontend
│   ├── app/                      App shell, router, route config, sidenav
│   │   ├── router.tsx            Route definitions (37 routes)
│   │   ├── route-titles.ts       Page title map (51 entries)
│   │   ├── sidenav-config.tsx    Nav section definitions (5 sections)
│   │   ├── sidenav-icons.tsx     Nav icon components
│   │   └── routes/               Lazy-loaded route page components (36 files)
│   ├── components/               Shared UI components
│   │   ├── common/               ErrorBoundary, ConfirmDialog, PageSkeleton, etc.
│   │   └── notifications/        ToastProvider, ToastContainer, useToast
│   ├── features/                 Feature modules (disk, network, fleet, etc.)
│   │   └── <name>/               Each feature has: page.tsx, types.ts, components/, index.ts
│   ├── hooks/                    Shared React hooks (usePageTitle, etc.)
│   ├── lib/                      Shared libraries
│   │   ├── tauri-commands.ts     Typed IPC wrapper (235 functions, 91 types)
│   │   ├── terminal-reporter.ts  Terminal output reporting
│   │   └── fix-catalog.ts        Fix ID resolver
│   ├── styles/                   Global CSS (focus.css, print.css, theme studio)
│   └── types/                    Shared TypeScript types
│
├── src-tauri/                    Rust backend (binary crate, no lib.rs)
│   ├── src/                      79 modules (1 public: rbac)
│   │   ├── main.rs               Entry point, 87 inline commands, invoke_handler
│   │   ├── commands.rs           Dashboard, processes, drives, network, events (19 commands)
│   │   ├── ps.rs                 PowerShell execution bridge
│   │   ├── vault.rs              DPAPI credential vault (7 commands)
│   │   ├── fleet.rs              Fleet management (30 commands — largest module)
│   │   ├── agent_orchestrator.rs Agent lifecycle (13 commands)
│   │   ├── gp.rs                 Group Policy (14 commands)
│   │   ├── ktm.rs                Kernel Transaction Manager (12 commands)
│   │   ├── transaction.rs        Transaction manager (9 commands)
│   │   ├── sccm_native.rs        Native SCCM operations (8 commands)
│   │   ├── ad.rs                 Active Directory (6 commands)
│   │   ├── etw_consumer.rs       ETW event tracing (6 commands)
│   │   ├── crash_analysis.rs     Crash dump analysis (6 commands)
│   │   ├── sysinternals.rs       Sysinternals tools (6 commands)
│   │   ├── scheduler.rs          Playbook scheduler (6 commands)
│   │   ├── ticket_ops.rs         Ticket operations (6 commands)
│   │   ├── noise_filter.rs       Telemetry noise filter
│   │   ├── session_recorder.rs   Audit session recording (10 commands)
│   │   ├── history.rs            Fix history SQLite database
│   │   ├── llm.rs                Multi-provider LLM abstraction
│   │   ├── rca.rs                Root Cause Analysis agent
│   │   ├── triage.rs             Triage agent
│   │   ├── health_snapshot_native.rs  Native health checks
│   │   ├── dashboard_native.rs   Native dashboard data
│   │   ├── compliance.rs         Compliance engine
│   │   ├── feature_flags.rs      Feature flag system
│   │   ├── telemetry.rs          Telemetry event recording
│   │   ├── startup.rs            Startup configuration validation
│   │   ├── rate_limiter.rs       Per-command rate limiter
│   │   ├── cmd_catalog.rs        Allowlist command catalog
│   │   ├── idle_lock.rs          Idle session lock with PIN/Windows Hello
│   │   ├── auth.rs / auth_commands.rs  Authentication guard
│   │   ├── rbac.rs               Role-Based Access Control (only pub mod)
│   │   ├── backend/              Native Rust subsystem namespace
│   │   │   ├── ad_ldap.rs        Native LDAP queries
│   │   │   ├── win_wmi.rs        Native WMI execution
│   │   │   ├── crypto.rs         Cryptographic operations
│   │   │   └── environment.rs    Native environment detection
│   │   ├── scripts/              PowerShell scripts (8 runtime scripts)
│   │   ├── capabilities/         Tauri 2 capability files
│   │   │   ├── migrated.json     General permissions
│   │   │   └── vault.json        Vault-specific command allowlist
│   │   └── tauri.conf.json       Tauri configuration, CSP, updater
│
├── scripts/                      Developer workflow PowerShell scripts
│   ├── session-start.ps1         Start agent session
│   ├── session-handoff.ps1       Handoff ritual
│   ├── scaffold.ps1              New feature scaffolding
│   └── ... (11 total)
│
├── docs/                         Project documentation
│   ├── generated/                Auto-generated reference docs
│   │   ├── SOURCE-INVENTORY.md   Verified source code inventory
│   │   └── DELTA-REPORT.md       Cross-reference discrepancy report
│   ├── modules/                  Per-feature module docs
│   ├── noise-filtering/          Noise filter pipeline scripts + docs
│   └── remote-control-agents.md  Agent system design document
│
├── AGENTS.md                     Team charter (governance)
├── ARCHITECTURE.md               This file
├── MEMORY.md                     Binding truths, lessons, phase archive
├── TODO.md                       Work queue + session log
├── DECISIONS.md                  Governance log
├── FEATURES.json                 Findings/ticket registry
├── SESSION_PROTOCOL.md           Sprint loop & memory system
└── CHANGELOG.md                  Release notes
```

## Layer Map & IPC Flow

All Tauri commands return `Result<T, String>`. The frontend never calls `invoke()` directly — every call goes through `safeInvoke()` in `tauri-commands.ts`, which provides retry with exponential backoff.

```
React Component
    │
    ▼
safeInvoke("command_name", args)     src/lib/tauri-commands.ts
    │                                    235 wrapper functions
    ▼
#[tauri::command] fn command_name()  src-tauri/src/*.rs
    │                                    262 commands, 37 module files
    ├──▶ Native Rust (windows-rs, sysinfo, rusqlite, etc.)
    │       Execution Tier 1: direct Win32 API calls
    │
    └──▶ ps_runner.rs → pwsh.exe -Command {script}
            Execution Tier 2: PowerShell 7.x (fallback/remote)
```

### Execution Tier Decision

| Condition | Tier | Example |
|-----------|------|---------|
| Native implementation exists | Tier 1 (Rust) | `get_services` via SCM APIs, `get_processes` via sysinfo |
| Requires WMI/CIM | Tier 1 (wmi_native.rs or backend/win_wmi.rs) | `wmi_query_class`, `sccm_native_*` |
| Removable media, unknown scope | Tier 2 (PowerShell) | `run_ps`, `run_ai_ps` |
| Remote target via WinRM | Tier 2 | `discover_target`, `snapshot-remote-state.ps1` |

## Database Architecture

Three separate SQLite databases, each managed by independent modules. All use WAL journal mode. No foreign keys, no migration framework — schema created via `CREATE TABLE IF NOT EXISTS` at startup.

| Database | Location | Tables | Managed by |
|----------|----------|--------|-----------|
| `history.db` | `C:\ShiroScout_Logs\db\` | `fix_history` | `history.rs` |
| `sessions.db` | `%APPDATA%/ShiroScout/sessions/` | `session_log` | `session_recorder.rs` |
| `shiroscout.db` | `C:\ShiroScout_Logs\db\` | `cmdlet_reference` | `cmdlet_reference.rs` |

### `fix_history` — Records every fix applied

| Column | Type | Purpose |
|--------|------|---------|
| `machine` | TEXT | Target machine hostname |
| `issue` | TEXT | Issue description |
| `command` | TEXT | Fix command executed |
| `result` | TEXT | Success/failure |
| `level` | TEXT | Severity (L1-L4) |
| `source` | TEXT | Source of fix suggestion |

### `session_log` — Audit trail of all user actions

| Column | Type | Purpose |
|--------|------|---------|
| `event_type` | TEXT | `session_start`, `system_snapshot`, `health_snapshot`, `ps_command`, `fix_applied` |
| `session_id` | TEXT | UUID v4, generated at app launch |
| `computer_name` | TEXT | PC being acted upon |
| `payload` | TEXT | JSON blob (shape depends on event_type) |

### `cmdlet_reference` — PowerShell cmdlet knowledge base for RAG

Seeded with 5 cmdlets (Get-Service, Get-Process, Get-WmiObject, Get-NetFirewallProfile, Get-Volume).

## Security Architecture

### Trust Boundaries

```
[Frontend / WebView2]
    │  IPC boundary: capabilities/*.json gates every command
    ▼
[Rust Backend]
    │  All commands validate inputs, return sanitized errors
    ├──▶ [PowerShell: ps_runner.rs]  — allowlist via cmd_catalog.rs
    ├──▶ [Win32 API: windows-rs]     — direct, no sandbox
    └──▶ [DPAPI Vault: vault.rs]     — encrypted secret storage
```

### Key Security Mechanisms

| Mechanism | Location | Coverage |
|-----------|----------|----------|
| Command allowlist | `cmd_catalog.rs` | AI agent commands restricted to approved set |
| Rate limiter | `rate_limiter.rs` | Per-command rate limiting |
| Credential vault | `vault.rs` | DPAPI-encrypted, master-password-gated |
| Authentication | `auth.rs`, `auth_commands.rs`, `rbac.rs` | Login/logout, permission check |
| Idle lock | `idle_lock.rs` | PIN or Windows Hello, configurable timeout |
| CSP | `tauri.conf.json` | `script-src 'self'`, `frame-ancestors 'none'`, no `'unsafe-eval'` |
| Output limits | `ps.rs` | 1 MB truncation, tokio timeout |
| Input validation | Various | Hostname regex, parameterized PS args |
| Capability gating | `capabilities/migrated.json`, `vault.json` | Tauri 2 permission model |

### Secrets Never Cross Boundaries

- API keys stored in DPAPI vault (`vault.rs`), never in config files
- SMTP passwords stored in DPAPI vault
- Remote credentials stored in `CredentialStore` (in-memory, zeroized on drop)
- No secrets in logs, error strings, or command lines (C10)

## Major Subsystems

### Remote Control AI Agents (Phases 18-19)

```
User clicks "GET REMOTE SUPPORT"
    │
    ▼
HITLGateDialog (confirm scope)
    │
    ▼
orchestrator_spawn_agent()
    │
    ├──▶ agent_orchestrator.rs — lifecycle: spawn → active → handoff → terminate
    ├──▶ agent.rs — ephemeral JIT agent with TTL
    ├──▶ noise_filter.rs — telemetry bundle optimization before agent receives it
    ├──▶ cmd_catalog.rs — agent can only call approved commands
    └──▶ broker.rs — relay commands to remote targets
```

### Fleet Management

```
fleet.rs (30 commands)
    ├──▶ Computer CRUD: add, remove, update, list
    ├──▶ Scanning: scan single, subnet sweep, ARP, DNS lookup, auto-discover
    ├──▶ Groups: get, tag-based routing for batch ops
    ├──▶ Health: snapshot recording, aggregator, timeline, alerts
    ├──▶ Actions: batch command, playbook dispatch, workflows
    └──▶ Export: CSV, JSON
```

### Telemetry Noise Filter Pipeline

```
Invoke-SSTelemetryCollection.ps1  (collects raw NDJSON events)
    │
    ▼
noise_filter.rs::optimize()        (subtracts baseline, scores, deduplicates)
    │
    ▼
Bundle                             (compressed, scored telemetry for AI agents)
```

### Session Recording & Audit

Every user action is recorded: session start, system snapshots, health snapshots, PowerShell commands executed, fixes applied. Exportable as HTML or JSON.

| Command | Purpose |
|---------|---------|
| `session_start` | Begin a session (PC info, OS, user) |
| `session_record_ps_command` | Log a PowerShell command |
| `session_record_health_snapshot` | Log health findings |
| `session_record_fix_applied` | Log fix execution |
| `session_export_html` | Export full session as HTML report |
| `session_export_json` | Export full session as JSON |

### Triage → RCA Pipeline

```
User triggers scan
    │
    ├──▶ triage_quick_scan() / triage_deep_scan()
    │       Rust-native event log analysis, scoring, known issue matching
    │
    └──▶ rca_quick_scan() / rca_deep_scan() / rca_analyze()
            LLM-powered root cause analysis
            Multi-provider: Ollama, OpenAI, Anthropic, DeepSeek, OpenRouter, LM Studio
```

## Tauri Command Surface

**262 commands** across **37 Rust module files**. Every command is registered in the `invoke_handler` macro in `main.rs:3858-4227`.

### Top Modules by Command Count

| Module | Commands | Primary Responsibility |
|--------|----------|----------------------|
| `main.rs` | 87 | Core — PS execution, AI, SCCM, sessions, playbooks, config, noise filter |
| `fleet.rs` | 30 | Remote PC fleet management |
| `commands.rs` | 19 | Local diagnostics (dashboard, processes, drives, network) |
| `gp.rs` | 14 | Group Policy operations |
| `agent_orchestrator.rs` | 13 | AI agent lifecycle |
| `ktm.rs` | 12 | Registry transactions via KTM |
| `transaction.rs` | 9 | Fix transaction manager |
| `sccm_native.rs` | 8 | Native SCCM (no PowerShell) |
| `vault.rs` | 7 | DPAPI credential vault |
| `idle_lock.rs` | 7 | Session lock with PIN/Windows Hello |

### Complete command reference

See `docs/generated/SOURCE-INVENTORY.md` §2 for the full 262-command catalogue.

## Frontend Architecture

| Metric | Count |
|--------|-------|
| Routes | 37 (+ 404 catch-all) |
| Route categories | 7 |
| Sidenav sections | 5 |
| IPC wrapper functions | 235 |
| Shared interfaces/types | 91 |
| Lazy-loaded routes | All (code-split per route) |
| Error boundary coverage | Every route |

### Route Groups

| Group | Routes | Layout |
|-------|--------|--------|
| Overview | `/`, `/dashboard` | ShiroShell → VaultProvider → ConfirmProvider → AiDiagnosticsProvider |
| Fix It | 6 routes (`/fix/*`) | Same layout chain |
| Logs | 6 routes (`/logs/*`) | Same layout chain |
| Tools | 18 routes (`/tools/*`) | Same layout chain |
| SCCM | 3 routes (`/sccm/*`) | Same layout chain |
| AI | 2 routes (`/ai/*`) | Same layout chain |
| Integrations | 3 routes (`/integrations/*`) | Same layout chain |
| Settings | 1 route (`/settings`) | Same layout chain |

### Sidenav Sections

| Section | Requires Host? | Locked to Local? | Items |
|---------|---------------|------------------|-------|
| CONNECTED HOST | Yes | No | 11 items (Dashboard, Disk, Network, Services, etc.) |
| AI ASSISTANT | No | No | 3 items (AI Diagnostics, Fix History, Triage Board) |
| DOMAIN & FLEET | No | No | 7 items (Fleet View, GP, AD, Entra, SCCM) |
| LOCAL SYSTEM | No | Yes | 8 items (Desktop Health, KPI, Batch Ops, Agents, etc.) |
| CONFIGURATION | No | No | 4 items (Integrations, Webhooks, Tickets, Settings) |
