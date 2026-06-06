# AGENT.md — Cline Agent Rules for ShiroScout

> These rules are for Cline (the AI agent) when debugging or implementing features in this project. They ensure every issue is traced through all three architectural layers before a fix is proposed.

---

## Rule #1 — Full-Stack Triage (Mandatory)

**For every bug report, failing command, or unexpected behavior, you MUST inspect all three layers before proposing a fix:**

| Layer | Location | What to Check |
|-------|----------|---------------|
| **PowerShell command** | The actual PS string passed to `runPs()` / `run_ps()` | Is the command syntactically valid? Does it work in `-NonInteractive` mode? Does it require console input (`ReadConsole()` vs pipeline stdin)? Does it schedule deferred work (reboot) that returns immediately vs hanging? |
| **React frontend** | `src/features/*.tsx`, `src/lib/tauri-commands.ts` | What command string is the UI sending? What timeout is configured? What error handling wraps the `invoke()` call? Is the button state machine (idle→running→done/error) correct? |
| **Rust backend** | `src-tauri/src/ps.rs`, `src-tauri/src/commands.rs`, `src-tauri/src/system.rs` | How does PowerShell get spawned (`-NoProfile -NonInteractive`)? Is the command going through `run_local()` or `run_remote()`? Is there a deny-list blocking it? Is the timeout appropriate? |

**Never** change a PowerShell command string in the frontend without understanding how `ps.rs` will execute it and whether it will behave differently under `-NonInteractive`.

---

## Rule #2 — PowerShell Constraints (Always Active)

The PowerShell bridge in `ps.rs` always runs with:
```
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command <cmd>
```

Key implications:
- **No interactive prompts** — Any command that requires user input (Y/N, confirmation, credentials) will hang until timeout
- **Pipeline stdin ≠ console stdin** — `echo Y | chkdsk C: /f` does NOT work because `chkdsk.exe` calls `ReadConsole()`, not `ReadFile(stdin)`. The pipe never delivers the "Y"
- **Prefer cmdlets over legacy .exe** — `Repair-Volume` over `chkdsk.exe`, `Get-NetAdapter` over `netsh`, `Restart-Service` over `net stop/start`
- **System drive writes require reboot scheduling** — `chkdsk C: /f` can't run online. Use `Repair-Volume -DriveLetter C -OfflineScanAndFix` which schedules and returns immediately
- **Timeout default is 60s** (`PsOptions::default()`), disk commands use 120s. Long-running commands (defrag, DISM) may need more

---

## Rule #3 — tauri-commands.ts Is the Single Source of Truth

All `invoke()` calls go through `src/lib/tauri-commands.ts`. When debugging:
1. Check `runPs()` wrapper (line 61): `invoke<PsResult>("run_ps", { cmd, target, timeoutSecs })`
2. Trace to `src-tauri/src/commands.rs` or `main.rs` for the matching `#[tauri::command]`
3. The `system.rs` module contains the actual PS script generation — check there if a command isn't just a raw `runPs()` pass-through

---

## Rule #4 — Deny-List Awareness

`ps.rs` contains a `DENYLIST` (line 23-44) that blocks dangerous patterns before execution:
- `Invoke-Expression`, `DownloadString`, `-EncodedCommand`, `Start-BitsTransfer`
- `iex` (standalone token only)
- `Start-Process powershell` / `Start-Process pwsh`
- `.NET reflection` / `ScriptBlock::Create`

If a command is mysteriously failing with "contains disallowed pattern", check the deny-list in `ps.rs` → `find_denylist_match()`.

---

## Rule #5 — Theme Tokens (No Hardcoded Colors)

The `ss` object from `src/features/shell/theme.ts` contains all design tokens. Never hardcode hex colors. Key tokens:
- `bgBase`, `bgSurface`, `bgRaised`, `bgActive`
- `textPrimary`, `textSecondary`, `textMuted`
- `accentBlue`, `accentBlueBorder`
- `border`, `borderSubtle`
- `badgeOk`/`badgeWarn`/`badgeErr`/`badgeInfo`/`badgePurple` (+ `Bg` variants)
- `ledGreen`, `ledYellow`, `ledRed`
- `fontUI`, `fontMono`

---

## Rule #6 — Tool Button Pattern

Disk, Network, and Quick Fixes pages use `ToolBtn` components with this state machine:
```
idle → (click) → running → done/error → (5-6s timeout) → idle
```

- `runTool(label, cmd)` calls `runPs(cmd, undefined, 120)` for disk tools
- Status tracked in `Record<string, ToolStatus>` via `setStatus()`
- Errors caught in `execRunTool()` — checks `result.success` and extracts `result.stderr`
- If a command will schedule deferred work (reboot chkdsk), it MUST return exit code 0 immediately, or the button spins for the full timeout

---

## Rule #7 — Skill Files Reference

`skills/*.md` files contain canonical PowerShell snippets. When fixing a command:
1. Check the relevant skill file for the recommended approach
2. If the skill file recommends a legacy `.exe` (like `chkdsk`), consider upgrading to the modern cmdlet
3. Update the skill file to match any command changes

---

## Summary Checklist (Every Bug Triage)

```
- [ ] Read the PS command string from the frontend button/code
- [ ] Read ps.rs to confirm how it's spawned (-NonInteractive, -NoProfile, -Command)
- [ ] Test mental model: will this command prompt? pipe stdin? schedule reboot?
- [ ] Check timeout value in the frontend invoke() call vs what the command needs
- [ ] Verify the command isn't in the deny-list
- [ ] Check the relevant skill/*.md for canonical approach
- [ ] Propose fix that works in all three layers