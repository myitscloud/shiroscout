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

## Session 2026-06-26 (Session 34) — Fix Rust Compilation Errors + Q-2 SCCM Unit Tests

### What was done
1. **Fixed 16 pre-existing Rust compilation errors** (5 categories):
   - **rca.rs**: `build_primary_from_config` missing 2nd argument (API key closure) — was not loading vault context
   - **main.rs (ai_analyze_session)**: `get_primary_provider` call missing `state` parameter — added `state: tauri::State` to function signature
   - **main.rs (test_smtp_connection)**: `load_smtp_password` used as bare function pointer instead of closure — wrapped in `|| load_smtp_password(&state)`
   - **config.rs**: Test struct `merge_all_fields_covered` missing `extra: HashMap::new()` field in AppConfig literal
   - **main.rs (6 functions)**: `std::sync::MutexGuard<vault::VaultModule>` held across `.await` points causing Send violations — refactored to scoped blocks `{ let vault = ...; ... }` that auto-drop the guard before await
2. **Q-2 SCCM Unit Tests**: Created 28 comprehensive unit tests for `sccm.rs` covering:
   - Serialization/deserialization of `SccmUpdateInfo`, `SccmApplication`, `SccmHealthStatus` (10 tests)
   - JSON parsing with edge cases (empty arrays, missing fields, camelCase mapping) (6 tests)
   - PowerShell command format verification for all 8 SCCM commands (12 tests)
   - Shell escaping with apostrophes and special characters (2 tests)

### Modified Files
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/main.rs` | ~20 | **FIXED**: 6 scoped-block Send fixes, `ai_analyze_session` state param, SMTP closure wrapping |
| `src-tauri/src/config.rs` | ~6 | **FIXED**: Added `extra: HashMap::new()` to `merge_all_fields_covered` test |
| `src-tauri/src/rca.rs` | ~1 | **FIXED**: Added API key closure arg to `build_primary_from_config` call |
| `src-tauri/src/sccm.rs` | ~448 | **CREATED**: 28 comprehensive unit tests for all SCCM types and command formats |
| `src/lib/tauri-commands.ts` | ~3 | **UNRELATED**: Pre-existing whitespace change from prior session |

### Verification
- `cargo check` ✅ 0 errors, 10 pre-existing warnings
- `cargo test -- sccm` ✅ 28 passed, 0 failed
- `npx vitest run` ✅ 35 tests, 4 files, 0 failures
- `git commit` ✅ `d99891e` — Session 34

---

## Session 2026-06-26 (Session 33) — Security Audit + F-1 Blind Casts + Q-1 Tests

### What was done
1. **Security Audit (P-1, P-2/P-3, C-4)** — All 3 items **verified already implemented**:
   - **P-1 RCE via hostname**: `validate_hostname()` → `run_remote()` both enforce `[a-zA-Z0-9._-]` only; 30+ injection test vectors pass
   - **P-2/P-3 Timeout & Output Limits**: `tokio::time::timeout` wraps every `run_local()` call; `truncate_output()` at 1 MB runs on every stdout/stderr result
   - **C-4 SMTP Vault**: `smtp_password` in `SECRET_KEYS`; `save_smtp_password()` → DPAPI vault; config field `#[serde(skip_serializing_if)]` with deprecated comment
2. **F-1 Blind Cast Fixes**: Replaced `Record<string, unknown>` → `Record<string, unknown>` consistency in `rbac.ts` (`ExecutionTicket.parameters` + `createExecutionTicket` signature)
3. **Q-1 Frontend Tests**: Created `src/components/ErrorBoundary.test.tsx` with 6 vitest tests covering render, error state, custom fallback, error message, onError callback, and recovery button presence.

### Modified Files
| File | Lines | Change |
|------|-------|--------|
| `src/components/ErrorBoundary.test.tsx` | 107 | **CREATED**: 6 vitest tests for ErrorBoundary component (Q-1) |
| `src/types/rbac.ts` | 3 | **FIXED**: Replaced `Record<string, any>` with `Record<string, unknown>` |

### Verification
- `npx vitest run` ✅ 35 tests, 4 files, 0 failures
- `npm run build` ✅ 13,568 modules, 0 errors
- `git commit` ✅ `ff56ab6` — Audit batch

---

## Session 2026-06-26 (Session 32) — F-7 Sidenav Monolith Code Splitting

### What was done
1. **Sidenav Monolith Code-Splitting (F-7)**:
   - Split the 331-line `sidenav.tsx` into 4 clean sub-components under a new `sidenav/` directory:
     - `NavBadge.tsx` — Color-coded badge rendering (err/warn/info/ai/new/ad variants)
     - `NavItem.tsx` — Individual nav link with hover states, keyboard a11y, Tooltip wrapper when collapsed
     - `SidenavToggle.tsx` — Expand/collapse footer button with chevron icons
     - `SectionRenderer.tsx` — Renders a nav section (title + items + separator)
   - Reduced `sidenav.tsx` from 331 lines → ~60 lines (pure container orchestration)
   - Removed unused `si` prop passing, cleaned up imports

