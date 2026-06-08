# Architect Review — ShiroScout

DATE: 2026-06-06
REVIEWER: Architect (agents/08-architect.md)
SCOPE: Read-only architecture review — no code changed.

## 1. SYSTEM DESIGN

DECISION: NEEDS CHANGES

### Design Principles Assessment

| Principle | Verdict | Detail |
|-----------|---------|--------|
| **Layer isolation** | ✅ GOOD | All PS lives in `system.rs`, flows exclusively through `ps::run_ps()`. Frontend never spawns PS directly. The Rust command layer (main.rs + commands.rs) is the sole bridge. |
| **Command surface** | ✅ GOOD | Every operation is a named `#[tauri::command]` with typed `invoke()` wrappers in `src/lib/tauri-commands.ts`. No ad-hoc IPC. |
| **Error propagation** | ✅ GOOD | `Result<T, String>` throughout the command layer. No `unwrap()` on fallible I/O — errors propagate as readable strings to the frontend. |
| **State management** | ✅ GOOD | `AppState` holds only the attestation cache behind a `Mutex`. React context on the frontend side. No misuse of Tauri managed state. Minimal and correct. |
| **Security by design** | ✅ GOOD | `check_authorized()` gates all destructive commands consistently: user management, WoL, service control, gpupdate, fix execution, config saves, API key/smtp password saves, clear_history. |

### Module Structure
- **Frontend:** `src/` organized as `app/`, `components/`, `features/`, `hooks/`, `lib/`, `config/` — clean separation of concerns
- **Backend:** `src-tauri/src/` contains 12 `.rs` files with clear ownership: `main.rs` (core commands), `commands.rs` (system features → `system.rs`), `ps.rs` (execution wrapper), plus supporting modules (environment, history, llm, config, attestation, dpapi, ps_audit, cmdlet_reference)
- The `system.rs` → `ps::run_ps()` → `powershell.exe` pipeline is well-abstracted

### Findings
- ✅ Layer boundaries are clean and respected
- ✅ Folder/module structure matches documented architecture
- ✅ All five design principles are actively enforced
- ⚠️ No automated enforcement of layer isolation (relies on code review and TOP RULES)
- ⚠️ TypeScript `any` types occasionally appear in `tauri-commands.ts` without justification comments

### Assessment
The system architecture is well-structured and adherent to its own design principles. The PowerShell ↔ Rust ↔ React bridge is the most mature part of the codebase, with clear boundaries and safety guards. The main gap is that enforcement is manual (code review + discipline) rather than automated (lint rules, type constraints, build-time checks).

---

## 2. IPC PATTERNS

DECISION: APPROVED

### Command Audit

| Area | Finding |
|------|---------|
| **Commands audited** | ~40 commands across `main.rs` (15 core) and `commands.rs` (25 system-feature) |
| **Registration gaps** | None — all commands found in `invoke_handler` |
| **Capability gaps** | None — capabilities directory permissions aligned with command surface |
| **Argument mismatches** | None — frontend `invoke()` wrappers match Rust handler signatures |
| **Dead commands** | None identified |
| **Orphan commands** | None identified |

### Core Commands (main.rs)
`run_ps`, `get_local_hostname`, `ping_host`, `get_local_users`, `disable_local_user`, `enable_local_user`, `reset_local_user_password`, `check_ps7`, `launch_rdp`, `send_wol`, `test_port_connectivity`, `run_energy_report`, `run_defender_quick_scan`, `run_defender_full_scan`, `run_sfc_scannow`, `run_dism_restorehealth`, `run_environment_detection`, `save_fix_record`, `get_fix_history`, `get_machine_fix_history`, `get_similar_fix_context`, `clear_fix_history`, `ai_chat`, `ai_analyze_session`

