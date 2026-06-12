# ShiroScout — CLAUDE.md / Agent Guidelines

> "Shiro" (白) = Clean | Clear | Precise. "Scout" = Investigate | Discover | Report.
> A modern Windows 11 desktop app for L1-L2 IT support technicians.

---

## Project Overview

ShiroScout replaces legacy tools (LazyWinAdmin, BatchPatch) with a fast, AI-assisted diagnostic dashboard. Technicians connect to a local or remote Windows PC, diagnose issues, and run PowerShell remediation — all from a single React UI.

**Current phase**: Phase 1 — Workgroup/Standalone PCs (in progress)

---

## Tech Stack

| Layer     | Technology                                                         |
|-----------|--------------------------------------------------------------------|
| Frontend  | React 18 + TypeScript ^6 + Vite (port 1420 dev)                    |
| UI        | MUI v5 + TailwindCSS v4                                             |
| Desktop   | Tauri v2 (Rust backend)                                             |
| Bridge    | PowerShell via Rust `ps.rs` — `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass` |
| Database  | SQLite via `rusqlite` — fix history only                            |
| AI        | Multi-provider LLM (`llm.rs`) — Phase 3                             |
| Linting   | Biome via `ultracite` (`npm run check` / `npm run fix`)            |
| Git hooks | Husky + lint-staged (pre-commit)                                   |

---

## Repository

- **GitHub**: https://github.com/myitscloud-org/shiroscout.git
- **Account**: myitscloud-org
- **Default branch**: main
- **Remote**: origin (HTTPS)
- **gh CLI**: installed and authenticated as myitscloud-org

---

## Key File Map

| File / Directory                          | Role                                                              |
|-------------------------------------------|-------------------------------------------------------------------|
| `src/`                                    | React + Vite frontend (TypeScript)                                 |
| `src/app/`                                | App layout, routing, theme providers                               |
| `src/components/`                         | Reusable UI components                                             |
| `src/features/`                           | Feature modules (dashboard, services, disk, network, event-log, etc.) |
| `src/hooks/`                              | Custom React hooks                                                 |
| `src/lib/`                                | Shared utilities, API wrappers, type helpers                       |
| `src/config/`                             | Frontend configuration constants                                   |
| `src-tauri/src/main.rs`                   | Tauri app entry, ~15 core command handlers (PS, RDP, WoL, LLM, Defender, SFC/DISM, local users) |
| `src-tauri/src/commands.rs`               | System-feature command handlers (~25 commands, delegates to `system.rs`) |
| `src-tauri/src/ps.rs`                     | PowerShell execution wrapper (encoding, timeout, denylist, error handling) |
| `src-tauri/src/system.rs`                 | PowerShell scripts for system info, processes, services, disk, network, events, updates, software, fixes |
| `src-tauri/src/environment.rs`            | Environment detection (domain, OS, VM, hardware)                   |
| `src-tauri/src/history.rs`                | Fix history database (SQLite CRUD, similarity search)              |
| `src-tauri/src/llm.rs`                    | Multi-provider LLM abstraction (OpenAI, Anthropic, OpenRouter, local) |
| `src-tauri/src/config.rs`                 | App configuration loading/saving (config.json in app data dir)     |
| `src-tauri/src/attestation.rs`            | Environment attestation (hardware fingerprint, startup validation) |
| `src-tauri/src/dpapi.rs`                  | Windows DPAPI wrapper for secure credential storage                |
| `src-tauri/src/ps_audit.rs`               | PowerShell command audit logging                                   |
| `src-tauri/src/cmdlet_reference.rs`       | Built-in PowerShell cmdlet reference lookup                        |
| `src-tauri/tauri.conf.json`               | Tauri config (window, CSP, bundle, plugins, ports)                 |
| `src-tauri/capabilities/`                 | Tauri v2 capability permissions                                    |
| `package.json`                            | Frontend dependencies and scripts                                  |
| `vite.config.ts`                          | Vite bundler config                                                |
| `tsconfig.json`                           | TypeScript config                                                  |
| `biome.json`                              | Biome linter/formatter config                                      |

# Project Context

