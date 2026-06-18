# ShiroScout — Modification Log

> **Purpose:** Centralized project map recording every file edit made during each session.
> Updated at the END of every session as part of the mandatory session-end ritual.

---

## 2026-06-17 — Dashboard refactoring (Page 4)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/dashboard/types.ts` | All | **Created** — `MachineStats`, `Issue`, `SysHardware` interfaces |
| `src/features/dashboard/dashboard-utils.ts` | All | **Created** — `issueNavPath()` utility |
| `src/features/dashboard/dashboard-scripts.ts` | All | **Created** — `STATS_PS`, `ISSUES_PS` PowerShell constants |
| `src/features/dashboard/components/Badge.tsx` | All | **Created** — Badge component (ok/warn/err/info/purple variants) |
| `src/features/dashboard/components/Card.tsx` | All | **Created** — Card surface wrapper |
| `src/features/dashboard/components/CardTitle.tsx` | All | **Created** — Card header component |
| `src/features/dashboard/components/SectionTitle.tsx` | All | **Created** — Section header with icon |
| `src/features/dashboard/components/InfoRow.tsx` | All | **Created** — Info row with optional Badge + nav arrow, added aria-label |
| `src/features/dashboard/components/HwRow.tsx` | All | **Created** — Hardware detail row |
| `src/features/dashboard/components/ProgressBar.tsx` | All | **Created** — Compact progress bar |
| `src/features/dashboard/components/HwProgressBar.tsx` | All | **Created** — Labeled progress bar |
| `src/features/dashboard/components/ActionBtn.tsx` | All | **Created** — Primary/ghost/checking button |
| `src/features/dashboard/components/StatCard.tsx` | All | **Created** — Memory/Disk/Uptime stat card |
| `src/features/dashboard/dashboard.tsx` | 1-543 | **Refactored** — removed all inline definitions, now imports from modules (1,267→~470) |
| `src/features/dashboard/index.ts` | All | **Created** — barrel export |
| `docs/modules/dashboard.md` | All | **Created** — module documentation |

## 2026-06-17 — Disk refactoring (Page 5)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/disk/types.ts` | All | **Created** — `ToolStatus`, `DriveInfo`, `SmartData`, `HoverVariant` |
| `src/features/disk/disk-utils.ts` | All | **Created** — color helpers, tool constants, SMART helpers, `loadDrives()`, `execRunTool()`, `execSmartCheck()` |
| `src/features/disk/components/Card.tsx` | All | **Created** — Card wrapper |
| `src/features/disk/components/CardTitle.tsx` | All | **Created** — Card header |
| `src/features/disk/components/InfoDot.tsx` | All | **Created** — Info tooltip hover |
| `src/features/disk/components/DriveCard.tsx` | All | **Created** — Drive volume card with usage bar |
| `src/features/disk/components/ToolBtnIcon.tsx` | All | **Created** — Run/done/spinner icon |
| `src/features/disk/components/ToolBtn.tsx` | All | **Created** — Tool button with risk border |
| `src/features/disk/components/SmartRow.tsx` | All | **Created** — SMART attribute table row |
| `src/features/disk/components/SmartPanel.tsx` | All | **Created** — SMART data panel |
| `src/features/disk/disk.tsx` | All | **Refactored** — 1,173→~260 lines |
| `src/features/disk/index.ts` | All | **Created** — barrel export |
| `docs/modules/disk.md` | All | **Created** — module documentation with disk tools table |

## 2026-06-17 — Remote Service Manager refactoring (Page 6)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/remote-tools/remote-service-manager-types.ts` | All | **Created** — `ServiceStatus`, `StartupType`, `ActionStatus`, `FilterType`, `RemoteServiceDef`, `ActionMap` |
| `src/features/remote-tools/components/StatusBadge.tsx` | All | **Created** — Service status badge |
| `src/features/remote-tools/components/StartupBadge.tsx` | All | **Created** — Startup type badge |
| `src/features/remote-tools/components/SvcBtn.tsx` | All | **Created** — Service action button |
| `src/features/remote-tools/components/ServiceRow.tsx` | All | **Created** — Service table row with expand |
| `src/features/remote-tools/components/FilterTab.tsx` | All | **Created** — Filter tab button |
| `src/features/remote-tools/remote-service-manager.tsx` | All | **Refactored** — 1,172→~445 lines |