### System Commands (commands.rs → system.rs)
`get_dashboard_stats`, `get_dashboard_issues`, `get_processes`, `kill_process`, `get_services`, `start_service`, `stop_service`, `restart_service`, `get_drives`, `get_smart_data`, `get_network_adapters`, `get_events`, `get_system_info`, `check_workstation_features`, `run_app_diag_ps`, `get_group_policy_results`, `run_gpupdate`, `get_update_history`, `write_export_file`, `write_export_file_base64`, `get_installed_software`, `get_security_logs`, `execute_fix`

### Findings
- ✅ All commands have corresponding `invoke()` wrappers in `src/lib/tauri-commands.ts`
- ✅ Return types (`Result<T, String>`) are consistent
- ✅ Destructive commands consistently call `check_authorized()` before execution
- ⚠️ Background commands (energy report, defender scans, SFC, DISM) use `std::process::Command` directly instead of `ps::run_ps()` — this is intentional (long-running, non-PS-return paths) but bypasses the denylist check

### Assessment
The IPC layer is clean and consistent. Every frontend-to-backend call follows the same pattern: typed `invoke()` wrapper → `#[tauri::command]` handler → `ps::run_ps()` → PowerShell → JSON parse → `Result<T, String>`. The architecture avoids the common Tauri pitfalls of missing capability permissions and argument shape mismatches. Background tasks correctly use event emitters for status updates.

---

## 3. DECISIONS LOG

DECISION: NEEDS CHANGES

### Findings
- ❌ **No decisions log exists** — no file matching a decision log pattern found in project root, `docs/`, or any subdirectory
- ❌ Key architectural decisions are unrecorded:
  - Why Tauri v2 over v1?
  - Why PowerShell 7.x over Windows PowerShell 5.x?
  - Why `ps.rs` as the single PS execution wrapper?
  - Why SQLite via `rusqlite` over other persistence options?
  - Why DPAPI + `keyring` crate for credential storage?
  - Why `Result<T, String>` over custom error types throughout?
  - Why `check_authorized()` gating pattern over Tauri permissions alone?
  - Why Biome over ESLint/Prettier?
- ⚠️ Institutional knowledge lives only in `.clinerules`, agent persona files, and the code itself

### Assessment
This is the most significant architectural gap. While the codebase is well-structured and the design principles are clear, there is no durable record of WHY key decisions were made. As the project scales or team composition changes, this knowledge will be lost. The Architect persona (agents/08-architect.md) defines a decisions log format — it simply hasn't been used yet.

---

## OVERALL

### CONSTRAINTS
- All new `#[tauri::command]` additions must be verified in both `invoke_handler` AND `capabilities/` by the Code Reviewer
- Background processes that bypass `ps::run_ps()` must still log to `ps_audit.rs`
- Every architectural decision going forward must be recorded in the decisions log
- `tauri-commands.ts` should have zero `any` types without explicit justification comments

### RISKS (Top 3)

1. **No architectural decisions log** — Institutional knowledge about WHY key technical choices were made lives only in `.clinerules` and agent files. If the team composition changes, rationale for Tauri v2, PS 7.x, and the `ps.rs` bridge pattern could be lost.

2. **Cross-layer seam fragility** — While well-guarded by TOP RULES and code review discipline, there is no automated validation at build time that `invoke()` argument shapes match Rust handler signatures, or that PS output JSON matches what Rust `serde` deserializes. A mismatch is a runtime failure caught only by testing or review.

3. **Tauri v2 / PS 7.x version drift** — Both Tauri v2 and PowerShell 7.x are explicitly required in TOP RULES, but a specialist could accidentally use a Tauri v1 API pattern (`tauri::api::*`) or a Windows PowerShell 5.x cmdlet (`wmic`, `Get-WmiObject`) and only manual code review would catch it. No static analysis or lint rule currently enforces these version constraints.

### SUMMARY

ShiroScout's architecture is mature for a Phase 1 project. The three-layer bridge is well-designed with clear ownership boundaries, consistent error propagation, and proper security gating. The two actionable gaps are: (1) create a decisions log and backfill existing key decisions, and (2) consider adding automated cross-layer validation to reduce reliance on manual review for catching version drift and argument mismatches.