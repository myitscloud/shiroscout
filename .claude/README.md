# ShiroScout — Agent & Skill Definitions

This bundle contains the rewritten Claude Code agent definitions, skills, and orchestration docs for **ShiroScout**, a Windows desktop application for help-desk / call-center / L1–L3 desktop support technicians.

Everything here was reviewed, de-conflicted, and rewritten against a single source of truth so the agents stop contradicting each other. The "agent issues" you were hitting were largely caused by broken frontmatter, a roster that didn't list half the team, and a direct security contradiction between two files. Those are fixed. Details below.

---

## What ShiroScout Is (single source of truth)

- **Product**: Windows desktop app for help-desk, call-center, and L1–L3 desktop support techs.
- **Stack**: Tauri 2 + Vite + React 18 + TypeScript + Rust + PowerShell 7.
- **Backend model**: Rust calls native Windows APIs via the `windows` crate where possible, and falls back to a PowerShell 7 bridge for the rest. All results are serialized to JSON via `serde` / `serde_json` across the Tauri IPC boundary.
- **Operating modes**: (1) local install on the tech's machine, (2) remote workgroup PC over WinRM/PSRemoting, (3) domain-joined desktops/laptops (AD/Azure AD, SCCM/Intune aware).
- **Runtime AI**: an integrated AI assistant (**TriageOS-Engine**) plus an optional **agentic remote-control** mode — a group of AI LLM agents that diagnose and fix programmatically via Rust crates and PowerShell, *not* a visual GUI like TeamViewer.
- **GitHub**: https://github.com/myitscloud/shiroscout (account `myitscloud`). Branches: `feature/`, `fix/`, `chore/`.
- **Decision log**: `PROGRESS.md` (repo root). **Session handoff**: `memory/session-state-YYYY-MM-DD.md`.
- **Credentials**: the `keyring` crate → Windows Credential Manager (DPAPI-backed). Never `config.json`, `.env`, or logs.
- **Phases**: Phase 1 — Local + Workgroup (**current**). Phase 2 — Domain-joined. Phase 3 — AI triage + agentic remote control.

---

## Build-time agents vs. runtime agents (important distinction)

Two different things in this project both get called "agents." Keep them separate:

- **Build-time agents** — the files in this bundle. They are the Claude Code team that *writes and reviews ShiroScout's source code*.
- **Runtime agents** — TriageOS-Engine and the remote-control swarm that *ship inside the product* and act on end-user machines. They are a product feature, designed by `ai-llm-agent` and secured by `netsec-agent`.

The `lead` agent manages the build-time team only. It does not orchestrate the in-product AI.

---

## Where Each File Goes

