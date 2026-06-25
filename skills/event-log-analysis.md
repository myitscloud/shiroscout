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

---

## 🔬 Native Rust Event Log Querying (windows-rs)

To maximize performance and eliminate process-spawning overhead, ShiroScout queries the native Windows Event Log subsystem (`wevtapi.dll`) directly using Microsoft's `windows` crate (0.62.x) with the `Win32_System_EventLog` feature enabled.

### 1. Kernel-Level XPath Querying
We never retrieve unfiltered events in Rust memory. Pass a structured XPath 1.0 query directly to the Windows Kernel via `EvtQuery` to filter events at the disk level in milliseconds:

```rust
use windows::Win32::System::EventLog::{EvtQuery, EvtQueryChannelPath, EvtQueryReverseDirection};
use windows::core::PCWSTR;

fn query_hardware_anomalies() -> Result<windows::Win32::Foundation::HANDLE, String> {
    let channel = encode_wstring("System");
    let xpath = encode_wstring(
        "*[System[(Level=1 or Level=2 or Level=3) and (EventID=7 or EventID=11 or EventID=41 or EventID=1001)]]"
    );

    unsafe {
        let handle = EvtQuery(
            None,
            PCWSTR(channel.as_ptr()),
            PCWSTR(xpath.as_ptr()),
            EvtQueryChannelPath | EvtQueryReverseDirection, // Reverse = newest first
        );
        if handle.is_invalid() {
            return Err("Failed to execute native kernel-level EventLog query.".to_string());
        }
        Ok(handle)
    }
}

fn encode_wstring(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}
```

### 2. Multi-Threaded Chunking (EvtNext)
Poll event records incrementally inside a dedicated Rust background thread via `EvtNext`. Convert them immediately into a lightweight, flat memory struct (`ShiroEvent`) and recycle the Windows event handles immediately to keep the Tauri UI completely lag-free:

```rust
pub struct ShiroEvent {
    pub event_id: u32,
    pub level: u8,
    pub timestamp: String,
    pub provider: String,
    pub message: String,
}
```

### 3. Binary Property Rendering (EvtRenderEventValues)
Do NOT render raw XML strings (`EvtRenderEventXml`) to parse them in Rust. Instead, call `EvtRenderEventValues` to query binary properties directly into a fast array of variants, bypassing regex parsing and XML string allocations entirely.

---

## 🧠 Two-Tier High-Signal AI Filtering Architecture

When an anomaly is detected, we do not flood the LLM agent's context with raw text log files. We use a strict two-tier high-signal filtering structure:

### Tier 1: Kernel-Side Filtering
Windows Kernel filters system errors locally. The Rust engine queries only the specific, action-oriented Event IDs (e.g., Disk bad block 7/11, CPU/Hardware errors 17-19, unexpected shutdown 6008/41).

### Tier 2: LLM Context Injector
The Rust backend compiles the binary event properties into a strictly typed, lightweight JSON payload to hand over to the AI support swarm:

```json
{
  "category": "Application Crash",
  "severity": "Error (Level 2)",
  "source": "Application Error",
  "event_id": 1000,
  "timestamp": "2026-06-25T18:12:02Z",
  "details": {
    "faulting_application": "outlook.exe",
    "faulting_module": "mso20win32client.dll",
    "exception_code": "0xc0000005"
  }
}
```

### Exception Code Mapping
The AI matches these hexadecimal exception codes to deterministic resolutions:

| Exception Code | Meaning | Common Resolution |
|----------------|---------|-------------------|
| `0xc0000005` | Access Violation | Repair Microsoft Office / reinstall target app / repair .NET |
| `0xc0000135` | DLL Not Found | Reinstall application / run SFC scan |
| `0xc0000142` | DLL Init Failure | Register target DLL / repair Visual C++ Redistributables |
| `0xe06d7363` | Microsoft C++ Exception | Update Visual C++ runtime / reinstall application |
