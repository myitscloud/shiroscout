# ShiroScout — Session Progress Log

> **Purpose:** Updated at the END of every session. Provides continuity across sessions.

*(Note: Older sessions 12-28 have been archived to `MEMORY.md` to maintain file length compliance.)*

---

## Session 2026-06-26 (Session 31) — Phase 2 Frontend Refactoring & Confirm Dialogs

### What was done
1. **TargetBar Monolith Code-Splitting (F-7 context)**:
   - Split the 1500-line `TargetBar.tsx` into 6 maintainable sub-components: `types.ts`, `utils.ts`, `TargetInput.tsx`, `TargetActions.tsx`, `TargetReadiness.tsx`, and `TargetBarModals.tsx`.
   - Maintained all local and global state interactions through custom callbacks and `useTarget` context sharing.
2. **Type Safety Enhancements (F-1)**:
   - Eliminated blind `Record<string, unknown>` type casts across the frontend.
   - Updated `mapADSearchResults` to accurately expect `ADUserRecord[]`.
   - Refactored `SessionPlaybackPanel.tsx` to correctly cast `event.payload` to specific structured interfaces (e.g. `SessionStartPayload`, `SystemSnapshotPayload`) eliminating loose `any/unknown` object references.
3. **Destructive Action Protections (F-8)**:
   - Migrated several irreversible operations to the centralized `useConfirm()` dialog provider.
   - Guarded Active Directory user disable/reset actions (`ad-users.tsx`).
   - Guarded process termination actions (`processes.tsx`).
   - Guarded file deletion actions (`file-explorer.tsx`).
   - Guarded Vault Reset operations (`VaultUnlockScreen.tsx`), replacing standard browser alerts with a double-styled `severity="error"` and `destructiveLabel="Destructive Action"` React modal sequence.
4. **Data-Fetching UX (F-2, F-9)**:
   - Implemented `PageSkeleton` loading states in `Dashboard.tsx` to provide immediate layout feedback when remote or native metrics are loading, eliminating the brief "blank screen" flash.
5. **Typescript Compliance**:
   - Resolved all structural conflicts in `tauri-commands.ts` regarding redefined payload interfaces. Ensured 0 compiler warnings/errors on `npm run build`.

### Modified Files
| File | Lines | Change |
|------|-------|--------|
| `src/features/host-management/TargetBar.tsx` | All | **REFACTORED**: Broken down into 6 modular sub-components. |
| `src/features/host-management/types.ts` | New | **ADDED**: Extracted type definitions. |
| `src/features/host-management/utils.ts` | New | **ADDED**: Extracted helper functions. |
| `src/features/host-management/TargetInput.tsx` | New | **ADDED**: Search field logic. |
| `src/features/host-management/TargetActions.tsx` | New | **ADDED**: Top bar action buttons. |
| `src/features/host-management/TargetReadiness.tsx` | New | **ADDED**: LED Cluster renderer. |
| `src/features/host-management/TargetBarModals.tsx` | New | **ADDED**: Dialogs and scan expansion pane. |
| `src/lib/tauri-commands.ts` | 50-60 | **FIXED**: Cleaned up duplicated types and validated interface compliance. |
| `src/features/ad-users/ad-users.tsx` | ~5-15 | **MODIFIED**: Added `useConfirm()` guards for disable/reset. |
| `src/features/ad-users/ad-users-utils.ts` | ~5 | **FIXED**: Updated `mapADSearchResults` signature to expect `ADUserRecord[]`. |
| `src/features/session-playback/SessionPlaybackPanel.tsx` | ~15 | **FIXED**: Replaced `Record<string, unknown>` with precise payload typings. |
| `src/features/processes/processes.tsx` | ~15-20 | **MODIFIED**: Added `useConfirm()` guard for `killProc`. |
| `src/features/file-explorer/file-explorer.tsx` | ~15 | **MODIFIED**: Swapped custom manual `confirmMsg` modal for standard `useConfirm()`. |
| `src/features/vault/VaultUnlockScreen.tsx` | ~15 | **MODIFIED**: Replaced double `window.confirm` with double `useConfirm()`. |
| `src/features/dashboard/dashboard.tsx` | ~15 | **MODIFIED**: Interjected `<PageSkeleton />` while data loads. |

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