Drop the files into your repo like this (filenames are unchanged, so they're drop-in):

```
shiroscout/
├── .claude/
│   ├── agents/
│   │   ├── lead.md
│   │   ├── frontend-agent.md
│   │   ├── rust-agent.md
│   │   ├── powershell-agent.md
│   │   ├── ai-llm-agent.md
│   │   ├── netsec-agent.md
│   │   ├── reviewer.md
│   │   ├── test-writer.md
│   │   ├── ux-designer.md
│   │   └── pr-agent.md
│   └── skills/
│       ├── agentic-error-recovery.md
│       └── zero-trust-ai-security.md
└── docs/
    └── orchestration.md
```

> The exact directory names depend on how your orchestrator loads agents and skills. The bundle groups them by type (`agents/`, `skills/`, `docs/`) to make that mapping obvious; move them to wherever your setup expects. The orchestration syntax in these files (`Agent(subagent_type=...)`, `SendMessage`, `isolation="worktree"`) was preserved as-is to match your existing framework.

---

## The Team (10 agents + 2 skills)

| File | Role | Model |
|------|------|-------|
| `lead.md` | Hub: decompose, delegate, track, report. Writes no code. | Sonnet |
| `frontend-agent.md` | React/TS/MUI/Vite in `src/` | Sonnet |
| `rust-agent.md` | Rust/Tauri/`windows` crate/serde/PS bridge in `src-tauri/src/` | Sonnet |
| `powershell-agent.md` | PowerShell 7 cmdlets wherever PS lives | Sonnet |
| `ai-llm-agent.md` | In-app AI triage pipeline, prompts, fix library, approval flow | Sonnet |
| `netsec-agent.md` | IPC/injection/credential/remote-session security **audit** | Opus |
| `reviewer.md` | Correctness, types, design tokens, mock-data review | Sonnet |
| `test-writer.md` | Tests for React, TS utils, Rust | Haiku → Sonnet |
| `ux-designer.md` | Experience layer: hierarchy, layout, accessibility, risk comms | Sonnet |
| `pr-agent.md` | GitHub PR lifecycle | Haiku |
| `agentic-error-recovery.md` *(skill)* | Loop guard + double-loop debugging when builds fail or agents loop | — |
| `zero-trust-ai-security.md` *(skill)* | Zero-Trust **implementation**: auth, risk matrix, credentials, remote boundary | — |

`netsec-agent` *audits*; the zero-trust skill *implements*. They are designed to agree.

---

## The Two Security Boundaries (the key fix)

The original `zero-trust-ai-security.md` and `netsec-agent.md` flatly contradicted each other — one mandated JWT/CSRF/mTLS, the other said they were inapplicable. Both were half-right. The rewrite resolves it by naming **two boundaries**:

| Boundary | What it is | Controls |
|----------|-----------|----------|
| **Local Tauri IPC** | React ↔ Rust, in-process on one machine | **No** JWT/CSRF/mTLS (it's a native bridge, not HTTP). Security = input validation + the Local Risk Matrix + `Result<T, String>`. |
| **Remote-control / network path** | ShiroScout ↔ remote target/relay, and ↔ external HTTP (CMDB, LLM) | **Yes** — short-lived tokens, mTLS, WinRM over HTTPS (5986, `-UseSSL`), signing. |

Both files now reference this same model, so they no longer fight.

The **Local Risk Matrix** (Silent / Toast / PIN-TOTP) is shared between the zero-trust skill and `ai-llm-agent`'s approval workflow — one model, enforced in both places, so direct user actions and AI-initiated actions agree on what counts as dangerous.

---

## Changelog — what was fixed

### Critical
1. **Broken frontmatter (skills).** `agentic-error-recovery.md` and `zero-trust-ai-security.md` had bare `name:` / `description:` / `Skill:` lines with **no `---` YAML delimiters**, so they couldn't parse as skills. Both now have valid frontmatter.
2. **Incomplete team roster (`lead.md`).** The lead listed only 5 of the 9 specialists — it was missing `powershell-agent`, `ux-designer`, `ai-llm-agent`, and `netsec-agent`, so it could never delegate to them. The roster is now complete, with a default model per agent and explicit review ordering.
3. **Lead could write code.** `lead.md` had no `tools:` field, so it inherited `Write`/`Edit`/`Bash` despite being told never to write code. It's now restricted to `Read, Glob, Grep, Bash` (Bash for `gh` and read-only inspection only).
4. **Security contradiction.** Resolved via the two-boundary model above.
5. **Credential-storage conflict.** Most files used the `keyring` crate; the zero-trust file invented a separate `vault.rs` DPAPI module. Harmonized to **`keyring` everywhere** (it's already DPAPI-backed via Windows Credential Manager).
6. **Missing `windows` crate + serde layer (`rust-agent.md`).** You emphasized native Win32 via the `windows` crate and the serde JSON layer; neither was in the backend agent. Both are now documented, including when to use the native API vs. the PowerShell bridge, and the DTO conventions (`rename_all = "camelCase"` for TS-facing structs, `deny_unknown_fields` for LLM-facing structs).

### Consistency / quality
- Unified feature naming (e.g., `event-viewer`, not `security-logs`) across `reviewer.md` and others.
- Standardized phase definitions, GitHub repo/branch facts, and the `PROGRESS.md` / `memory/session-state-*.md` split across every file.
- Added the **build-time vs. runtime agent** distinction wherever the two could be confused (`lead`, `ai-llm-agent`, `orchestration`).
- `orchestration.md`: corrected the agent count (was "12") to the real **10**, made the roster match `lead.md`, and moved model selection to the **three-tier** model (Haiku mechanical / Sonnet complex / Opus architecture + security).
- `test-writer.md`: replaced shelled-out `Get-ChildItem` test discovery with proper `Glob`/`Grep`, and added serde round-trip and validator tests.
- Tightened LLM/PS denylists and the remote teardown ordering so `ai-llm-agent`, `powershell-agent`, and `netsec-agent` agree.

---

*Generated for the `myitscloud/shiroscout` project.*
