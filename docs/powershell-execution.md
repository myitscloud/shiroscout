# PowerShell Execution Modes

ShiroScout uses three distinct PowerShell execution modes, each with specific use cases and security considerations.

## 1. Local Execution (`run_ps`)

**File:** `src-tauri/src/ps.rs` — `run_ps()` function

**Purpose:** Execute PowerShell commands on the local machine.

**How it works:**
- Spawns `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "<command>"`
- Command is checked against a denylist of 15 known-bad patterns
- Output is captured from stdout/stderr
- Configurable timeout (default: varies by command)
- Output is truncated at 10 MB

**Security considerations:**
- Uses a denylist approach (not an allowlist) — inherently incomplete
- Frontend can pass arbitrary PowerShell strings
- Primary consumer: `terminal-console.tsx` (interactive PS console)

**When to use:**
- Running diagnostic commands on the local PC
- Executing remediation scripts
- Interactive PowerShell console

## 2. Remote Execution (`run_remote`)

**File:** `src-tauri/src/ps.rs` — `run_remote()` function

**Purpose:** Execute PowerShell commands on a remote machine via WinRM.

**How it works:**
- Validates hostname against `[a-zA-Z0-9._-]` pattern (max 253 chars)
- Embeds command in `Invoke-Command -ComputerName '{target}' -ScriptBlock { {cmd} }`
- Uses `}` → `}}` escaping to prevent script block injection
- Configurable timeout

**Security considerations:**
- Hostname validation prevents injection via hostname field
- Any PowerShell command can be executed on any reachable WinRM host
- Lateral movement risk if technician workstation is compromised

**When to use:**
- Running commands on domain-joined remote PCs
- Remote diagnostics and remediation

## 3. SCCM Execution (`run_sccm_*` functions)

**File:** `src-tauri/src/sccm.rs`

**Purpose:** Execute SCCM-related PowerShell commands.

**Functions:**
- `run_sccm_updates` — List pending/installed updates
- `run_sccm_actions` — Trigger Configuration Manager actions
- `run_sccm_software_center` — Query available/installed software
- `run_sccm_health_check` — Verify SCCM client health

**Security considerations:**
- All commands are pre-defined (not user-supplied)
- Requires SCCM client (CcmExec) to be running
- Gated by frontend SCCM status check

**When to use:**
- Managing SCCM client on the local or remote PC

## Best Practices

1. **Always use `-NoProfile`** — Prevents user profile interference
2. **Always use `-NonInteractive`** — Prevents blocking prompts
3. **Always validate hostnames** — Use `validate_hostname()` for remote targets
4. **Set appropriate timeouts** — SCCM operations need longer timeouts (120s+)
5. **Handle errors gracefully** — Map PowerShell errors to user-friendly messages
6. **Never bypass the denylist** — Adding exceptions weakens security
