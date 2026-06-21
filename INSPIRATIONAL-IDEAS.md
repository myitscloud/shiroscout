# ShiroScout — Inspirational Ideas & Feature Roadmap

> **Generated:** 2026-06-20  
> **Sources:** LazyWinAdmin, awesome-rust, awesome-tauri, awesome-react, awesome-react-design-systems, awesome-powershell, awesome-go, code-with-antonio  
> **Mission:** Research 8 major GitHub repos + their sub-lists → extract every feature idea that could enhance ShiroScout for real-world desktop support technicians  
> **Security Rule:** Rust > PowerShell > React > JavaScript (choose most secure option for each feature)

---

## Top 10 Curated Ideas (At a Glance)

| Rank | Feature | Score | Enterprise Value | Implementation | Effort |
|------|---------|-------|-----------------|----------------|--------|
| 1 | **Diagnostic Runbook Engine** | 10/10 | ★★★★★ | Rust + PS | Medium |
| 2 | **One-Click Health Scan + Fix** | 10/10 | ★★★★★ | Rust + PS + React | Medium |
| 3 | **Command Palette (⌘+K)** | 10/10 | ★★★★☆ | React | Low |
| 4 | **System Tray + Minimize-to-Tray** | 10/10 | ★★★★☆ | Rust (Tauri) | Low |
| 5 | **Real-Time Performance Monitor** | 10/10 | ★★★★★ | Rust (sysinfo) + React | Medium |
| 6 | **Enterprise Asset Sync** | 10/10 | ★★★★★ | Rust + PS | High |
| 7 | **Ticket System — Full Workflow** | 9/10 | ★★★★★ | Rust + React | High |
| 8 | **Computer Groups / Fleet View** | 9/10 | ★★★★★ | Rust + React | High |
| 9 | **HTML/PDF Report Generator** | 9/10 | ★★★★☆ | Rust + React | Low |
| 10 | **Runbook Automation (Scheduled Tasks)** | 9/10 | ★★★★★ | Rust (Tauri scheduler) | Medium |

---

## Complete Agent Reports

---

## Agent 1: Enterprise Integration Specialist

### Top 10 Feature Ideas

**#1: Unified Enterprise Asset Inventory & CMDB Sync — Score: 10/10**
- **Source repo(s):** LazyWinAdmin (Inventory, Installed Applications, System Type, Disk Usage, KMS), awesome-go (Fleet device management), awesome-powershell (dbatools, PSWriteHTML)
- **Description:** A single-pane-of-glass inventory dashboard collecting hardware specs (CPU, RAM, motherboard, disk), installed software, Windows licensing/KMS status, and last boot time. Syncs bidirectionally with Snipe-IT, ServiceNow, or internal SQL database. Outputs standardized HTML/PDF reports.
- **Why it helps desktop techs:** One click = complete asset record. No more RDP + 3 tools + copy-paste into tickets.
- **Implementation recommendation:** Rust backend runs WMI/CIM queries, caches in local SQLite. PowerShell scripts handle enterprise API integrations (Snipe-IT REST, ServiceNow REST). React frontend with filtering/export.
- **Enterprise integration:** Snipe-IT, ServiceNow, SQL CMDB, Active Directory

**#2: Automated KB/Driver & Windows Update Remediation — Score: 10/10**
- **Source repo(s):** LazyWinAdmin (Windows Update tab — check/install/hide updates, HotFix list), awesome-powershell (PSWindowsUpdate, UpdateServices)
- **Description:** Detect missing critical patches, failed updates, driver issues. Show applicable KB articles with descriptions. One-click install or hide problematic updates. Driver rollback capability.
- **Why it helps desktop techs:** Half of all L1 tickets are update-related. Automate the detection and remediation.
- **Implementation recommendation:** PowerShell 7 (PSWindowsUpdate module) invoked via Rust. React UI shows update status with severity badges. Previews KB impact before installing.
- **Enterprise integration:** WSUS, Windows Update for Business, SCCM Software Update Point

**#3: ServiceNow / Jira Ticket Lifecycle Integration — Score: 9/10**
- **Source repo(s):** LazyWinAdmin (no native ticketing), awesome-powershell (ServiceNow REST, JiraPS), awesome-go (Jira CLI - fjira)
- **Description:** Look up tickets by number, create tickets from within ShiroScout, update ticket status with diagnostic results attached, close tickets with remediation notes. Full OAuth2/JWT support.
- **Why it helps desktop techs:** Eliminates context-switching between diagnostic tool and ticketing system. Diagnose → Fix → Close without leaving ShiroScout.
- **Implementation recommendation:** Rust HTTPS client (reqwest) for REST API calls. Token storage via DPAPI (already implemented). React UI with ticket cards and status badges.
- **Enterprise integration:** ServiceNow, Jira, Freshservice, Zendesk

**#4: Remote Control Integration (VNC / RDP / Quick Assist) — Score: 9/10**
- **Source repo(s):** LazyWinAdmin (RDP launch, Remote Desktop tab), awesome-tauri (window management)
- **Description:** Launch RDP sessions directly from TargetBar with stored credentials. Optionally integrate Quick Assist (Windows native) or deploy a lightweight Rust-based remote control agent for unattended access.
- **Why it helps desktop techs:** Click → RDP. No more `mstsc.exe /v:HOSTNAME` typing. Saved credentials = massive time saver for recurring targets.
- **Implementation recommendation:** Rust wraps mstsc.exe launch with credential injection via Credential Manager API. React button in TargetBar. Future: lightweight Rust remote control agent (VNC-like) using Tauri sidecar.
- **Enterprise integration:** Existing RDP infrastructure, SCCM Remote Control, Quick Assist

**#5: Active Directory User Management — Score: 9/10**
- **Source repo(s):** LazyWinAdmin (ADUC-style: search, unlock, reset password, enable/disable, group membership), awesome-powershell (ActiveDirectory module, PSWriteHTML for reports)
- **Description:** Search AD users, view properties, unlock accounts, reset passwords, enable/disable, manage group membership, view last logon. All from ShiroScout without opening ADUC.
- **Why it helps desktop techs:** 80% of domain support calls are account unlocks and password resets. This is the fastest path.
- **Implementation recommendation:** Rust invokes PowerShell ActiveDirectory module cmdlets. Results cached locally. React UI with searchable table, action buttons, confirmation dialogs.
- **Enterprise integration:** Active Directory, Azure AD (future)

**#6: Centralized Script Repository & Execution — Score: 8/10**
- **Source repo(s):** LazyWinAdmin (Custom scripts/commands tab), awesome-powershell (PSFramework, PSScriptTools)
- **Description:** Store frequently-used PowerShell scripts in a local repository with categories. One-click execute against target PC. Scripts are versioned, signed, and audited. Techs can write and save new scripts.
- **Why it helps desktop techs:** "I know there's a script for that somewhere..." — no more searching file shares or email attachments for the right script.
- **Implementation recommendation:** Rust manages script files in a local directory (~/.shiroscout/scripts/). SQLite tracks metadata (name, author, version, hash). PS execution via existing ps.rs bridge with audit logging.
- **Enterprise integration:** Can sync scripts from network share, SCCM Packages, or Git repo

