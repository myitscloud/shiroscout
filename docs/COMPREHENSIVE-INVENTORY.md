# ShiroScout — Comprehensive Inventory of All Phases, Features, Tasks & Ideas

> **Generated:** 2026-06-26  
> **Purpose:** Single source of truth for everything — completed, in-progress, and not-yet-started.
> **Sources:** FEATURES.json, PROGRESS.md, SHIROSCOUT-TASKS.md, SHIRO-SCOUT.md, MEMORY.md, docs/ROADMAP.md, src/ directory scan

---

## 📊 Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | Complete |
| 🟡 | In Progress / Partially Complete |
| ❌ | Not Started |
| 🚫 | Blocked |
| 💡 | Idea / Archived Suggestion |

---

## I. PHASE 1 — Workgroup / Standalone (Core Desktop Tech)

> **Status: ✅ COMPLETE**

| # | Feature | Status | Details |
|---|---------|--------|---------|
| 1.1 | App rename → Shiro Scout | ✅ | Done |
| 1.2 | Dashboard home page UI | ✅ | Done |
| 1.3 | Sidenav with categories | ✅ | Collapsible sidenav with Radix Tooltips |
| 1.4 | Navbar with PC field | ✅ | TargetBar with autocomplete/history |
| 1.5 | Light/Dark mode | ✅ | Theme Studio + 5 presets |
| 1.6 | Environment detection | ✅ | Domain vs Workgroup auto-detect |
| 1.7 | System Info module | ✅ | Native Rust + WMI fallback |
| 1.8 | Network status widget | ✅ | Included in system-info |
| 1.9 | Quick Actions panel | ✅ | FAB with 8 action buttons, auto-hide |
| 1.10 | Activity log bar | ✅ | Bottom collapsible panel |
| 1.11 | Service Manager | ✅ | SCM APIs (OpenSCManagerW) |
| 1.12 | Process Manager | ✅ | sysinfo crate |
| 1.13 | Disk Tools | ✅ | sysinfo::Disks + native |
| 1.14 | Local User Management | ✅ | ad-users.tsx |
| 1.15 | Software Inventory | ✅ | installed-software.tsx |
| 1.16 | Startup Manager | ✅ | startup/ feature module |
| 1.17 | Event Log Viewer | ✅ | event-viewer/ feature module |
| 1.18 | Basic PowerShell runner | ✅ | run_ps Tauri command |
| 1.19 | Session log + export | ✅ | session-playback/ feature |
| 1.20 | Command Palette (⌘+K) | ✅ | 40-route search overlay |

---

## II. PHASE 2 — Log Triage + RCA Agent Pipeline

> **Status: ✅ COMPLETE**

