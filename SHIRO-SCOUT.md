# Shiro Scout 🔍
## Modern Desktop Technician Dashboard
> "Shiro" (白) — Clean | Clear | Precise
> "Scout" — Investigate | Discover | Report

---

## Overview
A modern Windows desktop application for L1-L2 Desktop
Support Technicians. Built with React + Tauri, replacing
legacy tools like LazyWinAdmin with a fast, intelligent,
AI-assisted diagnostic dashboard.

---

## Tech Stack
| Layer      | Technology                          |
|------------|-------------------------------------|
| Frontend   | React 18 + TypeScript               |
| UI         | MUI v5 + Material Dashboard Pro     |
| Desktop    | Tauri v2                            |
| Styling    | Tailwind CSS v4 + shadcn/ui         |
| Scripts    | PowerShell (embedded bridge)        |
| AI         | LLM/RAG integration (Phase 3)       |
| Backend    | Tauri Rust commands                 |

---

## Target Users
- L1-L2 Desktop Support Technicians
- IT Support Staff

## Target Environments
| Phase | Environment              | Status      |
|-------|--------------------------|-------------|
| 1     | Standalone/Workgroup PCs | ✅ Complete |
| 2     | Domain-joined PCs        | ✅ Complete |
| 3     | Remote control sessions  | ✅ Complete |
| 4     | AD/Azure/Intune/SCCM     | ✅ Complete |

---

## Environment Detection Strategy

### Auto-Detection (runs on launch)
- Detects: Domain Joined vs Workgroup
- Detects: Domain name if applicable
- Detects: Network connectivity
- Detects: Available Windows features
- Re-runs on manual refresh

### Tool Availability Rules
| Tool Category    | Workgroup | Domain |
|-----------------|-----------|--------|
| System Info     | ✅        | ✅     |
| Process Manager | ✅        | ✅     |
| Service Manager | ✅        | ✅     |
| Disk Tools      | ✅        | ✅     |
| Local Users     | ✅        | ✅     |
| Network Tools   | ✅        | ✅     |
| Software List   | ✅        | ✅     |
| Startup Manager | ✅        | ✅     |
| Event Viewer    | ✅        | ✅     |
| PowerShell      | ✅        | ✅     |
| Domain Users    | 🔒        | ✅     |
| Group Policy    | 🔒        | ✅     |
| AD Tools        | 🔒        | ✅     |
| Azure AD        | 🔒        | ✅     |
| Intune          | 🔒        | ✅     |
| SCCM            | 🔒        | ✅     |

### UI Behavior for Locked Tools
- Grayed out in sidenav
- Lock icon 🔒 displayed
- Tooltip: "Requires domain-joined PC"
- NOT clickable
- NO manual override (by design)

### Safety Layers
1. Auto-detection sets environment context globally
2. Sidenav items disabled/locked
3. Route-level environment guard
4. Tool-level environment check
5. React error boundary on every tool
6. PowerShell 30-second timeout on all commands

---

## Application Layout

### Navbar (Top)
- Left:   Shiro Scout logo + name
- Center: Target PC input field
          (default: localhost)
          Connection status indicator
- Right:  Environment badge
          (🟢 Domain / 🟡 Workgroup)
          Dark/Light mode toggle
          Session timer

### Sidenav (Left - Collapsible)
```
├── 📊 Dashboard
├── 💻 System
│   ├── System Info
│   ├── Process Manager
│   └── Startup Manager
├── 🔧 Basic Tools
│   ├── Service Manager
│   ├── Disk Tools
│   └── Software Inventory
├── 🔨 Maintenance
│   ├── Disk Cleanup
│   ├── Temp File Cleaner
│   └── Common Fixes
├── 👤 Users
│   ├── Local Users
│   └── 🔒 Domain Users
├── 🌐 Network
│   ├── Network Status
│   ├── Ping Tool
│   ├── DNS Lookup
│   └── Traceroute
├── 📝 Logs & Events
│   ├── Event Viewer
│   ├── Session Log
│   └── Export Reports
├── 🤖 AI Assist
│   ├── Auto-Diagnose
│   ├── Issue History
│   └── Ticket Creator
└── ⚙️ Settings
```

### Main Content Area (Center)
- Changes based on sidenav selection
- Dashboard is default/home view

### Activity Log Bar (Bottom - Collapsible)
- Session-only activity log
- Timestamp + action + result
- Export option
- Clear on session end

---

## Dashboard Home Page

