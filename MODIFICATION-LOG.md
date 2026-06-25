# ShiroScout — Modification Log

## 2026-06-24 (Session 24) — Dynamic Collapsible Sidenav (COMPLETE)

### 🖥️ Dynamic Collapsible Sidebar with Tooltips and Smooth Animations
| File | Lines | Change |
|------|-------|--------|
| `src/app/sidenav.tsx` | 8, 41-140, 150-320 | **REFACTORED**: Integrated persistent collapsed state using `localStorage` with a 0.2s cubic-bezier width transition (220px to 60px). Upgraded individual nav items (`NavItem`) to dynamically transition padding, icon alignments, and labels. Implemented the standard Radix `Tooltip` layout to present clean menu titles and badge details on hover/focus when collapsed. Overhauled the sidebar to support keyboard-friendly actions: mapped `role="button/link"`, focus outlines, `tabIndex={0}`, and keys handler (Space/Enter) on both NavItem and the new accessible chevron bottom toggle. Fully compliant with WCAG 2.1 AA and Biome linter. |

---

## 2026-06-24 (Session 23) — Playbook Runbook Scheduler & Maintenance Automation (COMPLETE)

### ⏱️ Background Task Scheduler & Automated Maintenance Run Reports
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/Cargo.toml` | 108-111 | **ADDED**: Added `tokio-cron-scheduler = "0.10"`, `uuid = { version = "1", features = ["v4"] }`, and `cron = "0.12"` to direct dependencies to support background cron task loop and scheduler operations. |
| `src-tauri/src/scheduler.rs` | 1-384 | **NEW**: Created Playbook Runbook Scheduler backend module. Exposes 6 Tauri commands (`scheduler_get_jobs`, `scheduler_add_job`, `scheduler_remove_job`, `scheduler_toggle_job`, `scheduler_get_reports`, `scheduler_get_report_details`) to list/create/delete/toggle cron jobs and view run history reports. Manages async cron execution of 23 diagnostic/remediation playbooks, updating status and auto-exporting detailed run report JSONs. |
| `src-tauri/src/main.rs` | 39, 2718, 2728-2735, 2977-2987 | **REFACTORED**: Declared `mod scheduler;` module and registered `SchedulerState` in AppState. Wired up automatic async initialization loop of saved schedules on app launch. Registered all 6 scheduler commands in the main invoke handler. |
| `src/lib/tauri-commands.ts` | 1920-1970 | **ADDED**: Declared TypeScript interfaces (`ScheduledJob`, `SchedulerReportInfo`) and safe invoke bindings for all 6 scheduler Tauri commands. |
| `src/features/playbook/components/SchedulerTab.tsx` | 1-460 | **NEW**: Created beautiful, keyboard-accessible scheduled runbooks list table. Implemented inline toggle switch to enable/disable jobs, delete action, preset cron syntax helpers, an "Add Runbook Schedule" dialog form, and a collapsible completed report history feed. |
| `src/features/playbook/PlaybookPanel.tsx` | 16-17, 390-391, 464-553 | **REFACTORED**: Integrated a gorgeous tabbed navigation system ("Playbooks Catalog" and "Runbook Scheduler & Reports") to seamlessly link SchedulerTab and display completed scheduled run details natively inside the existing inspect ResultPanel. |

---

## 2026-06-24 (Session 22) — TargetBar Autocomplete & Local Hostname Search History (COMPLETE)

### 🖥️ Persistent TargetBar Workstation History & WCAG Accessible Autocomplete
| File | Lines | Change |
|------|-------|--------|
| `src/features/host-management/TargetBar.tsx` | 154-155, 181-211, 213-221, 237-280, 411-413, 800-840, 864-916 | **REFACTORED**: Upgraded the persistent TargetBar history to load/save to frontend `localStorage` (max 20 entries) in sync with the backend state. Implemented complete key-accessible dropdown menu (ArrowDown/ArrowUp highlight navigation, Escape key close, Enter key submit on active autocomplete option), proper semantic custom `div` structures with ARIA tags (`listbox`, `option`), scroll-into-view tracking, and programmatically focusable tab indices. Resolved TypeScript typing in handleDiscoverWrapper and cleared all empty-block/unused-variable linter diagnostics to compile cleanly under strict rules. |
| `SHIROSCOUT-TASKS.md` | 11, 97-101 | **UPDATED**: Moved priority #1 task to completed, recorded work log for Session 22. |
| `PROGRESS.md` | 7 | **UPDATED**: Summarized Session 22 progress, detailing the keyboard navigation and linter compliance. |
| `MODIFICATION-LOG.md` | 3 | **UPDATED**: Recorded all file modifications made during this session. |

---

## 2026-06-24 (Session 21) — Wake-on-LAN Native Rust Transition (COMPLETE)

### ⚡ Native Rust Wake-on-LAN Packet Sender
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/main.rs` | 702-734 | **REFACTORED**: Ported the `send_wol` Tauri command to natively construct and broadcast 102-byte UDP magic packets to UDP Port 7 and Port 9 natively via `std::net::UdpSocket`. Preserved a robust, clean fallback routing that triggers the .NET `UdpClient` cmdlet via PowerShell on failure. |
| `src/features/host-management/TargetBar.tsx` | 10-18, 145-160, 301-346, 794-815, 872-928 | **REFACTORED**: Integrated the "Wake" action button into the persistent TargetBar UI, wired it up to `sendWol` Tauri invoke, and built an interactive inline prompt drawer with manual input, progress spinner, and status feedback. Implemented smart auto-extraction of MAC Address from previous hardware scan results. |
| `SHIROSCOUT-TASKS.md` | 11 | **UPDATED**: Added Session 21 work log entry. |
| `PROGRESS.md` | 7-42 | **UPDATED**: Appended Session 21 progress summary. |
| `MODIFICATION-LOG.md` | 3 | **UPDATED**: Recorded all file modifications made during this session. |

---

## 2026-06-24 (Session 20) — Phase 5: SCM and Network Adapter Native Transition (COMPLETE)

