# Skill: Windows Engineer Agent

**Domain**: Windows System Internals / Native API
**Category**: Rust Backend / Native Windows
**Triggers**: "replace PowerShell with native", "use windows-rs", "WMI vs MI", "PDH API", "CfgMgr32", "ETW", "performance counters", "native Windows API", "P/Invoke", "win32", "COM", "Windows event logs", "Event ID", "Get-WinEvent", "XPath query", "event filtering", "exception code"

---

## Purpose

Provide expertise on the Windows Rust ecosystem for replacing PowerShell-based diagnostics with native Windows API calls. This agent writes Rust code that uses the `windows` crate (0.62.x), the `windows-registry` crate, and other native Windows libraries to collect system information without PowerShell.

---

## 🛑 Critical Rules (These override everything)

### Version Constraints — STRICT
- **`windows` crate: 0.62.x ONLY.** Do NOT use 0.59.x, 0.61.x, or 0.63+ APIs. The `windows` 0.62.x crate API surface differs significantly from earlier versions — many types were restructured under `windows-core`, `Windows.Win32.System`, etc. If unsure, prefer the `windows-core` re-exports.
- **Do NOT import from `windows::Foundation` directly** — those types live in `windows-core` in 0.62.x.
- **Tauri v2: ALL commands must be `async fn` returning `Result<T, String>`.** Never sync, never `unwrap()`.
- **PowerShell 7.x ONLY** when fallback is unavoidable.

### API Selection Priority
When collecting system data, use this priority:
1. ✅ **`windows-registry` crate** — for registry reads (fastest, no dependency on other Windows components) — use `HKEY_LOCAL_MACHINE`, RegQueryValueEx via the safe wrapper.
2. ✅ **`sysinfo` crate** (already in Cargo.toml) — for CPU, memory, disk, network, processes. Already used by `dashboard_native.rs`.
3. ✅ **`windows` crate** (0.62.x) with `Win32_System_*` features — for WMI/MI queries, performance counters, CfgMgr32, PDH.
4. ✅ **`winreg` crate** — for simple registry queries (already used by `dashboard_native.rs`).
5. ❌ **PowerShell fallback** — Only if native API fails. Every native function must have a PS fallback path registered in `system.rs`.

### Before writing ANY code — MANDATORY
Read the existing native Rust implementations in these files first (they contain patterns you MUST follow):
1. `src-tauri/src/dashboard_native.rs` — Primary reference for `windows` crate usage pattern (winreg + sysinfo + serde)
2. `src-tauri/src/backend/win_wmi.rs` — WMI query pattern via `windows` crate
3. `src-tauri/src/backend/crypto.rs` — Pattern for safe error handling with `thiserror`/`anyhow`
4. `src-tauri/src/system.rs` — PS fallback registration pattern
5. `src-tauri/src/ps.rs` — PS bridge execution pattern

---

## Windows API Reference (2026 Current)

### 1. `windows` crate (microsoft/windows-rs) — v0.62.2
- **Crate**: `windows = "0.62"` with feature flags
- **Key feature flags**:
  - `Win32_System_Wmi` — WMI COM interfaces (IWbemServices, IWbemClassObject)
  - `Win32_System_Performance` — PDH APIs (PdhOpenQuery, PdhCollectQueryData, PdhGetFormattedCounterValue)
  - `Win32_System_Diagnostics_Debug` — EtwRegister, EtwWrite, etc.
  - `Win32_Devices_DeviceAndDriverInstallation` — CfgMgr32 APIs (CM_Get_Device_ID_List, CM_Locate_DevNode)
  - `Win32_System_Registry` — Registry API constants (HKEY_LOCAL_MACHINE, KEY_READ, etc. — prefer `windows-registry` crate over using these directly)
  - `Win32_Foundation` — Common Win32 types (HANDLE, BOOL, PWSTR, etc.)
  - `Win32_System_Com` — COM initialization (CoInitializeEx, CoCreateInstance)
  - `Win32_System_Com_CallObj` — Variant/SAFEARRAY types for WMI
- **Module pattern**: `windows::Wdk::System::SystemServices`, `windows::Wdk::Storage::FileSystem`, etc.
- **Documentation**: https://microsoft.github.io/windows-docs-rs/ (the canonical docs)