| # | Feature | Status | Details |
|---|---------|--------|---------|
| 2.1 | Log Triage Agent (triage.rs) | ✅ | Rust-side noise filtering, PII redaction, event scoring |
| 2.2 | RCA Agent (rca.rs) | ✅ | LLM-powered root cause analysis |
| 2.3 | Two-agent pipeline | ✅ | Triage (Rust, free) → RCA (LLM) |
| 2.4 | Multi-provider LLM integration | ✅ | Anthropic, OpenAI, DeepSeek, OpenRouter, Ollama, LM Studio |
| 2.5 | Fix History DB (SQLite) | ✅ | history.rs — query similar fixes |
| 2.6 | Known fix mapping | ✅ | Event IDs → fix IDs (flush_dns, reset_winsock, etc.) |
| 2.7 | L1-L4 severity levels | ✅ | Auto-fix (L1), review (L2), high impact (L3), critical (L4) |
| 2.8 | Batch execution with pauses | ✅ | 10-second pause between commands |
| 2.9 | Long-running command detection | ✅ | DISM, SFC, chkdsk skipped in batch mode |
| 2.10 | AI Diagnostics UI | ✅ | Chat-bot interface, RAG, file upload, conversation history |
| 2.11 | Tauri commands: rca_* | ✅ | rca_quick_scan, rca_deep_scan, rca_analyze |
| 2.12 | Domain user management | ✅ | ad-users.tsx — search, unlock, enable/disable, reset pwd |
| 2.13 | Group Policy viewer | ✅ | group-policy.tsx — GPUpdate, GPResult, RSOP |
| 2.14 | Full PS console embedded | ✅ | terminal-console.tsx |
| 2.15 | Device Manager | ✅ | device-manager.tsx |
| 2.16 | File Explorer | ✅ | file-explorer.tsx |
| 2.17 | Installed Software | ✅ | installed-software.tsx |
| 2.18 | Network Config | ✅ | network-config.tsx — adapters, DNS, routes, DHCP, WiFi |
| 2.19 | Performance Monitor | ✅ | perf-monitor.tsx — CPU, RAM, disk, network graphs |
| 2.20 | Registry Browser | ✅ | registry-browser.tsx — browse, search, edit |
| 2.21 | Remote Desktop Manager | ✅ | rdm.tsx |
| 2.22 | Scheduled Tasks | ✅ | scheduled-tasks.tsx |
| 2.23 | Security Logs | ✅ | security-logs.tsx |
| 2.24 | Windows Update | ✅ | windows-update.tsx |
| 2.25 | Remote Service Manager | ✅ | 782 lines, start/stop/restart/filter/search |
| 2.26 | Remote Registry Browser | ✅ | 955 lines, browse/edit/delete all 5 hives |
| 2.27 | Ticket System Integration | ✅ | SMTP/ServiceNow/Jira/Webhooks |
| 2.28 | TargetBar + Discovery System | ✅ | discovery.rs, credentials.rs, scan.rs, LED cluster |
| 2.29 | CIM/WMI LED Fix + Config Script | ✅ | docs/shiroscout-local-config.ps1 |

---

## III. PHASE 3 — AI Assist (Enhanced)

> **Status: ✅ COMPLETE**

| # | Feature | Status | Details |
|---|---------|--------|---------|
| 3.1 | LLM/RAG integration | ✅ | multi-provider + cmdlet reference + fix history RAG |
| 3.2 | Auto-diagnose engine | ✅ | Triage → RCA pipeline |
| 3.3 | Severity classification | ✅ | L1-L4 levels |
| 3.4 | Auto-fix L1 issues | ✅ | Batch execution with approval for L2+ |
| 3.5 | Chat-bot interface | ✅ | Message bubbles, typing indicator, markdown |
| 3.6 | File upload (.evtx, .log, .txt) | ✅ | AI log analysis |
| 3.7 | Conversation history | ✅ | Save/load, suggested prompts |
| 3.8 | Ticket creation | ✅ | Auto-create on PC connection |
| 3.9 | ServiceNow/Jira/Webhook integration | ✅ | send_to_servicenow, send_to_jira, send_webhook |
| 3.10 | Credential Vault | ✅ | vault.rs + VaultProvider + DPAPI encrypted storage |
| 3.11 | Ticket Ops | ✅ | search, update, close, status, webhook sending |
| 3.12 | Playbook Engine | ✅ | 20 playbooks (10 Diagnostic, 5 Maintenance, 5 Troubleshooting) |
| 3.13 | Template editor + variable resolution | ✅ | 23 variables in 5 categories |
| 3.14 | Wake-on-LAN | ✅ | Native Rust UDP + .NET fallback |
| 3.15 | Runbook Scheduler | ✅ | tokio-cron-scheduler, 6 Tauri commands |

---

## IV. PHASE 4 — Enterprise Modules

> **Status: ✅ COMPLETE**

