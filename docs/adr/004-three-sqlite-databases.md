# 004: Two SQLite Databases (history + sessions)

**Status:** Accepted (updated 2026-07-27)  
**Date:** 2026-07-27

## Context

ShiroScout persists fix history, session audit logs, and a PowerShell cmdlet reference. These have different access patterns, lifetimes, and security considerations. Originally three databases, but `shiroscout.db` held only 10 seeded rows of static reference data in a single table — not enough to justify a separate file and connection.

## Decision

Use two SQLite database files. The `cmdlet_reference` table was merged into `history.db` since they share the same directory (`C:\ShiroScout_Logs\db\`), same lifetime, and no security boundary separates them.

| Database | Location | Tables | Owner |
|----------|----------|--------|-------|
| `history.db` | `C:\ShiroScout_Logs\db\` | `fix_history`, `cmdlet_reference` | `history.rs` (init), `cmdlet_reference.rs` (queries) |
| `sessions.db` | `%APPDATA%/ShiroScout/sessions/` | `session_log` | `session_recorder.rs` |

Startup backup: `history.db` is backed up daily to `C:\ShiroScout_Logs\db\backups\history-YYYY-MM-DD.db` (7-day retention). Sessions.db is append-only audit data with its own archival logic.

## Consequences

- **Positive:** One less connection at startup. Simpler initialization.
- **Positive:** Backup covers both fix history and cmdlet reference in one file.
- **Positive:** The separation of sessions from operational data is preserved.
- **Negative:** Clearing fix history also resets the cmdlet reference table (which is re-seeded on next startup, so no data loss).
- **Negative:** No migration framework remains — schema is still `CREATE TABLE IF NOT EXISTS`.

## Compliance

Verify:
- No `shiroscout.db` path in `main.rs` or any Rust file (grep for `shiroscout.db`)
- `history.db` contains both `fix_history` and `cmdlet_reference` tables
- `backup_db()` runs at every app startup
- No new database created without an ADR
