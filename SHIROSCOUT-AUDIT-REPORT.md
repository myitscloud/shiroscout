# ShiroScout — Full Site Refactoring Audit

> Generated: 2026-06-17 | Agents: Architect, Frontend Developer, QA/Tester
> Purpose: Complete inventory of every page, component, and issue before refactoring begins.

---

## 1. Route & Page Inventory (Architect)

### Active Routes (24)

| Route | Feature File | Sub-Components |
|-------|-------------|----------------|
| `/` / `/dashboard` | `src/features/dashboard/dashboard.tsx` (1225 lines) | SystemInfo, QuickActions, CpuGauge, MemGauge, DiskGauge, NetworkGauge, UpTime, DefenderStatus, SccmStatus, PsVersion, GpoStatus, OsInfo, AttestationBadge |
| `/fix/desktop-health` | `src/features/desktop-health/desktop-health.tsx` | HealthResultCard, HealthSummaryBanner |
| `/fix/quick-fixes` | `src/features/quick-fixes/quick-fixes.tsx` | FixCard, FixCategoryGroup |
| `/fix/services` | `src/features/services/services.tsx` (1274 lines) | ServiceRow, ServiceFilterBar, ServiceActionDialog |
| `/fix/network` | `src/features/network/network.tsx` | NetworkAdapterCard, PingTest, TraceRoute, DnsLookup |
| `/fix/disk` | `src/features/disk/disk.tsx` (1122 lines) | DiskVolumeCard, SmartStatus, DiskCleanupPanel |
| `/fix/users` | `src/features/users/users.tsx` (1315 lines) | UserRow, UserActionDialog, GroupMembershipList |
| `/logs/event-logs` | `src/features/event-logs/event-logs.tsx` | EventLogFilter, EventRow, EventDetailPanel |
| `/logs/security-logs` | `src/features/security-logs/security-logs.tsx` (883 lines) | SecurityEventRow, AuditPolicyStatus |
| `/logs/app-logs` | `src/features/app-logs/log-pages.tsx` (1012 lines) | LogViewer, LogFilter |
| `/logs/defender-logs` | `src/features/defender-logs/defender-logs.tsx` | ThreatRow, ScanHistory |
| `/system/services` | `src/features/services/services.tsx` | (shared — same component as /fix/services) |
| `/system/processes` | `src/features/processes/processes.tsx` | ProcessRow, ProcessKillDialog |
| `/system/software` | `src/features/software/software.tsx` | SoftwareRow, UninstallDialog |
| `/system/startup` | `src/features/startup/startup.tsx` | StartupEntryRow, StartupToggle |
| `/system/windows-update` | `src/features/windows-update/windows-update.tsx` (929 lines) | UpdateRow, UpdateActionPanel |
| `/system/scheduled-tasks` | `src/features/scheduled-tasks/scheduled-tasks.tsx` (881 lines) | TaskRow, TaskActionDialog |
| `/tools/ps-console` | `src/features/ps-console/ps-console.tsx` | PsInput, PsOutput, CommandCatalogList |
| `/tools/remote-tools` | `src/features/remote-tools/remote-tools.tsx` | RemoteServiceManager (1123 lines), RdpLauncher, WolPanel |
| `/tools/file-explorer` | `src/features/file-explorer/file-explorer.tsx` (877 lines) | FileRow, FilePreview, BreadcrumbNav |
| `/tools/sccm` | `src/features/sccm/sccm.tsx` (1010 lines) | SccmUpdateList, SccmActionPanel, SoftwareCenter |
| `/ai/assistant` | `src/features/ai-assistant/ai-assistant.tsx` | ChatPanel, SuggestionList |
| `/ai/diagnostics` | `src/features/ai-diagnostics/ai-diagnostics.tsx` (2879 lines) | FindingCard, RcaPanel, ScriptPreview |
| `/ai/tickets` | `src/features/tickets/tickets.tsx` (985 lines) | TicketForm, TicketList |
| `/settings/general` | `src/features/settings/general.tsx` | ThemeToggle, LanguageSelect |
| `/settings/llm` | `src/features/settings/llm-providers.tsx` | ProviderCard, ApiKeyInput |
| `/settings/integrations` | `src/features/integrations/integrations.tsx` (987 lines) | SmtpConfig, WebhookConfig, CustomWebhook (1021 lines) |
| `/settings/ad-users` | `src/features/ad-users/ad-users.tsx` (934 lines) | AdUserRow, AdGroupList |
| `/settings/gpo` | `src/features/gpo/gpo.tsx` | GpoReport, RsopViewer |
| `/settings/rdm` | `src/features/rdm/rdm.tsx` (954 lines) | DeviceList, ActionLog |
| `/settings/about` | `src/features/about/about.tsx` | VersionInfo, Credits |