| # | Feature | Status | Details |
|---|---------|--------|---------|
| 4.1 | Active Directory module | ✅ | ad.rs + UI complete |
| 4.2 | Azure AD / Entra ID | ✅ | entra_intune.rs + diagnostics |
| 4.3 | Intune | ✅ | Integrated with Entra |
| 4.4 | SCCM module | ✅ | sccm.rs + UI, 28 unit tests (Q-2) |
| 4.5 | GPO Diagnostics | ✅ | group-policy.tsx + lab simulation |
| 4.6 | Lab Simulation Mode | ✅ | Toggle in Settings, unlocks AD/GPO/SCCM menus |
| 4.7 | Fleet View | ✅ | fleet.rs — multi-PC management grid |
| 4.8 | CMDB & Asset Sync | ✅ | Snipe-IT + ServiceNow background sync |

---

## V. PHASE 5 — Native Rust Transition (Performance)

> **Status: 🟡 PARTIALLY COMPLETE**

| # | Feature | Status | Details |
|---|---------|--------|---------|
| 5.1 | get_services() → Native SCM APIs | ✅ | OpenSCManagerW + EnumServicesStatusExW |
| 5.2 | get_network_adapters() → GetAdaptersAddresses | ✅ | Windows IP Helper API |
| 5.3 | get_processes() → sysinfo | ✅ | <5ms (was ~1500ms in PS) |
| 5.4 | kill_process → sysinfo | ✅ | Native process termination |
| 5.5 | get_drives → sysinfo::Disks | ✅ | <1ms |
| 5.6 | Wake-on-LAN → Native UDP | ✅ | Ports 7/9 |
| 5.7 | Dashboard data → sysinfo + winreg | ✅ | BIOS, GPU, OS install date native |
| 5.8 | Screen capture → xcap | ✅ | Native screen capture + annotation canvas |
| 5.9 | Remove remaining PS dependencies | 🟡 | Some hardcoded PS paths remain |
| 5.10 | Port Event Log to EvtQuery/EvtNext | 🟡 | Documented in skills/, not fully ported |
| 5.11 | Port all health_snapshot checks to native | 🟡 | CIM queries done, some PS still exists |

---

## VI. PHASE 6 — UI/UX & Quality of Life

> **Status: ✅ COMPLETE** (core items)

| # | Feature | Status | Details |
|---|---------|--------|---------|
| 6.1 | Collapsible Sidenav | ✅ | Radix Tooltips, CSS transitions |
| 6.2 | Bottom panels (Terminal/Activity) | ✅ | Flexbox fix, decoupled from sidenav |
| 6.3 | Settings Page — 6-tab layout | ✅ | General, AI, Integrations, Shortcuts, Theme, About |
| 6.4 | Quick Actions Toolbar | ✅ | FAB, 8 actions, auto-hide 8s, Shift+Q |
| 6.5 | Keyboard Shortcuts Manager | ✅ | shortcutsRegistry.ts, 12 defaults |
| 6.6 | Theme Studio / Custom Branding | ✅ | 5 presets, CSS custom properties |
| 6.7 | System Tray | ✅ | Right-click menu, minimize-to-tray |
| 6.8 | NetworkPopover | ✅ | CIM Win32_NetworkAdapterConfiguration |
| 6.9 | Sidenav code-splitting (F-7) | ✅ | 4 sub-components (NavBadge, NavItem, SidenavToggle, SectionRenderer) |
| 6.10 | TargetBar code-splitting | ✅ | 6 sub-components (TargetInput, TargetActions, TargetReadiness, etc.) |
| 6.11 | Confirmation dialogs (F-8) | ✅ | useConfirm() hook on destructive actions |
| 6.12 | Loading skeletons (F-2, F-9) | ✅ | PageSkeleton on Dashboard data fetch |
| 6.13 | TargetBar autocomplete + history | ✅ | localStorage-persisted history |
| 6.14 | Splash screen | ✅ | Logo + black background, no white flash |
| 6.15 | Focus/keyboard styles | ✅ | focus.css with visible outlines |
| 6.16 | Print styles | ✅ | print.css |
| 6.17 | Page titles per route | ❌ | F-23 — "No page title customization per route" |
| 6.18 | Toast notification system | ❌ | F-24 — "No toast notification system" |
| 6.19 | Keyboard navigation indicators | ❌ | F-25 — "No keyboard navigation indicators" |
| 6.20 | Favicon customization | ❌ | F-22 — "No favicon customization" |

