# ShiroScout — Session Progress Log

> **Purpose:** Updated at the END of every session. Provides continuity across sessions.

*(Note: Older sessions 12-28 have been archived to `MEMORY.md` to maintain file length compliance.)*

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

**What was done:**
- Added the top 10 most common help desk diagnostic issues as playable runbooks.
- Created a custom "Comprehensive PC Tune-Up & Maintenance" playbook based on the 6-Phase Diagnostic script provided by the user. 
- Added the final 5 suggested playbooks from the original top 150 issues list into the playbook engine.
- Un-hid the "Sync to CMDB" button on the Dashboard and wired up a graceful alert banner instead of a hard crash.
- Fixed CLIXML remote serialization parsing errors in the backend terminal by explicitly hiding PS progress streams.
- Fixed the `TargetBar` credential key visibility for remote hosts.
- Re-architected inline script variable injections (`TargetHost`) inside `discovery.rs` to stop them from dropping to `$null` during compilation.

**Next Priority**:
- Security items (per-command rate limiter wiring, idle session lock)
