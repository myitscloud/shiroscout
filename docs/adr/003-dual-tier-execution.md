# 003: Native Rust + PowerShell Dual-Tier Execution

**Status:** Accepted  
**Date:** 2026-07-27

## Context

ShiroScout needs to execute Windows diagnostic and remediation commands. The project has undergone a phased migration from PowerShell-only to native Rust (Phase 11, Phase 16). The architecture needed to support both tiers simultaneously during migration and as a fallback for operations not yet ported.

## Decision

Two execution tiers with an explicit decision matrix:

| Condition | Tier | Mechanism |
|-----------|------|-----------|
| Native implementation exists | 1 (Rust) | Direct Win32 API via `windows-rs` or `sysinfo` |
| Requires WMI/CIM natively | 1 (Rust) | `wmi_native.rs` or `backend/win_wmi.rs` |
| Removable media, unknown scope | 2 (PowerShell) | `ps_runner.rs` → `pwsh.exe` with allowlist |
| Remote target via WinRM | 2 (PowerShell) | `ps_runner.rs` with `-ComputerName` |

The `execute_catalog_command` path for AI agents is restricted to an allowlist (`cmd_catalog.rs`). The general `run_ps` path uses a denylist.

## Consequences

- **Positive:** Tier 1 operations are faster, more secure, and have no PowerShell dependency.
- **Positive:** Tier 2 provides flexibility for operations hard to implement natively (e.g., complex WMI queries).
- **Negative:** Two execution paths means double the maintenance surface.
- **Negative:** Tier 2 carries the security surface of PowerShell (mitigated by allowlist, timeout, and output limits).

## Compliance

Verify:
- New commands should prefer Tier 1 (native Rust) unless there is a documented reason not to
- Tier 2 paths must use `ps_runner.rs`, never direct `Command::new("pwsh.exe")`
- AI agent commands must go through `execute_catalog_command`, not `run_ps`