> This file is auto-read by Gemini CLI (as `GEMINI.md`) and Claude Code (as `CLAUDE.md`)
> at the start of every session. It primes the model with the project's stack, structure,
> and rules so it understands the codebase immediately — no pasting required.
>
> **Usage note:** This project uses multiple AI models. DeepSeek (via Cline) does the bulk
> of the coding. Gemini and Claude are brought in as higher-quality "consultants" or to
> directly fix hard problems. When you (the AI reading this) are asked a question, assume
> you are the senior reviewer being consulted on something the primary model got stuck on.

---

## ⛔ TOP RULES — READ FIRST, ALWAYS APPLY

These are non-negotiable standing orders. They override default behavior.

### Versions — STRICT
- **Tauri: v2 ONLY.** Never use v1 APIs or patterns (no `tauri::api::*` v1-style calls).
- **PowerShell: 7.x ONLY.** No Windows PowerShell 5.x cmdlets or syntax.
- Do not use deprecated, removed, or "commonly seen online but outdated" commands.
- If you are unsure whether an API/command is current, **say so — do not guess with an
  older one.** A flagged uncertainty is useful; a silent stale API wastes hours.

### Before changing ANY cross-layer code — MANDATORY
Most bugs live in the seam between layers, not inside one layer. For any problem touching
the PowerShell ↔ Rust ↔ React flow, you MUST read all three before acting:
1. The **React/TS frontend** code for this feature
2. The **Rust backend** command handler for this feature
3. The **PowerShell** being invoked
Only after reading all three: state your diagnosis, THEN make the change.
**Do not propose or apply a fix after reading only one layer.**

---

## Sub-Agent Personas

When dispatching work to sub-agents via `use_subagents`, reference these persona
definitions to craft the appropriate specialist prompt. Each persona has strict
ownership boundaries, rules, and preferred patterns. All personas inherit TOP RULES
from this file. Full persona specs live in `agents/`.

### Orchestrator (Lead) — `agents/01-orchestrator.md`
- **Role:** Project lead — does NOT write production code; breaks tasks into subtasks and delegates to specialists
- **Owns:** Task breakdown, agent assignment, integrating results, enforcing read-all-three for cross-layer changes
- **Rules:** Never write React/Rust/PS directly. Use handoff format: `TO:/TASK:/FILES TO READ FIRST:/CONSTRAINTS:/RETURN:`

### Frontend Developer — `agents/02-frontend-react.md`
- **Role:** React 18 + TypeScript ^6 + Vite + MUI v5 + TailwindCSS v4 specialist
- **Owns:** `src/` directory (all `.tsx`, `.ts` files under `src/app/`, `src/components/`, `src/features/`, `src/hooks/`, `src/lib/`, `src/config/`)
- **Never touches:** `src-tauri/` (Rust), `.ps1` files, PowerShell scripts
- **Rules:** All IPC through `invoke()` wrappers in `src/lib/tauri-commands.ts` — never raw `invoke()`. Theme: always `ss.*` tokens. Export `Component` as named. Every route in error boundary. No `any` without justification. Run `npm run check` + `npm run typecheck` before done.

### Rust Backend Developer — `agents/03-backend-rust.md`
- **Role:** Tauri v2 + Rust specialist
- **Owns:** `src-tauri/` directory (all `.rs` files, `Cargo.toml`, `tauri.conf.json`, `capabilities/`)
- **Never touches:** `src/` (frontend), standalone `.ps1` scripts
- **Rules:** Tauri v2 ONLY. Every command registered in BOTH `invoke_handler` AND `capabilities/`. Return `Result<T, String>` — never `unwrap()`. PS commands must go through `ps::run_ps()`. Destructive ops call `check_authorized()`. Run `cargo check` before done.

### PowerShell Expert — `agents/04-powershell-expert.md`
- **Role:** Windows PowerShell 7.x diagnostic & remediation script author
- **Owns:** `src-tauri/src/system.rs`, `src-tauri/src/ps.rs`, `skills/*.md` (PowerShell skills)
- **Never touches:** `src/` (frontend UI)
- **Rules:** PowerShell 7.x ONLY. Prefer `Get-CimInstance` over `Get-WmiObject`; NEVER `wmic`. Emit `ConvertTo-Json -Compress`. Set UTF-8 encoding explicitly. Use `shell_escape_single()` for user-supplied values. Safety tiers: Tier 1 (auto), Tier 2 (prompt), Tier 3 (double-confirm), Tier 4 (blocked). Timeouts: 10s info, 15s network, 30s general, 60s complex. Output >10MB truncated.