**#7: Event Log Intelligence & Alerting — Score: 8/10**
- **Source repo(s):** LazyWinAdmin (Event Viewer tab — filter, export, search), awesome-powershell (PSEventViewer, Get-WinEvent patterns)
- **Description:** Smart event log viewer that highlights known issue patterns (disk errors, app crashes, service failures, security events). Correlates event IDs with known fixes. Configurable alert thresholds.
- **Why it helps desktop techs:** "I see Event ID 1000 — what does that mean?" No more Google-fu. ShiroScout tells you the fix immediately.
- **Implementation recommendation:** Rust pulls events via `Get-WinEvent`, Rust-side pattern matching against known event ID → fix mapping (already exists in fix_id mapping). React UI with severity highlighting and inline fix buttons.
- **Enterprise integration:** Windows Event Forwarding, SIEM (future)

**#8: BitLocker Recovery & Management — Score: 8/10**
- **Source repo(s):** LazyWinAdmin (BitLocker status), awesome-powershell (BitLocker module)
- **Description:** Check BitLocker encryption status, protection status, recovery key backup status. Retrieve recovery key from AD. Enable/disable/suspend BitLocker. View TPM status.
- **Why it helps desktop techs:** BitLocker recovery is a weekly L2 task. Having recovery key lookup built in saves 15+ minutes per incident.
- **Implementation recommendation:** PowerShell `Get-BitLockerVolume`, `Get-BitLockerRecoveryKey`, `Manage-Bde` via Rust bridge. AD key retrieval via PS ActiveDirectory module. React UI with clear status indicators.
- **Enterprise integration:** AD BitLocker Recovery, MBAM, Intune BitLocker policy

**#9: Printer Management — Score: 7/10**
- **Source repo(s):** LazyWinAdmin (Printers tab), awesome-powershell (PrintManagement module)
- **Description:** List installed printers, view printer status/queue, clear stuck print jobs, set default printer, add network printers by path, deploy printer drivers.
- **Why it helps desktop techs:** "My printer isn't working" is a daily L1 call. Most fixes are: clear queue, restart spooler, set default.
- **Implementation recommendation:** PowerShell `Get-Printer`, `Get-PrintJob`, `Remove-PrintJob`, `Restart-Service Spooler`. React UI with printer list, queue view, action buttons.
- **Enterprise integration:** Print server queues, Group Policy printer deployment

**#10: Network Discovery & Topology Mapping — Score: 7/10**
- **Source repo(s):** LazyWinAdmin (Ping, Traceroute, DNS lookup, Network Connections), awesome-powershell (PSNet, Test-Connection, Resolve-DnsName)
- **Description:** Discover PCs on the local subnet (ARP scan, DNS resolution), show network topology (switches, routers via SNMP - future), visualize connections between machines. Ping sweep + port scan in one click.
- **Why it helps desktop techs:** Find the PC when you don't know the hostname. See what's on the network. Troubleshoot connectivity between machines.
- **Implementation recommendation:** Rust wraps PowerShell `Test-Connection`, `Resolve-DnsName`, ARP table parsing. React UI with topology graph (vis.js or custom canvas).
- **Enterprise integration:** Can feed into CMDB discovery process

---

## Agent 2: Frontend/React Architect

### Top 10 Feature Ideas

**#1: Command Palette (kbar-style Quick Actions) — Score: 10/10**
- **Source repo(s):** timc1/kbar (5,218 ⭐), code-with-antonio Notion clone (cmd+k navigation pattern)
- **Description:** A ⌘+K / Ctrl+K palette that lets techs search all features, navigate pages, run quick actions (Flush DNS, Restart Spooler, Ping target) — all from one keyboard shortcut. Type "flush" → hit enter → DNS flushed. No mouse needed.
- **Why it helps desktop techs:** Keyboard-driven workflow is 3x faster than mouse for repetitive diagnostics. Techs can keep hands on keyboard, type action → execute.
- **UI implementation approach:** Floating overlay component using MUI Dialog + TextField + List. Searchable with fuzzy matching. Actions can have keyboard shortcuts displayed. MUI Autocomplete for existing pattern reference.
- **Accessibility/WCAG notes:** Full keyboard navigation with arrow keys, Enter to execute, Escape to dismiss. proper aria attributes on the combobox pattern.

**#2: Notification Center / Activity Feed — Score: 9/10**
- **Source repo(s):** radix-ui/react-toast (industry de facto), MUI Snackbar patterns, react-hot-toast patterns
- **Description:** A persistent notification tray (bell icon in navbar) that collects scan results, fix completions, errors, and background task statuses. Grouped by severity. Click to navigate to relevant page.
- **Why it helps desktop techs:** Background scans complete while tech works on something else. Notification center ensures no result is missed.
- **UI implementation approach:** MUI Badge on bell icon → MUI Drawer (right side) with virtualized list of notifications. Each notification is clickable → navigates to relevant page. MUI Alert for severity colors.
- **Accessibility/WCAG notes:** aria-live="polite" for toast notifications, focus management when drawer opens, role="status" on notification items.

**#3: Checkable Runbook Checklist Component — Score: 9/10**
- **Source repo(s):** react-beautiful-dnd (drag-and-drop checklists), Notion-style checklist components
- **Description:** Interactive checklist component for diagnostic runbooks. Tech follows step-by-step: [ ] Check disk space → [ ] Check event logs → [ ] Run SFC → each step can expand to show detail, output, and a "Run Check" button. Steps can be reordered, completed steps collapse.
- **Why it helps desktop techs:** Standardizes diagnostic procedures. New techs follow the same steps as senior techs. No more forgotten steps.
- **UI implementation approach:** MUI Checkbox with collapsible detail panel (MUI Collapse). Expandable cards for each step. MUI Stepper for linear progress view. Drag-and-drop reordering via @dnd-kit.
- **Accessibility/WCAG notes:** checkbox role with aria-checked, proper heading hierarchy for step titles, keyboard reorder support.

**#4: Split-Pane / Multi-View Layout — Score: 9/10**
- **Source repo(s):** react-resizable-panels (6,596 ⭐ — industry standard), VS Code split pane pattern
- **Description:** Resizable split-pane views — e.g., left side shows process list, right side shows details of selected process. Or top: event log stream, bottom: fix library. User can customize layout per page.
- **Why it helps desktop techs:** Side-by-side comparison without tab-switching. Watch event log in real-time while running fixes.
- **UI implementation approach:** @react-resizable-panels library (zero-dependency, 3.7kB). MUI Paper containers as panel content. LocalStorage-persisted layout preferences.
- **Accessibility/WCAG notes:** Focus trapping within active panel, keyboard resize handles, aria-resize attributes on splitter bars.

**#5: Real-Time Data Dashboard with Live Tiles — Score: 9/10**
- **Source repo(s):** react-grid-layout (7,750 ⭐), code-with-antonio dashboard patterns
- **Description:** Draggable, resizable dashboard tiles that live-update (CPU usage, RAM, disk activity, event log stream, active alerts). Techs add/remove/rearrange tiles. Layout persists per target PC.
- **Why it helps desktop techs:** Every tech wants different info on their dashboard. Customizable layout means everyone gets what they need.
- **UI implementation approach:** react-grid-layout for drag/resize. Tiles are MUI Paper components with ss.* theming. Data refresh via Tauri events (app.emit). Layout stored in localStorage keyed by target hostname.
- **Accessibility/WCAG notes:** Keyboard reorder support via drag handles, aria-grabbed states, focus management when tiles rearrange.

