# Multi-Agent Orchestration — ShiroScout

> Canonical reference for running agent teams efficiently.
> Summary version lives in `CLAUDE.md § Multi-Agent Orchestration`.

---

## The Problem This Solves

Running 12 agents that all report completions back to the main chat causes the main context window to flood with raw output. Token limits hit in ~2 hours. Work stalls for 4+ hours while limits reset.

---

## Hub-and-Spoke Architecture

```
                    ┌─────────────┐
User ─────────────► │ Lead Agent  │ ◄── only agent in main chat
                    └──────┬──────┘
          ┌─────────────────┼─────────────────┐
          ▼                 ▼                 ▼
  frontend-agent       rust-agent         pr-agent
  (isolated session)  (isolated session) (isolated session)
          │                 │                 │
   worktree branch    worktree branch   own git context
```

**Rules:**
- The main chat spawns **only the `lead` agent** for complex multi-agent work.
- The `lead` agent spawns specialized agents, collects results, and reports one summary.
- Specialized agents **do not report back to the main chat** — they report to lead via `SendMessage`.
- Exception: when running a quick single-agent task, skip the lead and spawn directly.

---

## Model Selection by Task Type

| Task | Model | Rationale |
|------|-------|-----------|
| Rebase a PR branch | **Haiku** | Mechanical: fetch → rebase → push |
| Fix a lint error | **Haiku** | Single-file, deterministic |
| Write a unit test | **Haiku** | Template-driven, low reasoning |
| Format / cargo fmt | **Haiku** | Zero reasoning required |
| One-file bug fix | **Haiku** | Narrow scope |
| Multi-file feature | **Sonnet** | Requires cross-file reasoning |
| Architecture decision | **Sonnet** | High judgment required |
| Security review | **Sonnet** | Nuanced, must not miss edge cases |
| Orchestration / lead | **Sonnet** | Coordinates the whole team |

Specify model explicitly when spawning:
```python
Agent(subagent_type="rust-agent", model="haiku", prompt="...")
Agent(subagent_type="frontend-agent", model="sonnet", prompt="...")
```

---

## Agent Prompt Discipline

### Required additions to every sub-agent prompt

```
Output: unified diffs or structured JSON only.
No commentary. No explanations. No "I'll now..." or "Here is a summary...".
If you cannot complete the task, output {"error": "reason"} and stop.
```

### File access pattern

```
1. Grep/Glob to locate relevant files      ← cheap, no context bloat
2. Read only the specific files needed     ← targeted
3. Never: dump entire src/ into context    ← expensive, wasteful
```

### Scope discipline

- One task per agent session. If a second task is needed, spawn a second agent.
- Include only the files the agent will actually read or write in the prompt context.
- Kill the session after output is received — don't reuse it for unrelated tasks.

---

## Worktree Isolation

Always use `isolation: "worktree"` for agents that write code. This gives each agent its own branch and working directory, preventing concurrent agents from corrupting each other's state.

```python
Agent(
    subagent_type="frontend-agent",
    isolation="worktree",      # creates .claude/worktrees/agent-<id>/
    prompt="..."
)
```

Agents working on **existing PR branches** (rebases, fixes) should:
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
| Tasks touch different files | Spawn all in parallel (one `Agent()` call per agent in the same message) |
| Task B needs Task A's output | Sequential — await A, then spawn B |
| Rebasing multiple unrelated PRs | Parallel — each PR branch is isolated |
| Frontend + Rust work on same feature | Parallel if they own different directories |

---

## Token Budget Management

### Prompt caching
Structure every long agent prompt as:
```
[STATIC — cached]
  - CLAUDE.md contents (or key sections)
  - Agent role definition
  - Repo structure / relevant file list

[DYNAMIC — not cached]
  - Specific task
  - File contents needed for this invocation
```
Static sections at the top trigger Anthropic's prompt cache at 1024+ tokens — 90%+ cost reduction on repeated similar calls.

### Verbosity control
- Set `max_tokens` on sub-agent calls proportional to expected output size.
  - Rebase/fix: ~500 tokens
  - Single file feature: ~2000 tokens
  - Multi-file feature: ~4000 tokens
- Enforce diff-only output (see prompt discipline above).

---

## Session State Recovery

### Before ending a session
Save to `memory/session-state-YYYY-MM-DD.md`:
- PRs merged, opened, blocked
- Agents still running (branch names)
- Pending work in priority order
- Any unresolved blockers

### Resuming next session
```bash
# 1. Read session state
# 2. Check current PR queue
gh pr list --state open --json number,title,mergeable

# 3. Check recent commits
git log --oneline -10 --all

# 4. Continue from where we left off
```

---

## Checklist for Launching an Agent Team

```
[ ] Is the lead agent the only hub? (main chat → lead only)
[ ] Are all agents using isolation: "worktree"?
[ ] Are mechanical tasks assigned Haiku, complex tasks Sonnet?
[ ] Do all prompts include "output diffs/JSON only, no commentary"?
[ ] Are agents reading only the files they need (not dumping src/)?
[ ] Is session state being saved to memory/ before the session ends?
[ ] Are parallel agents truly independent (no shared file writes)?
```

---

## Anti-Patterns to Avoid

| Anti-pattern | Problem | Fix |
|---|---|---|
| All 12 agents report to main chat | Context floods, session limit in 2h | Hub-and-spoke: report to lead only |
| Agent reads entire src/ | Massive context bloat per agent | Grep/Glob first, Read specific files |
| Using Sonnet for rebase/lint | Expensive, slow | Use Haiku |
| Keeping agent alive for 30 min | Context accumulates, tokens wasted | Stateless: one task, kill after output |
| No worktree isolation | Branch conflicts between agents | Always use isolation: "worktree" |
| Conversational agent output | Output floods hub context | Enforce diff/JSON only in prompt |
| Forgetting session state | Next session starts cold | Save memory/session-state-*.md |