### Modified Files
| File | Lines | Change |
|------|-------|--------|
| `src/app/sidenav.tsx` | ~60 | **REWRITTEN**: Reduced from 331→~60 lines. Container only, delegates to 4 sub-components. |
| `src/app/sidenav/NavBadge.tsx` | 41 | **CREATED**: Extracted badge component with variant color mapping. |
| `src/app/sidenav/NavItem.tsx` | 115 | **CREATED**: Extracted nav link item with hover/active/keyboard/Tooltip logic. |
| `src/app/sidenav/SidenavToggle.tsx` | 108 | **CREATED**: Extracted collapse toggle button with chevron SVG icons. |
| `src/app/sidenav/SectionRenderer.tsx` | 78 | **CREATED**: Extracted section title + items + separator rendering. |

### Verification
- `npx tsc --noEmit` ✅ 0 errors
- `npm run build` ✅ 13,568 modules, 0 errors
- `git commit` ✅ `2faf6b6` — 5 files, +363/−281 lines

---

## Session 2026-06-26 (Session 30) — Hostname Discovery Fixes, Credential Injection & Remote Dashboard Rendering

### What was done
1. **System PATH Fix & Cargo Metadata Resolution**:
   - Diagnosed and resolved the `cargo metadata program not found` crash caused by a stray unclosed double-quote (`"`) sitting at the end of the Machine PATH variable (injected by the Windows Performance Toolkit).
   - Wrote and executed an automated PowerShell script to sanitize the System PATH and restore Node/NPM parser functionality.
2. **Rewritten Hostname Discovery Logic**:
   - Refactored `src-tauri/assets/discover.ps1` to clearly decouple Network Reachability checks (Ping, TCP 445, 5985) from Authorization/Authentication checks (`New-CimSession`), ensuring accurate target state detection.
3. **Secure Credential Injection for Discovery & Scanning**:
   - Upgraded `src-tauri/src/discovery.rs` to consume saved credentials from the `CredentialStore` via `State<'_, CredentialStore>`.
   - Safely injected passwords into the runtime using `SHIRO_PASS` environment variables and `-EncodedCommand` base64 payloads to completely eliminate plaintext leak risks or parsing bugs.
   - Refactored `scan.rs` and `discovery.rs` to construct `System.Security.SecureString` purely via .NET character appending instead of relying on the buggy `ConvertTo-SecureString` cmdlet, bypassing `-NoProfile` module autoload failures.
4. **Target Bar UI & Credentials UX**:
   - Enhanced the `TargetBar.tsx` credentials form with correct background/text colors to ensure readability.
   - Re-designed the username input field to be wider and permanently visible.
   - Added an interactive "👁️ Show/Hide" toggle button to the password input field.
5. **Remote Dashboard Data Rendering**:
   - Enhanced the core hardware scanner (`scan.ps1`) to explicitly pull deep WMI parameters (BIOS Serial, Boot Time, CPU Cores/Speed, Used RAM, LoggedInUser).
   - Refactored the `Dashboard.tsx` component to parse the remote `scanResult` and map all fields to the native Dashboard UI cards, replacing empty placeholder dashes with pristine remote asset data.
   - Added logic to automatically suppress and hide ugly `#< CLIXML` remote progress streams from `stderr` inside the `scan.rs` backend.
6. **Fix Library Remote Execution & Visual Connectivity Test**:
   - Confirmed `FixLibrary` implicitly inherits the `target.hostname` context to execute scripts against the selected machine dynamically via `useTrackPs`.
   - Added a new `Send Desktop Popup` testing tool to the `System Tools` category utilizing `msg * /TIME:15`, providing an instantaneous, highly visible popup box on the targeted machine's desktop to cleanly prove remote code execution is working.
7. **Fleet View Integration**:
   - Updated `fleet_scan_computer` inside `fleet.rs` to not only check basic reachability but actually run the full hardware `run_scan` under the hood if the machine connects, successfully populating all CPU/RAM/OS columns inside the Fleet table dynamically.

### Modified Files
| File | Lines | Change |
|------|-------|--------|
| `src-tauri/src/discovery.rs` | 100-150 | **MODIFIED**: Rewritten to pull `cred_store`, construct secure credentials purely via `.NET`, and launch PS using Base64 `-EncodedCommand`. |
| `src-tauri/src/scan.rs` | 50-60 | **MODIFIED**: Replaced `ConvertTo-SecureString` with `.NET` character parsing to bypass `-NoProfile` module loading errors. Included `CLIXML` stream suppression. |
| `src-tauri/src/fleet.rs` | 321 | **FIXED**: Injected `cred_store` state argument into the `discover_target` call to resolve compilation errors and run deep scans for the fleet table. |
| `src-tauri/assets/discover.ps1` | All | **REFACTORED**: Separated online reachability checks from CIM authentication checks. |
| `src-tauri/assets/scan.ps1` | All | **MODIFIED**: Added rich WMI queries for CPU cores, BIOS Serial, Install Date, and Used RAM. Suppressed remote progress streams. |
| `src/features/host-management/TargetBar.tsx` | ~1000-1100 | **MODIFIED**: Resized username field, fixed color mappings, added toggleable password mask button. |
| `src/features/dashboard/dashboard.tsx` | ~100-300 | **MODIFIED**: Added parsed JSON mapping logic to hydrate remote scan outputs directly into the Dashboard UI grid. |
| `src/features/quick-fixes/quick-fixes.tsx` | ~580-600 | **MODIFIED**: Plumbed `target.hostname` into `useTrackPs` hook. Added "Send Desktop Popup" validation test. |

---

## Session 29: Playbook Engine Expansion & Scan Bug Fixes

(File truncated for readability)