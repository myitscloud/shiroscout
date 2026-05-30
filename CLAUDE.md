# ShiroScout — CLAUDE.md

> "Shiro" (白) = Clean | Clear | Precise. "Scout" = Investigate | Discover | Report.
> A modern Windows 11 desktop app for L1-L2 IT support technicians.

---

## Project Overview

ShiroScout replaces legacy tools (LazyWinAdmin, BatchPatch) with a fast, AI-assisted diagnostic dashboard. Technicians connect to a local or remote Windows PC, diagnose issues, and run PowerShell remediation — all from a single React UI.

**Current phase**: Phase 1 — Workgroup/Standalone PCs (in progress)

---

## Tech Stack

| Layer     | Technology                                          |
|-----------|-----------------------------------------------------|
| Frontend  | React 18 + TypeScript + Vite (port 1420 dev)        |
| UI        | MUI v5 + TailwindCSS v4                             |
| Desktop   | Tauri v2 (Rust backend)                             |
| Bridge    | PowerShell via Rust `ps.rs` — `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass` |
| Database  | SQLite via `rusqlite` — fix history only            |
| AI        | Multi-provider LLM (`llm.rs`) — Phase 3             |
| Linting   | Biome via `ultracite` (`npm run check` / `npm run fix`) |
| Git hooks | Husky + lint-staged (pre-commit)                    |

---

## Repository

- **GitHub**: https://github.com/myitscloud/shiroscout
- **Account**: myitscloud
- **Default branch**: main
- **Remote**: origin (HTTPS)
- **gh CLI**: installed and authenticated as myitscloud

---

## Key File Map

```
shiroscout/
├── CLAUDE.md                              ← this file
├── SHIRO-SCOUT.md                         ← full product spec
├── src/
│   ├── app/
│   │   ├── router.tsx                     ← all routes (lazy-loaded)
│   │   ├── sidenav.tsx                    ← navigation
│   │   ├── navbar.tsx                     ← top bar (PC target, env badge)
│   │   └── routes/                        ← thin route wrappers (export Component)
│   ├── features/
│   │   ├── shell/
│   │   │   ├── theme.ts                   ← ALL design tokens → ss.*
│   │   │   └── layout.tsx                 ← app shell
│   │   ├── environment/
│   │   │   ├── environment-provider.tsx   ← global env state + Tauri detection
│   │   │   └── use-environment.tsx        ← hook: useEnvironment()
│   │   ├── errors/
│   │   │   ├── error-base.tsx             ← base error boundary
│   │   │   └── app-error.tsx              ← error display component
│   │   ├── dashboard/dashboard.tsx
│   │   ├── quick-fixes/quick-fixes.tsx    ← PS one-click remediation
│   │   ├── users/users.tsx                ← local user management (mocked)
│   │   ├── security-logs/security-logs.tsx
│   │   ├── app-logs/log-pages.tsx         ← ApplicationLogs, NetworkLogs, ExportLogs
│   │   └── network/network.tsx
│   └── lib/
│       └── tauri-commands.ts              ← typed invoke() wrappers
└── src-tauri/src/
    ├── main.rs                            ← Tauri entry + ALL command registrations
    ├── ps.rs                              ← PowerShell bridge (run_local, run_remote, ping_host)
    ├── environment.rs                     ← env/NIC detection (detect_environment)
    ├── history.rs                         ← SQLite fix history DB
    └── llm.rs                             ← LLM provider abstraction
```

---

## Dev Commands

```bash
# Dev server (Vite frontend only — fast iteration)
npm run dev

# Dev server with Tauri (full desktop app)
npm run tauri dev

# Type check + lint
npm run check

# Auto-fix lint
npm run fix

# Production build
npm run tauri build

# Rust type check (from shiroscout/)
cd src-tauri && cargo check

# Rust format
cd src-tauri && cargo fmt
```

---

## Architecture Patterns

### Tauri IPC (the golden path)
```
React → invoke("command_name", { args }) → Rust fn → powershell.exe → result → React
```
All PowerShell runs through `ps.rs`. Never spawn PowerShell from the frontend directly.