### Debugger / Troubleshooter — `agents/05-debugger.md`
- **Role:** Called when normal fixes fail (stuck 30min–3hr). Accurate diagnosis, not guessing.
- **Owns:** Forming one specific hypothesis, testing with smallest probe, tracking ruled-out causes
- **Rules:** Read ALL three layers before forming theory. Check seams first: arg shape mismatch, encoding, missing permission, stale API. State hypothesis before changing code. If wrong, say so and form next hypothesis.

### Code Reviewer — `agents/06-code-reviewer.md`
- **Role:** Gatekeeper — reviews output before acceptance. Enforces TOP RULES and catches cross-layer mistakes.
- **Owns:** Version compliance check, cross-layer consistency, error handling audit, permissions validation
- **Rules:** Checklist: Tauri v2/PS 7.x compliance, `invoke()` ↔ Rust handler match, return type match, no `unwrap()`, all commands registered AND permitted. Output PASS or CHANGES NEEDED with file/line/fix.

### UI/UX Designer — `agents/07-uiux-designer.md`
- **Role:** Visual and interaction design — works BEFORE Frontend Developer codes
- **Owns:** Design tokens (`ss.*`), component patterns, layout conventions, accessibility (WCAG AA), MUI v5 + TailwindCSS v4 design system
- **Rules:** All colors from `ss.*` tokens. Handoff format: DESIGN SPEC/LAYOUT/TOKENS/STATES/BEHAVIOR/ACCESSIBILITY.

### Architect — `agents/08-architect.md`
- **Role:** High-level system design. Orchestrator MUST consult before any feature spanning all 3 layers.
- **Owns:** Module structure, IPC design, dependency decisions, cross-cutting concerns, design principles
- **Rules:** Layer isolation (PS never called from frontend). Command surface (every operation a named `#[tauri::command]`). Error propagation (`Result<T, String>`). Decisions recorded in decisions log.

### Tester / QA — `agents/09-tester-qa.md`
- **Role:** Write and run tests, verify fixes, report failures with reproduction steps
- **Owns:** Vitest (frontend), cargo test (Rust), manual PS verification, cross-layer test validation
- **Rules:** Tests must cover: happy path, error path, loading/empty/error states, edge cases. Bug report format: BUG/SEVERITY/LAYER/REPRODUCTION/EXPECTED/ACTUAL.

### Security Reviewer — `agents/10-security-reviewer.md`
- **Role:** Audit security boundary — injection prevention, credential safety, attestation, denylist enforcement
- **Owns:** Input validation, Tauri permissions, PS denylist, DPAPI/keyring credential safety, CSP, audit trail
- **Rules:** All user input validated/escaped before PS interpolation. Credentials never in config/logs/env vars. Denylist (Tier 4) enforced before any command execution. Checklist: Input → Permissions → PS Injection → Credentials → CSP → Authorization.

### DevOps / Build Engineer — `agents/11-devops-build.md`
- **Role:** Build pipeline, packaging, release process, CI/CD
- **Owns:** Build scripts, `tauri.conf.json` bundle section, CI config, release artifacts, dependency pinning, Git hooks
- **Rules:** Verify: `npm run typecheck`, `npm run check`, `cargo check`, `npm run build`, `npx tauri build` all pass before merge. Bundle: `.msi` + `.exe`, code signing, icon set.

### Documentation Writer — `agents/12-docs-writer.md`
- **Role:** Keep all project documentation current and synced
- **Owns:** `.clinerules`, `CLAUDE.md`, `GEMINI.md`, `README.md`, `SHIRO-SCOUT.md`, `CHANGELOG.md`, agent persona files
- **Rules:** `.clinerules` is canonical — after any edit, immediately sync to `CLAUDE.md` and `GEMINI.md`. Changelog format: `## [version] - YYYY-MM-DD`. All three rule files must be identical.