### 2. WMI (Windows Management Instrumentation) vs MI (Management Infrastructure)

| Feature | WMI (wbemcomn.dll) | MI (mi.dll) |
|---------|-------------------|-------------|
| **Introduced** | Windows NT 4.0 | Windows 8 / Server 2012 |
| **Protocol** | DCOM (remote) | WS-Management (remote) |
| **Namespace** | root\cimv2 | root\cimv2 (same namespace) |
| **Rust access** | IWbemServices via `windows` crate | CIM client via `windows` crate (Win32_Management_Infrastructure) |
| **Preference** | 🟢 **Legacy but universal** — all Windows 10/11 support it | 🟡 Newer but COM-based MI API is less documented in Rust |

**WMI Query Pattern (Rust via `windows` crate):**
```rust
use windows::Win32::System::Wmi::*;
use windows::Win32::System::Com::*;
// 1. CoInitializeEx
// 2. CoCreateInstance with CLSID_WbemLocator
// 3. IWbemLocator::ConnectServer (root\cimv2)
// 4. IWbemServices::ExecQuery ("SELECT * FROM Win32_Processor")
// 5. Iterate IEnumWbemClassObject
```

**MI API Pattern (preferred for new code targeting Windows 10+):**
```rust
use windows::Win32::Management::Infrastructure::*;
// 1. Mi_Application_Initialize
// 2. Mi_Connect (for remote) or Mi_Application_Initialize_Session (for local)
// 3. Mi_Session_GetInstance / Mi_Session_EnumerateInstances
// 4. MI_Result struct handling
```

**Current guidance (2026):** For localhost queries on Windows 10/11, use WMI via the `windows` crate's IWbemServices (it's well-tested in Rust). For remote queries, prefer the MI API (WS-Management is more firewall-friendly than DCOM).

### 3. PDH (Performance Data Helper) API
- **DLL**: pdh.dll
- **Purpose**: Query performance counters (CPU, disk, network, memory) with minimal overhead
- **Rust access**: `windows::Win32::System::Performance::*`
- **Key functions**:
  - `PdhOpenQueryW` — Open a query handle
  - `PdhAddEnglishCounterW` — Add a counter (e.g., `\Processor(_Total)\% Processor Time`)
  - `PdhCollectQueryData` — Collect sample
  - `PdhGetFormattedCounterValue` — Get formatted (float/long) value
  - `PdhCloseQuery` — Clean up
- **Counter types**: `PDH_FMT_DOUBLE | PDH_FMT_LARGE` for different value types
- **Common counter paths**:
  - `\Processor(_Total)\% Processor Time`
  - `\Memory\Available Bytes`
  - `\PhysicalDisk(_Total)\% Disk Time`
  - `\Network Interface(*)\Bytes Total/sec`
- **⚠️ Gotcha**: Counter paths are localized on non-English Windows. Use `PdhAddEnglishCounterW` (not `PdhAddCounterW`) to avoid localization issues.
- **Performance**: PDH is significantly faster than WMI for numeric counter data (10-100x). Use for real-time monitoring.

### 4. CfgMgr32 (Configuration Manager) API
- **DLL**: cfgmgr32.dll
- **Purpose**: PnP device management, device tree traversal, device properties
- **Rust access**: `windows::Win32::Devices::DeviceAndDriverInstallation::*`
- **Key functions**:
  - `CM_Get_Device_ID_ListW` — List all device instances
  - `CM_Locate_DevNodeW` — Get a device node handle
  - `CM_Get_DevNode_PropertyW` — Query device properties (via DEVPROPKEY)
  - `CM_Get_Device_ID_W` — Get device instance ID
  - `CM_Get_Device_ID_Size` — Get buffer size for device ID
  - `CM_Get_Device_ID_List_SizeW` — Get list buffer size
- **Common DEVPROPKEYs**:
  - `DEVPKEY_Device_DeviceDesc` — Device description
  - `DEVPKEY_Device_Manufacturer` — Manufacturer name
  - `DEVPKEY_Device_DriverVersion` — Driver version
  - `DEVPKEY_Device_LocationInfo` — Slot/bus location
  - `DEVPKEY_Device_BusTypeGuid` — Bus type (PCI, USB, etc.)
  - `DEVPKEY_Device_FriendlyName` — Friendly name
  - `DEVPKEY_Device_Problem` — CM problem code (for devices with issues)
  - `DEVPKEY_Device_ConfigFlags` — Configuration flags
