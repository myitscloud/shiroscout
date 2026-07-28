# 005: Tauri 2 Desktop Shell

**Status:** Accepted  
**Date:** 2026-07-27

## Context

ShiroScout is a desktop application that needs native Windows API access, system tray, auto-update, and a rich frontend UI. Options considered: Electron, Tauri 1, Tauri 2, .NET MAUI, WinUI 3, and a native Windows app.

## Decision

Use Tauri 2 (`@tauri-apps/api` v2) with a React 18 + TypeScript frontend and Rust backend. This decision is codified in the charter as C1 — never emit Tauri v1 APIs.

Key drivers: Tauri 2's capability-based permission model (per-command allowlisting via `capabilities/*.json`), smaller binary size vs Electron, native Rust backend for Win32 API access, and the Tauri plugin ecosystem (shell, updater, opener).

## Consequences

- **Positive:** Rust backend provides native performance and direct Win32 API access via `windows-rs`.
- **Positive:** Tauri 2's capability system provides fine-grained permission control per command.
- **Positive:** Bundle is ~10 MB vs ~150 MB for Electron.
- **Negative:** Tauri 2 is relatively new — smaller ecosystem and fewer community resources than Electron.
- **Negative:** WebView2 dependency (bundled with Windows 11, so acceptable).
- **Negative:** Requires Rust toolchain for development — steeper learning curve.

## Compliance

Verify:
- No `@tauri-apps/api` v1 imports (grep for `@tauri-apps/api` — should resolve to v2 paths)
- No Tauri v1 config keys in `tauri.conf.json`
- All IPC uses `invoke` from `@tauri-apps/api/core`, not `@tauri-apps/api/tauri`
- Capability files in `src-tauri/capabilities/` use Tauri 2 format