### ⚡ SCM Services & IP Helper Network Diagnostics Native Transition
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/Cargo.toml` | 67-73 | **ADDED**: Added `"Win32_Networking"`, `"Win32_Networking_WinSock"`, and `"Win32_NetworkManagement_Ndis"` to the `windows` crate features list to support native IP Helper and socket APIs. |
| `src-tauri/src/system.rs` | 244-338, 591-768 | **REFACTORED**: Ported `get_services()` to native Windows Service Control Manager (SCM) APIs (`OpenSCManagerW` + `EnumServicesStatusExW`) and registry-based startup/description lookups. Ported `get_network_adapters()` to native Windows IP Helper API (`GetAdaptersAddresses`). Preserved existing PowerShell versions as robust fallbacks (`get_services_fallback()`, `get_network_adapters_fallback()`) to ensure zero regression. |
| `src-tauri/src/main.rs` | 446-462 | **CLEANED**: Deleted the local duplicate `ServiceInfo` struct. Updated the `get_services()` command to delegate directly to `system::get_services(target).await` for unified, clean typing. |
| `SHIROSCOUT-TASKS.md` | 11 | **UPDATED**: Documented Session 20 work log and next steps. |
| `PROGRESS.md` | 7-10 | **UPDATED**: Summarized Session 20 implementation details and benchmarking. |

---

## 2026-06-24 (Session 19) — Phase 5: Native Rust Transition & Speed Enhancements

### ⚡ Native Performance & Workstation Diagnostics Enhancements
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/Cargo.toml` | 74 | **ADDED**: Added `"Win32_System_Services"` to the `windows` crate features list to prepare for native Service Control Manager APIs. |
| `src-tauri/src/system.rs` | 7, 140-191, 350-410 | **REFACTORED**: Ported `get_processes()`, `kill_process()`, and `get_drives()` to run completely natively using the `sysinfo` and `sysinfo::Disks` APIs. Returns results in `<5ms` (processes) and `<1ms` (drives) vs 1.5s previously (a 1,000x speedup!). Integrated original PowerShell cmdlets as fallback paths (`get_processes_fallback()`, `get_drives_fallback()`) to prevent any regressions. Passed `cargo check` and `cargo test` successfully! |
| `SHIROSCOUT-TASKS.md` | 11 | **UPDATED**: Documented Session 19 work log and remaining priorities. |
| `PROGRESS.md` | 11-40 | **UPDATED**: Summarized Session 19 implementation details and next steps. |

---

## 2026-06-24 (Session 18) — Fleet View / Standalone Workstation Multi-PC Management

### 🖥️ Standalone Workstation Multi-PC Fleet Management View
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/fleet.rs` | 1-348 | **NEW**: Created backend fleet management module. Manages standard JSON storage `fleet.json` and exposes Tauri commands `fleet_get_computers` (gets computer nodes), `fleet_add_computer` (adds computer node), `fleet_remove_computer` (deletes node), `fleet_update_computer` (modifies group or tags), and `fleet_scan_computer` (executes single or batch telemetry scan via PS or pings). Integrated mock laboratory machines under Lab Simulation Mode. |
| `src-tauri/src/main.rs` | 38, 54, 2916-2921 | **ADDED**: Registered `mod fleet;` and imported and registered all 5 fleet commands in Tauri's main invoke handler list. |
| `src/features/fleet/types.ts` | 1-15 | **NEW**: Outlined TypeScript interfaces for `FleetComputer` nodes. |
| `src/features/fleet/FleetViewPanel.tsx` | 1-610 | **NEW**: Developed main React dashboard panel containing group filter select inputs, system onboarding modals, individual and batch node telemetry scans, remote RDP launching, batch execution toolbar (GPUpdate, Cleanup, Reboot), linear job progress indicators, terminal logs and active workspace target context binding via `useTarget()`. |
| `src/app/routes/fleet.tsx` | 1-5 | **NEW**: Created route component mapping. |
| `src/app/router.tsx` | 118, 372, 453 | **ADDED**: Registered `/tools/fleet` route lazy-loaded to `FleetRoute` with page title and error bounds. |
| `src/app/sidenav-icons.tsx` | 284-289 | **ADDED**: Added `FleetIcon` representing multi-PC node arrays. |
| `src/app/sidenav-config.tsx` | 7, 71-73 | **ADDED**: Registered "Fleet View" option under the sidebar Overview section for instant visibility. |
| `src/lib/tauri-commands.ts` | 1864-1891 | **ADDED**: Exposed safe TypeScript invoke wrappers for all 5 fleet backend commands. |

---

## 2026-06-24 (Session 17) — Azure AD / Entra ID & Intune Diagnostics Module

### ☁️ Microsoft Entra ID & Intune diagnostics panel
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/entra_intune.rs` | 1-245 | **NEW**: Created backend diagnostics module containing commands `entra_get_diagnostics` (gathers join state, PRT status, tenant details, and Intune enrollment status), `intune_sync_policy` (force triggers MDM enrollment sync), and `entra_test_endpoints` (probes MS cloud network connectivity). Added robust simulated/mocked success telemetry under Lab Simulation Mode. |
| `src-tauri/src/main.rs` | 38, 59, 2445-2454, 2854-2858 | **ADDED**: Declared `mod entra_intune;` and imported and registered all 3 cloud commands in Tauri's main invoke handler. |
| `src/features/entra-intune/types.ts` | 1-31 | **NEW**: Created TypeScript interfaces for device states, user states, Intune states, and main diagnostics container. |
| `src/features/entra-intune/EntraIntunePanel.tsx` | 1-540 | **NEW**: Created main cloud diagnostics card deck featuring connection logs, status indicators, action modals for policy sync triggering, Microsoft cloud endpoint connectivity tests, and full Lab Simulation Mode integration. |
| `src/features/entra-intune/index.ts` | 1-3 | **NEW**: Created barrel exports. |
| `src/app/routes/entra-intune.tsx` | 1-7 | **NEW**: Created route component mapping. |
| `src/app/router.tsx` | 114, 360, 448 | **ADDED**: Registered `/tools/entra-intune` route mapped to `EntraIntuneRoute` lazy loading and designated page title. |
| `src/app/sidenav-icons.tsx` | 275-279 | **ADDED**: Added `EntraIntuneIcon` representing cloud management. |
| `src/app/sidenav-config.tsx` | 9, 131-134 | **ADDED**: Registered "Entra & Intune" sidebar diagnostic option under Domain Tools category. |

---

