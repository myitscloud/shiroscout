# ShiroScout

> **Shiro** (白) = Clean | Clear | Precise. **Scout** = Investigate | Discover | Report.
> A modern Windows 11 desktop diagnostics and remediation tool for IT support teams.

![ShiroScout](ShiroScout.png)

![Rust](https://img.shields.io/badge/edition-2021-orange?logo=rust)
![Tauri](https://img.shields.io/badge/Tauri-2-purple?logo=tauri)
![TypeScript](https://img.shields.io/badge/strict-true-blue?logo=typescript)
![License](https://img.shields.io/badge/license-MIT-green)
[![Build](https://github.com/myitscloud-org/shiroscout/actions/workflows/build.yml/badge.svg)](https://github.com/myitscloud-org/shiroscout/actions/workflows/build.yml)

---

## Purpose

ShiroScout is built for **L1 through L3 helpdesk and desktop support technicians** working in
enterprise-managed Windows 11 environments. It turns raw diagnostic data — event logs, WMI
queries, registry keys, service states, network config — into fast, accurate, actionable
remediation guidance. Instead of jumping between five different MMC snap-ins and PowerShell
windows, technicians get one unified dashboard.

---

## Technology Stack

| Layer              | Technology                                               |
|--------------------|----------------------------------------------------------|
| **Frontend**       | React 18, TypeScript (strict), Vite                      |
| **Desktop Shell**  | Tauri 2 (WebView2-based native window)                   |
| **Backend**        | Rust (native performance, memory-safe system access)      |
| **Windows API**    | windows-rs, COM, WMI, Win32                              |
| **Automation**     | PowerShell 7.x (for remote fallback paths)               |
| **Database**       | SQLite via rusqlite (local fix history, fleet registry)   |
| **Target OS**      | Windows 11 (x64, builds 22000+)                           |

---

## Navbar Menu — Tools & Features Overview

| Menu Item | What It Does |
|-----------|-------------|
| **Dashboard** | Home screen with system overview, connection status, and quick-access cards |
| **System Info** | Hardware, OS, BIOS, installed updates, and environment details — local or remote |
| **Disk Management** | Drive list, partition layout, usage stats, SMART health — local or remote |
| **Network Tools** | Adapter config, IP/subnet/gateway/DNS, port tests, connectivity checks |
| **Services** | Start, stop, restart, or query Windows services — local or remote |
| **Process Manager** | List running processes, CPU/memory usage, kill misbehaving ones |
| **Event Logs** | System, Application, Security logs with filtering and severity classification |
| **Triage** | AI-assisted log analysis: paste or select events, get root-cause hypotheses |
| **RCA (Root Cause Analysis)** | Deep-dive into a triaged issue — correlates events, services, and system state |
| **Fix History** | Audit trail of every remediation action taken, with timestamps and results |
| **SCCM Client** | Query ConfigMgr client health, trigger actions, check update/application status |
| **Active Directory** | Look up users, computers, groups — domain-joined targets |
| **Entra / Intune** | Azure AD join status, dsregcmd diagnostics, Intune compliance state |
| **Group Policy** | gpresult-style RSoP summary: applied policies, winning GPOs |
| **Fleet Manager** | Multi-computer view: health status, scheduled scans, batch commands, playbooks |
| **Security Vault** | DPAPI-encrypted credential storage — unlock once, use across sessions |
| **AI Chat** | Conversational interface for ad-hoc troubleshooting questions |
| **Triage Board** | Escalation ticketing: create, assign, update, track L1–L4 issues |
| **Network Monitor** | Continuous ping monitoring, latency history, connectivity alerts |
| **Batch Ops** | Run PowerShell commands across multiple targets simultaneously |
| **Knowledge Base** | Search built-in PowerShell cmdlet reference for commands and syntax |
| **Session Playback** | Audit trail viewer: replay every action taken during a support session |
| **System Monitor** | Tabbed single-pane view of services, processes, startup, and performance |
| **Log Viewer** | Unified event log viewer with filtering across System/Application/Security |
| **Agent Orchestrator** | Remote Control AI agents: spawn, monitor, terminate autonomous diagnostic agents |
| **ETW Monitor** | Event Tracing for Windows — real-time event provider monitoring |
| **KPI Dashboard** | Key performance indicators: uptime, disk, memory, event log trends |
| **Compliance Engine** | Run compliance checks against configurable baselines |
| **Settings** | Application config, theme (Shiro Horizon), LLM provider setup, vault management |
| **Telemetry Noise Filter** | Pipeline tool: collect NDJSON events, filter by signature baseline, analyze bundles |

---

## Key Design Principles

- **Security-first.** Credentials are encrypted with DPAPI and zeroized on drop. No secrets in
  logs, error messages, or command lines. All process execution uses parameterized arguments —
  never string interpolation.
- **Works offline-first.** All core diagnostics run locally using native Windows APIs. No
  internet connection required for local or domain-joined targets.
- **Remote capable.** Connect to remote machines using WinRM or DCOM (domain) or credential-based
  auth (workgroup). Unified connection input with hostname resolution.
- **Auditable.** Every action is recorded in the session log and exportable as HTML or JSON reports.

---

## Quick Start

1. Download the latest MSI from the **Releases** page.
2. Install on a Windows 11 machine (requires WebView2 — included in Windows 11).
3. Launch **ShiroScout** from the Start Menu or desktop shortcut.
4. Enter a hostname (or leave blank for local machine) and start diagnosing.

### Build from source

```powershell
# Prerequisites: Rust toolchain (x86_64-pc-windows-msvc), Node.js 18+
npm install
cd src-tauri
cargo build --release
cd ..
npm run tauri build
```

---

## Project Status

| Area | Status |
|------|--------|
| Core diagnostics | ✅ Complete — 550+ Rust tests passing |
| Native WMI (no wmic.exe) | ✅ Complete — all 50+ calls replaced |
| PS→Rust migration | ✅ Complete — 74 planned + 130+ extra conversions |
| Remote execution | ✅ Complete — WinRM/DCOM tiered strategy |
| Fleet management | ✅ Complete — CRUD, schedules, health, batch commands |
| AI/LLM integration | ✅ Complete — multi-provider with vault-secured keys |
| DCOM Tier 1 (native) | 🟡 Scaffolded — blocked by windows-rs 0.61 COM bindings |

---

## Contributing

See CONTRIBUTING.md for guidelines. This project follows a multi-agent AI development
workflow — the file AGENTS.md is the team charter. Please read it before submitting changes.