**#6: Advanced Data Table with Column Customization — Score: 8/10**
- **Source repo(s):** TanStack Table v8 (28,900 ⭐ — industry standard), react-data-grid (7,300 ⭐)
- **Description:** All list pages (services, processes, users, events, software) get: column show/hide/reorder, column sorting (multi-column), column filtering (text, number, date ranges), column pinning (freeze left columns), row selection with batch actions, export to CSV. User preferences persist.
- **Why it helps desktop techs:** Power users customize their view. Sort by "CPU > 50%" to find runaway processes instantly. Filter events by "last 24 hours + Error severity."
- **UI implementation approach:** TanStack Table v8 (headless — works with any UI library). MUI components for rendering. LocalStorage-persisted column config per table. Virtualized rows (TanStack Virtual) for 10,000+ row lists.
- **Accessibility/WCAG notes:** Proper table semantics (role="grid", role="columnheader"), sort indicators with aria-sort, keyboard navigation with arrow keys, focus management.

**#7: Contextual Action Panel (Side Panel) — Score: 8/10**
- **Source repo(s):** The Boring JavaScript Stack (sidebar + details panel pattern), code-with-antonio Jira clone (detail panel on right)
- **Description:** A slide-in right panel that shows contextual information about the selected item. Select a service → panel shows properties, status history, related events, common fixes. Select a process → shows CPU/RAM graph, file location, command line, restart option.
- **Why it helps desktop techs:** All relevant information about the selected item in one place. No more clicking through multiple tabs.
- **UI implementation approach:** MUI Drawer (anchor="right") with dynamic content based on selected item type. Animate width transition. MUI Card sub-components for information sections.
- **Accessibility/WCAG notes:** Focus trap when panel opens, aria-expanded on trigger button, role="complementary" on panel, proper heading structure.

**#8: Themed Report View (Printable) — Score: 8/10**
- **Source repo(s):** react-to-print, html2canvas (already in project), react-pdf patterns
- **Description:** Generate beautifully formatted system reports with consistent branding. Reports include: system summary, installed software, recent events, disk health, network config. Printable (CSS @media print styles) and exportable to PDF. Branded with company logo.
- **Why it helps desktop techs:** Professional reports to attach to tickets or hand to users. "Here's what I found and fixed" — looks professional, builds trust.
- **Implementation approach:** React component renders report in a hidden div, html2canvas captures it, Rust-side PDF generation (printpdf crate) for vector output. @media print stylesheets for direct browser printing.
- **Accessibility/WCAG notes:** Print styles hide interactive elements, show full content. PDF tags for screen readers.

**#9: Theme Studio / Custom Branding — Score: 7/10**
- **Source repo(s):** MUI Theme Studio, material-react-table theme customization, Chakra UI theme editor
- **Description:** Allow organizations to brand ShiroScout with their own colors, logo, and fonts via a settings panel. Changes apply instantly (hot-reload MUI theme). No code changes needed.
- **Why it helps desktop techs:** Enterprise deployments want company branding. A branded tool feels more professional and trusted.
- **UI implementation approach:** MUI ThemeProvider with dynamic theme object. Settings panel in Settings page with color pickers, logo upload, font selector. Theme stored in config.json (DPAPI-encrypted). React context provides theme.
- **Accessibility/WCAG notes:** Color contrast checker built into theme editor (WCAG AA validation), preview all color combinations before applying.