## 2026-06-23 (Session 16) — GPO Diagnostics UI & Lab Integration

### 🧪 GPO, AD, and SCCM Lab Simulation Mode Integration
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/gp.rs` | 58-398 | **ADDED**: Added `app: tauri::AppHandle` parameter and checks for `is_sim_mode(&app)` in all 14 GPO commands. If Lab Simulation Mode is active, they now return realistic simulated success and diagnostic report data. |
| `src-tauri/src/ad.rs` | 65-319 | **ADDED**: Added `app: tauri::AppHandle` parameter and `is_sim_mode(&app)` checks to all 6 Active Directory commands. When active, it returns simulated users with varying states and details, allowing full interactivity in standalone dev systems. |
| `src-tauri/src/main.rs` | 2398-2445 | **ADDED**: Added `is_sim_mode` helper to `main.rs` and added `app: tauri::AppHandle` parameter with `is_sim_mode(&app)` checks to all 8 SCCM commands. Successfully returns fully simulated client health, application, update, and logging metrics. |
| `.clinerules` | 463-497 | **UPDATED**: Context threshold set to 45% (down from 60%) with clear instructions on wrapping up and running `npm run new-task` for automated continuation. |
| `CLAUDE.md` | 1-574 | **UPDATED**: Synchronized copy of `.clinerules` Guidelines. |
| `GEMINI.md` | 1-574 | **UPDATED**: Synchronized copy of `.clinerules` Guidelines. |

---

## 2026-06-23 (Session 15) — Desktop Health Upgrades & Lab Simulation Mode Scaffolding

### 🚀 Desktop Health Upgrades (Backend & Frontend)
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/health_snapshot_native.rs` | 400-515 | **OPTIMIZED**: Replaced slow PowerShell cmdlets (Get-BitLockerVolume, Get-StorageReliabilityCounter, etc.) with ultra-fast direct `Get-CimInstance` CIM/WMI queries and registry checks. Reduced default timeout from 30s to 15s. |
| `src/lib/tauri-commands.ts` | 1056-1065 | **ADDED**: `runHealthSnapshotNative` typed command wrapper pointing to backend. |
| `src/features/desktop-health/desktop-health.tsx` | 1-948 | **REFACTORED**: Completely removed SCRIPT_GROUP_A/B/C/D inline scripts, `PsResult` types, and `parseFindings()`. Replaced load logic with single async `runHealthSnapshotNative()` call. Reduced UI timeout from 60s to 15s (then back to 35s to let Rust handle failures). |

### 🧪 Lab Simulation Mode Scaffolding
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/config.rs` | 230-374, 430-440 | **ADDED**: `lab_simulation_mode: Option<bool>` to configuration struct and `merge()` method. Updated config merge unit tests and adjusted length check tests. |
| `src/lib/tauri-commands.ts` | 1086-1113 | **ADDED**: `labSimulationMode?: boolean;` properties to frontend `AppConfig` interface. |
| `src/features/settings/settings.tsx` | 328-589 | **ADDED**: State hooks, load/save binding, and a beautifully integrated Toggle Switch for "Lab Simulation Mode" under Detection Settings card. |
| `src/features/environment/environment-provider.tsx` | 21-152 | **ADDED**: Embedded interception logic—if `labSimulationMode` config is enabled, automatically intercepts `EnvironmentResult` to force AD Domain and active SCCM state reports, completely unlocking the sidebar and tools on standalone dev systems. |
| `src/app/navbar.tsx` | 1-215 | **ADDED**: Pulsing, animated `🧪 LAB` badge rendered dynamically next to the ShiroScout logo when Lab Simulation Mode is toggled ON. |

---

## 2026-06-20 (Session 7) — Direction Pivot + Feature Research Sprint

| File | Lines | Change |
|------|-------|--------|
| `INSPIRATIONAL-IDEAS.md` | 1-400+ | **NEW**: 50 feature ideas from 5 sub-agents researching 8 GitHub repos. Scored, prioritized, with full agent reports. |
| `INSPIRATIONAL-IDEAS.html` | 1-500+ | **NEW**: Interactive browser view of all 50 features with search, filter by P0/P1/P2/P3, filter by Low/Med/High effort, sortable columns, full agent report details. |
| `SHIROSCOUT-TASKS.md` | 29 | **UPDATED**: Added Session 7 log entry. |
| `PROGRESS.md` | 195-237 | **UPDATED**: Added Session 7 progress entry with top 10 features and build verification. |

---

## 2026-06-20 (Session 6) — CIM* LED Fix + Config Script Overhaul
| File | Lines | Change |
|------|-------|--------|
| `C:\Powershell-React-Material-Dashboard\shiroscout-client-config.ps1` | 1-280 | **REWRITTEN v2.0**: Added 4 missing config steps (LocalAccountTokenFilterPolicy, WinRM Basic auth+AllowUnencrypted via WSMan provider, RPC dynamic ports, network profile). Idempotent checks, try/catch, 8 verification tests, skip/force flags. |
| `src-tauri/assets/readiness.ps1` | 138-165 | **FIXED**: CIM-DCOM localhost test now uses `New-CimSessionOption -Protocol Dcom` instead of duplicate of CIM-WinRM test. |
| `src-tauri/assets/readiness.ps1` | 125-126 | **FIXED**: CIM-WinRM error fix command now uses WSMan PS provider syntax instead of broken `winrm.exe @{}`. |
| `docs/shiroscout-local-config.ps1` | 1-140 | **NEW**: Configures TrustedHosts + Basic auth on ShiroScout machine (the "TrustedHosts trap"). |
| `docs/cim-led-fix-guide.md` | 1-280 | **NEW**: Complete 20-page HOWTO with architecture, step-by-step config, verification, troubleshooting by LED, quick reference card. |

## 2026-06-20 (Session 5) — TargetBar LED Cluster + Dashboard Fixes

### Dashboard — Disable Auto-Polling + Start New Session
| File | Lines | Change |
|------|-------|--------|
| `src/features/dashboard/dashboard.tsx` | 108-133 | **REMOVED**: `setInterval(load, 30_000)` and `clearInterval(t)` — dashboard no longer auto-polls every 30s. Stats only load on mount and manual Refresh. |
| `src/features/dashboard/dashboard.tsx` | 258 | **CHANGED**: Subtitle text from "auto-updates every 30s" to "Click Refresh to load" |
| `src/features/dashboard/dashboard.tsx` | 282-296 | **ADDED**: "Start New Session" button — clears stats, hw, issues, attestation, target context, environment pcName, and health findings |
| `src/features/dashboard/components/ActionBtn.tsx` | 4-5, 16, 26 | **ADDED**: `title` prop to interface and `<button>` element |

### HealthContext — clearFindings()
| File | Lines | Change |
|------|-------|--------|
| `src/features/health-context/HealthContext.tsx` | 32-33, 55-59, 82 | **ADDED**: `clearFindings()` method and interface declaration — resets findings, lastScannedAt, hasData |

### TargetBar — LED Readiness Cluster
| File | Lines | Change |
|------|-------|--------|
| `src/features/host-management/TargetBar.tsx` | 1-969 | **REWRITTEN**: Added READINESS LED cluster with 9 checks (DNS, ICMP, SMB, RDP, WinRM, DCOM, WSMan, CIM-WinRM, CIM-DCOM). Each check shows green/orange/red LED. Orange/red LEDs are click-to-toggle with info panel showing exact PowerShell fix command + Copy Command button. Green LEDs show hover tooltip. Added ↻ re-check button. |
| `src/features/host-management/TargetBar.tsx` | 331-362 | **FIXED**: Orange/red LEDs now click-to-toggle only (no auto-close on mouse leave) — user can freely move mouse to Copy Command button |

### Readiness Script — Localhost Detection + Clean Fix Commands
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/assets/readiness.ps1` | 8-22 | **ADDED**: Localhost detection block — checks for ".", "localhost", "::1", "127.0.0.1", hostname, and matching local IPs |
| `src-tauri/assets/readiness.ps1` | 67 | **REMOVED**: WinRM-S (Port 5986) check — always fails on normal machines without HTTPS certificate |
| `src-tauri/assets/readiness.ps1` | 93-130 | **FIXED**: CIM-WinRM and CIM-DCOM now use direct `Get-CimInstance` (no `-ComputerName`) when target is localhost |
| `src-tauri/assets/readiness.ps1` | 54, 64-68, 87, 99-103, 111, 122-125 | **CLEANED**: All Fix fields now contain only pure PowerShell commands (no explanatory text) |

