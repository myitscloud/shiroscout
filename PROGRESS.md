# ShiroScout — Session Progress Log

> **Purpose:** Updated at the END of every session. Provides continuity across sessions.

*(Note: Older sessions 12-28 have been archived to `MEMORY.md` to maintain file length compliance.)*

---

## Session 2026-06-26 (Session 35) — C-1 Whitelist + C-7 Auth + F-3 Retry + Q-1 Tests

### What was done
1. **C-1: run_ps Whitelist Enforcement**:
   - Changed `run_ps()` from attestation-only gate to `auth::guard_command(&auth::Permission::Admin)` — raw PS execution now requires Admin-level authentication
   - The `execute_catalog_command` already uses the allowlist catalog — added auth permission mapping for ReadOnly/Diagnostic (free), Maintenance/Destructive (requires auth)
   - AI-generated commands continue through `run_ai_ps` which has its own allowlist pattern validation + denylist backup

2. **C-7: Authentication / RBAC Implementation**:
   - Created `src-tauri/src/auth.rs` — full auth module with session lifecycle (start/end/check), 4 permission levels (ReadOnly, Maintenance, Destructive, Admin), and `guard_command()` gate function. Includes 10 unit tests.
   - Created `src-tauri/src/auth_commands.rs` — 4 Tauri commands: `auth_login`, `auth_logout`, `auth_status`, `auth_check`
   - Registered all commands in `main.rs` invoke_handler under "--- Auth Commands ---" section

3. **F-3: Retry Logic for Tauri Invocations**:
   - Created `src/hooks/use-invoke-with-retry.ts` — generic retry wrapper with exponential backoff, configurable max retries, custom retryOn filter, and `InvokeError` class with original error preservation
   - Created `src/hooks/use-invoke-with-retry.test.ts` — 9 tests covering first-attempt success, retry on failure, max retries exceeded, retryOn filter, InvokeError properties, exponential backoff timing, and default options

4. **Q-1: Expanded Frontend Test Coverage**:
   - Created `src/lib/export-utils.test.ts` — 8 tests for CSV export with null/undefined values, commas, quotes, newlines, empty data, and mixed types
   - Created `src/hooks/useSortable.test.ts` — 10 tests for sorting behavior including ascending/descending, multi-key, empty data, single element, case-insensitive strings, indicator helper, and default sort params
   - Total test count increased from 35 to 62 across 7 test files

### Modified Files
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/auth.rs` | 193 | **CREATED**: Auth module with session management, permissions, guard functions, 10 unit tests |
| `src-tauri/src/auth_commands.rs` | 48 | **CREATED**: 4 Tauri auth commands (login, logout, status, check) |
| `src-tauri/src/main.rs` | ~5 | **MODIFIED**: Added `mod auth_commands;`, `mod auth;`, updated `run_ps` to use auth guard, added auth commands to invoke_handler |
| `src/hooks/use-invoke-with-retry.ts` | 85 | **CREATED**: Retry wrapper with exponential backoff for Tauri invocations |
| `src/hooks/use-invoke-with-retry.test.ts` | 100 | **CREATED**: 9 tests for retry logic |
| `src/lib/export-utils.test.ts` | 56 | **CREATED**: 8 tests for CSV export utility |
| `src/hooks/useSortable.test.ts` | 116 | **CREATED**: 10 tests for sortable hook |
| `docs/COMPREHENSIVE-INVENTORY.md` | ~400 | **CREATED**: Master inventory of all features, phases, tasks, and ideas |

### Verification
- `npx vitest run` ✅ 62 tests, 7 files, 0 failures (was 35 tests, 4 files)
- `npm run build` ✅ 13,568 modules, 0 errors
- `tsc` ✅ 0 errors

---

## Session 2026-06-26 (Session 36) — Wave 1: C-2 Vault Keys + C-9 Webhook Validation + P-4 EncodedCommand + F-1 Blind Casts

### What was done
1. **C-2: API Keys in Vault (vault.rs)**:
   - Added `kb_confluence_token` and `kb_servicenow_password` to `SECRET_KEYS` constant array so both get encrypted via vault
   - Config serialization now encrypts 8 secret fields instead of 6

2. **C-9: Webhook URL Input Sanitization (ticket_ops.rs)**:
   - Added `validate_webhook_url()` function with:
     - Injection character detection (16 chars blocked: `' " ; ` ` $ ( ) { } [ ] | & < > # \n \r`)
     - HTTPS scheme enforcement only
     - IP address literal rejection (SSRF prevention)
     - Localhost/127.0.0.1/::1/0.0.0.0 rejection
     - FQDN validation (≥2 labels, 1-63 chars each, alphanumeric + hyphens only, no leading/trailing hyphens)
   - Wired into `send_webhook()` as hard error before request
   - Wired into `test_webhook()` as soft error in result body

3. **P-4: EncodedCommand for PowerShell Execution (ps.rs)**:
   - Added `encode_ps_command()` — converts command to Base64 UTF-16LE for secure `-EncodedCommand` usage
   - Changed `run_local()` from `-Command` to `-EncodedCommand` — eliminates all shell injection vectors
   - Removed `-encodedcommand` from DENYLIST since it's now used legitimately and safely
   - `shell_escape_single()` retained for backward compatibility in WMI filters (sccm.rs)

4. **P-10: Parallel Execution Safety** (already implemented):
   - Confirmed `MAX_CONCURRENT_PS = 4` semaphore already existed and was wired
   - `acquire_ps_permit()` / `active_ps_count()` already functional

5. **C-12: PS Output Sanitization** (already implemented):
   - Confirmed `sanitize_output()` already exists with regex patterns for passwords, connection strings, bearer tokens
   - Already wired into `run_local()` pipeline after output capture, before `truncate_output()`

6. **F-1: Fixed Record<string, unknown> blind cast in useSortable.ts**:
   - Changed `(a as Record<string, string | number | boolean | null | undefined>)[sortBy]` to use double-cast pattern with `as unknown as Record<string, unknown>`

### Modified Files
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/vault.rs` | 2 | **MODIFIED**: Added 2 new secret keys to `SECRET_KEYS` |
| `src-tauri/src/ticket_ops.rs` | +65 | **MODIFIED**: Added `validate_webhook_url()` + wired into `send_webhook()`/`test_webhook()` |
| `src-tauri/src/ps.rs` | +20, -1 | **MODIFIED**: Added `encode_ps_command()`, switched `run_local()` to `-EncodedCommand`, removed `-encodedcommand` from DENYLIST |
| `src/hooks/useSortable.ts` | 4 | **MODIFIED**: Fixed blind cast on lines 72-76 |

### Issues Still Open (Phase D/E/F)
| Phase | Open Issues | Priority |
|-------|-------------|----------|
| Security (C series) | 6 (C-2 wiring, C-6, C-8, C-11, C-13, C-14) | Medium |
| Backend (P series) | 6 (P-5, P-6, P-7, P-8, P-9, P-11) | Med-High |
| Frontend (F series) | 10 (F-1 partial, F-4, F-11, F-12, F-15, F-16, F-19, F-20, F-23, F-24) | Med-High |
| Architecture (A series) | 7 (A-1 through A-7, A-10, A-11) | Medium |
| QA (Q series) | 3 (Q-2, Q-3, Q-10/Q-11) | Medium |
| Low Priority | 8 (C-13, C-14, F-22, F-25, A-10, A-12, Q-14, Q-15) | Low |

### Verification
- `cargo check` (pending)
- `npx vitest run` (pending)
- `npm run typecheck` (pending)