---

## VII. QA & TESTING

> **Status: 🟡 PARTIALLY COMPLETE**

| # | Item | Priority | Status | Details |
|---|------|----------|--------|---------|
| 7.1 | Q-1: Frontend test coverage | Critical | 🟡 | ErrorBoundary.test.tsx created (6 tests), vitest runs 35 tests total |
| 7.2 | Q-2: Rust unit tests | Medium | 🟡 | sccm.rs has 28 tests. Missing: triage, rca, llm, discovery, scan, health |
| 7.3 | Q-3: Integration tests | Medium | ❌ | None |
| 7.4 | Q-4: E2E tests | Medium | ❌ | None |
| 7.5 | Q-5: Accessibility tests | Medium | ❌ | None |
| 7.6 | Q-6: Performance benchmarks | Medium | ❌ | None |
| 7.7 | Q-7: Security penetration tests | Medium | ❌ | None |
| 7.8 | Q-8: CI pipeline for automated testing | Medium | ❌ | GitHub Actions for build only |
| 7.9 | Q-9: Linting in CI pipeline | Medium | ❌ | Not configured |
| 7.10 | Q-10: PowerShell function documentation | Medium | ❌ | Not done |
| 7.11 | Q-11: Tauri command API documentation | Medium | ❌ | Not done |
| 7.12 | Q-12: Contribution guidelines | Medium | ❌ | Done (CONTRIBUTING.md exists) |
| 7.13 | Q-13: Code of conduct | Medium | ❌ | Done (CODE_OF_CONDUCT.md exists) |
| 7.14 | Q-14: README badges | Low | ❌ | Not done |
| 7.15 | Q-15: CHANGELOG follows semver | Low | ❌ | CHANGELOG.md exists but not verified |

---

## VIII. SECURITY

> **Status: 🟡 PARTIALLY COMPLETE** (critical items in progress)

| # | Item | Priority | Status | Details |
|---|------|----------|--------|---------|
| 8.1 | C-1: run_ps accept arbitrary PS (denylist-only, bypassable) | Critical | ❌ | run_ps accepts arbitrary string input |
| 8.2 | C-4: SMTP password plaintext config.json | Critical | ✅ | FIXED — now in DPAPI vault |
| 8.3 | C-7: No authentication / RBAC | Critical | ❌ | No login/auth system |
| 8.4 | C-2: API keys in plaintext config.json | Medium | 🟡 | Partially (Snipe-IT, ServiceNow keys) |
| 8.5 | C-3: No HTTPS enforcement for webhook URLs | Medium | ❌ | Not enforced |
| 8.6 | C-5: No CSP headers | Medium | ✅ | Tightened — font/media/worker-src |
| 8.7 | C-6: No audit logging of destructive ops | Medium | ❌ | Not implemented |
| 8.8 | C-8: No rate limiting on Tauri commands | Medium | 🟡 | Global PS rate limiter wired, per-command not done |
| 8.9 | C-9: No input sanitization on webhook URLs | Medium | ❌ | Not done |
| 8.10 | C-10: No session timeout / idle lock | Medium | ✅ | DONE — idle lock with Windows Hello |
| 8.11 | C-11: No clipboard sanitization | Medium | ❌ | Not done |
| 8.12 | C-12: PS output may contain sensitive data | Medium | ❌ | Not sanitized |
| 8.13 | C-13: No certificate pinning for webhook calls | Low | ❌ | Not done |
| 8.14 | C-14: No input length limits on form fields | Low | ❌ | Not done |

---

## IX. BACKEND / RUST

> **Status: 🟡 PARTIALLY COMPLETE**