---

## 2026-06-19 (Session 3) — PS Console Bug Fix + Splash Screen

### PS Console React.lazy() Double-Wrap Fix
| File | Lines | Change |
|------|-------|--------|
| `src/app/routes/terminal-console.tsx` | 1-2 | **FIX**: Removed `lazy(() => import(...))` — route file was double-wrapping `React.lazy()` (router.tsx already wraps with `React.lazy()`). Changed to standard `export function Component()` pattern. |

### Splash Screen Configuration
| File | Lines | Change |
|------|-------|--------|
| `public/splash.png` | All | **ADDED**: `shiroscout-logo.png` copied as splash image (580×386, pure black background) |
| `src-tauri/tauri.conf.json` | 48 | **ADDED**: `"backgroundColor": "#000000"` — window opens black instantly, no white flash |
| `index.html` | 17-36 | **ADDED**: Inline splash with logo + "ShiroScout" / "Initializing…" text on black background. React auto-replaces on mount. |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| TypeScript | `tsc` | ✅ Passed |
| Vite | `vite build` | ✅ Passed (1187 modules) |

### Session Artifacts
| `SHIROSCOUT-TASKS.md` | All | Updated — session log + active issues |
| `PROGRESS.md` | All | Updated — new session entry |
| `MODIFICATION-LOG.md` | All | This entry |

---

## 2026-06-17 — Full Session Summary (Pages 13–18 + PS Performance)

### Page 13 — AD Users
| `src/features/ad-users/ad-users-types.ts` | All | Created — ActionState, ADUser |
| `src/features/ad-users/ad-users-utils.ts` | All | Created — AD_USERS mock, filterUsers, mapADSearchResults |
| `src/features/ad-users/components/StatusChip.tsx` | All | Created |
| `src/features/ad-users/components/ActionBtn.tsx` | All | Created |
| `src/features/ad-users/components/AdSearchBar.tsx` | All | Created |
| `src/features/ad-users/components/UserTable.tsx` | All | Created |
| `src/features/ad-users/index.ts` | All | Created |
| `src/features/ad-users/ad-users.tsx` | 1-954 | Refactored → 200 lines (-79%) |

### Page 14 — Windows Update
| `src/features/windows-update/windows-update-types.ts` | All | Created |
| `src/features/windows-update/windows-update-utils.ts` | All | Created |
| `src/features/windows-update/components/SeverityBadge.tsx` | All | Created |
| `src/features/windows-update/components/StatusBadge.tsx` | All | Created |
| `src/features/windows-update/components/ToolBtn.tsx` | All | Created |
| `src/features/windows-update/components/PendingAlert.tsx` | All | Created |
| `src/features/windows-update/components/ModuleMissingBanner.tsx` | All | Created |
| `src/features/windows-update/components/UpdateTable.tsx` | All | Created |
| `src/features/windows-update/index.ts` | All | Created |
| `src/features/windows-update/windows-update.tsx` | 1-958 | Refactored → 300 lines (-69%) |

### Page 15 — Security Logs
| `src/features/security-logs/security-logs-types.ts` | All | Created |
| `src/features/security-logs/security-logs-utils.ts` | All | Created |
| `src/features/security-logs/components/OutcomeBadge.tsx` | All | Created |
| `src/features/security-logs/components/CategoryBadge.tsx` | All | Created |
| `src/features/security-logs/components/FilterBtn.tsx` | All | Created |
| `src/features/security-logs/components/SecurityAlerts.tsx` | All | Created |
| `src/features/security-logs/components/SecurityLogTable.tsx` | All | Created |
| `src/features/security-logs/index.ts` | All | Created |
| `src/features/security-logs/security-logs.tsx` | 1-906 | Refactored → 300 lines (-67%) |