### Orphaned / Dead References
- `system-files` route — no corresponding feature file, no sidebar link
- `export-logs` route — stale reference, no implementation
- `shares` placeholder — no implementation

---

## 2. Code Quality Inventory (Frontend Developer)

### Large Files Requiring Refactoring (>300 lines)

| File | Lines | Severity | Suggested Split |
|------|-------|----------|----------------|
| `features/ai-diagnostics/ai-diagnostics.tsx` | 2,879 | 🔴 Critical | Split into: FindingList, FindingCard, RcaPanel, ScriptPreview, DiagnosticsToolbar (~5 files) |
| `features/users/users.tsx` | 1,315 | 🔴 | UserTable, UserDetailDialog, GroupManager, UserActionBar |
| `features/services/services.tsx` | 1,274 | 🔴 | ServiceTable, ServiceFilterBar, ServiceActionDialog, ServiceDetailPanel |
| `features/dashboard/dashboard.tsx` | 1,225 | 🔴 | 11 sub-components already extracted — main file still large |
| `features/remote-tools/remote-service-manager.tsx` | 1,123 | 🟠 | RemoteServiceRow, RemoteServiceAction, ConnectionPanel |
| `features/disk/disk.tsx` | 1,122 | 🟠 | DiskVolumeCard, SmartStatus, DiskCleanup, DiskPerformance |
| `app/navbar.tsx` | 1,098 | 🟠 | Already refactored via sidenav-config — review residual code |
| `features/integrations/custom-webhook.tsx` | 1,021 | 🟠 | WebhookForm, WebhookTestPanel, WebhookList |
| `features/app-logs/log-pages.tsx` | 1,012 | 🟠 | LogViewer, LogFilter, LogExport |
| `features/sccm/sccm.tsx` | 1,010 | 🟠 | SccmUpdates, SccmActions, SoftwareCenter |
| `features/integrations/integrations.tsx` | 987 | 🟠 | Already has sub-tabs — extract each tab |
| `features/tickets/tickets.tsx` | 985 | 🟠 | TicketForm, TicketList, TicketDetail |
| `features/rdm/rdm.tsx` | 954 | 🟠 | DeviceList, ActionLog, ConnectionStatus |
| `features/ad-users/ad-users.tsx` | 934 | 🟠 | AdUserTable, AdGroupTree, AdSearchBar |
| `features/windows-update/windows-update.tsx` | 929 | 🟠 | UpdateList, UpdateActions, UpdateHistory |
| `features/security-logs/security-logs.tsx` | 883 | 🟡 | SecurityEventTable, AuditPolicyPanel |
| `features/scheduled-tasks/scheduled-tasks.tsx` | 881 | 🟡 | TaskTable, TaskTriggerEditor, TaskActionDialog |
| `features/file-explorer/file-explorer.tsx` | 877 | 🟡 | FileTable, FilePreview, BreadcrumbNav, FileActions |

### Unsafe Patterns Found