| # | Item | Priority | Status | Details |
|---|------|----------|--------|---------|
| 9.1 | P-1: run_remote RCE via hostname injection | High | ✅ | FIXED — validate_hostname() + run_remote() enforce [a-zA-Z0-9._-] |
| 9.2 | P-2: No PS execution timeout | High | ✅ | FIXED — tokio::time::timeout wraps run_local() |
| 9.3 | P-3: No output size limit on PS results | High | ✅ | FIXED — truncate_output() at 1 MB |
| 9.4 | P-4: shell_escape_single() insufficient | High | 🟡 | Partially fixed, needs review |
| 9.5 | P-5: Hardcoded PowerShell paths | Medium | 🟡 | Some remain |
| 9.6 | P-6: No PS execution logging | Medium | ❌ | Not done |
| 9.7 | P-7: Error handling returns raw PS errors | Medium | 🟡 | Partially fixed |
| 9.8 | P-8: No PS version detection | Medium | ❌ | Not done |
| 9.9 | P-9: SCCM functions lack error recovery | Medium | 🟡 | 28 tests created but execution recovery? |
| 9.10 | P-10: No parallel execution safety | Medium | ❌ | Not done |
| 9.11 | P-11: No PS execution timeout in SCCM | Medium | ❌ | Not done specifically |
| 9.12 | P-12: Unused imports in multiple Rust files | Low | ❌ | Needs cleanup |
| 9.13 | P-13: No PS profile isolation | Low | ❌ | Not done |
| 9.14 | P-14: No PS execution mode documentation | Low | ❌ | Not done |

---

## X. FRONTEND

> **Status: 🟡 PARTIALLY COMPLETE**

| # | Item | Priority | Status | Details |
|---|------|----------|--------|---------|
| 10.1 | F-1: Record<string, unknown> blind casts | High | 🟡 | Partially fixed (rbac.ts, ad-users.tsx, SessionPlaybackPanel.tsx) |
| 10.2 | F-2: No loading skeletons | High | ✅ | Done (PageSkeleton on Dashboard) |
| 10.3 | F-3: No retry logic on Tauri invocations | High | ❌ | Not done |
| 10.4 | F-4: No error boundaries | High | 🟡 | ErrorBoundary.tsx exists, not on every feature component |
| 10.5 | F-7: 883-line sidebar monolith | High | ✅ | Sidenav split into 4 sub-components |
| 10.6 | F-8: Destructive actions lack confirm dialogs | High | ✅ | Done (useConfirm() hook, Vault reset, process kill, etc.) |
| 10.7 | F-9: No loading states on data pages | High | ✅ | Done (PageSkeleton) |
| 10.8 | F-11: No error feedback on failed ops | High | 🟡 | Partial — ErrorBoundary exists but not universal |
| 10.9 | F-12: No TypeScript strict mode | Medium | ❌ | Not enabled in tsconfig |
| 10.10 | F-14: No theme consistency | Medium | 🟡 | Theme Studio exists but some components may differ |
| 10.11 | F-15: No memoization on expensive renders | Medium | ❌ | Not done |
| 10.12 | F-16: No virtualization on long lists | Medium | ❌ | Not done |
| 10.13 | F-17: No keyboard shortcuts | Medium | ✅ | Done (12 defaults + manager) |
| 10.14 | F-18: No dark mode toggle | Medium | ✅ | Done |
| 10.15 | F-19: No search/filter on list pages | Medium | ❌ | Not done |
| 10.16 | F-20: No column sorting on data tables | Medium | ❌ | Not done (useSortable hook exists though) |
| 10.17 | F-21: No export functionality | Medium | 🟡 | lib/export-utils.ts exists, not integrated everywhere |
| 10.18 | F-22: No favicon customization | Low | ❌ | Not done |
| 10.19 | F-23: No page title per route | Low | ❌ | Not done (usePageTitle hook exists) |
| 10.20 | F-24: No toast notification system | Low | ❌ | Not done |
| 10.21 | F-25: No keyboard navigation indicators | Low | ❌ | Not done |
| 10.22 | F-26: No print styles | Low | ✅ | Done (print.css exists) |

