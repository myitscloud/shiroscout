# ShiroScout Core Memory

## 1. Architectural Truths & Data Structures
> CRITICAL: Consult this section before creating new IPC commands or data models.

- **Rust -> React IPC:** All Tauri commands return `Result<T, String>`. The frontend must handle the `catch` block.
- **PowerShell Execution:** Handled via `src-tauri/src/ps_runner.rs`. Always use parameterized inputs.
- **Secret Storage:** DPAPI is fully implemented in `vault.rs`. Do not write new caching logic for API keys.
- **Noise Filter Pipeline:** Layer 2 (Invoke-SSTelemetryCollection.ps1) collects -> Layer 3 (noise_filter.rs) optimizes -> Bundle goes to AI agents. The TelemetryNoiseFilterPanel.tsx is the UI over Layers 2+3.
- **Remote Control AI Agents:** Agents are ephemeral (JIT, TTL-bounded). They receive noise-filtered Bundles, never raw event data. Role files in YAML define intent_scope. See `docs/remote-control-agents.md`.
- **Agent Role Files:** YAML format, stored in `simulation/agents/` (lab) or `config/agents/` (prod). Schema: name, role, model, ttl_seconds, intent_scope, permission_mode, prompt.
- **Baseline Storage:** NDJSON + meta.json in `config/baselines/<name>.*`. Captured from a known-good machine, used by noise_filter.rs to subtract expected events.
- **API Key Management:** Keys are user-provided and stored via vault.rs DPAPI. Never stored in config files, logs, or transmitted outside the app.

## 2. Hard-Won Lessons (The "Do Not Do" List)
> CRITICAL: These are previously attempted solutions that FAILED. Do not repeat these mistakes.

- **WMI vs CIM:** Do NOT use `Get-WmiObject`. It hangs on newer Windows builds. Always use `Get-CimInstance`.
- **Tauri CSP:** If Vite fails to load assets, do NOT edit the CSP in `tauri.conf.json`. The issue is usually a missing `localhost` mapping in the Vite config.
- **Dependency Conflicts:** Keep the `windows-rs` crate version locked. Updating it arbitrarily breaks the FFI bindings for system diagnostics.
- **LLM Raw Access:** Never give an AI agent raw PowerShell access (C6 violation). Agents can only call pre-approved commands from `cmd_catalog.rs`. The LLM chooses; it does not invent.
- **Telemetry Noise Filter UI:** The existing panel is functionally complete but UX-heavy for L1-L3 techs. Default to one-click "Analyze This PC" mode; hide advanced knobs behind an expandable section. Techs want answers in <30 seconds.

## 3. Completed Phases (Archived Log)
> Brief summaries of completed work. Move old TODO.md session logs here during the Handoff Ritual.

- **Phase 1 (Foundation):** Tauri boilerplate initialized. Basic React layout complete.
- **Phase 2 (Diagnostics):** Initial PowerShell bridging configured. `Get-NetworkInfo` command wired to frontend.
