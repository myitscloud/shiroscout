# Changelog

All notable changes to ShiroScout are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] — 2026-07-27

### Added
- Phase 16 — Native WMI: all wmic.exe calls replaced with native Rust WMI via wmi_native.rs
- Phase 17 — Unified Connection Layer: target_host.rs with hostname resolution, credential store, remote execution
- Phase 18 — Remote Control AI Agents (Lab): agent_orchestrator.rs, agent.rs, HITLGateDialog, AgentDashboard
- Telemetry Noise Filter pipeline: noise_filter.rs, baseline comparison, scoring, bundle optimization
- ETW Event Tracing: etw_consumer.rs for real-time Windows event monitoring
- Network Monitor: continuous ping/latency tracking with history
- Session Playback: session_recorder.rs with full audit log, HTML/JSON export
- Compliance Engine: compliance.rs with configurable checks and category-based runs
- KPI Dashboard: key performance indicators view
- System Monitor: tabbed service/process/startup/performance view
- Log Viewer: unified event log viewer
- Triage Board / Escalation: escalation.rs with ticket create/assign/update workflow
- Batch Ops: batchops.rs for multi-target command execution
- Agent Orchestrator dashboard: status dashboard, TTL countdown, audit trail, cancel
- Knowledge Base search: kb.rs for PowerShell cmdlet reference queries
- Device Identity: Ed25519 keypair via DPAPI for agent signing
- mTLS certificate management: mtls.rs for device cert export
- Transaction Manager: transaction.rs with restore points, dry-run, atomic execution
- Kernel Transaction Manager (KTM): ktm.rs for transactional registry operations
- Idle Lock: idle_lock.rs with PIN and Windows Hello unlock
- RBAC module: rbac.rs (only pub mod in crate)
- Rate limiter: rate_limiter.rs for per-command rate limiting
- Feature flags: feature_flags.rs
- Telemetry recording: telemetry.rs
- Startup validation: startup.rs with config checks
- Auth guard: auth.rs + auth_commands.rs for login/logout/permission check
- DPAPI vault: all API keys and SMTP passwords stored via vault.rs
- Quick Actions FAB with auto-hide and Shift+Q shortcut
- Screen Capture with annotation canvas (xcap)
- System tray with right-click menu
- Splash screen (no white flash)
- Auto-detect local LLMs (Ollama, LM Studio)

### Fixed
- Dashboard hostname bug: 'Start New Session' no longer clears hostname to empty string
- ScreenCaptureOverlay drawing freeze: useCallback + shapesRef to avoid stale closures
- Annotation canvas shapes disappearing on mouseup
- Export Report path changed to C:\ShiroScout_Logs\report with auto-create
- Session log archive: old sessions compressed on app startup

### Changed
- Project architecture consolidated: AGENTS.md team charter, SESSION_PROTOCOL.md sprint loop, MEMORY.md binding truths
- All PowerShell-to-Rust migrations complete (74 planned + 130+ extras)
- README rewritten for IT support audience with full navbar menu overview

## [1.0.0] — 2026-06-11

### Added
- ErrorBoundary component for graceful error handling on all feature pages
- ConfirmDialog component for destructive action confirmation
- Focus/keyboard navigation styles (focus.css) for WCAG 2.1 AA compliance
- CONTRIBUTING.md with setup instructions, coding standards, and PR process
- CODE_OF_CONDUCT.md (Contributor Covenant v2.0)
- PowerShell execution mode documentation (docs/powershell-execution.md)
- README badges: CI/CD status, version, Rust edition, TypeScript, license, PRs welcome

### Changed
- README updated from template to ShiroScout-branded documentation
- CHANGELOG now follows Keep a Changelog format with structured sections

### Fixed
- Bundle identifier changed from `com.shiroscout.app` to `com.shiroscout.desktop`

## [0.1.0] — 2026-06-10

### Added
- Initial ShiroScout release
- Dashboard with system information and PC connection
- Fix It tools: Disk, Network, Quick Fixes, Advanced, Services
- Logs: Event Viewer, Security, Application, Network, Export
- Tools: System Info, Remote Tools, Processes, Software, Startup, Users, RDM, Scheduled Tasks, Device Manager, Installed Software, Network Config, Performance Monitor, Registry Browser, File Explorer, PS Console
- Domain Tools: Group Policy, AD Users (gated by domain join)
- SCCM: Updates, Actions, Software Center (gated by CcmExec)
- AI Diagnostics with multi-provider LLM integration (Anthropic, OpenAI, DeepSeek, OpenRouter, Ollama, LM Studio)
- Two-agent pipeline: Triage (Rust) → RCA (LLM-powered)
- Fix History DB with SQLite
- Integrations: SMTP, ServiceNow, Jira
- Ticket system with auto-creation on PC connect
- Settings panel with LLM provider configuration
- Remote Service Manager — dedicated remote service control UI
- Remote Registry Browser — browse, search, and edit registry keys/values on remote PCs
- Custom Webhook Support — configure arbitrary HTTP webhooks
- CI/CD pipeline — GitHub Actions workflow for lint, typecheck, build, and release
- Auto-updater integration (Tauri updater plugin)

### Fixed
- TypeScript build errors: `replaceAll` replaced with regex-based `replace`
- PowerShell hash literal syntax error in triage.rs
- Serde enum case mismatch in triage.rs (PowerShell output casing)
- LLM provider settings not persisting (added dirty state + debounced auto-save)
- AI Diagnostics page layout (findings panel stacking issue)
- `Get-EventLog` replaced with `Get-WinEvent` (PowerShell 7+ compatibility)

### Infrastructure
- GitHub Actions CI/CD with lint, build, and release jobs
- MSI and NSIS installer artifacts on tagged releases
- TypeScript path aliases (`@/`, `@features/`, `@lib/`, `@components/`)
- Barrel exports for all 37 feature modules
- Scaffolding script (scripts/scaffold.ps1)
- Print stylesheet (print.css)
- Toast notification system (ToastProvider + ToastContainer)
- Page title customization per route (usePageTitle hook)
- Custom favicon, apple-touch-icon, and PWA manifest
