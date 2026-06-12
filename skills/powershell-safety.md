# Skill: PowerShell Execution Safety

**Domain**: Windows System Administration
**Category**: Safety / Guardrails
**Triggers**: "run this command", "is this safe", "can I run this", "what happens if I", "should I use -Force"

## Purpose
Ensure all PowerShell commands suggested or executed through ShiroScout are safe. This skill classifies commands into safety tiers and enforces approval requirements.

## Command Safety Tiers

### 🟢 Tier 1 — Safe (Auto-Execute)
These are read-only commands. They cannot modify the system. ShiroScout can execute them without confirmation.

| Category | Cmdlets |
|----------|---------|
| **Information** | `Get-*`, `Test-*`, `Resolve-*`, `Measure-*`, `Select-*`, `Where-*`, `Sort-*`, `Format-*` |
| **Diagnostics** | `Test-Connection`, `Test-NetConnection`, `Resolve-DnsName`, `tracert`, `pathping` |
| **Query** | `Get-WmiObject`, `Get-CimInstance`, `Get-WinEvent`, `Get-EventLog` |
| **Status** | `Get-Service`, `Get-Process`, `Get-Volume`, `Get-PhysicalDisk`, `Get-NetAdapter` |

**No confirmation needed.** These are safe to run on any production system.

### 🟡 Tier 2 — Caution (Prompt Before Execute)
These commands modify system state but are generally safe. ShiroScout should show a confirmation dialog: "About to run: `<command>`. Proceed?"

| Category | Cmdlets | Risk |
|----------|---------|------|
| **Service control** | `Start-Service`, `Stop-Service`, `Restart-Service` | May disrupt applications |
| **Process management** | `Stop-Process` | Killing wrong process may cause data loss |
| **Network changes** | `Enable-NetAdapter`, `Disable-NetAdapter`, `Set-DnsClientServerAddress` | May disconnect the machine |
| **Software install** | `Start-Process msiexec`, `winget install` | May install unwanted software |
| **Cleanup** | `Remove-Item` (non-system paths), `Clear-RecycleBin` | Deletion is hard to undo |
| **Service config** | `Set-Service` (start type changes) | Service may not start on reboot |
| **Registry read/write** | `Get-ItemProperty`, `Set-ItemProperty` (HKCU only) | User-level only |

**Must show confirmation.** Default to "Cancel" — user must explicitly "Approve."

### 🔴 Tier 3 — Dangerous (Require Admin + Explicit Approval)
These commands can crash the system, delete critical data, or remove security. ShiroScout must BLOCK these unless the technician explicitly overrides.

| Category | Cmdlets | Risk |
|----------|---------|------|
| **System restart** | `Restart-Computer`, `Stop-Computer`, `shutdown` | Disrupts all users |
| **Destructive disk** | `Format-*`, `Clear-Disk`, `Initialize-Disk` | Destroys all data |
| **System file deletion** | `Remove-Item` (System32, Windows, Program Files) | Breaks the OS |
| **Registry HKLM** | `Set-ItemProperty`, `Remove-ItemProperty` (HKLM) | System-wide changes |
| **Policy changes** | `Set-ExecutionPolicy`, `secedit` | May lock out users |
| **Firewall disable** | `Set-NetFirewallProfile -Enabled False` | Removes security |
| **User deletion** | `Remove-LocalUser`, `Remove-ADUser` | Irreversible |
| **Mass deletion** | `Remove-Item -Recurse` on large directories | Accidental data loss |

**Must get secondary approval.** Two-step confirmation: "This command will [describe impact]. Type 'YES' to continue."

### ⛔ Tier 4 — Blocked (Never Execute)
These commands are permanently blocked in ShiroScout's `denylist` in `ps.rs`. They cannot be overridden.

| Category | Cmdlets | Why Blocked |
|----------|---------|-------------|
| **Encryption tampering** | `Disable-BitLocker`, `Suspend-BitLocker` | Compromises data protection |
| **Security disable** | `Set-MpPreference -DisableRealtimeMonitoring $true` | Disables antivirus |
| **Remote code** | `Invoke-Expression`, `iex` on untrusted input | Code injection risk |
| **Credential theft** | Any command piping to `Out-File` with credential objects | Credential dumping |
| **Obfuscation** | Base64-encoded commands, `-EncodedCommand` | Hides malicious intent |

**No override possible.** These are permanently blocked by the `denylist` check in `ps.rs` before any command reaches PowerShell.

## System File Protection Rules

### Never Delete These Paths
```
C:\Windows\System32\*       # OS core
C:\Windows\SysWOW64\*       # 32-bit subsystem
C:\Windows\Boot\*           # Bootloader
C:\Windows\WinSxS\*         # Component store (use DISM instead)
C:\Program Files\*          # Installed software (use uninstaller)
C:\Program Files (x86)\*    # Installed 32-bit software
C:\ProgramData\Microsoft\*  # System application data
```

### Safe to Delete These
```
C:\Windows\Temp\*           # System temp files
C:\Users\*\AppData\Local\Temp\*  # User temp files
C:\Windows\SoftwareDistribution\Download\*  # Windows Update cache
C:\Windows\Prefetch\*       # Prefetch cache (rebuilds automatically)
```

## Confirmation Dialog Requirements

### Tier 2 (Caution) — Single Confirmation
```
┌─────────────────────────────────────────┐
│ ⚠️ ShiroScout is about to run:          │
│                                          │
│ Restart-Service -Name "Spooler"          │
│                                          │
│ This will restart the Print Spooler.     │
│ Active print jobs will be lost.          │
│                                          │
│         [Cancel]       [Approve]         │
└─────────────────────────────────────────┘
```

### Tier 3 (Dangerous) — Double Confirmation
```
┌─────────────────────────────────────────┐
│ 🛑 DANGEROUS COMMAND DETECTED           │
│                                          │
│ Restart-Computer -Force                  │
│                                          │
│ This will IMMEDIATELY restart the PC.    │
│ All unsaved work will be lost.           │
│ All connected users will be disconnected.│
│                                          │
│ Type YES to confirm: ___________         │
│                                          │
│         [Cancel]                        │
└─────────────────────────────────────────┘
```

## PowerShell Session Hardening

All PowerShell sessions spawned by `ps.rs` use these flags:
```
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -NoLogo
```

Additional hardening applied at the `ps.rs` level:
1. **Command Denylist**: Checked BEFORE `powershell.exe` is spawned
2. **Timeout**: Every command has a timeout (default 30s, configurable per command)
3. **Output size limit**: Responses >10MB are truncated to prevent memory exhaustion
4. **No credential passthrough**: Credentials are never embedded in command strings
5. **UTF-8 output**: All output is forced to UTF-8 to prevent encoding-based injection

## When the AI Suggests a Command

When ShiroScout's AI chat proposes a PowerShell command:
1. The command is classified into a tier
2. The tier determines the confirmation flow
3. The technician must approve before execution
4. The command is logged to SQLite fix-history
5. The result is displayed with before/after comparison

The AI SHOULD NOT execute commands directly. All commands must pass through the `ps.rs` safety pipeline.