### Git Manager — `agents/13-git-manager.md`
- **Role:** Git workflow and GitHub integration — sole interface to `gh` CLI and `git` operations
- **Owns:** Branches, commits, PRs, merges, release tags, `ISSUES_QUEUE.md` check-off
- **Rules:** Branch naming: `feature/`, `fix/`, `chore/`, `security/`. Commits: `<type>: <imperative summary>`. Squash merge to `main`. Never force-push shared branches. Don't commit broken code (run checks first).

---

## What this project is

A Windows desktop application built with Tauri v2. The frontend is React 18 + Vite
(TypeScript ^6). The backend is Rust with Tauri command handlers. PowerShell 7.x
is invoked from Rust via `ps.rs` and results are returned to the frontend as
structured JSON. The app is a diagnostic and remediation dashboard for IT support
technicians managing standalone Windows workstations.

## Project structure

```
/
├── src/                          # React + Vite frontend (TypeScript)
│   ├── main.tsx                  # React entry point
│   ├── app/                      # Layout, routing, theme
│   ├── components/               # Shared UI components
│   ├── features/                 # Feature modules (dashboard, services, disk, network, etc.)
│   ├── hooks/                    # Custom React hooks
│   ├── lib/                      # Utilities, API wrappers, type helpers
│   └── config/                   # Frontend constants
├── src-tauri/                    # Rust backend
│   ├── src/
│   │   ├── main.rs               # Tauri entry point, core commands (PS, RDP, WoL, LLM, Defender, SFC/DISM, local users)
│   │   ├── commands.rs           # System-feature commands (dashboard, processes, services, disk, network, events, GPO, updates, software, fixes)
│   │   ├── ps.rs                 # PowerShell execution wrapper (encoding, timeout, denylist, error handling)
│   │   ├── system.rs             # PowerShell scripts for all system diagnostics and remediation
│   │   ├── environment.rs        # Environment detection (domain, OS, VM, hardware)
│   │   ├── history.rs            # Fix history SQLite database
│   │   ├── llm.rs                # Multi-provider LLM abstraction
│   │   ├── config.rs             # App configuration (config.json)
│   │   ├── attestation.rs        # Environment attestation / hardware fingerprint
│   │   ├── dpapi.rs              # Windows DPAPI credential encryption
│   │   ├── ps_audit.rs           # PowerShell command audit logging
│   │   └── cmdlet_reference.rs   # Built-in PowerShell cmdlet reference
│   ├── capabilities/             # Tauri v2 permission capabilities
│   ├── Cargo.toml
│   └── tauri.conf.json
├── package.json
├── tsconfig.json
├── vite.config.ts
└── biome.json
```

## How the PowerShell ↔ Rust ↔ React flow works

This is the single most error-prone part of the app, so understand it fully before
making changes.

1. React calls a Tauri command via `invoke("command_name", { args })`.
2. The Rust handler in `main.rs` or `commands.rs` receives the call.
   - **Core commands** (PS execution, RDP, WoL, LLM chat, Defender scans, SFC/DISM,
     local user management) are defined in `main.rs`.
   - **System-feature commands** (dashboard, processes, services, disk, network,
     event logs, GPO, Windows Update, software inventory, quick fixes) are defined
     in `commands.rs` and delegate to `system.rs`.
3. `system.rs` builds PowerShell scripts and invokes them through `ps::run_ps()`.
4. `ps.rs` handles: encoding (UTF-8 via `$OutputEncoding`), timeouts, command
   denylist checks, error propagation, and output parsing.
5. PowerShell is invoked as: `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "..."`.
   - Output is serialized as JSON via `ConvertTo-Json -Compress` in the PS script.
6. Rust parses the JSON output and returns a `Result<T, String>` back to the frontend.
7. React receives the resolved value (or catches the error).

**Known gotchas in this flow:**
- PowerShell output encoding (UTF-8 vs UTF-16) can corrupt parsing — `ps.rs` sets `$OutputEncoding = [System.Text.Encoding]::UTF8` explicitly.
- Multi-line / complex PS scripts should use `-EncodedCommand` or a temp `.ps1` file rather than a giant inline `-Command` string.
- Tauri v2 requires the command to be registered in the `invoke_handler` (in `main.rs` or `lib.rs`) AND permitted in `src-tauri/capabilities/`.
- All PowerShell scripts that modify system state go through `system.rs`, never inline in `commands.rs` or the frontend.

