# 006: AI Agent Command Allowlist (cmd_catalog.rs)

**Status:** Accepted  
**Date:** 2026-07-27

## Context

Remote control AI agents can autonomously execute remediation commands on target machines. Without restrictions, an agent could run arbitrary PowerShell — a critical security gap. This was flagged as C-1 in the findings registry and is identified in MEMORY.md §2 as a hard-won lesson.

## Decision

AI agents do not call PowerShell directly. They select commands from a pre-approved catalogue (`cmd_catalog.rs`), which defines every allowed command, its parameters, and validation rules. The `execute_catalog_command` Tauri command validates that the requested command is in the catalogue before executing.

A parallel `run_ps` path exists for human technicians but uses a denylist approach. AI agents are strictly restricted to the allowlist.

## Consequences

- **Positive:** Agents cannot invent or inject new commands — they choose from a defined set.
- **Positive:** The catalogue is auditable — every allowed command is explicit.
- **Negative:** Adding new agent capabilities requires updating the catalogue (intentional friction).
- **Negative:** The old `run_ps` path with denylist remains a gap — it is not agent-restricted.

## Compliance

Verify:
- `cmd_catalog.rs` contains every command an agent can execute
- `execute_catalog_command` is the only command path wired to agent orchestrator
- No agent code path calls `run_ps` directly
