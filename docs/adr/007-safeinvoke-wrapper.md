# 007: safeInvoke() Wrapper Pattern

**Status:** Accepted  
**Date:** 2026-07-27

## Context

Tauri `invoke()` calls can fail for transient reasons (network timeout, PS process crash, rate limiting). Without retry logic, users see cryptic errors that could be resolved automatically. Additionally, `invoke()` is not available in browser dev mode — calling it without Tauri throws confusing errors.

## Decision

All IPC calls go through `safeInvoke()` in `src/lib/tauri-commands.ts` — a wrapper that:
- Checks if `invoke()` is available (throws a clear "run inside Tauri" error in browser dev mode)
- Supports configurable retry with exponential backoff for transient errors
- Provides a single point for logging, metrics, and error normalization

No React component calls `invoke()` directly. The wrapper file (`tauri-commands.ts`) exposes 235 typed async functions, one per Tauri command, all using `safeInvoke`.

## Consequences

- **Positive:** Consistent error handling across all IPC calls.
- **Positive:** Retry logic is centralized — one fix covers all commands.
- **Positive:** Developer experience is better — clear error in browser dev mode.
- **Negative:** Every new Tauri command requires a wrapper function (intentional — this is the typed IPC contract from C3).

## Compliance

Verify:
- No direct `invoke()` calls in React components (grep for `invoke(` in `src/features/` — should be zero)
- Every new Tauri command gets a wrapper in `tauri-commands.ts`
- The `safeInvoke` function signature is not bypassed
