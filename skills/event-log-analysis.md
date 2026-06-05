# Skill: Windows Event Log Analysis

**Domain**: Windows System Administration
**Category**: Diagnostics
**Triggers**: "event log errors", "check event viewer", "what caused this error", "system errors", "application crash log"

## Purpose
Analyze Windows Event Logs to identify system issues, application crashes, and security events. This skill maps common Event IDs to their meanings and remediation steps.

## Key Event Logs

| Log Name | Purpose | Priority |
|----------|---------|----------|
| **System** | OS components, drivers, services | **Highest** — check first |
| **Application** | Installed software, .NET apps, IIS | High |
| **Security** | Logins, privilege use, audit events | Medium (enterprise) |
| **Setup** | Windows installation and updates | Low (selective) |

## Critical System Event IDs

### Service Failures (Provider: "Service Control Manager")
| Event ID | Meaning | Action |
|----------|---------|--------|
| 7031 | Service terminated unexpectedly (with auto-restart count) | Check Application log for crash; if count > 3, service is crash-looping |
| 7034 | Service terminated unexpectedly (no auto-restart) | Check dependencies and binary path |
| 7036 | Service entered Running/Stopped state | Informational — note the state change |
| 7045 | New service installed | Verify if expected; could indicate malware |
| 7000 | Service failed to start (timeout) | Increase service timeout or check for deadlock |
| 7009 | Service timeout (30s default) | Service hung during startup |

### Disk / Storage (Provider: "disk", "Ntfs", "volmgr")
| Event ID | Meaning | Action |
|----------|---------|--------|
| 7 | Bad block on disk | Replace disk immediately |
| 51 | Paging error (disk or memory) | Check disk with chkdsk |
| 55 | NTFS file system corruption | Run `chkdsk /f` |
| 153 | IO operation retried | Imminent disk failure |

### Network (Provider: "Tcpip", "Dhcp-Client")
| Event ID | Meaning | Action |
|----------|---------|--------|
| 4199 | IP address conflict | Find duplicate IP on network |
| 1001 | DHCP lease obtained | Informational |
| 1002 | DHCP lease renewal failed | Check DHCP server availability |
| 4227 | TCP/IP failed to establish connection | Firewall or network issue |

### Shutdown / Reboot (Provider: "User32", "Kernel-General")
| Event ID | Meaning | Action |
|----------|---------|--------|
| 1074 | User-initiated shutdown | Informational — shows who initiated |
| 6008 | Unexpected shutdown | Power failure, BSOD, or crash |
| 41 | System rebooted without clean shutdown | Check for BSOD in memory dump |
| 1001 | BugCheck (BSOD) | Extract bug check code from event details |

## How to Query in ShiroScout

### Get recent critical/warning events
```powershell
Get-WinEvent -LogName System -MaxEvents 100 | 
    Where-Object { $_.LevelDisplayName -in @('Error','Critical','Warning') } | 
    Select-Object TimeCreated, Id, ProviderName, LevelDisplayName, Message |
    Sort-Object TimeCreated -Descending
```

### Get events in a time window (last 1 hour)
```powershell
Get-WinEvent -LogName System -MaxEvents 200 | 
    Where-Object { $_.TimeCreated -gt (Get-Date).AddHours(-1) -and $_.LevelDisplayName -in @('Error','Critical') } | 
    Select-Object TimeCreated, Id, ProviderName, Message
```

### Get all service-related events
```powershell
Get-WinEvent -LogName System -MaxEvents 100 | 
    Where-Object { $_.ProviderName -eq "Service Control Manager" } | 
    Select-Object TimeCreated, Id, Message
```

### Get application crash events
```powershell
Get-WinEvent -LogName Application -MaxEvents 100 | 
    Where-Object { $_.Id -eq 1000 -and $_.ProviderName -eq "Application Error" } | 
    Select-Object TimeCreated, Message
```
Event ID 1000 = Application crash (includes faulting module, exception code, and process ID).

## Event Severity Classification

| Level | Meaning | Response |
|-------|---------|----------|
| **Critical** | System crash or imminent failure | Investigate immediately |
| **Error** | Component failure, data loss | Investigate within the hour |
| **Warning** | Potential issue, degraded performance | Note and monitor |
| **Information** | Normal operation | Ignore unless correlating with other issues |

## Pattern Recognition

**Red Flag Patterns** (require immediate action):
- 5+ Error events in the same provider within 10 minutes → component is failing repeatedly
- Critical event followed by Warning events → cascading failure
- Disk event IDs 7, 51, or 153 → imminent disk failure, backup now
- Service crash (7031/7034) every N minutes → crash loop, service config broken

**False Positives** (can usually ignore):
- DCOM errors (Event 10016) — common, often benign permission issues
- DistributedCOM warnings — rarely indicate real problems
- Time-Service warnings (Event 12, 36) — usually self-correcting
- Kernel-PnP warnings about device setup — may be normal during driver installs

## When to Escalate
- Multiple Critical events in rapid succession (possible hardware failure)
- Security log shows repeated failed logins (possible attack)
- Event log corruption or inability to read the log
- BSOD minidump analysis required (kernel debugging needed)