---

## XI. ARCHITECTURE

> **Status: ❌ MOSTLY NOT STARTED**

| # | Item | Priority | Status | Details |
|---|------|----------|--------|---------|
| 11.1 | A-1: No dependency injection pattern | Medium | ❌ | Not done |
| 11.2 | A-2: No error type hierarchy | Medium | ❌ | Not done |
| 11.3 | A-3: No configuration validation at startup | Medium | ❌ | Not done |
| 11.4 | A-4: No health check endpoint | Medium | ❌ | Not done |
| 11.5 | A-5: No graceful shutdown handling | Medium | ❌ | Not done |
| 11.6 | A-6: No feature flags system | Medium | ❌ | Not done |
| 11.7 | A-7: No telemetry / usage metrics | Medium | ❌ | Not done |
| 11.8 | A-10: No TypeScript path aliases | Low | ❌ | Not done |
| 11.9 | A-11: No barrel exports for feature modules | Low | ❌ | Not done |
| 11.10 | A-12: No codegen / scaffolding tools | Low | ❌ | Not done |

---

## XII. DEPLOYMENT & DEVOPS

> **Status: ❌ NOT STARTED**

| # | Item | Priority | Status | Details |
|---|------|----------|--------|---------|
| 12.1 | MSI/EXE installer packaging | Medium | ❌ | Not done |
| 12.2 | Auto-update mechanism | Medium | ❌ | Not done |
| 12.3 | Code signing | Medium | ❌ | Not done |
| 12.4 | CI/CD pipeline (full) | Medium | ❌ | GitHub Actions uses @v5, no test runners |
| 12.5 | Docker containerization | Low | ❌ | Not done |
| 12.6 | Cross-platform builds (Linux/Mac) | Low | ❌ | Not planned |

---

## XIII. 💡 ARCHIVED / RESEARCH IDEAS (from INSPIRATIONAL-IDEAS.md)

> **Status: 💡 IDEA — Not evaluated for implementation**

| # | Idea | Source |
|---|------|--------|
| 13.1 | ✅ Diagnostic Runbook Engine | Built — 23 playbooks |
| 13.2 | ✅ Command Palette | Built — 40 routes |
| 13.3 | ✅ System Tray | Built |
| 13.4 | ✅ Real-Time Perf Monitor | Built |
| 13.5 | ✅ Ticket System Workflow | Built |
| 13.6 | ✅ Fleet View / Multi-PC Grid | Built |
| 13.7 | ✅ Wake-on-LAN | Built |
| 13.8 | ✅ CMDB Connectors (Snipe-IT, ServiceNow) | Built |
| 13.9 | ✅ Screen Capture + Annotation | Built |
| 13.10 | Remote PowerShell execution | ✅ Built (run_remote) |
| 13.11 | Custom WMIC query builder | ❌ Not started |
| 13.12 | Custom command builder | ❌ Not started |
| 13.13 | Network topology mapper | ❌ Not started |
| 13.14 | SSH/Telnet terminal | ❌ Not started |
| 13.15 | Software deployment (remote install) | ❌ Not started |
| 13.16 | Patch management dashboard | ❌ Not started |
| 13.17 | BitLocker recovery key viewer | ❌ Not started |
| 13.18 | Printer management | ❌ Not started |
| 13.19 | PowerShell script library browser | ❌ Not started |
| 13.20 | Remote desktop shortcut grid | ❌ Not started |
| 13.21 | Asset QR/barcode scanner | ❌ Not started |
| 13.22 | Network speed test | ❌ Not started |
| 13.23 | Automated driver updates | ❌ Not started |
| 13.24 | Windows Hello PIN reset tool | ✅ Built (as playbook) |
| 13.25 | Teams/Zoom diagnostics | ❌ Not started |
| 13.26 | OneDrive sync status checker | ✅ Built (as playbook) |
| 13.27 | VPN connectivity profiler | ❌ Not started |
| 13.28 | Email mailbox size viewer | ❌ Not started |
| 13.29 | Certificate manager | ❌ Not started |
| 13.30 | Windows Firewall rule manager | ❌ Not started |
| 13.31 | Remote registry import/export | ✅ Built |
| 13.32 | Windows Update deferral config | ❌ Not started |
| 13.33 | Power plan configuration | ❌ Not started |
| 13.34 | Kiosk mode configuration | ❌ Not started |
| 13.35 | Compliance/audit reports | ❌ Not started |

