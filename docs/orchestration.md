# Multi-Agent Orchestration — ShiroScout

> Canonical reference for running the agent team efficiently.
> A short summary lives in `CLAUDE.md § Multi-Agent Orchestration`.

ShiroScout is a Windows desktop app (Tauri 2 + Vite + React + TypeScript + Rust + PowerShell 7) for help-desk / call-center / L1–L3 support techs. The team below **builds** that app. It is separate from the AI agents that **run inside** the shipped product (TriageOS-Engine and the remote-control swarm) — those are a product feature owned by `ai-llm-agent` and secured by `netsec-agent`, not part of this build-time orchestration.

---

## The Problem This Solves

Running the full team so that every agent reports completions back into the main chat floods the main context window with raw output. Token limits get hit fast, and work stalls while they reset. Hub-and-spoke plus disciplined, stateless sub-agents keeps the main context small.

---

## The Team (10 agents)

| Agent | Role | Default model |
|-------|------|---------------|
| `lead` | Hub: decompose, delegate, track, report. Never writes code. | Sonnet |
| `frontend-agent` | React/TS/MUI/Vite in `src/` | Sonnet |
| `rust-agent` | Rust/Tauri/`windows` crate/serde/PS bridge in `src-tauri/src/` | Sonnet |
| `powershell-agent` | PowerShell 7 cmdlets wherever PS lives | Sonnet |
| `ai-llm-agent` | The in-app AI triage pipeline, prompts, fix library, approval flow | Sonnet |
| `netsec-agent` | IPC/injection/credential/remote-session security audit | Opus |
| `reviewer` | Correctness, types, design tokens, mock-data review | Sonnet |
| `test-writer` | Tests for React, TS utils, Rust | Haiku → Sonnet if complex |
| `ux-designer` | Experience layer: hierarchy, layout, accessibility, risk comms | Sonnet |
| `pr-agent` | GitHub PR lifecycle | Haiku |

Two cross-cutting **skills** any agent may invoke: `agentic-error-recovery` (build fails / panics / stuck loops) and `zero-trust-implementation` (auth, credentials, remote-control network boundary).

---

## Hub-and-Spoke Architecture

```
                    ┌─────────────┐
User ─────────────► │ Lead Agent  │ ◄── only agent in the main chat
                    └──────┬──────┘
          ┌─────────────────┼─────────────────┐
          ▼                 ▼                 ▼
  frontend-agent       rust-agent         pr-agent   ... (any specialist)
  (isolated session)  (isolated session) (own git context)
          │                 │                 │
   worktree branch    worktree branch    own git context
```

**Rules:**
- The main chat spawns **only the `lead`** for complex multi-agent work.
- The `lead` spawns specialists, collects their results, and reports a single summary.
- Specialists **do not report to the main chat** — they report to `lead` via `SendMessage`.
- Exception: a quick single-agent task can skip the lead and spawn directly.

---

## Model Selection by Task Type

Three tiers. Match the model to the reasoning the task actually requires.

| Task | Model | Rationale |
|------|-------|-----------|
| Rebase a PR branch, fix a lint error, `cargo fmt` | **Haiku** | Mechanical, deterministic, narrow scope |
| Write a templated unit test | **Haiku** | Low reasoning |
| Open/update/merge a PR (`pr-agent`) | **Haiku** | Procedural gh CLI work |
| Multi-file feature (frontend or Rust) | **Sonnet** | Cross-file reasoning |
| PowerShell diagnostics/remediation design | **Sonnet** | Edge cases, injection safety |
| The in-app AI pipeline (`ai-llm-agent`) | **Sonnet** | Prompt + validation nuance |
| Code review (`reviewer`) | **Sonnet** | Must not miss edge cases |
| Orchestration (`lead`) | **Sonnet** | Coordinates the whole team |
| **Architecture decision** | **Opus** | Highest judgment |
| **Security review (`netsec-agent`)** | **Opus** | Nuanced; a miss here is a vulnerability |

Specify the model explicitly when spawning:
```python
Agent(subagent_type="rust-agent", model="haiku", prompt="...")     # mechanical fix
Agent(subagent_type="netsec-agent", model="opus", prompt="...")    # security audit
```

---

## Agent Prompt Discipline

### Required additions to every sub-agent prompt