## 2026-06-17 — Navbar refactoring (Page 7)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/app/navbar-types.ts` | All | **Created** — `LedColor` type |
| `src/app/navbar/Led.tsx` | All | **Created** — Led + LedSep components |
| `src/app/navbar/NavBtn.tsx` | All | **Created** — Nav button component |
| `src/app/navbar/NetworkPopover.tsx` | All | **Created** — Network info popover |
| `src/app/navbar/FindPcPopover.tsx` | All | **Created** — Find PC popover |
| `src/app/navbar.tsx` | 10 | **Fixed** — removed unused `ss` import |
| `src/app/navbar.tsx` | All | **Refactored** — 1,160→~560 lines |

## 2026-06-17 — Custom Webhook refactoring (Page 8)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/integrations/webhook-types.ts` | All | **Created** — `CustomWebhookConfig`, `WebhookResult` |
| `src/features/integrations/webhook-utils.ts` | All | **Created** — `createDefaultWebhook()`, `sendWebhook()`, `escapePsStr()` |
| `src/features/integrations/components/WebhookCard.tsx` | All | **Created** — Webhook card component |
| `src/features/integrations/components/WebhookEditor.tsx` | All | **Created** — Webhook editor modal |
| `src/features/integrations/custom-webhook.tsx` | All | **Refactored** — 1,075→~275 lines |

## 2026-06-17 — Log Pages refactoring (Page 9)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/app-logs/log-types.ts` | All | **Created** — `LogEntry` interface |
| `src/features/app-logs/components/LogTable.tsx` | All | **Created** — Shared log table component |
| `src/features/app-logs/log-pages.tsx` | All | **Refactored** — 1,046→~580 lines |

## 2026-06-17 — SCCM refactoring (Page 10)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/sccm/sccm-types.ts` | All | **Created** — `ToolStatus` type |
| `src/features/sccm/components/ToolBtn.tsx` | All | **Created** — SCCM tool button component |
| `src/features/sccm/sccm.tsx` | All | **Refactored** — 1,035→~290 lines |

## 2026-06-17 — Tickets refactoring (Page 11)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/tickets/ticket-types.ts` | All | **Created** — `Ticket`, `SmtpConfig`, `SnowConfig`, `JiraConfig` interfaces |
| `src/features/tickets/ticket-utils.ts` | All | **Created** — `generateTicketId()`, `generateTicketBody()`, `configToSmtp()` |
| `src/features/tickets/components/PriorityBadge.tsx` | All | **Created** — Ticket priority badge |
| `src/features/tickets/components/StatusBadge.tsx` | All | **Created** — Ticket status badge |
| `src/features/tickets/components/TicketEditor.tsx` | All | **Created** — Ticket editor modal |
| `src/features/tickets/tickets.tsx` | All | **Refactored** — 1,057→~340 lines |

## 2026-06-17 — RDM refactoring (Page 12)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/rdm/rdm-types.ts` | All | **Created** — `RdpProfile`, `RdpHistoryEntry`, `ActionStatus` |
| `src/features/rdm/rdm-utils.ts` | All | **Created** — localStorage persistence helpers, `DEFAULT_PROFILE`, `generateId()` |
| `src/features/rdm/components/SectionTitle.tsx` | All | **Created** — Section title component |
| `src/features/rdm/components/Card.tsx` | All | **Created** — Card wrapper |
| `src/features/rdm/components/InputField.tsx` | All | **Created** — Labeled input field |
| `src/features/rdm/components/CheckboxField.tsx` | All | **Created** — Labeled checkbox |
| `src/features/rdm/components/ActionBtn.tsx` | All | **Created** — Action button with spinner |
| `src/features/rdm/rdm.tsx` | All | **Refactored** — 1,018→~250 lines |