### Row 1 — Status Cards
| Card     | Shows                        |
|----------|------------------------------|
| CPU      | Usage % + model              |
| RAM      | Used/Total GB + usage bar    |
| Disk C:  | Used/Free GB + usage bar     |
| Network  | Status + IP address          |

### Row 2 — Info + Quick Actions
| Left Panel        | Right Panel          |
|-------------------|----------------------|
| Computer name     | Flush DNS            |
| OS version        | Clear Temp Files     |
| Current user      | Restart Print Spooler|
| Uptime            | Copy System Info     |
| CPU model         | Test Internet        |
| RAM total         | Run Full Scan        |

### Row 3 — Events + AI Status
| Left Panel        | Right Panel          |
|-------------------|----------------------|
| Recent events     | AI connection status |
| Error/Warning list| Last scan time       |
| Quick view        | Issues found count   |
|                   | View AI Report btn   |

### Row 4 — Activity Log Bar
- Collapsible bottom panel
- Current session actions
- Timestamps

---

## Color Scheme

### Light Mode
| Element    | Color   | Hex      |
|------------|---------|----------|
| Background | Lt Gray | #F8F9FA  |
| Sidenav    | White   | #FFFFFF  |
| Primary    | Tech Blue| #1A73E8 |
| Success    | Green   | #34A853  |
| Warning    | Yellow  | #FBBC04  |
| Danger     | Red     | #EA4335  |
| Text       | Dk Gray | #202124  |

### Dark Mode
| Element    | Color   | Hex      |
|------------|---------|----------|
| Background | Dk Navy | #1A1A2E  |
| Sidenav    | Dkr Navy| #16213E  |
| Primary    | Lt Blue | #4A9EFF  |
| Success    | Green   | #4CAF50  |
| Warning    | Amber   | #FFC107  |
| Danger     | Red     | #F44336  |
| Text       | Lt Gray | #E8EAED  |

---

## PowerShell Architecture

### Bridge Pattern
```
React UI
  → invoke Tauri command
    → Rust spawns PowerShell
      → PS returns JSON
        → React displays results
```

### Timeout Rules
- All PS commands: 30 second max
- System info: 10 second max
- Network tools: 15 second max
- Returns error object on timeout

### Script Library Location
```
src-tauri/
└── scripts/
    ├── system/
    ├── network/
    ├── services/
    ├── processes/
    ├── disk/
    ├── users/
    ├── software/
    ├── startup/
    ├── eventlogs/
    └── registry/
```

---

## AI Assist Module (Phase 3)

### Capabilities
- Auto-analyze event logs
- Detect common L1/L2 issues
- Suggest fixes
- Auto-run approved L1 fixes
- Require approval for L2 fixes
- Flag L3+ issues for escalation

### Severity Levels
| Level | Action              | Approval  |
|-------|--------------------:|-----------|
| L1    | Auto-fix allowed    | None      |
| L2    | Suggest + confirm   | Tech click|
| L3+   | Flag + ticket only  | Required  |

### Ticket Integration (Phase 3)
- Session log → ZIP export
- Email to helpdesk option
- ServiceNow webhook
- Jira webhook
- Custom webhook support

---

## Session Logging

### Logged Events
- App launch/close
- Environment detection result
- Target PC changes
- Every tool opened
- Every action taken
- PS command results
- Errors encountered
- AI detections

### Export Options
- TXT log file
- CSV export
- ZIP package (log + reports)
- Email send option

---

## Build Phases

### Phase 1 — Workgroup/Standalone ← COMPLETE
- [x] App rename → Shiro Scout
- [x] Dashboard home page UI
- [x] Sidenav with categories
- [x] Navbar with PC field
- [x] Light/Dark mode
- [x] Environment detection
- [x] System Info module
- [x] Network status widget
- [x] Quick Actions panel
- [x] Activity log bar
- [x] Service Manager
- [x] Process Manager
- [x] Disk Tools
- [x] Local User Management
- [x] Software Inventory
- [x] Startup Manager
- [x] Event Log Viewer
- [x] Basic PowerShell runner
- [x] Session log + export

