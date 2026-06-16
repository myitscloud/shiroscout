# Fix ID Resolution GOTCHA — Duplicate Health Findings Logic

## The Bug

Health snapshot findings from AI Diagnostics showed errors like:

```
create_restore_point: The term 'create_restore_point' is not recognized as a name of a cmdlet
reset_windows_update: The term 'reset_windows_update' is not recognized as a name of a cmdlet
```

## Root Cause

The `HealthFinding` struct returned by `runHealthSnapshot()` contains a `fixId` field — a short string identifier like `"create_restore_point"` or `"reset_windows_update"`. This is **NOT** a PowerShell command. It must be resolved to an actual PowerShell command string before being sent to `runPs()`.

The Rust backend has `rca::resolve_fix_id()` which does this resolution. The frontend needs a matching `resolveFixId()` function.

## The GOTCHA — TWO Locations

The health findings creation logic exists in **TWO separate files**, and both had the same bug:

| File | Line | Status |
|------|------|--------|
| `src/features/ai-diagnostics/ai-diagnostics-context.tsx` | ~242 | Fixed in commit `d0537e8` |
| `src/features/ai-diagnostics/ai-diagnostics.tsx` | ~1267 | Fixed in commit `732a985` |

The page component (`ai-diagnostics.tsx`) has its **OWN** `handleCollectAndAnalyze` function that is a **duplicate** of the context's version. It creates health findings independently and was never updated when the context was fixed.

## Why This Happened

The AI Diagnostics page was originally refactored to use a shared context (`AiDiagnosticsContext`) so state survives page navigation. However, the page component retained its own local `handleCollectAndAnalyze` function that duplicates the context's logic. This is the function that actually runs when the user clicks "Analyze" — the context's version is effectively dead code.

## The Fix

1. Created `src/lib/fix-catalog.ts` with `resolveFixId(fixId)` — a frontend-side switch statement that mirrors Rust's `rca::resolve_fix_id()` for all 28 known fix IDs.

2. Updated BOTH files to call `resolveFixId(h.fixId)` when building health findings:

```typescript
// Before (broken):
command: h.fixId,

// After (fixed):
const [resolvedCmd] = h.fixId ? resolveFixId(h.fixId) : ["", ""];
command: resolvedCmd || h.fixId,
```

## Prevention

When making changes to AI Diagnostics logic, always check **BOTH** files:

- `src/features/ai-diagnostics/ai-diagnostics-context.tsx` — The context provider
- `src/features/ai-diagnostics/ai-diagnostics.tsx` — The page component (has its own duplicate handlers)

Search for patterns like `healthAiFindings`, `handleCollectAndAnalyze`, `handleRun`, `handleRunAll` — if they exist in both files, both need the same fix.

## Files Involved

- `src/lib/fix-catalog.ts` — Created: frontend fix_id → PowerShell command resolver
- `src/features/ai-diagnostics/ai-diagnostics-context.tsx` — Fixed: health findings now resolve fix_id
- `src/features/ai-diagnostics/ai-diagnostics.tsx` — Fixed: duplicate health findings now resolve fix_id
- `src-tauri/src/rca.rs` — Rust-side `resolve_fix_id()` (source of truth for fix IDs)
- `src-tauri/src/health_snapshot.rs` — Returns `HealthFinding` with `fixId` field