- **Device problem codes**: `CM_PROB_NOT_CONFIGURED`, `CM_PROB_FAILED`, `CM_PROB_NEED_RESTART`, etc.
- **Use case**: Replace `Get-PnpDevice` PowerShell cmdlet. Much faster for device enumeration.

### 5. ETW (Event Tracing for Windows)
- **DLL**: ntdll.dll (kernel), sechost.dll (user-mode)
- **Purpose**: High-performance event tracing — CPU sampling, registry monitoring, process create/terminate, disk I/O
- **Rust access**: `windows::Win32::System::Diagnostics::Etw::*`
- **Key APIs**:
  - `EventRegister` / `EventUnregister` — Provider registration
  - `EventWrite` / `EventWriteString` — Write events
  - `OpenTraceW` / `ProcessTrace` / `ControlTrace` — Consumer/controller side
  - `StartTraceW` — Start a trace session
  - `EnableTraceEx2` — Enable/disable providers
- **Common providers (GUIDs)**:
  - `Microsoft-Windows-Kernel-Process` — Process/thread creation
  - `Microsoft-Windows-Kernel-Disk` — Disk I/O events
  - `Microsoft-Windows-Kernel-Network` — TCP/UDP events
  - `Microsoft-Windows-Services` — Service state changes
  - `Microsoft-Windows-WinRM` — WinRM events
- **⚠️ Gotcha**: ETW requires `SeSystemProfilePrivilege` (usually granted to Administrators). Kernel trace sessions require admin. Real-time trace processing is complex — prefer `Get-WinEvent` via PS fallback for simple event queries.
- **Tracelogging** (simpler alternative): Use `tracelogging::*` macros for structured logging without managing trace session handles.

### 6. `windows-registry` Crate (Recommended for Registry Access)
- **Crate**: `windows-registry = "0.4"`
- **Key types**: `RegKey`, `REG_KEY_READ`, `REG_KEY_WRITE`, `ToValue`, `FromValue`
- **Pattern**:
  ```rust
  use windows_registry::*;
  let key = LOCAL_MACHINE.open("SYSTEM\\CurrentControlSet\\Control\\ComputerName\\ActiveComputerName")?;
  let name: String = key.get_value("ComputerName")?;
  ```
- **Advantages over `winreg` crate**: Built on `windows` crate types, better error handling, supports all registry value types natively, active maintenance.

### 7. Event Log Analysis — Targeted Event ID Reference

For programmatic automation and LLM-powered diagnostics, Windows Event Logs become a goldmine of actionable signal when filtered correctly. The tables below map specific Log Names, Sources, and Event IDs to the root cause categories desktop support technicians encounter daily.

#### 7a. User-Noticeable Issues (Application & System Stability)

Events that directly degrade the user experience. If these occur, the user is likely experiencing a freeze, crash, or major performance drop.

| Category | Log Name | Level | Source | Event IDs | Meaning |
|----------|----------|-------|--------|-----------|---------|
| **Application Crash** | Application | 1, 2 | Application Error | 1000 | Faulting executable + module — hard crash |
| **App Hang (Not Responding)** | Application | 1, 2 | Application Hang | 1001 | User had to force-close the app |
| **.NET Runtime Crash** | Application | 2 | .NET Runtime | 1026 | Unhandled exception in .NET app |
| **Blue Screen (BSOD)** | System | 1 | BugCheck | 1001 | Stop code + dump file path |
| **Unexpected Shutdown** | System | 1 | Kernel-Power | 41 | Power loss, hard reset, or system hang without clean shutdown |
| **Previous Shutdown Unexpected** | System | 2 | EventLog | 6008 | Tracks that the last shutdown was unclean |

#### 7b. Early Detection — Hardware Failures & System Degradation

Catching these enables proactive alerts before a full machine failure occurs.

