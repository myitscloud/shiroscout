# 010: C3 Three-Layer IPC Sync Protocol

**Status:** Accepted  
**Date:** 2026-07-27

## Context

Every IPC call in ShiroScout crosses the TypeScript frontend → Rust backend → (optionally) PowerShell boundary. When one layer changes without the others, the contract breaks — silently at compile time or noisily at runtime. The project experienced this multiple times during the PS→Rust migration.

## Decision

Rule C3 in the charter mandates: any change touching an IPC path must update all three layers in the same change set:

```
TypeScript invoke() call site   ← src/lib/tauri-commands.ts
Rust #[tauri::command] fn sig  ← src-tauri/src/<module>.rs
PowerShell param() block       ← src-tauri/scripts/<script>.ps1 (if Tier 2)
```

The TypeScript interface and Rust struct must be kept in sync. The canonical definition is the Rust struct annotated with `#[derive(Serialize, Deserialize)]`. The frontend wrapper maps Rust's `snake_case` to TypeScript's `camelCase` where needed.

## Consequences

- **Positive:** Cross-layer contract breaks are caught at compile time, not runtime.
- **Positive:** New contributors have a clear template for adding commands.
- **Positive:** The typed wrapper (`tauri-commands.ts`) acts as a living API reference.
- **Negative:** Requires touching 2–3 files for even simple command changes.
- **Negative:** PowerShell scripts that change output shape must update the JSON parsing code.

## Compliance

Verify:
- Search the change set for the command name — all three layers must appear
- `tauri-commands.ts` wrapper function matches the Rust function signature
- If Tier 2, the PowerShell script's JSON output shape matches the Rust deserialization struct