```
Output: unified diffs or structured JSON only.
No commentary. No "I'll now..." or "Here is a summary...".
If you cannot complete the task, output {"error": "reason"} and stop.
```

### File access pattern

```
1. Grep/Glob to locate relevant files      ← cheap, no context bloat
2. Read only the specific files needed      ← targeted
3. Never dump entire src/ into context      ← expensive, wasteful
```

### Scope discipline

- One task per agent session. A second task → a second agent.
- Put only the files the agent will actually read or write into the prompt context.
- Kill the session after output is received; don't reuse it for unrelated work.

---

## Worktree Isolation

Always use `isolation="worktree"` for agents that write code, so each gets its own branch and working directory and concurrent agents can't corrupt each other's state.

```python
Agent(
    subagent_type="frontend-agent",
    isolation="worktree",      # creates .claude/worktrees/agent-<id>/
    prompt="..."
)
```

Agents working on an **existing PR branch** (rebases, fixes):
```bash
git fetch origin
git checkout -b <work-branch> origin/<pr-branch>
# make changes
git push --force-with-lease origin <work-branch>:<pr-branch>
```

---

## Parallel vs Sequential Spawning

| When | Pattern |
|------|---------|
| Tasks touch different files | Parallel — one `Agent()` call per agent in the same message |
| Task B needs Task A's output | Sequential — await A, then spawn B |
| Rebasing multiple unrelated PRs | Parallel — each PR branch is isolated |
| Frontend + Rust on the same feature | Parallel, because they own different directories — give both the shared Tauri command contract |
| Security-sensitive diff | Sequential — `netsec-agent` first, then `reviewer`, then `pr-agent` |

---

## Token Budget Management

### Prompt caching
Structure every long agent prompt as static-then-dynamic:
```
[STATIC — cached]
  - CLAUDE.md (or key sections)
  - Agent role definition
  - Repo structure / relevant file list
[DYNAMIC — not cached]
  - The specific task
  - File contents needed for this invocation
```
Static content at the top (1024+ tokens) triggers prompt caching for a large cost reduction on repeated similar calls.

### Verbosity control
- Set `max_tokens` proportional to expected output: rebase/fix ~500, single-file feature ~2000, multi-file feature ~4000.
- Enforce diff-only output (see prompt discipline).

---

## Session State Recovery

### Before ending a session
Save to `memory/session-state-YYYY-MM-DD.md`:
- PRs merged, opened, blocked
- Agents still running (branch names)
- Pending work in priority order
- Unresolved blockers

Root-cause findings and architectural decisions go in `PROGRESS.md` (repo root), not the session file.

### Resuming next session
```bash
# 1. Read the latest memory/session-state-*.md
# 2. Check the open PR queue
gh pr list --state open --json number,title,mergeable
# 3. Check recent commits
git log --oneline -10 --all
# 4. Continue from where we left off
```

---

## Checklist for Launching an Agent Team

```
[ ] Is the lead the only hub? (main chat → lead only)
[ ] Are all code-writing agents using isolation="worktree"?
[ ] Mechanical tasks on Haiku, complex on Sonnet, architecture/security on Opus?
[ ] Do all prompts say "diffs/JSON only, no commentary"?
[ ] Are agents reading only the files they need (not dumping src/)?
[ ] On security-sensitive diffs, does netsec-agent review before reviewer?
[ ] Is session state saved to memory/ before the session ends?
[ ] Are parallel agents truly independent (no shared file writes)?
```

---

## Anti-Patterns to Avoid

| Anti-pattern | Problem | Fix |
|---|---|---|
| Every agent reports to the main chat | Context floods, session limit hit fast | Hub-and-spoke: report to lead only |
| Agent reads entire `src/` | Massive context bloat | Grep/Glob first, Read specific files |
| Using Sonnet/Opus for a rebase or lint | Expensive, slow | Use Haiku |
| Using Sonnet for a security audit | Misses edge cases | Use Opus for `netsec-agent` |
| Keeping an agent alive across tasks | Context accumulates, tokens wasted | Stateless: one task, kill after output |
| No worktree isolation | Branch conflicts between agents | Always `isolation="worktree"` |
| Conversational agent output | Floods the hub context | Enforce diff/JSON only |
| Merging before security review | Ships vulnerabilities | netsec-agent → reviewer → pr-agent |
| Forgetting session state | Next session starts cold | Save `memory/session-state-*.md` |