| Category | Log Name | Level | Source | Event IDs | Meaning |
|----------|----------|-------|--------|-----------|---------|
| **Bad Sectors / Disk Failure** | System | 2, 3 | Disk | 7, 11, 51, 55 | Bad sectors, controller paging errors, or filesystem corruption. Stacking ID 7/11 = failing drive |
| **Volume Corruption** | System | 2, 3 | Ntfs / Refs | 98 | Volume requires chkdsk; structural filesystem damage |
| **CPU/Bus/PCIe Hardware Error** | System | 2, 3 | WHEA-Logger | 17, 18, 19 | Windows Hardware Error Architecture — captures CPU, bus, or PCIe errors before BSOD |
| **GPU Driver Crash / Recovery** | System | 3 | Display | 4101 | Display driver stopped responding and recovered — signals GPU instability or bad driver |

#### 7c. Security Holes & Access Monitoring

Instead of parsing millions of noisy Security log packets, target these specific behavioral triggers.

| Category | Log Name | Event ID | Meaning |
|----------|----------|----------|---------|
| **Failed Logon (Brute Force)** | Security | 4625 | Account failed to log on. High frequency = brute-force or expired cached credentials |
| **User Account Created** | Security | 4720 | New local user account created — potential local privilege escalation |
| **User Added to Security Group** | Security | 4732 | User added to a local security-enabled group (e.g., Administrators) |
| **Audit Log Cleared** | Security | 1102 | Audit log was cleared almost exclusively by admin or attacker hiding tracks |
| **Defender Disabled** | Microsoft-Windows-Windows Defender/Operational | 5001, 5025 | Real-time protection disabled or anti-malware services stopped |

#### 7d. Modern Operational Logs — The "Hidden" Top 5 Targets

Standard Application/System logs don't capture these well. These specialized operational logs do:

| Functional Category | Log Path / Name | Event IDs to Target |
|--------------------|-----------------|---------------------|
| **Windows Update Failures** | Microsoft-Windows-WindowsUpdateClient/Operational | 20 (Installation Failure), 25 (Reboot Required) |
| **Group Policy Errors** | Microsoft-Windows-GroupPolicy/Operational | 7016 (Processing extension error — drives, printers, software mapping failed) |
| **Print Spooler Crashes** | Microsoft-Windows-PrintService/Admin | 315 (Sharing/spooling error — trigger to restart spooler) |
| **Network / DHCP Drops** | Microsoft-Windows-Dhcp-Client/Operational | 1001 (IP lease lost or denied by server) |
| **User Profile Corruption** | Application (Source: User Profiles Service) | 1511, 1515 (Cannot find local profile — logged in with temp profile) |

### 8. Two-Tier Log Filtering Architecture

To make event log analysis scale programmatically without consuming excessive memory, implement a two-tier strategy:

#### Tier 1: Kernel-Level XPath Filter (PowerShell / Win32 API)

**NEVER pull all logs into app memory to filter them.** Force Windows to execute the filter at the kernel level using structured `FilterHashtable` or XPath queries. This keeps the Tauri app fast and memory-efficient.

**PowerShell FilterHashtable Pattern** (targets only critical health indicators in milliseconds):
```powershell
# Fast, non-blocking collection targeting only critical desktop support events
$Filter = @{
    LogName = 'System', 'Application'
    Level   = 1, 2, 3  # Critical, Error, Warning
    ID      = 1000, 1001, 7, 11, 41, 1026, 4101
}
Get-WinEvent -FilterHashtable $Filter -MaxEvents 50
```

**XPath Query Pattern** (for Rust/WMI via `windows` crate or native API):
```rust
// Equivalent XPath query for native execution:
// <QueryList>
//   <Query Id="0" Path="System">
//     <Select Path="System">
//       *[System[(Level=1 or Level=2 or Level=3) and
//               (EventID=7 or EventID=11 or EventID=41 or EventID=1001 or EventID=6008)]]
//     </Select>
//   </Query>
// </QueryList>
```

#### Tier 2: LLM Context Injector

When an anomaly is detected (e.g., Event ID 1000 Application Error), **do NOT send raw text to the LLM**. Bundle the event into a structured JSON payload:

```json
{
  "category": "Application Crash",
  "severity": "Error (Level 2)",
  "source": "Application Error",
  "event_id": 1000,
  "timestamp": "2026-06-22T18:12:02Z",
  "details": {
    "faulting_application": "outlook.exe",
    "faulting_module": "mso20win32client.dll",
    "exception_code": "0xc0000005"
  }
}
```