### Phase 2 — Log Triage + RCA Agent Pipeline ← COMPLETE
- [x] Log Triage Agent (triage.rs) — Rust-side noise filtering, PII redaction, event scoring
- [x] RCA Agent (rca.rs) — LLM-powered root cause analysis with structured fix manifest
- [x] Two-agent pipeline: Triage (Rust, no LLM cost) → RCA (LLM-powered)
- [x] Multi-provider LLM integration (Anthropic, OpenAI, DeepSeek, OpenRouter, Ollama, LM Studio)
- [x] Fix History DB (SQLite via history.rs) — query similar past fixes for RCA context
- [x] Known fix mapping: Event IDs → fix IDs (flush_dns, reset_winsock, restart_spooler, chkdsk, etc.)
- [x] L1-L4 severity levels with auto-fix (L1), review (L2), high impact (L3), critical (L4)
- [x] Batch execution with 10-second pause between commands
- [x] Long-running command detection (DISM, SFC, chkdsk, Windows Update skipped in batch mode)
- [x] AI Diagnostics UI with chat-bot interface, RAG, file upload, conversation history
- [x] Tauri commands: rca_quick_scan, rca_deep_scan, rca_analyze
- [x] Domain user management (ad-users.tsx — search, unlock, enable/disable, reset password, properties)
- [x] Group Policy viewer (group-policy.tsx — GPUpdate, GPResult, RSOP, Domain Trust, GPO Analysis, Logon Scripts)
- [x] Full PS console embedded (terminal-console.tsx — interactive PowerShell terminal)
- [x] Device Manager (device-manager.tsx — device listing, enable/disable, driver details)
- [x] File Explorer (file-explorer.tsx — browse files, view properties, delete)
- [x] Installed Software (installed-software.tsx — list, search, uninstall)
- [x] Network Config (network-config.tsx — adapters, DNS, routes, DHCP, WiFi profiles)
- [x] Performance Monitor (perf-monitor.tsx — CPU, RAM, disk, network graphs)
- [x] Registry Browser (registry-browser.tsx — browse, search, edit registry keys)
- [x] Remote Desktop Manager (rdm.tsx — RDP connection manager)
- [x] Scheduled Tasks (scheduled-tasks.tsx — list, run, disable, enable tasks)
- [x] Security Logs (security-logs.tsx — security event viewer with filtering)
- [x] Windows Update (windows-update.tsx — check, install, view update history)
- [x] Remote Service Manager (remote-service-manager.tsx — 782 lines, start/stop/restart, filter/search/auto-refresh)
- [x] Remote Registry Browser (remote-registry.tsx — 955 lines, browse/edit/delete all 5 hives)
- [x] Ticket System Integration (tickets.tsx + tickets.rs — full backend via SMTP/ServiceNow/Jira/Webhooks)

### Phase 3 — AI Assist (Enhanced) ← COMPLETE
- [x] LLM/RAG integration — multi-provider LLM (llm.rs) + cmdlet reference + fix history RAG
- [x] Auto-diagnose engine — two-agent pipeline (Triage → RCA) with structured fix manifests
- [x] Severity classification — L1-L4 levels with auto-fix (L1), review (L2), high impact (L3), critical (L4)
- [x] Auto-fix L1 issues — batch execution with approval workflow for L2+
- [x] Chat-bot interface — polished UI with message bubbles, typing indicator, markdown rendering
- [x] File upload — .evtx, .log, .txt log analysis with AI
- [x] Conversation history — save/load conversations, suggested prompts
- [x] Ticket creation — fully integrated: auto-create on PC connection + send via SMTP/ServiceNow/Jira/Webhook
- [x] ServiceNow/Jira/Custom Webhook integration — send_to_servicenow, send_to_jira, send_webhook Tauri commands + TicketEditor destination selector
- [x] Credential Vault — vault.rs + VaultProvider + encrypted key storage
- [x] Ticket Ops — search, update, close, status, webhook sending
- [x] Playbook Engine — 20 playbooks (10 Diagnostic, 5 Maintenance, 5 Troubleshooting), sequential execution, per-step results
- [x] Template editor + variable resolution for webhook payloads

### Phase 4 — Enterprise ← COMPLETE
- [x] Active Directory module (ad.rs foundation exists, UI complete)
- [x] Azure AD module
- [x] Intune module
- [x] SCCM module
- [x] Multi-tech support

---

## Project File Structure
```
shiro-scout/
├── SHIRO-SCOUT.md          ← this file
├── src/
│   ├── app/
│   ├── features/
│   │   ├── environment/    ← detection
│   │   ├── system-info/
│   │   ├── processes/
│   │   ├── services/
│   │   ├── event-logs/
│   │   ├── network/
│   │   ├── users/
│   │   ├── software/
│   │   ├── startup/
│   │   ├── disk/
│   │   ├── registry/
│   │   ├── powershell/
│   │   ├── ai-assist/
│   │   ├── activity-log/
│   │   └── errors/
│   └── components/
└── src-tauri/
    ├── src/
    │   └── commands/
    └── scripts/
        ├── system/
        ├── network/
        ├── services/
        ├── processes/
        ├── disk/
        ├── users/
        ├── software/
        ├── startup/
        ├── eventlogs/
        └── registry/
```

