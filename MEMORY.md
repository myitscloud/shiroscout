# ShiroScout Core Memory

## 1. Architectural Truths & Data Structures
> CRITICAL: Consult this section before creating new IPC commands or data models.

- **Rust -> React IPC:** All Tauri commands return `Result<T, String>`. The frontend must handle the `catch` block.
- **PowerShell Execution:** Handled via `src-tauri/src/ps_runner.rs`. Always use parameterized inputs.
- **Secret Storage:** DPAPI is fully implemented in `vault.rs`. Do not write new caching logic for API keys.

## 2. Hard-Won Lessons (The "Do Not Do" List)
> CRITICAL: These are previously attempted solutions that FAILED. Do not repeat these mistakes.

- **WMI vs CIM:** Do NOT use `Get-WmiObject`. It hangs on newer Windows builds. Always use `Get-CimInstance`.
- **Tauri CSP:** If Vite fails to load assets, do NOT edit the CSP in `tauri.conf.json`. The issue is usually a missing `localhost` mapping in the Vite config.
- **Dependency Conflicts:** Keep the `windows-rs` crate version locked. Updating it arbitrarily breaks the FFI bindings for system diagnostics.

## 3. Completed Phases (Archived Log)
> Brief summaries of completed work. Move old TODO.md session logs here during the Handoff Ritual.

- **Phase 1 (Foundation):** Tauri boilerplate initialized. Basic React layout complete.
- **Phase 2 (Diagnostics):** Initial PowerShell bridging configured. `Get-NetworkInfo` command wired to frontend.