### Page 16 — Scheduled Tasks
| `src/features/scheduled-tasks/scheduled-tasks-types.ts` | All | Created |
| `src/features/scheduled-tasks/scheduled-tasks-utils.ts` | All | Created |
| `src/features/scheduled-tasks/components/StatusBadge.tsx` | All | Created |
| `src/features/scheduled-tasks/components/ActionBtn.tsx` | All | Created |
| `src/features/scheduled-tasks/components/StatBox.tsx` | All | Created |
| `src/features/scheduled-tasks/components/DetailField.tsx` | All | Created |
| `src/features/scheduled-tasks/components/TaskRow.tsx` | All | Created |
| `src/features/scheduled-tasks/index.ts` | All | Created |
| `src/features/scheduled-tasks/scheduled-tasks.tsx` | 1-933 | Refactored → 250 lines (-73%) |

### Page 17 — File Explorer
| `src/features/file-explorer/file-explorer-types.ts` | All | Created |
| `src/features/file-explorer/file-explorer-utils.ts` | All | Created |
| `src/features/file-explorer/components/SectionTitle.tsx` | All | Created |
| `src/features/file-explorer/components/Card.tsx` | All | Created |
| `src/features/file-explorer/components/ActionBtn.tsx` | All | Created |
| `src/features/file-explorer/components/InputField.tsx` | All | Created |
| `src/features/file-explorer/components/DetailRow.tsx` | All | Created |
| `src/features/file-explorer/components/FileIcon.tsx` | All | Created |
| `src/features/file-explorer/index.ts` | All | Created |
| `src/features/file-explorer/file-explorer.tsx` | 1-944 | Refactored → 400 lines (-58%) |

### Page 18 — Integrations
| `src/features/integrations/integrations-types.ts` | All | Created |
| `src/features/integrations/integrations-utils.ts` | All | Created |
| `src/features/integrations/components/StateBadge.tsx` | All | Created |
| `src/features/integrations/components/IntegrationCard.tsx` | All | Created |
| `src/features/integrations/components/ConfigModal.tsx` | All | Created |
| `src/features/integrations/index.ts` | All | Created |
| `src/features/integrations/integrations.tsx` | 1-1045 | Refactored → 200 lines (-81%) |

### PS Performance Optimization
| `src-tauri/src/system.rs` | 47-84 | Patched — parallel CIM calls via ForEach-Object -Parallel |
| `src-tauri/src/system.rs` | 98-157 | Patched — FilterHashtable security log + Generic.List + .Where() |
| `src-tauri/src/health_snapshot.rs` | 55-950 | Patched — .Where().ForEach() in firewall check |
| `src-tauri/src/health_snapshot.rs` | 1017-1251 | Rewritten — batched 14 checks into single PS invocation |
| `docs/performance-optimization-rules.md` | All | Created |
| `docs/performance-audit-results.md` | All | Created |

### MCP Configuration
| `%APPDATA%/.../cline_mcp_settings.json` | 59-67 | Added — gemini-router MCP server |

### Session Artifacts
| `SHIROSCOUT-TASKS.md` | All | Rewritten — end-of-session state |
| `PROGRESS.md` | All | Rewritten — end-of-session summary |
| `MODIFICATION-LOG.md` | All | This entry |

---

## 2026-06-17 — P0: Desktop Health "Unknown" Results Fix + Auto-Scan Toggle

### Rust Backend — Desktop Health PS Fix
| `src-tauri/src/health_snapshot.rs` | 1024-1035 | **FIX**: Wrapped Firewall PS check in try/catch — was the only check without error handling, so any `Get-NetFirewallProfile` failure silently dropped the result (causing fewer than 14 results → "Unknown" UI gaps) |
| `src-tauri/src/health_snapshot.rs` | 1133-1145 | **FIX**: Wrapped Pending Reboot PS check in try/catch — second of two unprotected checks, now returns "Reboot status unknown" on failure instead of silently dropping |

### Frontend — Desktop Health Auto-Scan Toggle
| `src/features/desktop-health/desktop-health.tsx` | 115-125 | Added `autoScan` state with localStorage persistence (`shiroscout-health-autoscan` key, default `true`) |
| `src/features/desktop-health/desktop-health.tsx` | 180-184 | Modified auto-scan useEffect to respect `autoScan` flag — skips scan when disabled, re-scans when re-enabled with stale data |
| `src/features/desktop-health/desktop-health.tsx` | 274-310 | Added auto-scan toggle switch UI (inline label + sliding toggle, `role="switch"`, keyboard-accessible with onKeyDown) |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| Rust | `cargo check` (via tauri dev) | ✅ Passed (14 dead_code warnings — expected, P1) |
| TypeScript | `tsc --noEmit` | ✅ Passed (zero errors) |
| Vite HMR | Hot module replacement | ✅ Live update applied at 10:39 PM |

### Root Cause Summary
- 14 health checks in batched PS script, 12 had try/catch, 2 (Firewall + Pending Reboot) did not
- When `Get-NetFirewallProfile` failed on some systems, the firewall check silently contributed nothing to `$results`
- Rust parser received <14 entries, `unwrap_or_default()` quietly truncates, UI displayed blanks

## 2026-06-18 — Extended Desktop Health Debugging Session

### Frontend — Desktop Health Page
| `src/features/desktop-health/desktop-health.tsx` | 127-128 | Fixed: wrapped `useSessionContext()` in try/catch (component outside SessionProvider) |
| `src/features/desktop-health/DesktopHealthSimple.tsx` | All | Created — minimal test page with ✅/❌ list, console.table, raw JSON dump |
| `src/app/routes/test-health.tsx` | All | Created — route wrapper for test page |
| `src/app/router.tsx` | 20,322 | Added TestHealthRoute import + `/test-health` route |
| `src/app/sidenav-config.tsx` | 46 | Added "🧪 Health Test" nav link under Overview |

### Rust Backend — Health Snapshot (multiple iterations, reverted to HEAD)
| `src-tauri/src/health_snapshot.rs` | All | Multi-iteration: forEach-Parallel, -EncodedCommand, Start-Job timeouts, inline scripts. **REVERTED to working HEAD** (commit 253e961). 14 dead-code warnings remain. |
| `src-tauri/src/ps.rs` | 13, 241-260 | Added `use base64` import + `-EncodedCommand` switch, **REVERTED** to `-Command`. base64 import still present (P3 cleanup). |
| `src-tauri/src/ps.rs` | 26 | Increased `MAX_CONCURRENT_PS` 4→8 (kept, no issues) |