### Route Pattern
Every route file is a thin wrapper — the real component lives in `features/`:
```tsx
// src/app/routes/example.tsx
import { MyFeature } from "@/features/my-feature/my-feature";
export function Component() { return <MyFeature />; }
```
The router uses `lazy: () => import("@/app/routes/example")` — always export `Component` (named, not default).

### Theme Pattern
**All** styling uses the `ss` token object. Never hardcode colors.
```tsx
import { ss } from "@/features/shell/theme";
style={{ color: ss.textPrimary, background: ss.bgSurface, border: `1px solid ${ss.border}` }}
```
Key tokens: `bgBase`, `bgSurface`, `bgRaised`, `bgActive`, `textPrimary`, `textSecondary`, `textMuted`, `accentBlue`, `border`, `borderSubtle`, `badgeOk/Warn/Err/Info/Purple` (+ `Bg` variants), `ledGreen/Yellow/Red`, `fontUI`, `fontMono`

### Environment Hook
```tsx
const { env, pcName, addLog, recheck } = useEnvironment();
// env.envType:   "checking" | "workgroup" | "domain" | "azure"
// env.sccm:      "checking" | "missing" | "stopped" | "running"
// env.online:    "checking" | "offline" | "slow" | "online"
// env.domainName: string
// env.latency:   number (ms)
// addLog(type, message): logs to activity bar
// recheck(): re-runs environment detection
```

### Adding a New Tauri Command
1. Write the async fn in `src-tauri/src/main.rs` (or a new `mod` file)
2. Add `#[tauri::command]` attribute
3. Register it in `tauri::generate_handler![...]` in `main()`
4. Add a typed wrapper in `src/lib/tauri-commands.ts`
5. Call via `invoke("command_name", { args })` in React

### PowerShell Commands
- Local: `run_local(cmd, timeout_secs)` in ps.rs
- Remote: `run_remote(cmd, target_hostname, timeout_secs)` — wraps in `Invoke-Command`
- Always use `-ErrorAction SilentlyContinue` to avoid PS errors crashing the bridge
- Return structured data as `ConvertTo-Json -Compress` when possible
- Default timeout: 30s general, 10s system info, 15s network

---

## Known Issues (Must Fix)

| # | Issue | Location | Severity | Status |
|---|-------|----------|----------|--------|
| 1 | Pages crash: Security, AppLogs, NetworkLogs, ExportLogs | `security-logs.tsx`, `log-pages.tsx` | High | ✅ Fixed PR #79 |
| 2 | NIC detection picks wrong adapter with Hyper-V | `environment.rs:gather_network_info` | High | ✅ Fixed PR #82 |
| 3 | ICMP ping blocked by firewalls → false Offline | `ps.rs:ping_host` | High | ✅ Fixed PR #82 |
| 4 | All Users page actions are mocked (no real PS invoke) | `users.tsx` | Medium | ✅ Fixed PRs #78 #84 |
| 5 | Text selection disabled in WebView | Global CSS | Medium | ✅ Fixed PR #78 |
| 6 | Dashboard header "Dashboard" text barely visible | `dashboard.tsx:169` | Low | ✅ Fixed PR #78 |
| 7 | React key prop on `<tr>` inside fragment (should be on Fragment) | `security-logs.tsx:259` | Low | ✅ Fixed PR #79 |

---

## Environment / Tool Lock Rules

| Feature | Workgroup | Domain | Azure AD |
|---------|-----------|--------|----------|
| System Info, Processes, Services, Disk | ✅ | ✅ | ✅ |
| Local Users, Software, Startup | ✅ | ✅ | ✅ |
| Network, Event Logs, Quick Fixes | ✅ | ✅ | ✅ |
| Group Policy tools | 🔒 | ✅ | 🔒 |
| AD Users / Domain tools | 🔒 | ✅ | ✅ |
| SCCM features | 🔒 | ✅ (if CcmExec running) | 🔒 |

Locked = grayed out in sidenav + buttons disabled + lock icon shown.

---

## GitHub Workflow

- **Branch naming**: `feature/short-desc`, `fix/short-desc`, `chore/short-desc`
- **Commit style**: Imperative present tense — `Add NIC scoring logic`, `Fix React key on fragment`
- **PRs**: Use `gh pr create` — session auto-links to PR number
- **Resume from PR**: `claude --from-pr <number>`
- **PR descriptions**: Summary + test plan + risk callouts