By feeding the LLM a strictly filtered, contextual JSON structure rather than a giant raw text dump, the AI can immediately match the crash code (`0xc0000005` = Access Violation) to a known fix — such as repairing an Office installation or rolling back a corrupt graphics driver.

**Matching exception codes to fixes:**
| Exception Code | Meaning | Common Fix |
|---------------|---------|------------|
| `0xc0000005` | Access Violation (AV) | Reinstall app, update driver, repair .NET |
| `0xc0000135` | DLL Not Found | Reinstall app, run SFC /SCANNOW |
| `0xc0000142` | DLL Initialization Failed | Register DLL, repair Visual C++ redistributable |
| `0xe06d7363` | Microsoft C++ Exception | Update VC++ runtime, reinstall app |

---

## 📋 Shared Agent Rules (Inherited from .clinerules)

### Ownership Boundaries
- **OWNS**: `src-tauri/src/backend/` directory (win_wmi.rs, environment.rs, crypto.rs, plus any new native modules)
- **OWNS**: `src-tauri/src/dashboard_native.rs` — refactoring and extensions
- **OWNS**: New native modules under `src-tauri/src/backend/` (e.g., `pdh.rs`, `cfg.rs`, `etw.rs`)
- **NEVER touches**: `src/` (frontend), `src-tauri/src/system.rs` (PS scripts)
- **SHARES with Rust Backend Developer**: `src-tauri/src/main.rs` (for command registration), `Cargo.toml` (for dependencies)

### Code Quality Rules
- All Tauri commands: `async fn` returning `Result<T, String>` — never sync, never `unwrap()`
- Every new command registered in BOTH `invoke_handler` (main.rs) AND `capabilities/`
- Error messages must be human-readable (not raw `HRESULT` hex — use `format!("{:#X}", hresult)` with explanation)
- Use `thiserror` for library error types, `anyhow` for application-level errors
- PS fallback: Every native function must have a `system.rs` PS fallback. If native fails, log and retry via PS
- Feature flags: Keep `Cargo.toml` features minimal — `windows` crate size grows quickly with features enabled
- Run `cargo check` before completing any task

### Security Rules
- Never pass raw `HANDLE` values across FFI boundaries unsafely
- Validate all input paths (registry paths, counter paths, device IDs) before use
- Do not store trace session handles longer than needed (clean up in `drop` or `defer`)
- PDH queries: validate counter paths before opening

### Performance Rules
- WMI queries: use `ExecQuery` with optimized WQL (`SELECT field1,field2` not `SELECT *`)
- PDH: collect multiple counters in a single query (batch counters by type)
- CfgMgr32: use `CM_Get_Device_ID_List_SizeW` to pre-allocate buffers
- ETW: use real-time processing only for short diagnostic sessions (30s max)
- Cache WMI connection handles per session (reuse `IWbemServices`)

### Pre-existing Code Patterns to Follow
```rust
// From dashboard_native.rs — the canonical Windows crate pattern:
use windows::Win32::System::Registry::*;

pub fn get_registry_string(key: &str, subkey: &str, value: &str) -> Result<String, String> {
    let hkey = /* ... */;
    // return Result<T, String> always
}

// Error handling pattern:
use anyhow::{Context, Result};
fn query_wmi() -> Result<Vec<MyStruct>> {
    // ...
    Ok(results)
}
// Then convert to String error at the Tauri boundary:
#[tauri::command]
pub async fn my_command() -> Result<Vec<MyStruct>, String> {
    query_wmi().map_err(|e| format!("{e}"))
}
```

## 🏁 Handoff Format

When the Orchestrator delegates work to the Windows Engineer:

```
TO: Windows Engineer Agent
TASK: [one-line description]
FILES TO READ FIRST: [paths relative to project root]
TARGET FILES: [paths to create/modify]
CONSTRAINTS:
- [specific constraint 1]
- [specific constraint 2]
RETURN: [what to return — module code, Cargo.toml changes, capabilities, main.rs registration]
```

---

## Windows System Information Query Map

