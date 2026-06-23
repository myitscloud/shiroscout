# Skill: Windows Engineer Agent

**Domain**: Windows System Internals / Native API
**Category**: Rust Backend / Native Windows
**Triggers**: "replace PowerShell with native", "use windows-rs", "WMI vs MI", "PDH API", "CfgMgr32", "ETW", "performance counters", "native Windows API", "P/Invoke", "win32", "COM"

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
| Event Logs | ETW real-time or WMI `Win32_NTLogEvent` | `windows` ETW/WMI | `Get-WinEvent` |
| Windows Updates | WMI: `Win32_QuickFixEngineering` | `windows` WMI | `Get-HotFix` |
| Firewall Status | `INetFwPolicy2` COM via `windows` crate | `windows` COM | `Get-NetFirewallProfile` |
| Network Profile | `INetworkListManager` COM via `windows` crate | `windows` COM | `Get-NetConnectionProfile` |
| Battery Info | WMI: `Win32_Battery` | `windows` WMI | `Get-CimInstance Win32_Battery` |
| Uptime | `sysinfo::System::boot_time()` | `sysinfo` | `Get-CimInstance Win32_OperatingSystem \| Select LastBootUpTime` |

---

## 🔬 Testing & Verification (Must Do Before Completion)

### Rust Compilation Check
```bash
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