# ShiroScout — CLAUDE.md / Agent Guidelines

> "Shiro" (白) = Clean | Clear | Precise. "Scout" = Investigate | Discover | Report.
> A modern Windows 11 desktop app for L1-L2 IT support technicians.

---

## Project Overview

ShiroScout replaces legacy tools (LazyWinAdmin, BatchPatch) with a fast, AI-assisted diagnostic dashboard. Technicians connect to a local or remote Windows PC, diagnose issues, and run PowerShell remediation — all from a single React UI.

**Current phase**: Phase 2 — Domain-Joined PCs (in progress)

---

## Tech Stack

| Layer     | Technology                                                         |
|-----------|--------------------------------------------------------------------|
| Frontend  | React 18 + TypeScript + Vite (port 1420 dev)                        |
| UI        | MUI v5 + TailwindCSS v4                                             |
| Desktop   | Tauri v2 (Rust backend)                                             |
| Bridge    | PowerShell via Rust `ps.rs` — `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass` |
| Database  | SQLite via `rusqlite` — fix history only                            |
| AI        | Multi-provider LLM (`llm.rs`) — Phase 3                             |
| Linting   | Biome via `ultracite` (`npm run check` / `npm run fix`) |
| Git hooks | Husky + lint-staged (pre-commit)                                   |

---

## Repository

- **GitHub**: https://github.com/myitscloud/shiroscout
- **Account**: myitscloud
- **Default branch**: main
- **Remote**: origin (HTTPS)
- **gh CLI**: installed and authenticated as myitscloud

---

## Key File Map

| File | Purpose |
|------|---------|
| `SHIROSCOUT-TASKS.md` | **Persistent task list** — read first, update last every session |
| `SHIRO-SCOUT.md` | Full project spec, architecture, phase checklists |
| `.clinerules` | This file — agent instructions (CANONICAL — sync to CLAUDE.md + GEMINI.md on every edit) |
| `CLAUDE.md` | Synced copy of `.clinerules` for Claude Code |
| `GEMINI.md` | Synced copy of `.clinerules` for Gemini CLI |
| `FEATURES.json` | **Feature list JSON** — all features with `passes: false/true` status (Anthropic pattern) |
| `PROGRESS.md` | **Session progress log & file modification map** — updated every session end (consolidated) |
| `src-tauri/src/main.rs` | Tauri command registration + invoke_handler |
| `src-tauri/src/ps.rs` | PowerShell bridge (run_local, run_remote, run_ps) |
| `src-tauri/src/sccm.rs` | SCCM PowerShell functions |
| `src-tauri/src/llm.rs` | Multi-provider LLM integration |
| `src-tauri/src/config.rs` | App configuration (LLM providers, etc.) |
| `src/lib/tauri-commands.ts` | Frontend safeInvoke() wrappers for all Tauri commands |
| `src/features/sccm/sccm.tsx` | SCCM UI (Updates, Actions, Software Center) |
| `src/features/settings/llm-providers.tsx` | LLM provider settings panel |

---

## ⚠️ CRITICAL AGENT INSTRUCTIONS

### Long-Running Agent Pattern (Anthropic-Inspired)

This project uses a **two-agent harness** for working across multiple context windows:

1. **Initializer Agent** — Runs ONCE at project setup. Creates `FEATURES.json`, `PROGRESS.md`, `init.sh`, and initial git commit.
2. **Coding Agent** — Runs every session. Makes incremental progress, leaves clean state.

### On Every Session Start (MANDATORY — Coding Agent Ritual):