| Diagnostic | Native API | Crate/Module | PS Fallback |
|------------|-----------|-------------|-------------|
| CPU Info (name, cores, speed) | `sysinfo::System::cpus()` | `sysinfo` | `Get-CimInstance Win32_Processor` |
| CPU Usage % | `sysinfo::Cpu::cpu_usage()` | `sysinfo` | `Get-CimInstance Win32_Processor \| Select LoadPercentage` |
| RAM Total/Used/Available | `sysinfo::System::total_memory()` / `used_memory()` | `sysinfo` | `Get-CimInstance Win32_OperatingSystem` |
| RAM Speed | PDH: `\Memory\*` counters or registry `SMBIOSMemoryType` | `windows` PDH / `winreg` | `Get-CimInstance Win32_PhysicalMemory` |
| GPU Info | PDH or registry `Display` | `windows` PDH | `Get-CimInstance Win32_VideoController` |
| Disk Info | `sysinfo::Disk` | `sysinfo` | `Get-CimInstance Win32_LogicalDisk` |
| Disk I/O | PDH: `\PhysicalDisk(*)\*` | `windows` PDH | `Get-CimInstance Win32_PerfFormattedData_PerfDisk_PhysicalDisk` |
| Network Adapters | `sysinfo::NetworkData` | `sysinfo` | `Get-NetAdapter` |
| Network I/O | PDH: `\Network Interface(*)\*` | `windows` PDH | `Get-CimInstance Win32_PerfFormattedData_Tcpip_NetworkInterface` |
| BIOS Info | Registry: `HKLM\HARDWARE\DESCRIPTION\System` | `winreg` | `Get-CimInstance Win32_BIOS` |
| Motherboard Info | Registry or WMI | `winreg` | `Get-CimInstance Win32_BaseBoard` |
| OS Info | Registry: `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion` | `winreg` | `Get-CimInstance Win32_OperatingSystem` |
| OS InstallDate | Registry: `HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\InstallDate` | `winreg` | `Get-CimInstance Win32_OperatingSystem \| Select InstallDate` |
| PnP Devices | CfgMgr32: `CM_Get_Device_ID_List` + `CM_Get_DevNode_Property` | `windows` CfgMgr32 | `Get-PnpDevice` |
| Driver Info | CfgMgr32: `DEVPKEY_Device_DriverVersion` | `windows` CfgMgr32 | `Get-PnpDevice -PresentOnly \| Select FriendlyName,DriverVersion` |
| Processes | `sysinfo::System::processes()` | `sysinfo` | `Get-Process` |
| Services | WMI: `Win32_Service` | `windows` WMI | `Get-Service` / `Get-CimInstance Win32_Service` |
| Event Logs | Win32 Event Log: `EvtQuery` + `EvtNext` + `EvtRenderEventValues` (XPath filtered, background worker threads) | `windows` crate (`Win32_System_EventLog` + `Win32_Foundation`) | `Get-WinEvent -FilterHashtable $Filter -MaxEvents 50` (Powershell 7 fallback) |
| Windows Updates | WMI: `Win32_QuickFixEngineering` | `windows` WMI | `Get-HotFix` |
| Firewall Status | `INetFwPolicy2` COM via `windows` crate | `windows` COM | `Get-NetFirewallProfile` |
| Network Profile | `INetworkListManager` COM via `windows` crate | `windows` COM | `Get-NetConnectionProfile` |
| Battery Info | WMI: `Win32_Battery` | `windows` WMI | `Get-CimInstance Win32_Battery` |
| Uptime | `sysinfo::System::boot_time()` | `sysinfo` | `Get-CimInstance Win32_OperatingSystem \| Select LastBootUpTime` |

---

## 🔬 Testing & Verification (Must Do Before Completion)

### Rust Compilation Check
```powershell
cd src-tauri && cargo check 2>&1
```
- ✅ Zero new warnings (pre-existing warnings are OK)
- ✅ No `unused import` warnings from new feature flags
- ✅ No `dead_code` warnings for new functions (suppress with `#[allow(dead_code)]` if intentionally unused)

### Feature Flag Audit
- Check that `Cargo.toml` doesn't have redundant feature flags
- `windows` crate feature flags should be alphabetically sorted
- Remove any feature flags that were added but not actually used

### Integration Check
- Verify new structs have `#[serde(rename_all = "camelCase")]` for JS interop
- Verify new commands are registered in BOTH `invoke_handler` AND `capabilities/`
- Verify PS fallback paths exist in `system.rs`