---

## Agent Team

| Agent | Role | Owns |
|-------|------|------|
| `lead` | Senior Dev Manager — delegates only, no coding | All coordination + GitHub comms |
| `frontend-agent` | React/TS/MUI developer | `src/` |
| `rust-agent` | Rust/Tauri/PS developer | `src-tauri/src/` |
| `pr-agent` | GitHub PR lifecycle | gh CLI, PR creation/update/close |
| `reviewer` | Code reviewer | Diffs, inline PR comments |
| `test-writer` | Test generation | Tests for both frontend and Rust |
| `netsec-agent` | Network & App Security auditor | IPC boundary, PS injection, credential handling, CSP, enterprise hardening, supply chain |
| `ai-llm-agent` | AI/LLM integration specialist | TriageOS-Engine system prompt, deterministic fix library, approval workflow, audit trail, token management, PII scrubbing |
| `ux-designer` | UX/UI Designer | Visual design, layout, interaction patterns, accessibility |
| `powershell-agent` | Windows PowerShell SME | All PS scripts — diagnostics, remediation, CIM/WMI, networking, security hardening |

**Invoke agents**: `use a subagent` or `ask the frontend-agent to...`

**netsec-agent triggers**: Any PR touching `src-tauri/src/`, new `#[tauri::command]`, new `invoke()` in `tauri-commands.ts`, PS command with variable interpolation, `llm.rs`/keychain changes. Full spec: `.claude/agents/netsec-agent.md`

**ai-llm-agent triggers**: Any PR touching `src-tauri/src/llm.rs`, `ai_analyze_session`, `ai_chat`, fix library scripts, triage UI components, or LLM system prompt changes. Full spec: `.claude/agents/ai-llm-agent.md`

---

## Multi-Agent Orchestration

> Full spec: `.claude/agents/orchestration.md`

### Hub-and-Spoke Pattern (required for teams of 3+ agents)

```
User ──► Lead agent ──► frontend-agent (isolated)
                   ├──► rust-agent     (isolated)
                   ├──► pr-agent       (isolated)
                   └──► [others]       (isolated)
```

**Never** route all agent completions back to the main chat. Each agent runs in its own isolated API session. The `lead` agent is the only hub — it dispatches work, collects results, and reports a single summary to the main conversation. This prevents the main context from being flooded by 12 agents' raw output and hitting token limits in ~2 hours.

### Model Selection

| Task type | Model | Examples |
|-----------|-------|---------|
| **Haiku** | Routine, fast | Rebase, lint fix, format, one-file patch, test scaffolding, simple diffs |
| **Sonnet** | Complex | Feature implementation, multi-file refactors, architecture, orchestration |

Always specify `model: "haiku"` when spawning agents for mechanical tasks.

### Agent Prompt Rules

1. **Output only** — add to every sub-agent system prompt:
   > "Output unified diffs or JSON only. No commentary, no explanations, no summaries."
2. **Files on demand** — use `Grep`/`Glob` first; `Read` only the specific files needed. Never dump whole directories into context.
3. **One task per session** — stateless invocation: system prompt + task + relevant files → output → session ends.
4. **Isolated worktrees** — use `isolation: "worktree"` for agents that write code, so branches never collide.

### Session State Recovery

Before a session ends, save state:
```
memory/session-state-YYYY-MM-DD.md  ← what was done, PRs open/merged, agents running, pending work
```
Next session: read that file + `gh pr list` + `git log --oneline -10` to reconstruct context in under 2 minutes.

---

## Important Constraints

- **Live PowerShell**: Commands execute for real. Dev work should be done on the Hyper-V VM, not the host machine.
- **VM migration**: Hostname will change when moving to Hyper-V VM — app reads hostname via `$env:COMPUTERNAME` dynamically, no hardcoded hostnames in code.
- **No mock data in production paths**: Mock data (INITIAL_USERS, SECURITY_EVENTS, etc.) must be replaced with real Tauri invoke calls before features are considered complete.
- **Error boundaries**: Every route should be wrapped in an error boundary. Crashes should show a recovery UI, not a blank screen.
- **Biome strict**: The linter is strict. Run `npm run check` before committing. Run `npm run fix` to auto-resolve.