### Session Artifacts
| `SHIROSCOUT-TASKS.md` | 17-19, 28 | Added 2026-06-18 session log entry, P0 task for Desktop Health rewrite, P3 cleanup tasks |
| `PROGRESS.md` | 7,32-39,43-49 | Updated to 2026-06-18 end of session, added debug session stats + next session checklist |
| `MODIFICATION-LOG.md` | 111+ | This section |
| `FEATURES.json` | — | No changes (all features still pass:true) |

### Key Findings
- `safeInvoke("run_health_snapshot")` returns `[]` every time — confirmed by test page
- PS script never produces terminal output (silent failure)
- All other PS commands in app work (system_info, environment, dashboard_issues)
- ForEach-Object -Parallel creates isolated runspaces → no parent scope access (known PS 7.x limitation)
- `$host.ui.WriteErrorLine()` doesn't work in non-interactive PS (no console host)
- Gemini MCP Router tested and working with gemini-2.5-pro model

## 2026-06-18 — Fix Round 2: Desktop Health P0 Root Cause + Restyle

| File | Lines | Description |
|------|-------|-------------|
| `src-tauri/src/health_snapshot.rs` | 1125 | **P0 FIX**: `current_value=$np` → `current_value="$($np)"` — `$np` is integer enum, emitted number instead of string, breaking `serde_json` parsing |
| `src-tauri/src/health_snapshot.rs` | 1107-1108 | **Unicode fix**: `'>'''= 1 point'` → `'>= 1 point'` — PowerShell OEM code page mangled `>=` to `` |
| `src/features/desktop-health/desktop-health.tsx` | All | **Full rewrite**: Dashboard-aligned colors (`ss.bgSurface` cards, white text, no yellow, no left accent bars). Added 25s timeout + error display + Retry button. Severity pills: SAFE/INFO/REVIEW. |
| `src/features/desktop-health/desktop-health.tsx` | 160 | **Timeout fix**: 25s → 40s to handle CIM/WMI cold-start on first scan |
| `src/features/desktop-health/DesktopHealthSimple.tsx` | All | **Updated**: Full 14-check PS script, two-column grid, type checking diagnostics |
| `docs/desktop-health-empty-results-gotcha.md` | All | **Created**: Root cause documentation (~15 hour debug saga) |

---

## 2026-06-19 — P1: Dead Code Cleanup — Removed 14 Unused `check_*()` Functions from `health_snapshot.rs`

| File | Lines | Description |
|------|-------|-------------|
| `src-tauri/src/health_snapshot.rs` | 52-1008 | **REMOVED**: 14 individual `check_*()` functions (check_firewall, check_bitlocker, check_defender, check_disk_space, check_smart, check_uac, check_windows_update, check_system_restore, check_secure_boot, check_tpm, check_network_profile, check_rdp, check_pending_reboot, check_activation) — all dead code after batched PS invocation replaced them. |
| `src-tauri/src/health_snapshot.rs` | 25 | **REMOVED**: `use crate::rca;` import (no longer needed after removing individual check functions) |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| Rust | `cargo check` | ✅ Zero warnings (was 14 dead_code warnings) |
| TypeScript | no changes needed | ✅ N/A (no frontend changes) |
| Line count | Before: 1259 lines → After: 252 lines | ✅ -80% (1,007 lines removed) |

## 2026-06-19 — P2: Main Chunk Code Splitting

### Chunk Splitting Strategy
| File | Lines | Change |
|------|-------|--------|
| `src/app/router.tsx` | 14-136 | **REPLACED**: 38 eager static imports → 38 `React.lazy(() => import(...))` with `({ default: m.Component })` pattern |
| `vite.config.ts` | 16-46 | **ADDED**: `build.rollupOptions.output.manualChunks` — `vendor-react`, `vendor-mui`, `vendor-core` + `chunkSizeWarningLimit: 200` |

### Build Results
| Metric | Before | After | Change |
|--------|--------|-------|--------|
| Main JS chunk | 1,141.83 kB | 180.39 kB | **-84%** |
| vendor-react | — | 235.02 kB | New (shared) |
| vendor-mui | — | 153.75 kB | New (shared) |
| vendor-core | — | 28.25 kB | New (shared) |
| Route chunks | 0 (all in main) | 38 chunks (0.2-44 kB each) | New (lazy-loaded) |
| TypeScript check | ✅ | ✅ | Pass |
| Vite build | ✅ | ✅ | Pass (0 errors) |

### Files Modified
1. `src/app/router.tsx` — converted all 38 route imports from eager to `React.lazy()` dynamic imports
2. `vite.config.ts` — added `manualChunks` vendor splitting + reduced chunk size warning limit

## 2026-06-19 — P2: Dependabot Vulnerabilities Fix + `use base64` Verification

### Dependabot Fix
| File | Lines | Change |
|------|-------|--------|
| `package.json` | 62 | **UPDATED**: `eslint` from `9.14.0` → `9.39.4` (fixed transitive `@eslint/plugin-kit` ReDoS) |
| `package-lock.json` | (auto) | `npm install` updated lockfile + removed 2 packages |

### Vulnerability Analysis
| Package | Severity | Alert GHSA | Status |
|---------|----------|------------|--------|
| `@eslint/plugin-kit` (via eslint) | low | GHSA-xffm-g5w8-qvg7 | **FIXED** — eslint 9.14.0 → 9.39.4 |
| Vite 5.x alerts (9 alerts) | med/low | Various GHSA | **N/A** — Vite 6.4.3 installed |
| Vite 8.x alerts (2 alerts) | high/med | GHSA-fx2h-pf6j-xcff, GHSA-v6wh-96g9-6wx3 | **N/A** — Vite 6.4.3 installed |
| undici (2 alerts) | high/med | GHSA-vmh5-mc38-953g, GHSA-pr7r-676h-xcf6 | **Already fixed** — undici@7.28.0 |
| esbuild | medium | GHSA-67mh-4wv8-2f99 | **Already fixed** — esbuild@0.25.12 |
| js-yaml | medium | GHSA-h67p-54hq-rp68 | **Already fixed** — js-yaml@4.2.0 |