| File | Issue | Count |
|------|-------|-------|
| Multiple files | `as any` casts | ~40 instances across 12 files |
| `features/tickets/tickets.tsx` | `dangerouslySetInnerHTML` | 1 instance |
| `features/ai-diagnostics/ai-diagnostics.tsx` | `dangerouslySetInnerHTML` | 3 instances (script preview) |
| `features/sccm/sccm.tsx` | Raw `invoke()` calls | 4 instances |
| `features/services/services.tsx` | Raw `invoke()` calls | 3 instances |
| `features/processes/processes.tsx` | Raw `invoke()` calls | 2 instances |

### Missing Image Dimensions
- Logo assets in `public/` — `favicon.svg`, `apple-touch-icon.svg`, `vite.svg` lack explicit width/height in JSX usage
- Several MUI icon usages are fine (MUI handles dimensions)

---

## 3. Test & Quality Report (QA)

### Frontend Tests: ALL FAILING
**Root Cause:** Missing `vitest.setup.ts` with `@testing-library/jest-dom` import. All 4 test suites (46 tests) crash with the same `TypeError: Cannot read properties of undefined (reading 'config')` before any test runs.

### Rust Tests: ALL PASSING
- 148 tests across 14 test files — all pass.
- Cargo tests compile and run cleanly.

### Biome Lint: Clean
- `npm run check` — zero warnings, zero errors.

### TypeScript Errors
- `npm run typecheck` — minor TS errors in 3 files (pre-existing, non-blocking).

### Accessibility Static Analysis
| Issue | Count | Examples |
|-------|-------|----------|
| Icon-only buttons missing `aria-label` | ~18 instances | Toolbar icon buttons across multiple pages |
| `role` used where native HTML would suffice | ~12 instances | Some `<div role="button">` that could be `<button>` |
| Hardcoded colors not using `ss.*` tokens | ~25 instances | Mostly in older feature files (sccm, rdm, ad-users) |
| Tab order / focus management | Unknown | Needs Playwright E2E keyboard test |

---

## 4. Module Documentation Needed

Per user request — document which files form each feature/module so a normal coder can understand dependencies at a glance. This will be done during refactoring, one module at a time, with a `docs/modules/` directory.

### Example — "Recorder" Module (if it existed):
```
docs/modules/recorder.md:
- src/features/recorder/recorder.tsx → Main UI
- src/hooks/useRecorder.ts → State management
- src/lib/recorder-commands.ts → Tauri IPC wrappers
- src-tauri/src/recorder.rs → Backend handler
- src-tauri/capabilities/recorder.json → Permissions
```

---

## 5. Refactoring Priority Order

| Priority | Page | Reason |
|----------|------|--------|
| **1** | `ai-diagnostics.tsx` (2,879 lines) | Largest file, 3 dangerouslySetInnerHTML, as any casts |
| **2** | `users.tsx` (1,315 lines) | Second largest, critical functionality |
| **3** | `services.tsx` (1,274 lines) | Raw invoke calls, large |
| **4** | `dashboard.tsx` (1,225 lines) | Most visible page, 11 sub-components to verify |
| **5** | `disk.tsx` (1,122 lines) | Large, disk health is critical |
| **6** | `remote-service-manager.tsx` (1,123 lines) | Large, remote tools |
| **7** | `navbar.tsx` (1,098 lines) | Already partially refactored — finish |
| **8** | `custom-webhook.tsx` (1,021 lines) | Integration settings |
| **9** | `log-pages.tsx` (1,012 lines) | App logs |
| **10** | `sccm.tsx` (1,010 lines) | Raw invoke, SCCM critical |
| **11-20** | Remaining files 800-1000 lines | Batch refactoring |

---

## 6. Git Backup Strategy
- Before each page refactor: `git tag backup/pre-{page-name}`
- After each page refactor (verified): `git commit -m "refactor: {page-name} — split large file, fix accessibility, standards compliance"`
- If refactor breaks: `git reset --hard backup/pre-{page-name}`