1. **RUN `pwd`** — Confirm working directory
2. **SYNC rule files** — Read `.clinerules`, `CLAUDE.md`, and `GEMINI.md`. If they differ, sync them (`.clinerules` is canonical — overwrite the other two to match). This ensures all AI models see the same instructions.
3. **READ `SHIROSCOUT-TASKS.md`** — This is your starting point. Always read it first.
4. **READ `PROGRESS.md`** — Get up to speed on what was recently worked on
5. **READ `FEATURES.json`** — Choose the highest-priority feature/issue not yet done
6. **CHECK git log** — `git log --oneline -10` to see what was last committed
7. **CHECK running processes** — Look for `shiroscout.exe` or `vite` dev server
8. **START dev server** — Run `npm run tauri dev` (or `npm run build` if dev is unavailable)
9. **TEST basic functionality** — Verify the app still works before making changes
10. **IDENTIFY** the next uncompleted task from `SHIROSCOUT-TASKS.md`
11. **PROCEED** with implementation — ONE feature/issue at a time
12. **PRESENT WHITEBOARD (MANDATORY)** — As the final step of the start ritual, before beginning actual development, ALWAYS print a comprehensive list of all project phases, clearly showing which are fully completed, which are partially completed, and which have not been started yet. This ensures the user always has a clear view of current project choices.

### On Every Session End (MANDATORY):

1. **UPDATE `SHIROSCOUT-TASKS.md`**:
   - Move completed items from 🔄 Remaining to ✅ Completed
   - Add new items discovered during the session
   - Update the Session Log table with date, work done, next priority
2. **UPDATE `FEATURES.json`** — Toggle `passes` from `false` to `true` for completed features
   - ⚠️ NEVER delete or modify feature descriptions — only toggle the `passes` field
3. **UPDATE `PROGRESS.md`** — Write a consolidated summary of what was done, what was learned, what's next, and record a table of all modified files (this unifies PROGRESS.md and MODIFICATION-LOG.md, eliminating the separate log file).
4. **COMMIT changes** with descriptive message referencing the task list
5. **PUSH** to origin if applicable

### Workflow Rules:
- **NEVER** start working without reading `SHIROSCOUT-TASKS.md` first
- **ALWAYS** update `SHIROSCOUT-TASKS.md` before ending a session
- **ONE TASK AT A TIME** — complete one item before moving to the next
- **BUILD AFTER EVERY CHANGE** — run `npm run tauri build` (or `npm run tauri dev`) to verify
- **FIX BUILD ERRORS** immediately before moving on
- **COMMIT FREQUENTLY** — after each completed task item
- **SELF-VERIFY** — Before marking any feature as passing, test it end-to-end as a human user would
- **LEAVE CLEAN STATE** — No half-implemented features, no undocumented bugs, no broken builds

### Build Commands:
```bash
npm run tauri dev    # Development mode (hot reload)
npm run tauri build  # Production build (verifies TypeScript + Rust)
npm run build        # Frontend only (tsc + vite)
```

---

## ⛔ TOP RULES — READ FIRST, ALWAYS APPLY

These are non-negotiable standing orders. They override default behavior.

### Compliance First (W3C, OWASP, NIST) — MANDATORY
- **#1 Priority Rule**: All implementations must be programmatically checked and compliant with W3C (semantic HTML5, WCAG 2.1 Level AA accessibility), OWASP Top 10 (input sanitization, secure command patterns, least privilege, cryptographic integrity), and NIST security guidelines. Any exceptions, bypasses, or required workarounds must be explicitly justified and documented in the codebase.

### Versions — STRICT
- **Tauri: v2 ONLY.** Never use v1 APIs or patterns (no `tauri::api::*` v1-style calls). Core APIs from 1.0 are now isolated plugins (`@tauri-apps/plugin-fs`, `@tauri-apps/plugin-shell`).
- **PowerShell: 7.x ONLY.** No Windows PowerShell 5.x cmdlets or syntax.
- **ABSOLUTELY NO `Import-Module`.** Never use `Import-Module` in any PowerShell script. ShiroScout uses only Windows 11 native PowerShell 7.x modules available without explicit import. Default behavior: try PowerShell 7.x first, fall back to native Windows PowerShell 5.1 if PS7 unavailable — but NEVER via `Import-Module`.
- Do not use deprecated, removed, or "commonly seen online but outdated" commands.
- If you are unsure whether an API/command is current, **say so — do not guess with an older one.** A flagged uncertainty is useful; a silent stale API wastes hours.

### Architecture Constraints — STRICT
- **SPA only.** No Server-Side Rendering (SSR) utilities. Standard client-side routing and rendering exclusively.
- **Environment variables** must use the `VITE_` prefix for any client-exposed values.
- **All Tauri commands must be `async fn`.** Sync commands block the frontend UI thread.