## 2026-06-17 — AD Users refactoring (Page 13)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/ad-users/ad-users-types.ts` | All | **Created** — `ActionState` type, `ADUser` interface |
| `src/features/ad-users/ad-users-utils.ts` | All | **Created** — `AD_USERS` mock data, `filterUsers()`, `mapADSearchResults()` |
| `src/features/ad-users/components/StatusChip.tsx` | All | **Created** — inline badge component extracted from main file |
| `src/features/ad-users/components/ActionBtn.tsx` | All | **Created** — action button with loading/done/error states |
| `src/features/ad-users/components/AdSearchBar.tsx` | All | **Created** — AD search bar with input + search button |
| `src/features/ad-users/components/UserTable.tsx` | All | **Created** — sortable table with expandable rows + action buttons |
| `src/features/ad-users/index.ts` | All | **Created** — barrel export |
| `src/features/ad-users/ad-users.tsx` | 1-954 | **Refactored** — 954→200 lines (-79%), thin orchestration importing sub-components |
| `SHIROSCOUT-TASKS.md` | 9, 21-22, 42 | **Updated** — Page 13 marked complete, Page 14 next |
| `PROGRESS.md` | 8, 22, 36-37, 41, 68 | **Updated** — 13/20 pages, next task pointer |
| `MODIFICATION-LOG.md` | 129-135 | **Created** — this entry |

## 2026-06-17 — Windows Update refactoring (Page 14)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/windows-update/windows-update-types.ts` | All | **Created** — `UpdateStatus`, `ToolStatus`, `WindowsUpdate`, `WuSettings` types |
| `src/features/windows-update/windows-update-utils.ts` | All | **Created** — `UPDATES` mock data, `INITIAL_WU_SETTINGS`, `filterUpdates()` |
| `src/features/windows-update/components/SeverityBadge.tsx` | All | **Created** — Severity badge component (Critical/Important/Optional/Low) |
| `src/features/windows-update/components/StatusBadge.tsx` | All | **Created** — Update status badge (Installed/Pending/Failed/Downloading) |
| `src/features/windows-update/components/ToolBtn.tsx` | All | **Created** — Tool button with running/done/error/play states |
| `src/features/windows-update/components/PendingAlert.tsx` | All | **Created** — Pending updates alert banner |
| `src/features/windows-update/components/ModuleMissingBanner.tsx` | All | **Created** — PSWindowsUpdate module missing banner |
| `src/features/windows-update/components/UpdateTable.tsx` | All | **Created** — Sortable update history table |
| `src/features/windows-update/index.ts` | All | **Created** — barrel export |
| `src/features/windows-update/windows-update.tsx` | 1-958 | **Refactored** — 958→300 lines (-69%), thin orchestration importing sub-components |
| `SHIROSCOUT-TASKS.md` | 11, 22-24, 43 | **Updated** — Page 14 marked complete, Page 15 next |
| `PROGRESS.md` | 22, 37-38, 41, 68 | **Updated** — 14/20 pages, next task pointer |
| `MODIFICATION-LOG.md` | 139-151 | **Created** — this entry |

## 2026-06-17 — Security Logs refactoring (Page 15)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/security-logs/security-logs-types.ts` | All | **Created** — `EventCategory`, `SecurityEvent`, `AccessState` types |
| `src/features/security-logs/security-logs-utils.ts` | All | **Created** — `CATEGORY_LABELS`, `filterEvents()` |
| `src/features/security-logs/components/OutcomeBadge.tsx` | All | **Created** — Outcome badge (Success/Failure/Audit) |
| `src/features/security-logs/components/CategoryBadge.tsx` | All | **Created** — Category badge with color per event type |
| `src/features/security-logs/components/FilterBtn.tsx` | All | **Created** — Filter toggle button |
| `src/features/security-logs/components/SecurityAlerts.tsx` | All | **Created** — Access denied/loading/brute force alert banners |
| `src/features/security-logs/components/SecurityLogTable.tsx` | All | **Created** — Sortable security event table with expandable rows |
| `src/features/security-logs/index.ts` | All | **Created** — barrel export |
| `src/features/security-logs/security-logs.tsx` | 1-906 | **Refactored** — 906→300 lines (-67%) |