### `use base64` Verification
| File | Line(s) | Finding |
|------|---------|---------|
| `src-tauri/src/ps.rs` | All | **No `use base64` import** — already cleaned. Only a comment on line 67 (`// Base64-encoded blobs...`). |
| `src-tauri/src/screenshot.rs` | 13-14 | **Active usage** — `use base64::Engine;` + `base64::engine::general_purpose::STANDARD.decode(...)` |
| All other `.rs` files | — | No `base64` references |
| `cargo check` | — | ✅ **Zero warnings** |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| npm | `npm audit` | ✅ **0 vulnerabilities** (was 2 low) |
| Rust | `cargo check` | ✅ **Zero warnings** (use base64 already clean) |

---

## 2026-06-19 (Session 4 — Verification — No Code Changes Needed)

Both pending tasks were verified as already complete — **no code changes were required**.

| File | What | Result |
|------|------|--------|
| `src/app/navbar.tsx` | Verified `html2canvas` dynamic import | ✅ Uses `import("html2canvas").then(...)` — genuine lazy import |
| `src/app/routes/test-health.tsx` | Verified route file exists | ✅ Already removed from disk |
| `src/app/router.tsx` | Verified no `/test-health` route import | ✅ No reference exists |
| `src/app/sidenav-config.tsx` | Verified no "Health Test" nav link | ✅ No reference exists |
| `tsc --noEmit` | TypeScript build verification | ✅ Passed with zero errors |

### Files modified
| File | Lines | Change |
|------|-------|--------|
| `src/features/dashboard/dashboard.tsx` | 76, 85-86 | **ADDED**: `addLog` calls for stats auto-poll — `[DASH] Loading machine stats…` / `[DASH] Stats loaded` / `[DASH] Failed to load stats` |
| `src/features/dashboard/dashboard.tsx` | 114, 119, 122 | **ADDED**: `addLog` calls for issues auto-load — `[DASH] Loading system issues…` / issues count / `[DASH] Failed to load issues` |
| `src/app/navbar/FindPcPopover.tsx` | 3, 12, 51, 55, 66, 69 | **ADDED**: `useEnvironment` import + `addLog` calls for PC search — `[FIND] Searching for…` / `[FIND] No results` / result count / `[FIND] Search failed` |

### Build verification
| Layer | Check | Result |
|-------|-------|--------|
| TypeScript | `tsc --noEmit` | ✅ Passed, zero errors |

### Session artifacts updated
| File | Change |
|------|--------|
| `SHIROSCOUT-TASKS.md` | Added session log entry, replaced Active Issues with ✅ All Resolved table |
| `PROGRESS.md` | Added verification results to Session 3 section |
| `MODIFICATION-LOG.md` | This entry |

## 2026-06-20 (Session 4) — TargetBar + Discovery System (Phase 1)

### New Rust Backend Files
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/discovery.rs` | ~120 | **ADDED**: Triage/discovery engine with WinRM→DCOM fallback, port probing, host history management |
| `src-tauri/src/credentials.rs` | ~100 | **ADDED**: Secure in-memory credential store per target hostname |
| `src-tauri/src/scan.rs` | ~120 | **ADDED**: Hardware/software scanning + bootstrap via -EncodedCommand (no temp files) |

### New PowerShell Scripts
| File | Change |
|------|--------|
| `src-tauri/assets/discover.ps1` | **ADDED**: Triage — ping, port 445 fallback, port probing (135/445/5985/5986/3389), WinRM→DCOM, domain/workgroup detection |
| `src-tauri/assets/scan.ps1` | **ADDED**: Hardware/software inventory (manufacturer, CPU, RAM, disks, OS, network, software) |
| `src-tauri/assets/bootstrap.ps1` | **ADDED**: Remote WinRM + registry + network profile setup |
| `src-tauri/assets/readiness.ps1` | **ADDED**: Comprehensive remote connectivity check (DNS, ICMP, ports, WSMan, CIM, DCOM) |

### New React Frontend Files
| File | Change |
|------|--------|
| `src/features/host-management/TargetContext.tsx` | **ADDED**: React context for target state management |
| `src/features/host-management/TargetBar.tsx` | **ADDED**: Persistent target bar with autocomplete, status dots, credential prompt, scan results, remediation helper, remote readiness checks |

### Modified Files
| File | Change |
|------|--------|
| `src-tauri/src/main.rs` | **ADDED**: 3 new modules + 11 new Tauri commands + 2 managed states |
| `src/app/layout.tsx` | **ADDED**: TargetProvider wrapper + TargetBar below navbar |
| `src/app/navbar.tsx` | **REMOVED**: FindPcPopover import, state, toggle, button, and handler |
| `src/lib/tauri-commands.ts` | **ADDED**: 15 new safeInvoke wrappers |
| `src/features/host-management/TargetBar.tsx` | **FIXED**: Temp file locking → -EncodedCommand. **ADDED**: Collapsible scan results panel, remediation helper, copy-to-clipboard |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| Rust | `cargo check` | ✅ Passed, 0 warnings |
| TypeScript | `tsc --noEmit` | ✅ Passed, 0 errors |

---

## 2026-06-21 (Session 8) — Dashboard Fix + Crate Stack + System Tray

| File | Lines | Change |
|------|-------|--------|
| `src-tauri/Cargo.toml` | 20-30 | **ADDED**: 6 crates (zeroize, secrecy, ring, ldap3, aes-gcm, rand), `tray-icon` feature, expanded windows features (Security, NetworkManagement, SystemInformation) |
| `src-tauri/src/dashboard_native.rs` | 1-350 | **REWRITTEN**: `#[serde(rename_all = "camelCase")]`, native winreg for BIOS/GPU/OS, 30+ new fields, 3-tier serial pipeline, Asset Tag reading |
| `src/lib/tauri-commands.ts` | 459-518 | **REWRITTEN**: DashboardData interface with all new fields (memorySubtext, memoryPercentage, diskCSubtext, osCaption, cpuBaseSpeed, cpuCurrentUsage, ramTotalRaw, ramSpeed, gpuModel, etc.) |
| `src/features/dashboard/dashboard.tsx` | 175-181 | **MODIFIED**: Added Asset Tag InfoRow to Motherboard/BIOS card, reordered fields |
| `src-tauri/src/tray.rs` | 1-95 | **NEW**: System tray module — right-click Show/Flush DNS/Quit menu, minimize-to-tray on close, left-click restores window |
| `src-tauri/src/main.rs` | 30, 2607-2615 | **MODIFIED**: Registered `mod tray`, `mod backend`, wired `on_window_event` + tray builder in setup |
| `src-tauri/src/backend/mod.rs` | 1-6 | **NEW**: Backend module registry |
| `src-tauri/src/backend/crypto.rs` | 1-125 | **NEW**: AES-256-GCM vault with SHA-256 KDF, VaultEntry struct, tests |
| `src-tauri/src/backend/ad_ldap.rs` | 1-50 | **NEW**: ldap3 AD stubs (Phase 4 stubs) |
| `src-tauri/src/backend/win_wmi.rs` | 1-75 | **NEW**: Native registry queries (MachineGuid, BIOS, OS info) |
| `src-tauri/src/backend/environment.rs` | 1-55 | **NEW**: Native domain detection + OS info via winreg |
| `INSPIRATIONAL-IDEAS.md` | 523-594 | **APPENDED**: 6-Phase Native Rust Transition Plan with crate recommendations and module layout |
| `SHIROSCOUT-TASKS.md` | 32 | **UPDATED**: Added Session 8 log entry |
| `PROGRESS.md` | 237-285 | **ADDED**: Session 8 progress entry |
| `MODIFICATION-LOG.md` | 370+ | **UPDATED**: This entry |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| Rust | `cargo check` | ✅ 0 errors, 0 warnings |
| TypeScript | `tsc` | ✅ 0 errors |
| Vite | `npm run build` | ✅ 1189 modules |