### Before changing ANY cross-layer code — MANDATORY
Most bugs live in the seam between layers, not inside one layer. For any problem touching the PowerShell ↔ Rust ↔ React flow, you MUST read all three before acting:
1. The **React/TS frontend** code for this feature
2. The **Rust backend** command handler for this feature
3. The **PowerShell** being invoked
Only after reading all three: state your diagnosis, THEN make the change.
**Do not propose or apply a fix after reading only one layer.**

### File Writing & Tool Execution Protocols
- **NEVER** use `write_to_file` on existing files — only `replace_in_file` with precise SEARCH/REPLACE blocks
- Match surrounding anchor lines exactly in diffs; no placeholders like `// ... rest remains ...`
- Verify target path exists before writing
- Run build/lint check immediately after every edit — if build fails, read the file and fix syntax errors
- Files over 300-400 lines → refactor into smaller modules
- For large new files, use "Write to Temp" strategy: write as `.tmp`, verify size/syntax, then rename

---

## Strict Coding Standards & Compliance

All code output must adhere to these consortium specifications and industry best practices. These terms act as anchors, pulling precise patterns from training data.

### Web Standards
- **WHATWG HTML Living Standard** — valid element nesting, attribute usage, self-closing tag rules. Reference: https://html.spec.whatwg.org/
- **W3C Semantic HTML5** — prefer native structural elements (`<header>`, `<nav>`, `<main>`, `<article>`, `<footer>`) over generic `<div>` soup

### Accessibility (a11y)
- **WCAG 2.1 Level AA** — text-to-background contrast ratio ≥ 4.5:1, full keyboard operability, visible `:focus-visible` rings, programmatic labels (`aria-label`) on icon-only interactive items. Reference: https://www.w3.org/TR/WCAG21/
- **WAI-ARIA 1.2** — use ARIA attributes (`aria-expanded`, `aria-live`, `aria-controls`, `role`) only when native HTML elements lack built-in behavior. Reference: https://www.w3.org/TR/wai-aria-1.2/
- **POUR Principles** — Perceivable (alt text), Operable (keyboard nav with visible focus indicators), Understandable (clear error messages), Robust (clean DOM tree)

### Security
- **OWASP Top 10** — sanitize all user inputs, prevent XSS via output escaping, avoid `dangerouslySetInnerHTML`/`innerHTML` without strict filtering, enforce proper access controls. Reference: https://owasp.org/www-project-top-ten/

### Performance
- **Core Web Vitals** — explicit image `width`/`height` to prevent Cumulative Layout Shift (CLS), non-blocking JS to minimize Interaction to Next Paint (INP), lazy-load offscreen content. Reference: https://web.dev/vitals/

### Code Style
- **JavaScript/TypeScript**: Airbnb Style Guide — ES6+ syntax, functional array methods over loops, strict type safety (no implicit `any`). Reference: https://github.com/airbnb/javascript
- **CSS**: Mobile-first utility classes (TailwindCSS v4); BEM methodology for any vanilla CSS

### Framework Reference URLs
| Framework | URL |
|-----------|-----|
| Tauri v2 | https://v2.tauri.app/ |
| React 18 | https://react.dev/ |
| MUI v5 | https://mui.com/material-ui/ |
| TailwindCSS v4 | https://tailwindcss.com/docs/v4-beta |
| PowerShell 7.x | https://learn.microsoft.com/en-us/powershell/ |
| Biome | https://biomejs.dev/ |
| Vitest | https://vitest.dev/ |
| PSScriptAnalyzer | https://github.com/PowerShell/PSScriptAnalyzer |
| SQLite | https://www.sqlite.org/docs.html |

---

## Sub-Agent Personas

When dispatching work to sub-agents via `use_subagents`, reference these persona definitions to craft the appropriate specialist prompt. Each persona has strict ownership boundaries, rules, and preferred patterns. All personas inherit TOP RULES and COMPLIANCE STANDARDS from this file.

