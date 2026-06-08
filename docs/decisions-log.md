# ShiroScout — Architectural Decisions Log

> Format: Per `agents/08-architect.md`. All significant architectural decisions are recorded here. The Architect agent owns this file.

---

## Active Decisions

### DECISION: Tauri v2 as the desktop shell
- **Date:** 2025-Q2 (project inception)
- **Context:** Needed a desktop framework to package the React frontend as a native Windows app with system-level access for PowerShell diagnostics.
- **Options considered:** Electron, WPF, Tauri v1, Tauri v2
- **Decision:** Tauri v2
- **Rationale:** Tauri v2 provides Rust-backed security, smaller bundle size than Electron, and native Windows API access. v2 was chosen over v1 for the improved plugin system, capability-based permissions model, and future-proofing (v1 is in maintenance mode). WPF was rejected for cross-platform potential and React integration complexity.
- **Consequences:** All backend code is Rust. All IPC goes through `#[tauri::command]` handlers. The capabilities/permissions model requires explicit command registration in both `invoke_handler` and `capabilities/`. Bundle output is `.msi` + `.exe`.

---

### DECISION: PowerShell 7.x over Windows PowerShell 5.x
- **Date:** 2025-Q2 (project inception)
- **Context:** The app's core function is executing PowerShell diagnostics and remediation on Windows workstations. Needed to pick a PS version baseline.
- **Options considered:** Windows PowerShell 5.1 (built-in), PowerShell 7.x (requires install), support both
- **Decision:** PowerShell 7.x only
- **Rationale:** PS 7.x is the actively developed, cross-platform future of PowerShell. PS 5.1 is in maintenance mode with deprecated cmdlets (`Get-WmiObject`, `wmic`). Supporting both would double the testing surface and risk stale API usage. The app targets IT technicians who can reasonably be expected to have PS 7 installed.
- **Consequences:** All scripts use PS 7.x cmdlets (`Get-CimInstance` over `Get-WmiObject`). A `check_ps7` command verifies PS 7 availability at startup. The denylist and safety tiers are PS 7.x-specific. Technicians must install PS 7 on target machines.

---

### DECISION: Single PowerShell execution wrapper (ps.rs)
- **Date:** 2025-Q2 (project inception)
- **Context:** Multiple Rust modules need to invoke PowerShell. Without centralization, encoding, timeout, denylist, and error handling would be duplicated or inconsistent.
- **Options considered:** Let each handler spawn powershell.exe directly, create a shared utility module, use a Tauri plugin for PS execution
- **Decision:** Centralized `ps.rs` module as the single execution wrapper
- **Rationale:** A single wrapper enforces consistent encoding (UTF-8), timeout defaults, denylist checks, error propagation, and output size limits. Every PS invocation goes through `ps::run_ps()`. Background tasks (defender scans, SFC, DISM) are the only exceptions — they use `std::process::Command` directly because they're fire-and-forget with event emitters.
- **Consequences:** All PS scripts in `system.rs` flow through `ps::run_ps()`. The denylist is checked once in `ps.rs` before any command reaches `powershell.exe`. All PS output is forced to UTF-8. Output >10MB is truncated. Timeouts are configurable per command.

---

### DECISION: SQLite via rusqlite for fix history
- **Date:** 2025-Q2
- **Context:** Need to persist fix history for similarity search, audit trail, and machine-specific diagnostics. Must work offline on standalone workstations.
- **Options considered:** JSON file, SQLite, PostgreSQL, no persistence (in-memory only)
- **Decision:** SQLite via `rusqlite` crate with bundled compilation
- **Rationale:** SQLite is embedded, requires no server, works fully offline, and the `rusqlite` crate with `bundled` feature compiles SQLite directly into the binary. JSON files would not support efficient similarity search. PostgreSQL requires a server — unacceptable for a standalone desktop tool.
- **Consequences:** Fix history is stored locally at the Tauri app data directory. The `history.rs` module handles CRUD and similarity search. Schema is minimal (fix records with timestamps, machine identifiers, issue keywords, event IDs).

---

### DECISION: DPAPI + keyring for credential storage
- **Date:** 2025-Q2
- **Context:** API keys (OpenAI, Anthropic, OpenRouter) and SMTP passwords must be stored securely on the technician's machine. Plaintext in config.json or environment variables would be a security risk.
- **Options considered:** config.json (plaintext), environment variables, OS keychain, DPAPI, encrypted file
- **Decision:** Windows DPAPI (`dpapi.rs`) for data encryption, `keyring` crate for OS keychain access
- **Rationale:** DPAPI provides hardware-bound encryption tied to the Windows user account — no master password needed. The `keyring` crate uses the OS-native credential store (Windows Credential Manager). This combination ensures credentials are never in plaintext on disk or in environment variables.
- **Consequences:** Credentials are loaded from the keychain at runtime per LLM call (stateless — no cached key in memory longer than needed). `dpapi.rs` encrypts sensitive values before storage. `config.json` never contains secrets. `ps_audit.rs` must not log credential values.

---

### DECISION: Result<T, String> error propagation
- **Date:** 2025-Q2 (project inception)
- **Context:** Tauri commands can return any serializable type. Needed a consistent error propagation strategy across all commands.
- **Options considered:** `Result<T, AppError>` with custom error enum, `Result<T, String>`, `Result<T, Box<dyn Error>>`, allow panics
- **Decision:** `Result<T, String>` for all commands
- **Rationale:** String errors are immediately displayable in the frontend without deserialization complexity. Custom error types add abstraction overhead with minimal benefit for a desktop utility. Panics are unacceptable — every fallible operation must propagate a readable error. `thiserror` is used for library-level error types; `anyhow` for application-level.
- **Consequences:** Every command returns `Result<T, String>`. The frontend always receives a human-readable error string on failure. No `unwrap()` or `expect()` on fallible runtime operations.

