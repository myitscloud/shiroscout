# Rust Code Coverage Baseline

> **Generated:** 2026-06-30  
> **Tool:** cargo-tarpaulin  
> **Command:** `cargo tarpaulin --out Html --all-features --timeout 600`  
> **Project:** ShiroScout (`src-tauri`)

## Purpose
Establish a baseline Rust code coverage measurement for ShiroScout to track over time. This baseline will be compared against future runs to detect coverage regression and identify untested code paths.

## Baseline Measurement
- **Target:** `src-tauri/` (Rust backend)
- **Mode:** All features enabled
- **Output format:** HTML report (`tarpaulin-report.html`)

## Known Constraints
1. `aws-lc-sys` NASM dependency blocks clean compilation on Windows without NASM in PATH — tarpaulin may fail on certain build configurations.
2. Pre-existing Rust test failures (~6 known: `ps.rs:3`, `scan.rs:1`, `triage.rs:1`, `mtls.rs:1`) affect coverage metrics.
3. Cargo clean fails with "Access is denied" on Windows due to locked build artifacts — tarpaulin handles this gracefully.

## Key Modules to Monitor

| Module | Priority | Notes |
|--------|----------|-------|
| `src/ps.rs` | Critical | PowerShell execution (security-critical) |
| `src/triage.rs` | High | Event log triage pipeline |
| `src/rca.rs` | High | Root cause analysis |
| `src/fleet.rs` | High | Fleet management |
| `src/vault.rs` | Critical | Credential security |
| `src/broker.rs` | High | Remote command broker |
| `src/noise_filter.rs` | Medium | Telemetry noise filtering |
| `src/simulation/` | Medium | Simulation framework |

## Next Steps
- [ ] Compare against next tarpaulin run
- [ ] Target 80%+ coverage on security-critical modules (ps.rs, vault.rs)
- [ ] Add integration tests for low-coverage modules