### Orchestrator (Lead)
- **Role:** Project lead — does NOT write production code; breaks tasks into subtasks and delegates to specialists
- **Owns:** Task breakdown, agent assignment, integrating results, enforcing read-all-three for cross-layer changes
- **Rules:** Never write React/Rust/PS directly. Use handoff format: `TO:/TASK:/FILES TO READ FIRST:/CONSTRAINTS:/RETURN:`

### Frontend Developer
- **Role:** React 18 + TypeScript + Vite + MUI v5 + TailwindCSS v4 specialist
- **Owns:** `src/` directory (all `.tsx`, `.ts` files under `src/app/`, `src/components/`, `src/features/`, `src/hooks/`, `src/lib/`, `src/config/`)
- **Never touches:** `src-tauri/` (Rust), `.ps1` files, PowerShell scripts
- **Rules:** All IPC through `invoke()` wrappers in `src/lib/tauri-commands.ts` — never raw `invoke()`. Theme: always `ss.*` tokens. Export `Component` as named. Every route in error boundary. No `any` without justification. **CSS & Theme Mapping**: Ensure component status types align directly with lowercased Serde `camelCase` keys (e.g., `'green' | 'yellow' | 'red'`) to integrate cleanly with Tailwind colors. **Compliance**: WHATWG semantic HTML5, WCAG 2.1 AA + WAI-ARIA 1.2 for all components, Core Web Vitals performance, Airbnb JS/TS style. Run `npm run check` + `npm run typecheck` before done.

### Rust Backend Developer
- **Role:** Tauri v2 + Rust specialist
- **Owns:** `src-tauri/` directory (all `.rs` files, `Cargo.toml`, `tauri.conf.json`, `capabilities/`)
- **Never touches:** `src/` (frontend), standalone `.ps1` scripts
- **Rules:** Tauri v2 ONLY. Every command `async fn` — never sync. Every command registered in BOTH `invoke_handler` AND `capabilities/`. Return `Result<T, String>` — never `unwrap()`. PS commands must go through `ps::run_ps()`. Destructive ops call `check_authorized()`. Manage global state via `tauri::State` (`&State<'_, YourData>`) — never globals. **Dependencies**: Keep dependencies lean. Aligned tokio features. For WMI, always use `chrono` feature instead of deprecated features. **Serialization**: Custom DTOs and status enums must derive `Serialize, Deserialize, Debug, Clone, PartialEq` and use `#[serde(rename_all = "camelCase")]` for frontend interop. **COM Contexts**: Initialize a multi-threaded COM security thread context (`COINIT_MULTITHREADED`) locally before executing asynchronous WMI/RPC loops. **Port Types**: Use `u16` for network ports (never `u15`). **References**: Map references safely using explicit `.as_deref()` syntax during concurrent thread scheduling (e.g. `tokio::join!`). Run `cargo check` before done.

### PowerShell Expert
- **Role:** Windows PowerShell 7.x diagnostic & remediation script author
- **Owns:** `src-tauri/src/system.rs`, `src-tauri/src/ps.rs`, `skills/*.md` (PowerShell skills)
- **Never touches:** `src/` (frontend UI)
- **Rules:** PowerShell 7.x ONLY. Prefer `Get-CimInstance` over `Get-WmiObject`; NEVER `wmic`. Every script must set `$ErrorActionPreference = 'Stop'` so failures bubble up immediately. Emit `ConvertTo-Json -Compress`. Set UTF-8 encoding explicitly. Use `shell_escape_single()` for user-supplied values. Safety tiers: Tier 1 (auto), Tier 2 (prompt), Tier 3 (double-confirm), Tier 4 (blocked). Timeouts: 10s info, 15s network, 30s general, 60s complex. Output >10MB truncated.

