# PS & Rust Performance Rules for ShiroScout Agents
> **Audience:** PowerShell Expert agent + Rust Backend Developer agent
> **Goal:** Keep dashboard page loads sub-second by following these rules on every script/command.

---

## PowerShell: TOP 5 RULES (apply to every `system.rs` script)

### 1. Parallel execution always
- Use `ForEach-Object -Parallel` (PS 7+) with `-ThrottleLimit 4` for independent health checks.
- For PS 5.1 fallback: use Runspaces (threads, not `Start-Job` — no child process overhead).
- **Rule:** Never run sequential health checks if they don't depend on each other.

### 2. CIM, never WMI
- `Get-CimInstance`, never `Get-WmiObject` (deprecated, slower RPC).
- Always `-Filter` at the source. Never pipe to `Where-Object`:
  ```powershell
  # ✅ Fast
  Get-CimInstance Win32_Service -Filter "State = 'Running'"
  # ❌ Slow
  Get-CimInstance Win32_Service | Where-Object {$_.State -eq 'Running'}
  ```

### 3. Event log queries must use FilterHashtable
- Use `Get-WinEvent -FilterHashtable @{LogName='System'; Level=2; StartTime=(Get-Date).AddDays(-1)}`
- Never use `Get-EventLog` or unfiltered `Get-WinEvent` piped to `Where-Object`.

### 4. Array method calls, not pipeline
- `$items.Where({$_.Status -eq 'Running'})` — not `$items | Where-Object`
- `$items.ForEach({$_.Process()})` — not `$items | ForEach-Object`
- Never use `+=` on arrays; use `[System.Collections.Generic.List[object]]::new()` instead.

### 5. Cache live data — don't run on every page load
- Write results to JSON cache file or SQLite. UI reads cache, not live PS.
- Background refresh every 1–5 minutes via periodic task.
- **Rule:** Dashboard `useEffect` on mount reads a file; doesn't spawn PowerShell.

---

## Rust Backend: TOP 3 RULES

### 1. All Tauri commands = `async fn`
- Never block the frontend thread. Every `#[tauri::command]` is async.

### 2. Parallel PS invocations when safe
- If a page needs 3 independent PS calls, spawn them concurrently with `tokio::join!` or `futures::join_all`.
- Don't await each sequentially unless they depend on each other.

### 3. Timeouts on every PS call
- Use the `ps::run_ps()` timeout parameter:
  - 10s for info queries
  - 30s for general diagnostics
  - 60s for complex operations
- Kill the process if it exceeds the timeout — don't leave zombies.

---

## Minimum Checklist Per Script/Command

Before writing or committing any PS script or Rust command handler:
- [ ] All CIM queries use `-Filter` (not pipeline `Where-Object`)
- [ ] All event log queries use `-FilterHashtable`
- [ ] Independent operations run in parallel (PS: `ForEach-Object -Parallel`, Rust: `tokio::join!`)
- [ ] Large results go to cache file, not returned inline to UI
- [ ] Timeout is set and appropriate for the operation type
- [ ] `$ErrorActionPreference = 'Stop'` at top of every PS script
- [ ] Output uses `ConvertTo-Json -Compress` for clean parsing