---

## PowerShell Modernization Rules

> **Scope**: All PowerShell code in `src-tauri/src/`, all PS scripts in `scripts/`, and all AI-generated remediation steps (Rust system prompt). These rules are shared between the `powershell-agent`, `ai-llm-agent`, and `rust-agent`.

### Timeout Policy
- **Global default**: 1 hour (3600 seconds). Technicians choose which commands to run last; long-running operations are acceptable.
- **Default timeout**: 1 hour in `runPs()` Rust backend (was 60s).
- **Acknowledge context**: Desktop support techs may run commands that take 10-60+ minutes (e.g., DISM, SFC, chkdsk /r, Windows Update). Do not artificially limit command execution time.

### Deprecated Commands — STRICTLY PROHIBITED

| Deprecated | Replacement | Notes |
|-----------|-------------|-------|
| `wmic` | `Get-CimInstance` | Removed in Windows 11 24H2+ |
| `Get-WmiObject` | `Get-CimInstance` | Legacy DCOM, deprecated since PS 3.0 |
| `Register-WmiEvent` | `Register-CimIndicationEvent` | CIM-based eventing |
| `winmgmt` queries | `Get-CimInstance` | Use CIM cmdlets instead |

### Mandatory Modern Cmdlets

| Category | Legacy (NEVER) | Modern (ALWAYS) |
|----------|---------------|-----------------|
| Disk info | `wmic logicaldisk get` | `Get-CimInstance -ClassName Win32_LogicalDisk` |
| CPU info | `wmic cpu get` | `Get-CimInstance -ClassName Win32_Processor` |
| OS info | `wmic os get` | `Get-CimInstance -ClassName Win32_OperatingSystem` |
| Services | `wmic service where "..." call startservice` | `Get-CimInstance -ClassName Win32_Service` then `Invoke-CimMethod -MethodName StartService` — or `Start-Service` |
| Processes | `wmic process get` | `Get-CimInstance -ClassName Win32_Process` — or `Stop-Process` for termination |
| Network | `wmic nicconfig` | `Test-NetConnection` / `Get-NetAdapter` |
| Registry | `wmic reg` | `Set-ItemProperty` / `Get-ItemProperty` (PS registry provider) |

### PowerShell Version Assumptions

- Assume **PowerShell 5.1+** minimum (`Get-CimInstance` available)
- Prefer **PowerShell 7+** patterns when possible (`pwsh.exe`)
- Check version when needed: `$PSVersionTable.PSVersion`
- All PS commands execute via `ps.rs` which uses `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass`

### General PowerShell Standards

- Use `-ErrorAction SilentlyContinue` to prevent crashes
- Return structured data as `ConvertTo-Json -Compress` when possible
- Prefer native PowerShell cmdlets over legacy executables
- Global default timeout: 1 hour (3600 seconds) — no command is artificially limited
- All variable interpolation into PS commands must use single-quote escaping (`shell_escape_single` in Rust / `'val'` with `''` for embedded quotes)
- Reference: `src-tauri/src/powershell-commands-reference.txt` (100 recommended PS7 cmdlets)

### AI LLM System Prompt Alignment

The Rust system prompt in `src-tauri/src/main.rs` (function `ai_analyze_session`) enforces these same rules for LLM-generated remediation steps. Any AI output containing `wmic` or `Get-WmiObject` is flagged as `ERROR` by the frontend post-processing filter and will not auto-execute. Keep both the agent rules and the AI system prompt synchronized.

### Audit Checklist (per PS command or script)

- [ ] No `wmic` anywhere
- [ ] No `Get-WmiObject` anywhere
- [ ] Uses `Get-CimInstance` for WMI/Win32 queries
- [ ] Uses native PS cmdlets where available
- [ ] Syntactically valid (balanced quotes, braces, parens)
- [ ] No pipe continuation at end of line (incomplete command)
- [ ] No parenthetical notes or tips appended to commands (return ONLY the exact command)
- [ ] No GLOBALROOT device paths — use actual drive letters (C:, D:, etc.) for chkdsk/disk commands