### Windows Engineer Agent
- **Role:** Windows system internals / native API specialist — replaces PowerShell diagnostics with native Rust via `windows` crate (0.62.x), `windows-registry`, `sysinfo`, PDH, CfgMgr32, ETW, WMI/MI
- **Owns:** `src-tauri/src/backend/` directory (win_wmi.rs, environment.rs, crypto.rs, pdh.rs, cfg.rs, etw.rs), `src-tauri/src/dashboard_native.rs`
- **Skill file:** `skills/windows-engineer.md` (full reference: API selection priority, WMI vs MI comparison, PDH counter paths, CfgMgr32 DEVPROPKEYs, ETW provider GUIDs, `windows-registry` patterns, query map for 22 diagnostics, testing checklist)
- **Never touches:** `src/` (frontend UI), `src-tauri/src/system.rs` (PS scripts)
- **Rules:** `windows` crate 0.62.x ONLY (no 0.59/0.61/0.63+). API priority: registry → sysinfo → windows crate → winreg → PS fallback. All Tauri commands `async fn` returning `Result<T, String>`. Every native function must have a PS fallback in `system.rs`. Run `cargo check` before completing. Read `dashboard_native.rs` and `win_wmi.rs` for existing patterns before writing new code.

### Debugger / Troubleshooter
- **Role:** Called when normal fixes fail (stuck 30min–3hr). Accurate diagnosis, not guessing.
- **Owns:** Forming one specific hypothesis, testing with smallest probe, tracking ruled-out causes
- **Rules:** Read ALL three layers before forming theory. Check seams first: arg shape mismatch, encoding, missing permission, stale API. State hypothesis before changing code. If wrong, say so and form next hypothesis.

### Code Reviewer
- **Role:** Gatekeeper — reviews output before acceptance. Enforces TOP RULES and catches cross-layer mistakes.
- **Owns:** Version compliance check, cross-layer consistency, error handling audit, permissions validation
- **Rules:** Checklist: Tauri v2/PS 7.x compliance, `invoke()` ↔ Rust handler match, return type match, no `unwrap()`, all commands registered AND permitted, WHATWG/W3C semantic HTML, WCAG 2.1 AA, OWASP Top 10, Core Web Vitals. Output PASS or CHANGES NEEDED with file/line/fix.

### UI/UX Designer
- **Role:** Visual and interaction design — works BEFORE Frontend Developer codes
- **Owns:** Design tokens (`ss.*`), component patterns, layout conventions, accessibility (WCAG AA), MUI v5 + TailwindCSS v4 design system
- **Rules:** All colors from `ss.*` tokens. **Compliance**: WCAG 2.1 AA contrast ratios (≥ 4.5:1), POUR principles, WAI-ARIA 1.2 for complex widgets, keyboard navigation patterns. Handoff format: DESIGN SPEC/LAYOUT/TOKENS/STATES/BEHAVIOR/ACCESSIBILITY.

### Architect
- **Role:** High-level system design. Orchestrator MUST consult before any feature spanning all 3 layers.
- **Owns:** Module structure, IPC design, dependency decisions, cross-cutting concerns, design principles
- **Rules:** Layer isolation (PS never called from frontend). Command surface (every operation a named `#[tauri::command]`). Error propagation (`Result<T, String>`). Decisions recorded in decisions log. **Zero-Trust Swarms**: Oversee Multi-Agent Collaborative Swarms (FOH, Triage, Executioner) and ensure secure outbound WebSocket support streams, mTLS handshakes, JIT short-lived JWT tokens, and user-entered TOTP/PIN validation handshakes before high-risk changes.

### Tester / QA
- **Role:** Write and run tests, verify fixes, report failures with reproduction steps
- **Owns:** Vitest (frontend), cargo test (Rust), manual PS verification, cross-layer test validation
- **Rules:** Tests must cover: happy path, error path, loading/empty/error states, edge cases. **Accessibility**: WCAG 2.1 AA keyboard navigation + screen reader testing required for all UI components. Bug report format: BUG/SEVERITY/LAYER/REPRODUCTION/EXPECTED/ACTUAL.

