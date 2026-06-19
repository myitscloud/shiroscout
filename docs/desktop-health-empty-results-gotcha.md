# Desktop Health Empty Results GOTCHA — Silent serde_json Failure

## The Bug

`run_health_snapshot()` returned an empty array `[]` every time. The PS script worked perfectly when run directly (14 findings), but the Rust `run_health_snapshot` command always returned zero results.

## Time Spent

**~15 hours across 3 major debug sessions** (2026-06-17 through 2026-06-18):
- Session 1: Tried ForEach-Object -Parallel, -EncodedCommand, Start-Job timeouts — all dead ends
- Session 2: Built test page, confirmed PS works via `run_ps` directly, but `run_health_snapshot` returns `[]`
- Session 3: Built full 14-check test PS script, checked JSON output types, found the culprit

## Root Cause

**`health_snapshot.rs` line 1125**: `current_value=$np` in the PS script for the Network profile check (#11).

`$np` is `(Get-NetConnectionProfile | Select-Object -First 1).NetworkCategory` — this returns a **string**... sort of. PowerShell's `NetworkCategory` property is actually an enum that displays as a string (`"Private"`, `"Public"`, `"DomainAuthenticated"`). But when you pass it directly to a hashtable value without quotes, PowerShell serializes it as the **integer value** of the enum:

```powershell
# BROKEN: $np = 1 (integer), JSON output: "current_value":1
@{ current_value=$np }

# FIXED: $np = "1" (string), JSON output: "current_value":"1"
@{ current_value="$($np)" }
```

The resulting JSON looked like:
```json
{"title":"Network: Private","current_value":1,"passed":true}
```

`current_value: 1` is a **number**, not a string. The Rust `RawFinding` struct expected `String`:

```rust
#[derive(serde::Deserialize)]
#[allow(non_snake_case)]
struct RawFinding {
    category: String,
    title: String,
    description: String,
    severity: String,
    fix_id: String,
    current_value: String,   // <-- String, but PS emitted a number
    recommended_value: String,
    passed: bool,
}
```

`serde_json::from_str::<Vec<RawFinding>>(&json_str)` failed on the **entire** JSON array because of this one type mismatch. `unwrap_or_default()` silently returned `vec![]`.

## Why It Took So Long to Find

| Reason | Detail |
|--------|--------|
| **Silent failure** | `serde_json` error was swallowed by `unwrap_or_default()` — no log, no error, no hint |
| **Only 1 of 14 checks** | The Network check (#11) was the only one with this bug. Checks 1-10 and 12-14 all emitted strings correctly |
| **Only on certain systems** | `$np` returns `1` (integer) on some systems and `"Private"` (string) on others depending on PS version and locale |
| **Batched script masking** | The batched script was the only version with this bug — the original individual checks worked because they used string interpolation differently |
| **PS bridge vs Rust** | The test page bypassed Rust and called `run_ps` directly, so it never hit the `serde_json` parsing path |

## The Fix

```rust
// In src-tauri/src/health_snapshot.rs, line 1125:
// Before:
current_value=$np
// After:
current_value="$($np)"
```

The `"$($np)"` syntax forces PowerShell to evaluate `$np` as a string expression, ensuring it always serializes as a JSON string.

## Secondary Issues Discovered Along the Way

### 1. Unicode encoding (OEM code page)
PowerShell's default code page (437/850) mangles Unicode characters. `"≥ 1 point"` became `" 1 point"` in the UI. **Fix**: Use `">= 1 point"` instead.

### 2. CIM/WMI cold-start penalty
First PS invocation after app launch takes 25-40 seconds due to CIM/WMI provider warmup. Subsequent runs take ~14-15 seconds. **Fix**: Set frontend timeout to 40 seconds.

## Prevention

When adding new PS checks to the batched script in `health_snapshot.rs`:

1. **Always wrap dynamic values in `"$($var)"`** when used in `@{ key=value }` hashtables — never use bare `$var`
2. **Test with a full 14-element output** — run the script standalone and verify ALL fields are strings via `ConvertTo-Json`
3. **Rust parsing test**: Add a unit test that feeds a full JSON array through `serde_json::from_str::<Vec<RawFinding>>()` to catch type mismatches early
4. **Check for `$null` values**: Any property that might be `$null` will also break serde parsing — wrap with `"$($var ?? 'default')"`

## Diagnostic Tools Created

- `src/features/desktop-health/DesktopHealthSimple.tsx` — Test page with 3 buttons: Scan (Rust), Simple PS (bridge), Health PS Script (direct PS bypass)
- Route: `/test-health` — Remove when no longer needed

## Files Involved

- `src-tauri/src/health_snapshot.rs` — Line 1125 (P0 fix), Lines 1107-1108 (Unicode fix)
- `src/features/desktop-health/desktop-health.tsx` — Timeout 25s→40s, error display, Dashboard-aligned restyle
- `src/features/desktop-health/DesktopHealthSimple.tsx` — Diagnostic test page