# ShiroScout Progress & Roadmap

### 🎯 Completed Phases
✅ **Phase 1** — Workgroup/Standalone Features (Environment detection, basic system tools)
✅ **Phase 2** — Log Triage + RCA Agent Pipeline (Multi-provider LLM integration, Fix History DB)
✅ **Phase 3** — AI Assist (Enhanced) (Chat-bot, Ticketing, ServiceNow/Jira webhooks, Credential Vault)
✅ **Phase 4** — Enterprise (Active Directory, Azure AD, Intune, SCCM modules)
✅ **Phase 5** — SCM and Network Adapter Native Transition (Moved from PowerShell to fast Native Rust)

### ✅ Recently Completed Features
✅ **Playbook Engine & Scheduler** - 23 Playbooks, background cron scheduler for maintenance automation.
✅ **TargetBar History** - Local hostname search history and autocomplete with local storage.
✅ **Dynamic Sidenav** - Collapsible navigation layout fix and collision resolution.
✅ **CMDB & Asset Sync** - Snipe-IT and ServiceNow integration (pushing CPU/RAM/Disk stats).
✅ **Native Screen Capture** - Interactive annotation canvas overlay tool using `xcap`.
✅ **Native Rust Ports** - Wake-on-LAN, Process/Service managers, Network adapters moved from PS to Rust.
✅ **UI/UX Polish** - Settings tabs, Quick Actions toolbar, Theme Studio, and keyboard accessibility.

### 🟡 Partially Completed / In Progress
🟡 **Security Hardening** - C-1 (run_ps whitelist) ✅, C-4 (SMTP vault) ✅, C-7 (RBAC/auth) ✅, C-10 (idle lock) ✅, C-5 (CSP) ✅. Remaining: C-2 (API keys vault), C-6 (audit logging), C-8 (per-command rate limiter), C-9/C-11/C-12/C-13/C-14
🟡 **Native Rust Transition** - Most core commands ported, but some PS dependencies still exist (e.g., hardcoded PS paths).
🟡 **Frontend Hardening** - F-1 (blind casts) partial, F-2/F-9 (skeletons) ✅, F-3 (retry logic) ✅, F-4 (error boundaries) partial, F-7 (sidenav split) ✅, F-8 (confirm dialogs) ✅. Remaining: F-11 (error feedback), F-12 (strict TS), F-15/F-16/F-19/F-20
🟡 **QA & Testing** - Q-1 (frontend tests) expanded to 62 tests across 7 files ✅. Q-2 (Rust tests) SCCM done ✅. Remaining: Q-3 to Q-9 (integration, E2E, accessibility, perf, CI)

---

### ⏳ Not Started / On Our DO List 
*(Extracted from our Features.json backlog and roadmap docs)*

#### 🔴 Critical Priority
❌ **C-1**: `run_ps` accepts arbitrary PowerShell (denylist-only, bypassable)
❌ **C-4**: SMTP password stored in plaintext `config.json`
❌ **C-7**: No authentication / RBAC
❌ **Q-1**: Zero frontend test coverage

#### 🟠 High Priority
❌ **Backend/Security**
- **P-1**: `run_remote` RCE path via hostname injection
- **P-2**: No PowerShell execution timeout
- **P-3**: No output size limit on PowerShell results
- **P-4**: `shell_escape_single()` insufficient for paths

❌ **Frontend/UX**
- **F-1**: `Record<string, unknown>` blind casts throughout codebase
- **F-2**: No loading skeletons on any feature
- **F-3**: No retry logic on failed Tauri invocations
- **F-4**: No error boundaries on any feature component
- **F-7**: 883-line sidebar monolith (`Sidebar.tsx` needs code-splitting)
- **F-8**: Destructive actions lack confirmation dialogs
- **F-9**: No loading states on data-fetching pages
- **F-11**: No error feedback to user on failed operations

#### 🟡 Medium / Low Priority Highlights
❌ **Security:** API keys stored in plaintext `config.json`, lack of rate limiting on Tauri commands, missing session timeouts (C-2, C-8, C-10)
❌ **Architecture:** Missing dependency injection, health checks, error type hierarchies, configuration validation at startup (A-1 to A-4)
❌ **QA/Testing:** Missing E2E, integration, accessibility, and security penetration tests; missing CI pipelines (Q-2 to Q-8)
❌ **Frontend UX:** Missing keyboard shortcuts, global toast notifications, column sorting on tables, and theme consistency (F-14, F-17, F-20, F-24)
❌ **Backend:** SCCM functions lack error recovery, unused Rust imports, missing PS version detection (P-8, P-9, P-12)