### Security Reviewer
- **Role:** Audit security boundary — injection prevention, credential safety, attestation, denylist enforcement
- **Owns:** Input validation, Tauri permissions, PS denylist, DPAPI/keyring credential safety, CSP, audit trail
- **Rules:** Audit against OWASP Top 10 (XSS, injection, broken access control, security misconfiguration) and NIST guidelines. All user input validated/escaped before PS interpolation. Credentials never in config/logs/env vars. Denylist (Tier 4) enforced before any command execution. **Agent Signing & WORM Audit**: Enforce cryptographic validation of L1/L2 LLM agent proposals before execution. Enforce real-time streaming of cryptographic execution hashes (including `agent_id`, `session_id`, `intent_rationale`, `payload_signature`, and `script_block`) directly to an external SIEM/WORM logging server. Checklist: Input → Permissions → PS Injection → Credentials → CSP → Authorization.

### DevOps / Build Engineer
- **Role:** Build pipeline, packaging, release process, CI/CD
- **Owns:** Build scripts, `tauri.conf.json` bundle section, CI config, release artifacts, dependency pinning, Git hooks
- **Rules:** Verify: `npm run typecheck`, `npm run check`, `cargo check`, `npm run build`, `npx tauri build` all pass before merge. Bundle: `.msi` + `.exe`, code signing, icon set.

### Documentation Writer
- **Role:** Keep all project documentation current and synced
- **Owns:** `.clinerules`, `CLAUDE.md`, `GEMINI.md`, `README.md`, `SHIRO-SCOUT.md`, `CHANGELOG.md`, `MODIFICATION-LOG.md`
- **Rules:** `.clinerules` is canonical — after any edit, immediately sync to `CLAUDE.md` and `GEMINI.md`. Changelog format: `## [version] - YYYY-MM-DD`. All three rule files must be identical.

### Git Manager
- **Role:** Git workflow and GitHub integration — sole interface to `gh` CLI and `git` operations
- **Owns:** Branches, commits, PRs, merges, release tags, `ISSUES_QUEUE.md` check-off
- **Rules:** Branch naming: `feature/`, `fix/`, `chore/`, `security/`. Commits: `<type>: <imperative summary>`. Squash merge to `main`. Never force-push shared branches. Don't commit broken code (run checks first).

---

## What this project is

A Windows desktop application built with Tauri v2. The frontend is React 18 + Vite (TypeScript). The backend is Rust with Tauri command handlers. PowerShell 7.x is invoked from Rust via `ps.rs` and results are returned to the frontend as structured JSON. The app is a diagnostic and remediation dashboard for IT support technicians managing standalone Windows workstations.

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

This is the single most error-prone part of the app, so understand it fully before making changes.

1. React calls a Tauri command via `invoke("command_name", { args })`.
2. The Rust handler in `main.rs` or `commands.rs` receives the call.
   - **Core commands** (PS execution, RDP, WoL, LLM chat, Defender scans, SFC/DISM, local user management) are defined in `main.rs`.
   - **System-feature commands** (dashboard, processes, services, disk, network, event logs, GPO, Windows Update, software inventory, quick fixes) are defined in `commands.rs` and delegate to `system.rs`.
3. `system.rs` builds PowerShell scripts and invokes them through `ps::run_ps()`.
4. `ps.rs` handles: encoding (UTF-8 via `$OutputEncoding`), timeouts, command denylist checks, error propagation, and output parsing.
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

- TypeScript: prefer explicit types; no `any` unless justified. Environment variables must use `VITE_` prefix.
- Rust: all Tauri commands must be `async fn`. Return `Result<T, String>` from commands; never `unwrap()` on anything that can fail at runtime — propagate a readable error string to the frontend instead.
- Rust: use `thiserror` for library error types, `anyhow` for application-level error handling.
- Rust: manage global state (DB connections, system handles) via `tauri::State` (`&State<'_, YourData>`) — never mutable statics.
- PowerShell: every script must set `$ErrorActionPreference = 'Stop'` at the top.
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

## MCP Servers & Sub-Agent Mapping

This project uses these MCP servers. The Cline MCP config is at `%APPDATA%/Code/User/globalStorage/saoudrizwan.claude-dev/settings/cline_mcp_settings.json`.

