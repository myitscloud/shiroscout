# ShiroScout — Archive & Memory Compaction

This file contains the compacted historical context and architectural decisions from older development sessions to prevent `PROGRESS.md` from exceeding its line limit.

---

## Archival Summary (Sessions 12 - 28)

**Phase 2 & Phase 3 Core Capabilities (Completed):**
- **Remote Service Manager & Registry Browser:** Fully implemented with React frontends and Win32/PowerShell backend wrappers.
- **Ticketing & Webhooks:** Added SMTP email, ServiceNow, and Jira API integrations. The application can automatically create tickets and submit payloads on connection.
- **Template Editor Engine:** A robust modal editor was built to inject dynamic system variables into ticket and webhook payloads.
- **Desktop Health Refactoring:** Optimized `health_snapshot_native.rs` using direct CIM queries for a 10x speedup over legacy PowerShell.
- **Lab Simulation Mode:** Introduced a global simulation state (`labSimulationMode`) to mock Domain/GPO/SCCM responses when developing on a workgroup computer.

**Phase 4 Enterprise Modules (Completed):**
- **Group Policy (GPO):** Added simulation and live fetching for applied GPOs and domain trust states.
- **Active Directory (AD):** Added tools for querying user states and executing unlocks/resets.
- **Azure AD / Intune:** Implemented diagnostic endpoints (`dsregcmd`) and compliance checks.
- **SCCM:** Wired up actions for CcmExec restarts, hardware/software inventory cycles, and policy retrieval.

**Phase 5 System Diagnostics & Migration (Completed):**
- Ported many core queries (Network Adapters, Services, Active Processes, Disk Volumes) from legacy PowerShell scripts to pure Rust via `windows-rs` and `sysinfo` crates to drastically decrease latency and eliminate PowerShell overhead.
- Implemented Wake-on-LAN directly inside Rust using UDP sockets with a secondary .NET fallback.

**UI/UX Improvements:**
- Built the **TargetBar Autocomplete** and persistent history using LocalStorage and Rust synchronization.
- **Runbook Scheduler:** Integrated `tokio-cron-scheduler` to execute headless playbooks in the background and export JSON reports.
- Overhauled the **Sidenav** to be collapsible with beautiful CSS transitions and Radix Tooltips.
- Decoupled bottom **Terminal/Activity Panels** to prevent flexbox layout collisions.
- Refactored the **Settings Page** into a clean 6-tab layout for Integrations, Theme, AI Providers, etc.

**Security & Multi-Agent Swarm (Zero-Trust):**
- Documented strict Swarm protocols (`zero-trust-ai-security.md`) and persona definitions (`AGENTS.md`) for automated AI handoffs.
- Enforced global PowerShell execution rate-limiting (10/sec) to prevent IPC flooding.
- Tightened CSP headers in `tauri.conf.json`.