## 2026-06-17 — Scheduled Tasks refactoring (Page 16)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/scheduled-tasks/scheduled-tasks-types.ts` | All | **Created** — `ActionStatus`, `FilterType`, `TaskActionMap` types |
| `src/features/scheduled-tasks/scheduled-tasks-utils.ts` | All | **Created** — `TASK_STATE`, `taskStateLabel()`, `filterTasks()`, `computeStats()` |
| `src/features/scheduled-tasks/components/StatusBadge.tsx` | All | **Created** — Task status badge (Running/Ready/Disabled) |
| `src/features/scheduled-tasks/components/ActionBtn.tsx` | All | **Created** — Task action button with spinner |
| `src/features/scheduled-tasks/components/StatBox.tsx` | All | **Created** — Stats card (Total/Running/Ready/Disabled) |
| `src/features/scheduled-tasks/components/DetailField.tsx` | All | **Created** — Label+value detail row |
| `src/features/scheduled-tasks/components/TaskRow.tsx` | All | **Created** — Expandable task row with collapsed+expanded states |
| `src/features/scheduled-tasks/index.ts` | All | **Created** — barrel export |
| `src/features/scheduled-tasks/scheduled-tasks.tsx` | 1-933 | **Refactored** — 933→250 lines (-73%) |
| `SHIROSCOUT-TASKS.md` | 12, 26-28, 44-45 | **Updated** — Pages 15-16 complete, Page 17 next |
| `PROGRESS.md` | 22, 39-40, 43, 68 | **Updated** — 16/20 pages, next task pointer |
| `MODIFICATION-LOG.md` | 154-179 | **Created** — this entry |

## 2026-06-17 — File Explorer refactoring (Page 17)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/file-explorer/file-explorer-types.ts` | All | **Created** — re-exports FileEntry, FileInfoDetail types |
| `src/features/file-explorer/file-explorer-utils.ts` | All | **Created** — formatSize, formatDate, filterEntries, QUICK_ACCESS |
| `src/features/file-explorer/components/SectionTitle.tsx` | All | **Created** — Section heading |
| `src/features/file-explorer/components/Card.tsx` | All | **Created** — Card wrapper |
| `src/features/file-explorer/components/ActionBtn.tsx` | All | **Created** — Action button (default/danger/primary) |
| `src/features/file-explorer/components/InputField.tsx` | All | **Created** — Labeled input field |
| `src/features/file-explorer/components/DetailRow.tsx` | All | **Created** — Label+value detail row |
| `src/features/file-explorer/components/FileIcon.tsx` | All | **Created** — File type icon (folder/image/doc/archive/exe) |
| `src/features/file-explorer/index.ts` | All | **Created** — barrel export |
| `src/features/file-explorer/file-explorer.tsx` | 1-944 | **Refactored** — 944→400 lines (-58%) |

## 2026-06-17 — Integrations refactoring (Page 18)

| File | Line(s) | Description |
|------|---------|-------------|
| `src/features/integrations/integrations-types.ts` | All | **Created** — IntegrationId, IntegrationState, ConfigField, IntegrationConfig |
| `src/features/integrations/integrations-utils.ts` | All | **Created** — DEFAULT_VALUES, WORKING_IDS, INTEGRATION_DEFS, config/value mappers |
| `src/features/integrations/components/StateBadge.tsx` | All | **Created** — Integration state badge (Connected/Not Connected/Testing/Error) |
| `src/features/integrations/components/IntegrationCard.tsx` | All | **Created** — Integration grid card |
| `src/features/integrations/components/ConfigModal.tsx` | All | **Created** — Config modal with keyring SMTP support |
| `src/features/integrations/index.ts` | All | **Created** — barrel export |
| `src/features/integrations/integrations.tsx` | 1-1045 | **Refactored** — 1045→200 lines (-81%) |
| `SHIROSCOUT-TASKS.md` | 13, 28-29, 46-47 | **Updated** — Pages 17-18 complete, ALL 18/18 DONE 🎉 |
| `PROGRESS.md` | 22, 42-43, 48, 68 | **Updated** — 18/18 pages, ~23,000→~6,600 lines |
| `MODIFICATION-LOG.md` | 181-208 | **Created** — this entry |