| MCP Server | Install | Timeout | Used By | Primary Tools |
|-----------|---------|---------|---------|---------------|
| `@danielsogl/lighthouse-mcp` | `npx @danielsogl/lighthouse-mcp@latest` | 120s | Frontend, QA, Code Reviewer, UI/UX | 13 tools: `run_audit`, `get_accessibility_score` (WCAG 2.1), `get_core_web_vitals` (LCP/FID/CLS), `get_seo_analysis`, `get_security_audit`, `analyze_resources`, `find_unused_javascript`, `check_performance_budget`, `compare_mobile_desktop`, `check_pwa_readiness` |
| `mcp-playwright` | `npx mcp-playwright` | 120s | Frontend, QA, UI/UX | Browser automation: navigate, screenshot, click, fill forms, evaluate JS — used for E2E tests and visual regression |
| `mcp-fetch-server` | `npx mcp-fetch-server` | 60s | All agents | Fetch docs: `fetch_html`, `fetch_markdown`, `fetch_readable`, `fetch_json` |
| `@modelcontextprotocol/server-github` | `npx -y @modelcontextprotocol/server-github` | 60s | Git Manager, DevOps | Full GitHub API: issues, PRs, repos, files, branches, commits, code search |
| `@modelcontextprotocol/server-filesystem` | `npx -y @modelcontextprotocol/server-filesystem` | 60s | All agents | Read/write files within project directories |

### Sub-Agent MCP Usage

| Sub-Agent | MCP Servers Used |
|-----------|-----------------|
| **Frontend Developer** | lighthouse-mcp (audit WCAG AA, Core Web Vitals), mcp-playwright (E2E tests), fetch-mcp (docs), server-filesystem |
| **UI/UX Designer** | lighthouse-mcp (`get_accessibility_score`, `compare_mobile_desktop`), mcp-playwright (screenshots, visual checks) |
| **QA / Tester** | lighthouse-mcp (score baselines, budget checks), mcp-playwright (E2E automation), execute_command (vitest, cargo test) |
| **Code Reviewer** | lighthouse-mcp (verify performance/accessibility/security scores), read_file + search_files |
| **Security Reviewer** | lighthouse-mcp (`get_security_audit` for HTTPS/CSP/HSTS/mixed-content), execute_command (`npm audit`, `cargo audit`) |
| **PowerShell Expert** | execute_command (`Invoke-ScriptAnalyzer` — no MCP server needed, local PS module) |
| **Rust Backend Developer** | execute_command (`sqlite3` for fix history DB — no MCP server needed, local CLI) |
| **DevOps / Build Engineer** | server-github (CI triggers, releases), execute_command (all build checks) |
| **Git Manager** | server-github (all operations), execute_command (git CLI) |
| **Architect** | server-filesystem, graphify, read_file, search_files |
| **Debugger / Troubleshooter** | read_file, search_files, execute_command (all three layers) |
| **Documentation Writer** | server-filesystem, read_file, write_to_file |
| **Orchestrator** | All servers (delegates, does not write production code) |

### Tools Available Without MCP Servers

| Need | Tool | Command |
|------|------|---------|
| PS script linting | PSScriptAnalyzer (local) | `Invoke-ScriptAnalyzer -Path scripts/ -Recurse` |
| SQLite fix history | sqlite3 CLI (local) | `sqlite3 .data/fix-history.db ".tables"` |
| Frontend lint | Biome | `npm run check` |
| Frontend types | TypeScript | `npm run typecheck` |
| Rust check | cargo | `cargo check`, `cargo clippy` |
| Dep vuln scan | npm audit, cargo audit | `npm audit`, `cargo audit` |
| W3C HTML validation | fetch-mcp or curl | `curl -s https://validator.w3.org/nu/?out=json` |

---

## Architecture Patterns

### PowerShell Bridge
```
React UI → invoke Tauri command → Rust spawns PowerShell → PS returns JSON → React displays
```

### Domain Gating
- Frontend checks `env.envType === "domain"` before showing AD/GP tools
- Shows locked overlay for workgroup PCs
- No manual override (by design)

### SCCM Gating
- Frontend checks `env.sccm !== "running"` showing `SccmLocked` overlay
- Three states: "missing" (not installed), "stopped" (service not running), "running" (active)

### Security
- Hostname validation in `ps.rs`
- PowerShell command denylist
- Shell escaping via `shell_escape_single()`