## Coding rules / conventions

- TypeScript: prefer explicit types; no `any` unless justified. Use `^6.0.2` features where appropriate.
- Rust: return `Result<T, String>` from commands; never `unwrap()` on anything that can fail at runtime — propagate a readable error string to the frontend instead.
- Rust: use `thiserror` for library error types, `anyhow` for application-level error handling.
- PowerShell: keep scripts in `system.rs` readable; comment any non-obvious cmdlet usage.
- PowerShell: use `ConvertTo-Json -Compress` at the end of scripts for clean output to Rust.
- PowerShell: prefer `Get-CimInstance` over `Get-WmiObject` (deprecated) and never use `wmic`.
- Don't introduce new dependencies without flagging it first.
- Match the existing file/folder structure; don't reorganize without being asked.
- Sensitive operations (user management, WoL, gpupdate, service control, destructive fixes) must pass authorization check via `check_authorized()` which validates the environment attestation.

## Common commands

- `npm run dev` — frontend Vite dev server (port 1420)
- `npx tauri dev` — full Tauri desktop app in dev mode (launches Vite + Rust backend)
- `npx tauri build` — production build
- `npm run build` — frontend production build only (`tsc && vite build`)
- `npm run preview` — preview production Vite build
- `npm run check` — Biome linter check (`biome check src/`)
- `npm run fix` — Biome auto-fix (`biome check --write src/`)
- `npm run typecheck` — TypeScript type checking without emit (`tsc --noEmit`)
- `cargo check` (inside `src-tauri/`) — fast Rust compilation check without full build
- `cargo build` (inside `src-tauri/`) — full Rust compilation

## Dev Tools (Python venv)

The project includes two Python-based developer tools installed in `.venv/`:

### Graphify — Codebase Knowledge Graph

Graphify builds a queryable knowledge graph of the ShiroScout codebase for AI coding
assistants. It parses 28+ languages via tree-sitter ASTs (including Rust, TypeScript,
JavaScript, and PowerShell) and produces a NetworkX graph.

**Build the graph** (AST-only, no API key needed):
```
.venv\Scripts\graphify.exe update . --force
```

**Build with semantic extraction** (requires DEEPSEEK_API_KEY or GEMINI_API_KEY):
```
.venv\Scripts\graphify.exe extract . --backend deepseek
```

**Query the graph** (BFS traversal):
```
.venv\Scripts\graphify.exe query "what connects ps.rs to system.rs?"
```

**Key files:**
- `graphify-out/graph.json` — full knowledge graph (2,746 nodes, 4,258 edges, 214 communities)
- `graphify-out/graph.html` — interactive visualization
- `graphify-out/GRAPH_REPORT.md` — community structure report

**Install agent integration** (for Claude Code):
```
.venv\Scripts\graphify.exe claude install
```

### Headroom — Token Compression Layer

Headroom compresses prompts and conversation context before they reach the LLM,
achieving 60-95% token reduction. It runs as a CLI tool called `max`.

**First-run setup** (choose Anthropic for DeepSeek's Anthropic-compatible API):
```
.venv\Scripts\max.exe
```

**Run as proxy** (drop-in HTTP proxy for LLM calls):
```
.venv\Scripts\max.exe proxy --port 8787
```

**Learning mode** — mines failed sessions and writes corrections to CLAUDE.md/AGENTS.md:
```
.venv\Scripts\max.exe learn
```

**Reinstall with updates:**
```
.venv\Scripts\python.exe -m pip install --upgrade headroom
.venv\Scripts\python.exe -m pip install --upgrade git+https://github.com/safishamsi/graphify.git
```

## When you (the AI) are consulted

- Assume the primary coding model (DeepSeek) is stuck. Read the **actual files** named in
  the question before answering — don't guess at the code.
- Prefer the smallest correct fix over a rewrite.
- If the problem is a stale/incorrect API assumption (common with Tauri v2 and current React),
  say so explicitly and give the current, correct pattern.
- If you change a file directly, state clearly which file(s) and what you changed, so the
  change can be handed back to the primary model cleanly.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
