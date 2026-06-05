# PowerShell Cmdlet Reference → ShiroScout `ps.rs` & `system.rs`

Extracted from `_agent-repos/powershell/` source code for output parsing ground truth.

## Cmdlets Used by ShiroScout & Their Output Formats

### Get-Service
**Used in**: `system.rs` → `list_services()`, `get_service_status()`
**PowerShell source**: `src/Microsoft.PowerShell.Commands.Management/commands/management/ServiceCommands.cs`

Output fields ShiroScout parses:
| Field | Type | Notes |
|-------|------|-------|
| `Name` | `string` | Service name (short) |
| `DisplayName` | `string` | Human-readable name |
| `Status` | `ServiceControllerStatus` enum | Running, Stopped, Paused, StartPending, StopPending, ContinuePending, PausePending |
| `StartType` | `ServiceStartMode` enum | Automatic, Manual, Disabled, AutomaticDelayedStart |
| `DependentServices` | `ServiceController[]` | List of services that depend on this one |

**Parsing gotcha**: `Status` is an enum, not a string. When converting to JSON with `ConvertTo-Json`, it serializes as the integer value (4=Running, 1=Stopped). Use `| Select-Object Name, DisplayName, @{N='Status';E={$_.Status.ToString()}}` to get string values.

### Get-Process
**Used in**: `system.rs` → `list_processes()`
**PowerShell source**: `src/Microsoft.PowerShell.Commands.Management/commands/management/Process.cs`

Output fields ShiroScout parses:
| Field | Type | Notes |
|-------|------|-------|
| `Id` | `int` | Process ID |
| `Name` | `string` | Process name (no .exe) |
| `CPU` | `double` | CPU time in seconds (cumulative) |
| `WorkingSet` | `long` | Memory in bytes |
| `Responding` | `bool` | Window is responding |

**Parsing gotcha**: `CPU` is cumulative seconds since process start, NOT percentage. To get percentage, calculate delta between two samples. `WorkingSet` is in bytes — divide by 1MB for display.

### Get-WmiObject Win32_LogicalDisk
**Used in**: `system.rs` → `get_disk_info()`
**PowerShell source**: WMI provider (not in PowerShell repo — it's a Windows OS provider)

Output fields ShiroScout parses:
| Field | Type | Notes |
|-------|------|-------|
| `DeviceID` | `string` | Drive letter (C:) |
| `Size` | `uint64` | Total size in bytes |
| `FreeSpace` | `uint64` | Free space in bytes |
| `DriveType` | `uint32` | 3=Local disk, 2=Removable, 4=Network, 5=CD-ROM |
| `FileSystem` | `string` | NTFS, FAT32, etc. |

**Parsing gotcha**: `Size` and `FreeSpace` are `uint64`. PowerShell 5.1 sometimes truncates large values. Use `[uint64]` cast or `Get-CimInstance` instead of `Get-WmiObject` for PowerShell 7.

### Get-NetAdapter
**Used in**: `system.rs` → `get_network_info()`
**PowerShell source**: NetAdapter module (separate from PowerShell core)

Output fields ShiroScout parses:
| Field | Type | Notes |
|-------|------|-------|
| `Name` | `string` | Adapter name |
| `InterfaceDescription` | `string` | Hardware description |
| `Status` | `string` | Up, Down, Disabled |
| `LinkSpeed` | `string` | "1 Gbps", "100 Mbps" (human-readable) |
| `MacAddress` | `string` | Colon-separated hex |

**Parsing gotcha**: `LinkSpeed` is a human-readable string, not a number. Parsing it as numeric will fail. The NetAdapter module may not be installed on all Windows versions — `ps.rs` should handle "module not found" gracefully.

### Get-WindowsUpdate
**Used in**: `system.rs` → `get_windows_updates()`
**PowerShell source**: PSWindowsUpdate module (community module, NOT in PowerShell core)

Output fields ShiroScout parses:
| Field | Type | Notes |
|-------|------|-------|
| `KB` | `string` | KB article ID |
| `Title` | `string` | Update title |
| `Size` | `string` | Human-readable size |
| `Status` | `string` | Installed, Available, Downloading |

**Parsing gotcha**: PSWindowsUpdate is NOT a built-in module. `ps.rs` must check if the module exists before calling it. On fresh Windows installs, this cmdlet will fail. The frontend `windows-update.tsx` should show "Module not installed" rather than an error.

### Get-EventLog
**Used in**: `system.rs` → `get_event_logs()`
**PowerShell source**: `src/Microsoft.PowerShell.Commands.Management/commands/management/EventLog.cs`

Output fields ShiroScout parses:
| Field | Type | Notes |
|-------|------|-------|
| `Index` | `int` | Event ID in the log |
| `TimeGenerated` | `DateTime` | When event occurred |
| `EntryType` | `string` | Error, Warning, Information, SuccessAudit, FailureAudit |
| `Source` | `string` | Application that logged the event |
| `Message` | `string` | Full event message (can be very long) |

**Parsing gotcha**: `Get-EventLog` is deprecated in PowerShell 7 in favor of `Get-WinEvent`. ShiroScout should use `Get-WinEvent -LogName System -MaxEvents 50 | Select-Object TimeCreated, Id, LevelDisplayName, ProviderName, Message` for PowerShell 7 compatibility.

## JSON Output Consistency Issue

**Core problem**: PowerShell 5.1 vs 7 produce different JSON output formats for the same cmdlets.

| Cmdlet | PowerShell 5.1 | PowerShell 7 |
|--------|---------------|-------------|
| `ConvertTo-Json -Depth` | Default depth 2 | Default depth 2 (same) |
| Enum values | Serialize as integers | Serialize as strings |
| `[datetime]` | ISO 8601 with culture-specific | ISO 8601 invariant |
| `[timespan]` | TotalSeconds as double | ISO 8601 duration format |

**Fix in `ps.rs`**: Always add `-Depth 10` to `ConvertTo-Json`. Use `Select-Object` with calculated properties to force string output for enums and consistent date formatting. Example:

```powershell
Get-Service | Select-Object Name, DisplayName, 
    @{N='Status';E={$_.Status.ToString()}}, 
    @{N='StartType';E={$_.StartType.ToString()}} | 
    ConvertTo-Json -Depth 10
```

## Safe Command Execution Patterns

All PowerShell commands in ShiroScout should follow this template:

```powershell
$ErrorActionPreference = 'Stop'
try {
    <command>
    exit 0
} catch {
    Write-Host "SHIROSCOUT_ERROR: $($_.Exception.Message)"
    exit 1
}
```

This ensures:
1. Errors stop execution immediately (don't continue with bad state)
2. ShiroScout can parse the exit code to detect failures
3. Error messages are prefixed for easy extraction from mixed output

The `denylist` in `ps.rs` should block: `Remove-*`, `Format-*`, `Stop-Computer`, `Restart-Computer`, `Clear-*`, `Disable-*` unless explicitly approved.

## Action Items

| Task | Priority | Target File |
|------|----------|-------------|
| Add `-Depth 10` to all `ConvertTo-Json` calls | **P0** | `system.rs` |
| Force enum-to-string in all `Select-Object` pipelines | **P0** | `system.rs` |
| Migrate from `Get-EventLog` to `Get-WinEvent` | **P1** | `system.rs` |
| Add PSWindowsUpdate module check | **P1** | `ps.rs` |
| Standardize error handling wrapper | **P1** | `ps.rs` |
| Handle `Get-WmiObject` → `Get-CimInstance` migration | **P2** | `system.rs` |