**#10: Keyboard Shortcuts Manager — Score: 7/10**
- **Source repo(s):** react-hotkeys-hook (3,000+ ⭐), Mousetrap (11,500+ ⭐)
- **Description:** A visible, searchable keyboard shortcuts panel (like VS Code's "Open Keyboard Shortcuts"). User-customizable keybindings for all actions. Shows shortcut hints inline in UI elements.
- **Why it helps desktop techs:** Power users learn shortcuts over time. A visible reference helps adoption. Customizable bindings accommodate different preferences.
- **UI implementation approach:** react-hotkeys-hook library. Shortcuts panel as MUI Dialog with searchable list. Each shortcut shows context (global vs page-specific). User overrides stored in localStorage. Inline tooltips show "Ctrl+Shift+R" on hover.
- **Accessibility/WCAG notes:** All shortcuts also available via mouse/click. No single-key shortcuts that could conflict with screen readers. Full keyboard navigation of shortcuts panel.

---

## Agent 3: Rust/Tauri Backend Specialist

### Top 10 Feature Ideas

**#1: System Monitoring Dashboard (CPU/RAM/Disk/Network) — Score: 10/10**
- **Source repo(s):** awesome-rust → heim, sysinfo crates; awesome-tauri → Cores, NeoHtop, Pachtop, HardwareVisualizer
- **Description:** Real-time system resource monitoring: per-process CPU/RAM, disk I/O, network throughput, GPU utilization, battery health. Interactive charts in React frontend.
- **Why it helps desktop techs:** Instant performance diagnostics — identify runaway processes, disk bottlenecks, memory pressure without third-party tools.
- **Implementation:** Use sysinfo crate (Rust) in Tauri command handlers. Poll system state every 1-2 seconds, send to frontend via Tauri events (app.emit()). Frontend renders real-time charts.
- **Security advantage over PS alternative:** sysinfo is pure-Rust safe library with no shell invocation. PowerShell Get-Process requires PS pipeline parsing, risk injection via malicious process names.

**#2: Native System Tray with Minimize-to-Tray — Score: 10/10**
- **Source repo(s):** awesome-tauri → system tray examples, Tauri v2 official system tray API
- **Description:** ShiroScout minimizes to system tray when closed. Tray icon shows connection status and alert count. Right-click menu: Show/Hide, Quick Actions (Flush DNS, Ping, etc.), Quit. Background scans continue while minimized.
- **Why it helps desktop techs:** Techs keep ShiroScout running in background during a shift. One click to restore. Background scans alert via tray notifications.
- **Implementation:** Tauri v2 built-in system tray API (tray module). Rust event handlers for tray menu items. PS background scans via tokio::spawn. Native Windows notifications via notify-rust crate.
- **Security advantage:** No PS needed for tray/windowing operations. Pure Rust via Tauri API.

**#3: Native Filesystem Watcher (for Scripts, Logs, Config Changes) — Score: 9/10**
- **Source repo(s):** awesome-rust → notify crate (2,700+ stars, cross-platform filesystem events)
- **Description:** Watch directories for file changes: new scripts in script repository, log file rotation, config file changes. Events fire on change → update UI or re-run actions automatically.
- **Why it helps desktop techs:** Script repository auto-updates when new scripts are added. Event log changes stream in real-time. Config changes trigger re-load without restart.
- **Implementation:** notify crate (Rust) watches specified directories. Events sent to frontend via Tauri events. Debounced to prevent storm. Cross-platform (Windows, Linux, macOS).
- **Security advantage:** Pure Rust, no PS needed. No risk of PS script injection via path traversal.

**#4: Native USB Device Detection — Score: 9/10**
- **Source repo(s):** awesome-rust → rusb (libusb wrapper), wmi crate (Windows WMI events); awesome-tauri → USB detection examples
- **Description:** Detect USB device insertion/removal events. Show device info (vendor, product, serial). Useful for troubleshooting USB driver issues, identifying unknown devices, or triggering scans when a technician plugs in a diagnostic USB drive.
- **Why it helps desktop techs:** "Windows doesn't recognize my USB device" — ShiroScout shows you exactly what the OS sees (or doesn't see).
- **Implementation:** Rust wmi crate for Windows device arrival/removal events OR rusb crate for raw USB enumeration. Events fire to frontend. React UI shows device list with driver status.
- **Security advantage:** Rust WMI events are read-only, no PS pipeline. Safer than `Register-WmiEvent` PS approach.

**#5: Global Hotkeys / Keyboard Shortcuts (System-Level) — Score: 9/10**
- **Source repo(s):** awesome-rust → global-hotkey crate, Tauri v2 global shortcut plugin
- **Description:** System-wide keyboard shortcuts that work even when ShiroScout is minimized: Ctrl+Alt+S to show/hide window, Ctrl+Alt+D to take screenshot, Ctrl+Alt+R to start recording. Overridable by user.
- **Why it helps desktop techs:** Instant access to ShiroScout from any app. Screenshot + attach to ticket in seconds.
- **Implementation:** Tauri v2 global-shortcut plugin (Rust side). Shortcut registry in config.json (DPAPI-encrypted). Conflict detection with existing OS shortcuts.
- **Security advantage:** Tauri plugin API is safe Rust. No PS injection possible for hotkey registration.

**#6: Clipboard Manager with Security Sanitization — Score: 8/10**
- **Source repo(s):** awesome-rust → arboard crate (cross-platform clipboard, 600+ stars), clipboard crate
- **Description:** Monitor and manage clipboard history. Security sanitization strips sensitive data (passwords, credit cards, PII) from clipboard before storing. Quick-paste frequently-used snippets. Copy diagnostic output to clipboard with formatting.
- **Why it helps desktop techs:** "I copied the error message but then copied something else and lost it" — clipboard history saves the day. Security sanitization prevents accidental paste of sensitive data.
- **Implementation:** arboard crate (Rust) for clipboard read/write. SQLite store for clipboard history (last 100 items, TTL 24h). Regex-based PII detection for sanitization. React UI shows clipboard history panel.
- **Security advantage:** Pure Rust clipboard access is faster and safer than PS `Get-Clipboard`/`Set-Clipboard`. No PS invocation means no script injection via clipboard content.

**#7: Screen Capture / Screenshot with Annotation — Score: 8/10**
- **Source repo(s):** awesome-tauri → screenshot examples, awesome-rust → xcap crate (cross-platform screenshot, 400+ stars)
- **Description:** Capture full screen, active window, or selected region. Annotate screenshots with redaction box (hide sensitive info), arrows, text. Auto-attach to ticket or save to report.
- **Why it helps desktop techs:** "Can you show me what you see?" — instead of describing, just send a screenshot. Annotate to highlight the issue.
- **Implementation:** Rust xcap crate captures screen to image buffer. Tauri native image handling. React canvas for annotation (fabric.js or konva.js). Output as PNG/JPG. Screenshot data is never written to disk unencrypted.
- **Security advantage:** Rust xcap is pure native code, no PS cmdlets. Screenshots processed in memory, not written to temp files.

**#8: Native Wake-on-LAN (WoLSender) — Score: 8/10**
- **Source repo(s):** awesome-rust → wol crate (Wake-on-LAN, 100+ stars), awesome-tauri → networking examples
- **Description:** Send Wake-on-LAN magic packets to wake sleeping PCs. Schedule WoL for maintenance windows. WoL history log. MAC address resolution from hostname (ARP cache or DNS).
- **Why it helps desktop techs:** Remote support requires the PC to be on. WoL from ShiroScout avoids needing to call the user and ask them to turn it on.
- **Implementation:** Rust wol crate constructs and sends magic packet (UDP port 7 or 9). MAC resolution via arp crate or PowerShell Get-NetNeighbor. React UI: hostname list, "Wake" button, schedule option.
- **Security advantage:** Pure Rust (wol crate) for packet construction. No PS `Send-WOL` cmdlet needed. ARP parsing via Rust crate is safer than Get-NetNeighbor PS cmdlet.

**#9: Secure Credential Manager (DPAPI + Keyring) — Score: 8/10**
- **Source repo(s):** awesome-rust → keyring crate (cross-platform credential storage), awesome-tauri → credential storage patterns
- **Description:** Store target PC credentials, service account passwords, API tokens securely via Windows DPAPI (already partially implemented) + keyring crate for cross-platform. Credentials never touch disk unencrypted. Auto-fill for remote connections.
- **Why it helps desktop techs:** "What's the local admin password for that PC?" — ShiroScout remembers it securely. Techs don't need to store passwords in spreadsheets or sticky notes.
- **Implementation:** keyring crate backed by Windows Credential Manager. Per-target credential store (already exists in credential.rs). Auto-fill when connecting to known targets. MFA/2FA support (future).
- **Security advantage:** Windows Credential Manager is DPAPI-protected. No PS `Get-Credential` prompts needed. Credentials never in PS command line arguments.

**#10: Native Notification System (Windows Toast) — Score: 8/10**
- **Source repo(s):** awesome-rust → notify-rust crate (cross-platform desktop notifications, 1,100+ stars), awesome-tauri → notification plugin
- **Description:** Windows toast notifications for: scan complete, fix successful, error encountered, background task finished. Notifications are actionable (click → open ShiroScout to relevant page). Grouped during focus sessions.
- **Why it helps desktop techs:** Background scans finish while tech works in another app. Toast notification brings them back to see results.
- **Implementation:** notify-rust crate for Windows Toast notifications. Tauri v2 notification plugin as alternative. Rust event system triggers notifications on scan/fix completion. React can also trigger via Tauri shell notification API.
- **Security advantage:** Pure Rust notification creation. No PS `[System.Windows.Forms.NotifyIcon]` or `New-BurntToastNotification` needed.

---

## Agent 4: Enterprise DevOps / Infrastructure Specialist

### Top 10 Feature Ideas

**#1: Centralized Fleet Management with Agent-Based Architecture — Score: 10/10**
- **Source repo(s):** awesome-go → FleetDM (fleetdm/fleet), NATS messaging; LazyWinAdmin (multi-PC targeting pattern)
- **Description:** ShiroScout becomes a dual-component system: lightweight Rust agent on each managed PC communicating back to a central Tauri-based command console. Agent collects telemetry (inventory, health, events). Console provides unified dashboard for 10s–1000s of machines.
- **Why it helps desktop techs at enterprise scale:** One technician manages entire fleet from single pane. Eliminates RDP/VNC hopping. Enables proactive remediation before users file tickets.
- **Rust/Tauri implementation approach:** Rust agent binary (~200KB) installed via GPO/Intune. Uses Tauri's sidecar mechanism or standalone binary. Agent-to-console communication via MQTT (rumqttc crate) or HTTPS (reqwest). Console optionally runs as Tauri app (small fleet) or headless service (large fleet).
- **Deployment model:** Agent = silent MSI deployed via GPO/Intune. Console = Tauri desktop app for <50 PCs, or headless Rust service + web dashboard for >50 PCs.

**#2: Compliance & Policy Validation Engine — Score: 10/10**
- **Source repo(s):** awesome-go → InSpec/Chef compliance, OpenSCAP; awesome-powershell → DSC (Desired State Configuration)
- **Description:** Define compliance policies (YAML/JSON): "Disk C: must have >10% free", "Windows Defender must be running", "BitLocker must be enabled", "Specific KBs must be installed". Scan target machine against policies. Generate compliance report with pass/fail per policy. Track compliance over time.
- **Why it helps desktop techs at enterprise scale:** Proactive compliance checking before audits. "We need all PCs to have X installed" — run policy scan, get list of non-compliant machines, remediate.
- **Rust/Tauri implementation approach:** Rust parses policy YAML/JSON files, runs corresponding CIM/WMI/registry checks. Results stored in SQLite. React UI shows compliance score (0-100%) with drill-down to failing policies. Remediation suggestions auto-generated.
- **Deployment model:** Policies stored in config file (local or network share). Can sync from Git repo for version-controlled policies.

**#3: Centralized Audit Logging & Telemetry — Score: 9/10**
- **Source repo(s):** awesome-go → Grafana Loki, Promtail; awesome-rust → tracing, tokio-rs/tracing
- **Description:** Every action in ShiroScout is logged: who did what, to which PC, when, result. Logs optionally shipped to central server (Loki, Elasticsearch, or SQLite DB). Audit trail for compliance (SOX, HIPAA, PCI). Dashboard with audit metrics.
- **Why it helps desktop techs at enterprise scale:** "Who restarted the print server at 3 AM?" Audit trail answers the question. Compliance auditors see controlled remediation process.
- **Rust/Tauri implementation approach:** Rust tracing crate for structured logging with fields (user, target, action, result). Local SQLite log store. Optional remote shipping via reqwest (Loki JSON API or Elasticsearch bulk API). React audit log viewer with filters and export.
- **Deployment model:** Embedded (local SQLite), or with Loki/Grafana stack (enterprise).

**#4: Scheduled Remediation & Maintenance Windows — Score: 9/10**
- **Source repo(s):** awesome-go → kala (job scheduler), Jenkins; awesome-rust → tokio-cron-scheduler
- **Description:** Schedule one-time or recurring maintenance tasks: "Run disk cleanup every Friday at 6 PM", "Check for missing updates daily", "Reboot if pending reboot flag is set". Maintenance windows define when automated actions are allowed.
- **Why it helps desktop techs at enterprise scale:** Automated maintenance during off-hours. Techs come in to a cleaner fleet. Reduces daytime incident volume.
- **Rust/Tauri implementation approach:** tokio-cron-scheduler crate for cron-based job scheduling. Job definitions in JSON/YAML config. Jobs execute via PowerShell (ps.rs) or direct Rust CIM calls. React UI for job management with calendar view.
- **Deployment model:** Service mode (Tauri app stays running in background). On-demand mode (Windows Task Scheduler triggers ShiroScout at scheduled times).

**#5: Multi-Target Command Execution (BatchOps) — Score: 9/10**
- **Source repo(s):** LazyWinAdmin (single-PC focus — gap to fill), awesome-go → grapes (SSH command distribution), SSH config tools
- **Description:** Run PowerShell commands against multiple PCs simultaneously: "Restart Spooler on ALL print servers", "Check disk space on all file servers", "Install KB123456 on 20 PCs". Parallel execution with per-PC status and aggregated results.
- **Why it helps desktop techs at enterprise scale:** "I need to do the same thing on 10 PCs" — instead of RDPing to each one, type the command once, select targets, execute.
- **Rust/Tauri implementation approach:** Target group selection (from saved groups or AD query). Rust spawns concurrent PS sessions via tokio tasks. Each PC's result streamed to frontend via Tauri events. Aggregated success/fail summary. Rollback support for failed targets.
- **Deployment model:** Agentless (WinRM/PSRemoting — but optional) or agent-based (lightweight Rust agent). Agentless works for <20 PCs, agent for >20.

**#6: Integration with Enterprise CMDB/Discovery — Score: 9/10**
- **Source repo(s):** awesome-go → FleetDM, Zabbix; LazyWinAdmin (inventory tab)
- **Description:** ShiroScout feeds discovered assets into enterprise CMDB (ServiceNow, Snipe-IT, iTop). Bidirectional sync: CMDB provides asset data, ShiroScout enriches it with real-time health data. Discovery results automatically create/update CI records.
- **Why it helps desktop techs at enterprise scale:** Eliminates manual asset tracking. CMDB always current. Techs get CMDB data (warranty, location, owner) inline with diagnostic results.
- **Rust/Tauri implementation approach:** REST API client for each CMDB (ServiceNow Table API, Snipe-IT API). Differential sync (only send changes). Maps ShiroScout data to CMDB CI fields. Configurable mapping rules in config file.
- **Deployment model:** Embedded in ShiroScout console. Network connectivity to CMDB required.

**#7: Remote PowerShell Console (Embedded Terminal) — Already Built ✅ — Score: 9/10**
- **Source repo(s):** LazyWinAdmin (PowerShell tab), awesome-tauri → terminal emulator patterns
- **Description:** Fully interactive PS console embedded in ShiroScout tab. Run PS commands directly against target PC. Command history, tab completion, output formatting. Already implemented in terminal-console.tsx.
- **Enhancement ideas:** Add syntax highlighting, snippet library (50+ common PS commands with descriptions), command builder UI (point-and-click build PS commands), output to clipboard/note/report.
- **Implementation note:** Already exists. Enhancements: Replit-like command templates, categorized command library, "Run as different credential" option.

**#8: Windows Feature / Role Management — Score: 8/10**
- **Source repo(s):** LazyWinAdmin (Windows Features tab — enable/disable .NET, Telnet, Hyper-V, etc.)
- **Description:** List installed Windows Features. Enable/disable features (RSAT, .NET Framework, Hyper-V, WSL, Telnet Client, etc.). Show feature dependencies — warn if dependent features will also be installed/removed.
- **Why it helps desktop techs at enterprise scale:** "Enable Telnet Client" is a common L1 fix (even though we removed the button, the capability should exist). RSAT tools needed for domain management.
- **Rust/Tauri implementation approach:** PowerShell `Get-WindowsOptionalFeature`, `Enable-WindowsOptionalFeature`, `DISM` commands via ps.rs. React UI with dependency tree visualization. Progress indicator for feature installation.
- **Deployment model:** Agentless (local or remote via PS). Requires admin rights.

**#9: Network Bandwidth & Latency Monitor — Score: 8/10**
- **Source repo(s):** awesome-go → smoke, pingtower (uptime monitoring); awesome-rust → trust-dns, ping-rs
- **Description:** Continuous ping/jitter monitoring between ShiroScout and target PCs. Network throughput test (iperf-style). Latency heat map for multi-PC environments. Packet loss tracking with timeline.
- **Why it helps desktop techs at enterprise scale:** "The network is slow" — quantify it. Show latency trends, packet loss, bandwidth utilization. Prove it's the network, not the PC.
- **Rust/Tauri implementation approach:** ping-rs crate for ICMP ping statistics. reqwest for HTTP latency tests. Rust-side tokio interval for continuous monitoring. React UI with latency timeline chart and heat map.
- **Deployment model:** Agentless (ICMP ping from console to target). Deep monitoring requires agent on target.

**#10: Disaster Recovery / Snapshot Rollback — Score: 8/10**
- **Source repo(s):** LazyWinAdmin (System Restore tab), awesome-go → restic (backup)
- **Description:** Create restore points before making changes. List available restore points. Rollback to previous state. Snapshot critical system settings (registry keys, service states, startup config) for comparison after changes.
- **Why it helps desktop techs at enterprise scale:** "The fix broke something else" — rollback instantly. Snapshot comparison shows exactly what changed.
- **Rust/Tauri implementation approach:** PowerShell `Checkpoint-Computer`, `Get-ComputerRestorePoint`, `Restore-Computer` via ps.rs. Rust-side registry snapshot via winreg crate. Diff engine shows before/after changes. React UI with timeline visualization.
- **Deployment model:** Agentless. System Restore must be enabled on target.

---

## Agent 5: UI/UX Designer + Product Visionary

### Top 10 Feature/Workflow Ideas

**#1: One-Click Health Scan & Remediation Runbook — Score: 10/10**
- **Source repo(s):** LazyWinAdmin_GUI (the `button_Check_Click` that runs ping + OS info + connectivity simultaneously; the `tabpage_general` with everything at your fingertips)
- **Workflow description (step-by-step):**
  1. Tech opens ShiroScout → types hostname → hits Enter
  2. Unified Health Scan fires automatically: ping, WinRM, remote registry, RDP status, disk space, RAM usage, CPU load, critical services, top-5 application errors, Windows Update status, last boot time
  3. Results render as traffic-light dashboard (green/yellow/red per category) with overall Health Score (0-100)
  4. Next to each red/yellow finding, a "Fix It" button with pre-filled PowerShell remediation
  5. Tech reviews, tweaks, approves → fix executes
  6. Post-remediation scan shows before/after delta
- **Why this saves tech time:** Instead of: open 5 different tools, run 8 checks, interpret results, pick a fix, run it, re-check — ONE click.
- **UI/UX approach:** Traffic-light score cards with sparklines. "Fix It" buttons appear on hover. Before/after diff shown as green/red overlays. Collapsible detail sections.
- **Key screens/components needed:** `HealthScoreCard`, `FindingCard` (with severity color, fix button), `BeforeAfterDiff`, `RunbookStepper`

**#2: Session Recording & Playback — Score: 10/10**
- **Source repo(s):** awesome-react (screen recording patterns), awesome-tauri (window capture)
- **Workflow description (step-by-step):**
  1. Tech starts Session Recording when beginning a remote support call
  2. Every action is recorded: target PC connected, scans run, results found, fixes executed, ticked created
  3. Session auto-generates a timeline view: "09:15 — Connected to PC-1234 | 09:17 — Disk health scan: WARNING | 09:19 — Ran Disk Cleanup | 09:22 — Issue resolved"
  4. Tech exports session as: PDF report, timeline screenshot, or replay file (JSON steps)
  5. Replay mode walks through the session step-by-step for training/audit
- **Why this saves tech time:** End-of-shift reporting writes itself. Training new techs uses real session replays instead of hypotheticals.
- **UI/UX approach:** Floating recording indicator (red dot). Timeline panel on right side. Export button in bottom toolbar. Replay mode: step forward/backward like a video player.
- **Key screens/components needed:** `RecorderIndicator`, `SessionTimeline`, `ExportDialog`, `ReplayPlayer`

**#3: Intelligent Target Bar with Context History — Score: 10/10**
- **Source repo(s):** LazyWinAdmin_GUI (Computer Name field with dropdown), code-with-antonio search UIs
- **Workflow description (step-by-step):**
  1. Tech types a partial hostname → autocomplete shows recent targets, saved targets, AD-discovered PCs
  2. Selecting a target loads its context: last health scan results, previous tickets, known issues, notes from last session
  3. Target history is per-machine: what was checked, what was fixed, what was the outcome
  4. "Compare with..." feature: select two targets → side-by-side comparison of health metrics
- **Why this saves tech time:** No more "Which PC did I work on yesterday?" All context follows the target.
- **UI/approach:** MUI Autocomplete with grouped suggestions (Recent, Saved, AD). Context panel below target bar. Side-by-side comparison grid.
- **Key screens/components needed:** `TargetAutocomplete`, `ContextPanel`, `CompareView`

**#4: Diagnostic Runbook Engine — Score: 10/10**
- **Source repo(s):** LazyWinAdmin_GUI (visual scanning patterns), code-with-antonio (checklist/runbook UIs)
- **Workflow description (step-by-step):**
  1. Tech opens a Runbook (e.g., "Printer Not Working Runbook")
  2. Runbook is a step-by-step checklist: [ ] Check spooler status → [ ] Clear print queue → [ ] Test printer connection → [ ] Reinstall driver
  3. Each step has: description, expected result, "Run This Check" button, "Apply This Fix" button
  4. Steps show real-time output below them as they execute
  5. Completed steps collapse with a green checkmark and summary
  6. Runbooks can be created by senior techs and shared with the team
  7. Runbook analytics: which steps most often fail? Which fixes resolve the issue?
- **Why this saves tech time:** Standardizes troubleshooting. Junior techs follow the same path as seniors. Analytics improve runbooks over time.
- **UI/UX approach:** Vertical stepper (MUI Stepper) with expandable/collapsible steps. Progress bar at top. Step status icons. Runbook library page with search and categories.
- **Key screens/components needed:** `RunbookViewer`, `RunbookStep`, `RunbookLibrary`, `StepOutput`, `RunbookAnalytics`

**#5: Integrated Ticketing Quick Panel — Score: 9/10**
- **Source repo(s):** LazyWinAdmin_GUI (no ticket integration — gap), awesome-react (form builders)
- **Workflow description (step-by-step):**
  1. During a diagnostic session, tech clicks "Create Ticket" → slide-in panel opens
  2. Ticket fields auto-populate: target PC, diagnostic results (summary), technician notes from session, health score, fixes applied
  3. Tech fills remaining fields (category, urgency, description)
  4. Ticket is created in ServiceNow/Jira/Freshservice via REST API
  5. Tech can look up existing tickets by PC name or ticket number without leaving ShiroScout
  6. Ticket status shown inline next to target: "Open — INC1234567"
- **Why this saves tech time:** Context-switching between ShiroScout and ticketing system costs 30+ seconds each time. Integrated panel saves that friction 20+ times per day.
- **UI/UX approach:** MUI Drawer (right slide-in) with form fields. Auto-populated fields in read-only mode with edit capability. Severity selector with visual color indicator. Submit → success toast with ticket number.
- **Key screens/components needed:** `TicketPanel`, `TicketForm`, `TicketStatusBadge`, `TicketSearch`

**#6: Knowledge Base (KB) Integration — Score: 9/10**
- **Source repo(s):** LazyWinAdmin_GUI (no KB — gap), awesome-react (document viewer patterns)
- **Workflow description (step-by-step):**
  1. ShiroScout detects an issue (Event ID 1000, disk warning, service failure)
  2. Automatically searches internal KB (Confluence, SharePoint, ServiceNow KB) for relevant articles
  3. KB results shown inline next to the finding: "KB12345 — How to fix Event ID 1000"
  4. Tech can also manually search KB from the TargetBar or a KB panel
  5. Techs can save findings as new KB articles from within ShiroScout
- **Why this saves tech time:** "I know I've seen this before..." — KB surface relevant articles automatically. Creates a learning loop: issues → fixes → KB articles.
- **UI/UX approach:** Inline KB suggestion cards below diagnostic findings. KB panel as a tab in the right sidebar. Article preview with expand-to-read. "Save as KB" button post-fix.
- **Key screens/components needed:** `KBCard`, `KBSearchPanel`, `KBArticleViewer`, `KBCreateForm`

**#7: Escalation Workflow with Triage — Score: 9/10**
- **Source repo(s):** LazyWinAdmin_GUI (no escalation), ServiceNow/Jira workflows
- **Workflow description (step-by-step):**
  1. Tech identifies issue that is beyond L1/L2 scope (L3+)
  2. Clicks "Escalate" → pre-filled form: target PC, issue description, what was tried, diagnostic results attached
  3. Escalation creates a ticket/email with all context
  4. Senior tech receives escalation with full diagnostic data — no need to re-diagnose
  5. Triage board in ShiroScout shows all escalated items with status
- **Why this saves tech time:** No more "can you tell me what you already checked?" Escalation includes full context. Seniors start fixing immediately.
- **UI/UX approach:** Escalate button on finding cards. Escalation form with prepopulated fields. Triage board (Kanban-style) in a dedicated page. Status timeline on escalated items.
- **Key screens/components needed:** `EscalateButton`, `EscalationForm`, `TriageBoard`, `EscalationTimeline`

**#8: Quick Actions Toolbar (Customizable) — Score: 8/10**
- **Source repo(s):** LazyWinAdmin_GUI (Quick Actions in toolbar), awesome-react (toolbar component patterns)
- **Workflow description (step-by-step):**
  1. Tech customizes their Quick Actions toolbar: drag-and-drop favorite actions from a palette
  2. Actions available: Flush DNS, Clear Temp Files, Restart Spooler, Ping Test, RDP Launch, Screenshot, etc.
  3. Toolbar shows 5-8 icons. Click → action executes immediately with confirmation for destructive actions
  4. Tech can create "Macros" — sequences of actions: "Clear Temp → Clear Prefetch → Restart PC"
  5. Macros are saved and shareable with team
- **Why this saves tech time:** Most-used actions available instantly. No navigating menus. Macros automate multi-step tasks.
- **UI/UX approach:** Floating toolbar anchored to top or bottom of main content area. Icons with tooltip labels. Drag-and-drop customization panel in Settings. Macro builder with step sequencing.
- **Key screens/components needed:** `QuickActionToolbar`, `ActionIcon`, `MacroBuilder`, `CustomizationPanel`

**#9: Dark Mode with Technician-Focused Contrast — Score: 8/10**
- **Source repo(s):** awesome-react-design-systems (dark mode patterns in Polaris, Carbon, Radix)
- **Description:** Dark mode optimized for technician work: high-contrast elements that are readable in bright or dim environments. Color-coded severity levels (red/orange/yellow/green) with WCAG AA contrast on dark backgrounds. Status indicators glow subtly.
- **Why this saves tech time:** Techs work in varied lighting (data centers, bright offices, dim server rooms). Dark mode with proper contrast reduces eye strain over an 8-hour shift.
- **UI/UX approach:** Already have dark/light mode. Enhance: add "High Contrast" sub-mode. Severity colors checked against dark backgrounds (current theme may fail WCAG AA for yellow on dark blue). Glow effects for attention-grabbing but not annoying.
- **Key screens/components needed:** Theme selector (Light/Dark/High Contrast), color contrast validation in theme editor.

**#10: Technician Dashboard (Personal KPIs) — Score: 8/10**
- **Source repo(s):** awesome-react (dashboard patterns, KPI cards), code-with-antonio admin dashboard
- **Description:** A personal dashboard showing the technician's own metrics: tickets resolved today, average resolution time, most common issue types, fix success rate, top 5 fixes used. Leaderboard (optional, opt-in) showing team stats.
- **Why this saves tech time:** Gamification and self-tracking. Techs see their own performance and identify areas for improvement. Managers get team metrics.
- **UI/UX approach:** KPI cards at top of dashboard (below system health). Charts for trends over time (daily/weekly/monthly). Leaderboard toggle. All metrics opt-in and anonymous by default.
- **Key screens/components needed:** `TechKPICards`, `PerformanceChart`, `Leaderboard`, `MetricSettings`

---

## Consolidated Priority Matrix

All 50 ideas consolidated and ranked by enterprise value, implementation feasibility, and security:

| Priority | Feature | Score | Effort | Layer | Enterprise Value |
|----------|---------|-------|--------|-------|------------------|
| P0 | Diagnostic Runbook Engine | 10 | M | Rust+PS+React | ★★★★★ |
| P0 | One-Click Health Scan + Fix | 10 | M | Rust+PS+React | ★★★★★ |
| P0 | Command Palette (⌘+K) | 10 | L | React | ★★★★☆ |
| P0 | System Tray + Minimize | 10 | L | Rust(Tauri) | ★★★★☆ |
| P0 | Real-Time Perf Monitor | 10 | M | Rust+React | ★★★★★ |
| P1 | Enterprise Asset Sync | 10 | H | Rust+PS | ★★★★★ |
| P1 | Ticket Workflow Integration | 9 | H | Rust+React | ★★★★★ |
| P1 | Fleet Management / Agents | 9 | H | Rust | ★★★★★ |
| P1 | HTML/PDF Reports | 9 | L | Rust+React | ★★★★☆ |
| P1 | Runbook Scheduler | 9 | M | Rust | ★★★★★ |
| P1 | AD User Management | 9 | M | PS+React | ★★★★★ |
| P1 | KB Integration | 9 | M | Rust+React | ★★★★★ |
| P1 | Session Recording | 10 | H | Rust+React | ★★★★☆ |
| P1 | Intelligent Target Bar | 10 | M | React | ★★★★☆ |
| P1 | Notification Center | 9 | M | React | ★★★★☆ |
| P2 | Compliance Engine | 10 | H | Rust+PS | ★★★★★ |
| P2 | Fleet Audit Logging | 9 | M | Rust | ★★★★★ |
| P2 | Scheduled Remediation | 9 | M | Rust | ★★★★★ |
| P2 | BatchOps (Multi-Target) | 9 | H | Rust+PS | ★★★★★ |
| P2 | CMDB Discovery Sync | 9 | M | Rust+PS | ★★★★★ |
| P2 | Filesystem Watcher | 9 | L | Rust | ★★★☆☆ |
| P2 | Global Hotkeys | 9 | L | Rust(Tauri) | ★★★☆☆ |
| P2 | USB Device Detection | 9 | L | Rust | ★★★★☆ |
| P2 | Clipboard Manager | 8 | M | Rust+React | ★★★☆☆ |
| P2 | Screen Capture + Annotate | 8 | M | Rust+React | ★★★★☆ |
| P2 | Wake-on-LAN | 8 | L | Rust | ★★★★☆ |
| P2 | Credential Manager | 8 | M | Rust | ★★★★☆ |
| P2 | Windows Toast Notifications | 8 | L | Rust | ★★★☆☆ |
| P2 | Checkable Runbook Checklist | 9 | M | React | ★★★★☆ |
| P2 | Split-Pane Layout | 9 | M | React | ★★★★☆ |
| P2 | Live Dashboard Tiles | 9 | M | React | ★★★★☆ |
| P2 | Escalation Workflow | 9 | M | React+Rust | ★★★★★ |
| P2 | Quick Actions Toolbar | 8 | L | React | ★★★☆☆ |
| P2 | Tech KPI Dashboard | 8 | M | React | ★★★☆☆ |
| P3 | Script Repository | 8 | M | Rust+PS | ★★★★☆ |
| P3 | Event Log Intelligence | 8 | M | Rust+PS | ★★★★☆ |
| P3 | BitLocker Management | 8 | M | PS+React | ★★★★☆ |
| P3 | Printer Management | 7 | L | PS+React | ★★★☆☆ |
| P3 | Network Discovery Map | 7 | M | Rust+React | ★★★★☆ |
| P3 | Advanced Data Table | 8 | M | React | ★★★☆☆ |
| P3 | Contextual Action Panel | 8 | M | React | ★★★☆☆ |
| P3 | Themed Report View | 8 | L | React | ★★★★☆ |
| P3 | Theme Studio / Branding | 7 | L | React | ★★★☆☆ |
| P3 | Keyboard Shortcuts Manager | 7 | L | React | ★★★☆☆ |
| P3 | Windows Features Management | 8 | M | PS+React | ★★★★☆ |
| P3 | Network Bandwidth Monitor | 8 | M | Rust | ★★★★☆ |
| P3 | Snapshot Rollback | 8 | M | Rust+PS | ★★★★☆ |
| P3 | Remote Control Integration | 9 | H | Rust | ★★★★★ |
| P3 | Multi-View Layout | 9 | M | React | ★★★☆☆ |
| P3 | Technician Dark Mode | 8 | L | React | ★★★☆☆ |

---

## Immediate Next Steps (Recommended P0 - This Sprint)

These are the highest-ROI features to build first — quick wins that deliver massive value:

1. **Command Palette (⌘+K)** — ~2 hours, pure React, works today. Most visible UX improvement.
2. **System Tray + Minimize-to-Tray** — ~3 hours, pure Tauri v2 API. Makes ShiroScout a "stay resident" tool.
3. **HTML/PDF Report Generator** — ~4 hours. Uses existing html2canvas + Tauri save dialog. Huge value for ticket attachments.
4. **Diagnostic Runbook Engine** — ~1-2 days. Core architecture: runbook definition format (JSON), runbook execution engine (Rust + PS), UI (React checklist). This is the foundation feature that makes everything else possible.

---

## 🦀 6-Phase Native Rust Transition Plan (PS → Crate Migration)

> Strategic roadmap to replace PowerShell subprocess spawns with native Rust crates. Dramatically reduces CPU/memory overhead, eliminates execution policy bypass roadblocks, narrows security surface area.

### Architecture: PS vs Native Rust

| Feature | PowerShell (Current) | Native Rust (Target) | Benefit |
|---------|--------------------|--------------------|---------|
| Local Metrics | `Get-CimInstance`, sysinfo | `windows` crate (WMI/COM, Win32 APIs) | No process spawn, bypassed exec policies |
| Remote Querying | `Get-CimInstance -ComputerName` | WSMan/WinRM crates or raw RPC over SMB | No WinRM config nightmare |
| Active Directory | `Get-ADUser` (RSAT tools required) | `ldap3` crate (direct DC connection) | Works without RSAT installed |
| Credential Encryption | DPAPI via CLI/PowerShell | `ms_data_protection`, `windows::Win32::Security::Cryptography` | Passwords never in shell arg logs |

### Phase 1 — Remote Dashboard & Metrics
- **Shift:** Replace `Get-CimInstance` splatting with `windows` crate COM co-initializer → query WMI via `IWbemServices`
- **Fallback Logic:** Structured error fallback — WMI (RPC/DCOM) → WinRM → port-level diagnostics ("Port 135/445 blocked")
- **Data Minimization:** Collect only what the dashboard needs (enterprise audit compliance)

### Phase 2 — Secure Credential Vault & Profile Picker
- **Shift:** `windows::Win32::Security::Cryptography` (CryptProtectData) for local machine safety
- **Headless/Shared Workstation Fix:** Premium tier — **Application Master Password** (Argon2id key derivation + AES-256-GCM), credentials isolated from Windows user profile
- **Zero-Knowledge Memory:** `secrecy` / `zeroize` crates — plaintext passwords scrubbed from RAM on drop
- **Storage Migration:** DPAPI (local) ↔ Master Password (isolated) ↔ TBD (team shared)

### Phase 3 — Environment Detection & Dev Mode
- **Shift:** `NetGetJoinInformation` Win32 API (instant, safe domain join detection) instead of env string parsing
- **Dev Mode Hardening:** `#[cfg(debug_assertions)]` only; `cargo build --release` strips all backdoor logic
- **Tamper Resistance:** No `.env` or `config.json` to override prod restrictions without cryptographic signature

### Phase 4 — Active Directory Lookup
- **Shift:** `ldap3` crate — direct LDAP/LDAPS (389/636) to DC; no RSAT dependency on technician endpoint
- **LDAPS Enforcement:** Force encrypted LDAP or flag it in audit; unencrypted port 389 fails enterprise audits
- **Audit Logging:** Every AD action (unlock, password reset) logged to native Windows Event Tracing API + local rolling file

### Phase 5 — MFA Handling & Connection Diagnostics
- **Shift:** Native Win32 error code handling (raw 0x80070005, 1326) instead of PS error parsing
- **Smart Error Enum:** Map raw hex codes → crystal-clear remediation steps in React (e.g., "Error 0x80070005: Local Administrator rights missing")
- **MFA-Aware Workflows:** Support for TOTP, WebAuthn, or DUO push before destructive operations

### Phase 6 — Licensing & Monetization
- **Shift:** Asymmetric Ed25519 signatures (cryptographic license) instead of symmetric AES
- **Ed25519 Flow:** Sign license with private key (your company) → verify with public key (shipped in binary); no key extraction possible via reverse-engineering
- **Air-Gapped Ready:** Signed license file with expiration + feature string; no constant phone-home required for Pro tier

### Recommended Crate Stack

| Crate | Purpose |
|-------|---------|
| `windows` / `windows-sys` | Win32 API, WMI, local machine state |
| `ldap3` | Direct AD integration (no RSAT) |
| `zeroize` | Securely clear admin credentials from RAM |
| `secrecy` | Zero-knowledge credential memory management |
| `ring` / `signatory` | Ed25519 license key verification |
| `ms_data_protection` | DPAPI-encrypted credential storage |
| `aes-gcm` | Application Master Password vault encryption |

### Recommended Module Layout

```
src-tauri/src/
├── main.rs
├── backend/
│   ├── ad_ldap.rs       ← ldap3 crate (user lookup, unlock, reset)
│   ├── win_wmi.rs       ← windows crate (local/remote metrics)
│   ├── crypto.rs        ← ms_data_protection / aes-gcm (vault)
│   └── environment.rs   ← Native Win32 domain + context checking
└── commands/            ← Tauri command routers → React
```

---

*End of INSPIRATIONAL-IDEAS.md*
