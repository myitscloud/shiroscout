# 002: CIM over WMI for All Queries

**Status:** Accepted  
**Date:** 2026-07-27

## Context

ShiroScout queries Windows management instrumentation extensively — services, disks, network adapters, BIOS, OS info, SCCM, etc. Two protocols exist: WMI (via `Get-WmiObject` in PowerShell) and CIM (via `Get-CimInstance`). The project originally used `Get-WmiObject` but encountered hangs on newer Windows builds.

## Decision

Always use CIM (`Get-CimInstance`) for PowerShell-based queries. For native Rust code, use the `wmi_native.rs` COM engine or `backend/win_wmi.rs` to execute WMI queries via `IWbemServices`. Never call `Get-WmiObject` or `wmic.exe`.

This is codified in MEMORY.md §2 as the first hard-won lesson.

## Consequences

- **Positive:** CIM uses WinRM under the hood, which is more reliable on modern Windows builds and supports remote queries natively.
- **Positive:** CIM returns typed objects (no string parsing), aligning with C11.
- **Negative:** CIM requires PowerShell 3+, but ShiroScout requires PowerShell 7.x anyway.
- **Negative:** CIM has a cold-start delay (~5–10s first call) — mitigated by a PS provider warm-up at app startup.

## Compliance

Verify:
- No `Get-WmiObject` calls in any `.ps1` or `.rs` file (grep for `Get-WmiObject`)
- No `wmic.exe` calls (grep for `wmic`)
- All management queries use `Get-CimInstance` or the native `wmi_native.rs` engine