---

## XIV. KNOWN BUGS & REGRESSIONS

| # | Issue | Area | Status |
|---|-------|------|--------|
| 14.1 | `backend/crypto/` scaffolding exists (mod.rs) but may be incomplete | Backend | ⚠️ Check |
| 14.2 | `backend/ad_ldap/` scaffolding exists — not fully tested | Backend | ⚠️ Check |
| 14.3 | NVIDIA GPU serial may not match `Get-WmiObject` everywhere | Dashboard | ⚠️ Verify |
| 14.4 | TargetBar `health` reads may resolve before CIM fully authenticates | Host Discovery | ⚠️ Verify |

---

## XV. SUMMARY — PRIORITY ACTION ITEMS

### 🔴 Critical (0-3 sessions)
| Priority | Item | Category |
|----------|------|----------|
| 1 | **C-1**: Fix `run_ps` arbitrary PS execution (whitelist approach) | Security |
| 2 | **C-7**: Implement authentication / RBAC | Security |
| 3 | **Q-1**: Expand frontend test coverage | QA |
| 4 | **F-3**: Add retry logic on failed Tauri invocations | Frontend |

### 🟠 High Priority (3-6 sessions)
| Priority | Item | Category |
|----------|------|----------|
| 5 | **F-4**: Add error boundaries to every feature component | Frontend |
| 6 | **F-11**: Universal error feedback on failed operations | Frontend |
| 7 | **C-8**: Per-command rate limiter wiring | Security |
| 8 | **F-1**: Fix remaining `Record<string, unknown>` blind casts | Frontend |
| 9 | **P-4**: Fix shell_escape_single() for paths | Backend |
| 10 | **P-9**: Add error recovery to SCCM functions | Backend |

### 🟡 Medium Priority (6-12 sessions)
| Priority | Item | Category |
|----------|------|----------|
| 11 | **C-2**: Route API keys through DPAPI vault | Security |
| 12 | **P-6/P-7**: PS execution logging + error sanitization | Backend |
| 13 | **A-1/A-2**: Dependency injection + error type hierarchy | Architecture |
| 14 | **C-9/C-10/C-11**: Input sanitization, session timeout, clipboard | Security |
| 15 | **Q-2-Q-8**: Expand test coverage (integration, E2E, accessibility) | QA |
| 16 | **F-19/F-20**: Search/filter + column sorting on tables | Frontend |
| 17 | **F-15/F-16**: Memoization + virtualization | Frontend |

### 🔵 Longer Term
| Priority | Item | Category |
|----------|------|----------|
| 18 | Phase 5 remaining: full native port of all PS commands | Performance |
| 19 | Deployment: installer, auto-update, code signing | DevOps |
| 20 | Feature flags / telemetry / health checks | Architecture |
| 21 | Archived ideas: Network topology, VPN profiler, compliance reports | Features |

---

## XVI. COMMAND REFERENCE — Quick Jump

| Command | What it does |
|---------|-------------|
| `cargo check` | Rust compilation check |
| `cargo test` | Run all Rust tests |
| `cargo test -- sccm` | SCCM unit tests |
| `npx vitest run` | Frontend tests |
| `npm run build` | Full frontend build |
| `npm run typecheck` | TypeScript type checking |
| `npx tsc --noEmit` | TypeScript compilation check |
| `cargo clippy` | Rust linting |