---

### DECISION: check_authorized() gating for destructive operations
- **Date:** 2025-Q2
- **Context:** The app can disable users, reset passwords, stop services, kill processes, send WoL packets, and run arbitrary PS fixes. Need a gating mechanism to prevent unauthorized or accidental damage.
- **Options considered:** Tauri permissions alone, frontend confirmation dialogs alone, Rust-side authorization check, no gating
- **Decision:** Rust-side `check_authorized()` function that validates environment attestation before any destructive operation
- **Rationale:** Tauri permissions control which commands can be invoked but don't validate runtime context. Frontend confirmation can be bypassed. A Rust-side check validated against the attestation cache (hardware fingerprint + startup validation) provides defense-in-depth. Destructive operations fail early with a clear error if attestation hasn't been performed.
- **Consequences:** All destructive commands call `check_authorized(&state)?` as their first operation. Attestation must be completed at startup. If attestation fails or hasn't run, destructive operations are blocked. The check is lightweight (reads cached AttestResult from Mutex).

---

### DECISION: Biome for linting and formatting
- **Date:** 2025-Q2
- **Context:** TypeScript/React codebase needs consistent linting and formatting. Needed a tool that is fast, strict, and integrates with the existing toolchain.
- **Options considered:** ESLint + Prettier, Biome, Deno lint, nothing
- **Decision:** Biome via `ultracite` package
- **Rationale:** Biome is significantly faster than ESLint + Prettier (Rust-based), provides both linting and formatting in one tool, and has strict defaults that prevent common React/TypeScript pitfalls. `ultracite` provides pre-configured Biome rules. Integrated with Husky + lint-staged for pre-commit enforcement.
- **Consequences:** `npm run check` and `npm run fix` use Biome. Pre-commit hook blocks commits with lint errors. Configuration is in `biome.json`. Frontend code only (Biome does not run on Rust or PS files).

---

### DECISION: TypeScript bindings auto-generated from Rust structs (ts-rs)
- **Date:** 2026-06-06
- **Context:** 25 hand-maintained TypeScript interfaces in `tauri-commands.ts` mirrored Rust structs. Every Rust field change required a manual TS update, risking silent desync.
- **Options considered:** Manual sync (current), ts-rs crate, typed-builder, hand-write bindings
- **Decision:** ts-rs crate (v10+) with `#[derive(TS)]` + `#[ts(export)]` annotations on all IPC-crossing Rust structs. The `ts-rs` v10 `format` feature has a transitive serde version conflict — temporarily using a manually maintained `src/lib/bindings.ts` until v12 stabilizes.
- **Rationale:** Auto-generation eliminates the most common cross-layer bug class — Rust ↔ TS shape mismatch. Bindings are the single source of truth. Frontend imports from `bindings.ts` and surfaces type errors at `tsc` time.
- **Consequences:** 25 Rust structs annotated with `#[derive(TS)]` + `#[ts(export)]`. `src/lib/bindings.ts` is the canonical TypeScript type file. `src/lib/tauri-commands.ts` re-exports types from bindings. GitHub issue tracks ts-rs v12 upgrade for full automation. npm script `generate-bindings` is a no-op placeholder until then.

---

### DECISION: PowerShell output shape validation tests
- **Date:** 2026-05-31
- **Context:** The PowerShell → Rust deserialization seam is the most failure-prone IPC boundary. PS `ConvertTo-Json` output must match the Rust struct's `serde` field names and types exactly. A mismatch is a runtime error.
- **Options considered:** Manual testing in dev, integration tests only, unit tests that run actual PS scripts
- **Decision:** `cargo test` runs actual PowerShell scripts, parses their JSON output into the expected Rust struct, and asserts deserialization succeeds. Each system feature (dashboard, processes, services, drives, network, events, workstation features, updates, issues) has a `ps_shape_*` test.
- **Rationale:** Catches PS output shape mismatches at build time, not runtime. No mocking — tests run against the real PowerShell instance on the dev machine. If PS 7 is unavailable or output changes shape, `cargo test` fails immediately.
- **Consequences:** 9 `ps_shape_*` tests in `system.rs`. Require PS 7 on the dev machine. Run as part of CI. Each test uses the same PS scripts as production, ensuring parity. Tests are skipped (not failed) if the feature is unavailable (e.g., no update history).

---

## Pending Decisions

<!-- Add new decisions here as they arise -->

---

## Rejected Alternatives

### Rejected: Electron
- **Why considered:** Mature, large ecosystem, well-known
- **Why rejected:** Large bundle size, no native Rust backend, PS execution would require Node.js child_process with less safety control

### Rejected: Windows PowerShell 5.x compatibility
- **Why considered:** Ships with Windows, no install needed
- **Why rejected:** Deprecated cmdlets (`Get-WmiObject`, `wmic`), no future development, would require maintaining two PS dialects

### Rejected: Tauri v1
- **Why considered:** Stable, well-documented
- **Why rejected:** v2 is the current version with improved capabilities model, plugin system, and active maintenance. v1 patterns (`tauri::api::*`) are dead.

### Rejected: Custom error enum for all commands
- **Why considered:** Type-safe error handling
- **Why rejected:** Added abstraction overhead for a desktop utility where human-readable strings are sufficient. String errors are immediately displayable.