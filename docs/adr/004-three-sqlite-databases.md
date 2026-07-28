# 004: Three Separate SQLite Databases

**Status:** Accepted  
**Date:** 2026-07-27

## Context

ShiroScout persists fix history, session audit logs, and a PowerShell cmdlet reference. These have different access patterns, lifetimes, and security considerations. Options considered: single shared SQLite database, separate databases, or a full DBMS like PostgreSQL.

## Decision

Use three separate SQLite database files, each managed by its own Rust module. No shared schema, no foreign keys between databases. All use WAL journal mode for concurrency.

| Database | Location | Tables | Owner |
|----------|----------|--------|-------|
| `history.db` | `C:\ShiroScout_Logs\db\` | `fix_history` | `history.rs` |
| `sessions.db` | `%APPDATA%/ShiroScout/sessions/` | `session_log` | `session_recorder.rs` |
| `shiroscout.db` | `C:\ShiroScout_Logs\db\` | `cmdlet_reference` | `cmdlet_reference.rs` |

## Consequences

- **Positive:** Independent backup/clear operations — clearing fix history doesn't touch session logs.
- **Positive:** Independent write contention — no single-database bottleneck.
- **Positive:** Schema migration can be done per-database without affecting others.
- **Negative:** No cross-database queries — application must join in Rust code.
- **Negative:** Three separate connection initializations at startup.
- **Negative:** No migration framework — schema is `CREATE TABLE IF NOT EXISTS`, making migrations manual.

## Compliance

Verify:
- No cross-database foreign keys or JOINs
- Each database has exactly one owning Rust module
- No new database created without an ADR
