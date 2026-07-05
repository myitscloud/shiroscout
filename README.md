# ShiroScout AI Dev Team — Agent Charter Package (Agent Zero edition)

A root charter, nine role files, and a session/sprint system for a multi-agent AI dev team
building a security-first Tauri 2 / Vite / React 18 / TypeScript / Rust / PowerShell 7 desktop
application that targets Windows 11 — operated by **Agent Zero running in a Linux Docker
container**.

## Layout

```
AGENTS.md                          <- root charter: every agent, every session (incl. environment
                                      law: bash container / Windows-only target, Ring 1 vs Ring 2)
SESSION_PROTOCOL.md                <- sprint loop, verification rings, handoff ritual, memory files
KICKOFF_PROMPT.md                  <- paste into each new Agent Zero chat (one sprint per chat)
AGENT_ZERO_SETUP.md                <- one-time wiring: repo mount, toolchain, prompts, Ring-2 bridge
ARCHITECTURE.md                    <- project map + Ring-1/Ring-2 command tables (replaces old file)
instruments/ring1_verify/          <- optional Agent Zero instrument: one-command Ring 1
agents/
  orchestrator.md                  <- Agent 0: routing, call_subordinate mapping, escalation
  windows-systems-architect.md     <- Rust/Win32/Tauri/PowerShell + W0 Chain of Trust + trap list
  frontend-engineer.md             <- React/TS/Vite/tauri-commands.ts
  security-engineer.md             <- threat model, blocking sign-offs, dependency policy
  qa-test-engineer.md              <- three-layer test pyramid, contract tests
  code-reviewer.md                 <- evidence-based review, hallucination audit
  accessibility-ux-specialist.md   <- WCAG 2.2 AA, UX conventions, error copy
  release-devops-engineer.md       <- CI (Ring 2 home), signing, MSI packaging, updater
  documentation-engineer.md        <- ADRs, user docs, MEMORY/DECISIONS custody
```

## Install

1. Copy everything above into the repository root (keep your existing `TODO.md`, `MEMORY.md`,
   `FEATURES.json`, `AAA_Status_TASKS.html` — they slot in unchanged; the memory-file map is in
   charter §9 and SESSION_PROTOCOL §2).
2. **Delete or archive** all previous prompt/rule files — including `.clinerules` and the old
   `ARCHITECTURE.md` — so exactly one normative copy of every rule exists. Competing
   near-duplicates are what corrupted the old prompts.
3. Follow `AGENT_ZERO_SETUP.md` (repo access, Ring-1 toolchain, prompt wiring, Ring-2 bridge).
4. Start every sprint by pasting `KICKOFF_PROMPT.md` into a fresh Agent Zero chat.

## Other tools

The charter and role files are tool-agnostic. Cline/Codex/Cursor read root `AGENTS.md`
automatically; Claude Code takes a one-line `CLAUDE.md` pointer — only `AGENT_ZERO_SETUP.md`,
the kickoff prompt, and the Ring-1/Ring-2 split's *toolchain* section are Agent-Zero/container
specific. Keep every file under ~6k tokens; an instruction file the model can't hold in
attention doesn't exist.