---

## Decisions Made
- ✅ Auto-detect environment (no manual toggle)
- ✅ Locked tools = grayed out + tooltip
- ✅ No manual domain/workgroup override
- ✅ Light/Dark mode only (no other themes)
- ✅ PS bridge via Tauri commands
- ✅ Session-only logging (no persistence)
- ✅ ZIP export for session logs
- ✅ Collapsible activity log bar

## Open Decisions
- [ ] Sidenav: Always expanded or collapsible?
- [ ] Logo: Icon only or custom design?
- [ ] Target PC field: Remember history?
- [ ] Quick Actions: Final 6 actions?
- [ ] Default dark or light mode on launch?
```

---

## 🚀 Now Answer These Last Questions

Then we start building immediately:

### 1. Sidenav Style?
```
A) Always expanded (wider, always visible)
B) Collapsible (can minimize to icons only)
C) Mini drawer (hover to expand)
```

### 2. Default Theme on Launch?
```
A) Light mode default
B) Dark mode default
C) Follow Windows system theme
```

### 3. Quick Actions — Confirm These 6?
```
1. Flush DNS
2. Clear Temp Files  
3. Restart Print Spooler
4. Copy System Info to Clipboard
5. Test Internet Connection
6. Run Full System Scan
```

### 4. Target PC Field?
```
A) Always defaults to "localhost"
B) Remember last used (session only)
C) Dropdown history (session only)
```

### 5. Logo?
```
A) Use a lucide-react icon 
   (fast, clean, professional)
B) Custom design later
   (start with icon placeholder)

## Reference Tools Analysis

### LazyWinAdmin (2012)
- PowerShell WinForms tool
- Single PC focus
- Strong: inventory, remote tools,
  network info, services, processes
- Weak: no Windows Updates, no
  multi-PC, outdated UI

### BatchPatch
- Multi-PC patch management grid
- Strong: Windows Updates, deployment,
  job queues, ping monitoring,
  custom WMIC commands
- Weak: no software inventory,
  no activity logging, outdated UI

### Shiro Scout Advantage
- Modern React/Tauri UI
- Best features of BOTH tools
- AI-assisted diagnostics (new)
- Dark/Light mode (new)
- Session logging + export (new)
- Phase 2: Multi-PC like BatchPatch
- Phase 3: AI + ticketing (new)

## Critical L1-L2 Features
(From both tools combined)

### Most Used Daily:
1. Ping / connectivity check
2. RDP launch
3. System info snapshot
4. Services - check stopped auto
5. Pending reboot status
6. Who is logged on
7. Event log - recent errors
8. Software inventory
9. Flush DNS
10. Clear temp files
11. Restart common services
12. Remote PowerShell

### L1 Auto-Fix Candidates (AI):
1. Flush DNS
2. Clear temp files
3. Restart print spooler
4. Restart Windows Update service
5. Clear Windows Update cache
6. Re-register DLL files
7. Reset network adapter
8. Enable stopped auto-services

### L2 Approval Required:
1. Registry edits
2. Service startup type changes
3. Remote process termination
4. Software uninstall
5. System restore points
6. Driver updates
7. Group Policy changes

### L3+ Escalate Only:
1. OS reinstall
2. Domain issues
3. Security incidents
4. Hardware failures
5. Data recovery
```

---

## 🚀 Now — Final Questions Before Building UI

With all this info gathered, I have a complete picture. Just a few final questions:

### 1. Computer Grid (Phase 2 Planning)
```
Like BatchPatch's multi-PC grid —
do you want to plan for this in
the UI now even if Phase 2?

A) Yes — design sidenav with
   "Computer Groups" section now
B) No — add it later in Phase 2
```

### 2. Quick Actions Layout
```
I proposed 12 quick actions in 3 rows.
Do you want:
A) All 12 on dashboard
B) Just original 5 (keep it simple)
C) Top 6 most used
```

### 3. WMIC Custom Commands
```
BatchPatch has user-defined WMIC commands.
Should Shiro Scout have a:
A) Built-in WMIC query tool
B) Custom command builder
C) Both
```

### 4. Windows Update Status
```
Even in Phase 1 (workgroup),
should we show:
A) Windows Update status on dashboard
B) Pending reboot status on dashboard
C) Both
D) Neither (Phase 2 only)