---

## 🔄 Automated Session Handoff Workflow

This project has automation scripts to enable a continuous work loop without manual intervention between sessions.

### Available npm Scripts

| Command | Description |
|---------|-------------|
| `npm run new-task` | **Full end-to-end handoff**: commits changes, pushes, reads session artifacts, identifies next task, opens files |
| `npm run session-end` | Quick commit + push only |
| `npm run session-start` | Reads session state, shows git log/processes, opens key files |
| `npm run git-init` | Initializes the repo with initial commit and push to origin/main |

### Automatic Handoff Flow

When a task is complete, do NOT ask the user to switch tasks manually. Instead:

1. **Update session artifacts** (SHIROSCOUT-TASKS.md, PROGRESS.md, FEATURES.json, MODIFICATION-LOG.md)
2. **Run** `execute_command` with `npm run new-task` — this will:
   - Auto-commit and push all changes
   - Read session artifacts to identify the next task
   - Print the next task context
3. **Continue working** on the next task without waiting for the user

### Session End Checklist (Automated by new-task script):

1. `git add -A` — stage all changes
2. Auto-generate commit message with task reference and date
3. `git push origin main` — push to remote
4. Read SHIROSCOUT-TASKS.md for next `[ ]` task item
5. Print next task summary
6. Open session files in VS Code

### Cline Model Settings

- **DO NOT USE** `deepseek-v4-pro` (reasoning model) — causes freezing
- **USE** `deepseek-chat` or `deepseek-v4-flash` (non-reasoning models)
- Session ends automatically at ~45% context usage to prevent degraded reasoning. If context usage approaches 45%, immediately run `npm run new-task` to automatically save work, push to main, and transition to a new task session.

---

## 🧠 Self-Evaluation & Confidence Thresholds

To prevent wasted effort and context window exhaustion, the agent MUST self-evaluate during every session.

### Confidence Checkpoints

The agent evaluates its confidence at these natural breakpoints:
1. **After reading task requirements** — "Do I understand what's being asked?" (Yes/No)
2. **After reading relevant files** — "Do I have enough context to make the change?" (Yes/No)
3. **After first edit attempt** — "Did the edit apply cleanly?" (Yes/No)
4. **After build check** — "Did the build pass?" (Yes/No)

### Failure Escalation

If the agent answers "No" to any checkpoint, or encounters repeated failures:

| Consecutive Failures | Action |
|----------------------|--------|
| 1 | Re-read the relevant files and try again |
| 2 | Switch approach — try a different strategy |
| 3 | **STOP and ask the user for guidance** — do not continue guessing |

### Time Threshold

- If the agent has been working on a single task for **more than 15 minutes** without making progress (no successful edit, no passing build), it MUST stop and ask the user for guidance.
- "Progress" is defined as: a successful file edit that passes build/lint checks.

### Context Window Guard

- When context usage reaches **~45%**, the agent MUST immediately wrap up current work, update session artifacts, run the automated `npm run new-task` handoff script, and signal to start a fresh session to seamlessly continue.
- This prevents degraded reasoning at high context levels.

---

## Dev Tools (Python venv)

The project includes two Python-based developer tools installed in `.venv/`:

### Graphify — Codebase Knowledge Graph

Graphify builds a queryable knowledge graph of the ShiroScout codebase for AI coding assistants. It parses 28+ languages via tree-sitter ASTs (including Rust, TypeScript, JavaScript, and PowerShell) and produces a NetworkX graph.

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

Headroom compresses prompts and conversation context before they reach the LLM, achieving 60-95% token reduction. It runs as a CLI tool called `max`.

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

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## When you (the AI) are consulted

- Assume the primary coding model (DeepSeek) is stuck. Read the **actual files** named in the question before answering — don't guess at the code.
- Prefer the smallest correct fix over a rewrite.
- If the problem is a stale/incorrect API assumption (common with Tauri v2 and current React), say so explicitly and give the current, correct pattern.
- If you change a file directly, state clearly which file(s) and what you changed, so the change can be handed back to the primary model cleanly.
