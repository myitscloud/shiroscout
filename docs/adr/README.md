# Architecture Decision Records

Each ADR captures a significant architectural choice: context, decision, consequences, and status.

## When to write an ADR

Per charter rule C15, an ADR is required before coding when any of these occur:

- Dependency addition or removal (C12)
- Capability/permission change (`capabilities/*.json`, CSP)
- Credential flow change
- File/directory deletion broader than one file
- New subsystem or protocol
- Any escalation resolved via the two-strike rule (§8.5)

## Status lifecycle

```
Proposed → Accepted → Superseded (by a later ADR)
                   → Deprecated (no longer relevant)
                   → Rejected (decision not taken)
```

## How to write

Copy `000-template.md` to `NNN-title-with-dashes.md` and fill in the sections. Keep it concise — focus on the reasoning that would be lost if the code were deleted.

## Index

| # | Title | Status | Date |
|---|-------|--------|------|
| 001 | DPAPI for Secret Storage | Accepted | 2026-07-27 |
| 002 | CIM over WMI for All Queries | Accepted | 2026-07-27 |
| 003 | Native Rust + PowerShell Dual-Tier Execution | Accepted | 2026-07-27 |
| 004 | Three Separate SQLite Databases | Accepted | 2026-07-27 |
| 005 | Tauri 2 Desktop Shell | Accepted | 2026-07-27 |
| 006 | AI Agent Command Allowlist (cmd_catalog.rs) | Accepted | 2026-07-27 |
| 007 | safeInvoke() Wrapper Pattern | Accepted | 2026-07-27 |
| 008 | Noise Filter Pipeline (Collect → Optimize → Bundle) | Accepted | 2026-07-27 |
| 009 | Ephemeral JIT Agent Lifecycle with TTL | Accepted | 2026-07-27 |
| 010 | C3 Three-Layer IPC Sync Protocol | Accepted | 2026-07-27 |