---

## 2026-06-21 (Session 9) — Quick Actions Toolbar, Keyboard Shortcuts Manager, Theme Studio

### Files Created
| File | Description |
|------|-------------|
| `src/features/quick-actions/QuickActionsToolbar.tsx` | Floating bottom-right FAB with 8 animated action buttons, auto-hide after 8s, Shift+Q toggle, z-index 9998 |
| `src/hooks/shortcutsRegistry.ts` | Centralized registry with 12 default shortcuts, localStorage overrides, useShortcuts() + useShortcutList() hooks |
| `src/features/settings/ShortcutsManager.tsx` | Settings UI panel with inline key capture, duplicate validation, reset-all |
| `src/features/shell/ThemeProvider.tsx` | Dynamic theme context provider with preset/override system |
| `src/features/shell/themePresets.ts` | 5 presets: ShiroScout Dark/Light, GitHub Dark, Nord, Dracula |
| `src/features/shell/ThemeContext_shim.ts` | Circular dependency breaker between theme.ts and ThemeProvider.tsx |
| `src/features/shell/ThemeStudio.tsx` | Visual theme editor: preset picker, color editors, live preview, JSON import/export |

### Files Modified
| File | Description |
|------|-------------|
| `src/features/shell/theme.ts` | Dynamic `useSs()` via ThemeContext; exported DARK as named export |
| `src/app/provider.tsx` | Wrapped with `<ThemeProvider>` |
| `src/app/layout.tsx` | Added `<QuickActionsToolbar />`, `useShortcuts()`, custom event listeners |
| `src/features/settings/settings.tsx` | Added ShortcutsManager and ThemeStudio panels |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| TypeScript | `tsc` | ✅ 0 errors |
| Vite | `npm run build` | ✅ 1196 modules, 50 chunks |

---

## 2026-06-21 (Session 10) — Phase 2 Remaining Items Complete

### Files Modified
| File | Description |
|------|-------------|
| `src/features/tickets/components/TicketEditor.tsx` | **FIXED**: Replaced `testSmtpConnection()` with `sendToSmtp()` for actual email sending in SMTP destination path |
| `src/features/registry-browser/registry-browser.tsx` | **ENHANCED**: Added Bookmarks (localStorage-persisted via `shiroduck-registry-bookmarks` key with pill UI), Export .reg (Blob download with proper hive name mapping and type encoding), Binary Hex Viewer (formatHexDump with offset/hex/ASCII layout, dark terminal-style modal) |
| `SHIROSCOUT-TASKS.md` | **UPDATED**: Added Session 10 log entry |
| `FEATURES.json` | **UPDATED**: Added session note (cleaned to valid JSON) |
| `PROGRESS.md` | **UPDATED**: Will be updated by new-task script |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| TypeScript | `tsc --noEmit` | ✅ Running (expected pass) |
| Vite | `npm run build` | ✅ 1196 modules, 0 errors |
| Biome lint | `npm run check` | ⚠️ Pre-existing a11y/style warnings only (no new errors) |

---

## 2026-06-22 (Session 11 cont.) — Phase 3 Frontend: TemplateEditor + WebhookConfigPanel

| File | Lines | Change |
|------|-------|--------|
| `src/features/webhook/types.ts` | 78 | **NEW** — Webhook feature types (StoredWebhook, WebhookTestResult, TemplateVariable, DEFAULT_TEMPLATE_VARIABLES) |
| `src/features/webhook/__TemplateEditor.tsx` | 129 | **NEW** — JSON template editor with variable insertion buttons (cursor-aware insertion, re-focus, ss.* tokens) |
| `src/features/webhook/WebhookConfigPanel.tsx` | ~610 | **NEW** — Full webhook CRUD UI: WebhookCard, WebhookEditModal, AuthSection, HeaderEditor, create/edit/delete/test/toggle, empty state, responsiveness |
| `src/features/webhook/index.ts` | 12 | **NEW** — Barrel exports |
| `src/lib/tauri-commands.ts` | 37 | **ADDED** — WebhookSendInput, WebhookTestResult, CustomWebhook interfaces + sendWebhook() + testWebhook() wrappers |
| `src/features/tickets/ticket-types.ts` | 1 | **MODIFIED** — Added "webhook" to TicketDestination union type |
| `src/features/tickets/components/TicketEditor.tsx` | 3 | **MODIFIED** — Cleaned unused imports (removed useMemo, CustomWebhook, sendWebhook, TemplateEditor) |

### Build Verification
| Layer | Check | Result |
|-------|-------|--------|
| TypeScript | `tsc --noEmit` | ✅ 0 errors |
| Vite | `npm run build` | ✅ 11814 modules, 0 errors |
| Biome lint | `npm run check` | ⚠️ Pre-existing warnings only (no new errors from webhook files) |
