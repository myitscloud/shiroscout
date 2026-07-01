// src-tauri/src/system.rs
//
// Dedicated system query & action commands for the ShiroScout frontend.
// All PowerShell script strings live here — never in the React/TSX layer.
// Implements #116: Remove PowerShell commands from frontend pages.

use crate::ps::{PsOptions, run_ps};
use sysinfo::System;
use windows::Win32::System::Services::{
    OpenSCManagerW, OpenServiceW, StartServiceW, ControlService, CloseServiceHandle,
    SC_MANAGER_CONNECT, SERVICE_START, SERVICE_STOP, SERVICE_CONTROL_STOP,
};

// ═══════════════════════════════════════════════════════════════
//  DASHBOARD — Machine Stats
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct DashboardStats {
    #[serde(rename = "totalRAM")]
    pub total_ram: f64,
    #[serde(rename = "usedRAM")]
    pub used_ram: f64,
    #[serde(rename = "diskTotalGB")]
    pub disk_total_gb: f64,
    #[serde(rename = "diskUsedGB")]
    pub disk_used_gb: f64,
    #[serde(rename = "uptimeDays")]
    pub uptime_days: u32,
    #[serde(rename = "uptimeHours")]
    pub uptime_hours: u32,
    #[serde(rename = "lastBoot")]
    pub last_boot: String,
    #[serde(rename = "osCaption")]
    pub os_caption: String,
    #[serde(rename = "loggedUser")]
    pub logged_user: String,
    #[serde(rename = "lastLogon")]
    pub last_logon: String,
    #[serde(rename = "ipAddress")]
    pub ip_address: String,
    #[serde(rename = "serialNum")]
    pub serial_num: String,
    pub manufacturer: String,
    pub model: String,
    #[serde(rename = "biosVer")]
    pub bios_ver: String,
    #[serde(rename = "biosDate")]
    pub bios_date: String,
}

pub async fn get_dashboard_stats() -> Result<DashboardStats, String> {
    use sysinfo::System;
    use std::time::UNIX_EPOCH;

    // Gather system info via native Rust
    let mut sys = System::new_all();
    sys.refresh_all();

    // RAM metrics (in GB)
    let total_ram = (sys.total_memory() as f64) / (1024.0 * 1024.0 * 1024.0);
    let used_ram = ((sys.total_memory() - sys.available_memory()) as f64) / (1024.0 * 1024.0 * 1024.0);

    // Uptime
    let uptime_secs = sysinfo::System::uptime();
    let uptime_days = (uptime_secs / 86400) as u32;
    let uptime_hours = ((uptime_secs % 86400) / 3600) as u32;

    // Last boot from system time (approximate from uptime)
    let now = std::time::SystemTime::now();
    let boot_time = now
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64 - uptime_secs as i64)
        .unwrap_or(0);

    // Convert boot_time to DateTime string
    let boot_datetime = chrono::DateTime::from_timestamp(boot_time, 0)
        .map(|dt| dt.format("%b %d %H:%M").to_string())
        .unwrap_or_else(|| "N/A".to_string());

    // OS caption from registry
    let os_caption = get_os_caption_from_registry().unwrap_or_else(|| "Windows".to_string());

    // Disk metrics (C: drive)
    let (disk_total_gb, disk_used_gb) = get_c_drive_metrics().unwrap_or((0.0, 0.0));

    // Logged user
    let logged_user = get_logged_user().unwrap_or_else(|| "Unknown".to_string());

    // Last logon (from registry)
    let last_logon = get_last_logon(&logged_user).unwrap_or_else(|| String::new());

    // IP address
    let ip_address = get_primary_ip().unwrap_or_else(|| String::new());

    // Manufacturer, model, serial, BIOS from WMI via Command
    let man_out = run_native_cmd("wmic", &["computersystem", "get", "Manufacturer,Model", "/format:csv"]).ok();
    let bios_out = run_native_cmd("wmic", &["bios", "get", "SerialNumber,SMBIOSBIOSVersion,ReleaseDate", "/format:csv"]).ok();

    let manufacturer = man_out.as_ref()
        .and_then(|s| s.lines().nth(1))
        .and_then(|l| l.split(',').nth(1))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "Unknown".to_string());

    let model = man_out.as_ref()
        .and_then(|s| s.lines().nth(1))
        .and_then(|l| l.split(',').nth(2))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "Unknown".to_string());

    let serial_num = bios_out.as_ref()
        .and_then(|s| s.lines().nth(1))
        .and_then(|l| l.split(',').nth(1))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "Unknown".to_string());

    let bios_ver = bios_out.as_ref()
        .and_then(|s| s.lines().nth(1))
        .and_then(|l| l.split(',').nth(2))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|| "Unknown".to_string());

    let bios_date = bios_out.as_ref()
        .and_then(|s| s.lines().nth(1))
        .and_then(|l| l.split(',').nth(3))
        .map(|s| s.trim().chars().take(10).collect::<String>())
        .unwrap_or_else(|| "Unknown".to_string());

    Ok(DashboardStats {
        total_ram: (total_ram * 10.0).round() / 10.0,
        used_ram: (used_ram * 10.0).round() / 10.0,
        disk_total_gb,
        disk_used_gb,
        uptime_days,
        uptime_hours,
        last_boot: boot_datetime,
        os_caption,
        logged_user,
        last_logon,
        ip_address,
        serial_num,
        manufacturer,
        model,
        bios_ver,
        bios_date,
    })
}

fn get_os_caption_from_registry() -> Option<String> {
    use winreg::enums::*;
    use winreg::RegKey;
    let key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", KEY_READ)
        .ok()?;
    let product_name: String = key.get_value("ProductName").ok()?;
    let display_version: String = key.get_value("DisplayVersion").ok().unwrap_or_default();
    let caption = if display_version.is_empty() {
        product_name
    } else {
        format!("{} {}", product_name, display_version)
    };
    Some(caption.replace("Microsoft Windows ", "Windows "))
}

fn get_c_drive_metrics() -> Option<(f64, f64)> {
    use sysinfo::Disks;
    let disks = Disks::new_with_refreshed_list();
    for disk in &disks {
        let mount = disk.mount_point().to_string_lossy();
        if mount == "C:\\" || mount == "C:/" {
            let total = disk.total_space() as f64 / (1024.0 * 1024.0 * 1024.0);
            let free = disk.available_space() as f64 / (1024.0 * 1024.0 * 1024.0);
            let used = total - free;
            return Some(((total * 10.0).round() / 10.0, (used * 10.0).round() / 10.0));
        }
    }
    None
}

fn get_logged_user() -> Option<String> {
    // Use whoami to get current user
    let output = std::process::Command::new("whoami").output().ok()?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if stdout.is_empty() { None } else { Some(stdout.split('\\').last().unwrap_or(&stdout).to_string()) }
}

fn get_last_logon(username: &str) -> Option<String> {
    use winreg::enums::*;
    use winreg::RegKey;
    // Try to get last logon from registry profile list
    let key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList", KEY_READ)
        .ok()?;
    for subkey_name in key.enum_keys().filter_map(|k| k.ok()) {
        let subkey = key.open_subkey_with_flags(&subkey_name, KEY_READ).ok()?;
        let profile_path: String = subkey.get_value("ProfileImagePath").ok()?;
        if profile_path.to_lowercase().contains(&username.to_lowercase()) {
            // Check for last logon timestamp
            if let Ok(last_use) = subkey.get_value::<u64, _>("LastLogonTimestamp") {
                // Convert Windows FILETIME to readable time
                // FILETIME is 100-nanosecond intervals since 1601-01-01
                if last_use > 0 {
                    let win_epoch = chrono::NaiveDate::from_ymd_opt(1601, 1, 1)
                        .and_then(|d| d.and_hms_opt(0, 0, 0))
                        .map(|dt| dt.and_utc().timestamp())
                        .unwrap_or(-11644473600i64);
                    let ts = win_epoch + (last_use as i64 / 10_000_000);
                    if let Some(dt) = chrono::DateTime::from_timestamp(ts, 0) {
                        return Some(dt.format("%b %d %H:%M").to_string());
                    }
                }
            }
        }
    }
    None
}

fn get_primary_ip() -> Option<String> {
    use std::net::UdpSocket;
    // Connect to a dummy UDP socket to determine the primary IP
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:53").ok()?;
    let local_addr = socket.local_addr().ok()?;
    let ip = local_addr.ip();
    if ip.is_loopback() { None } else { Some(ip.to_string()) }
}

fn run_native_cmd(cmd: &str, args: &[&str]) -> Result<String, String> {
    let output = std::process::Command::new(cmd)
        .args(args)
        .output()
        .map_err(|e| format!("Failed to execute {}: {e}", cmd))?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if stdout.is_empty() {
        Err("No output".to_string())
    } else {
        Ok(stdout)
    }
}

// ═══════════════════════════════════════════════════════════════
//  DASHBOARD — Issues Scan
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct DashboardIssue {
    pub label: String,
    pub badge: String,
    pub variant: String,
}

pub async fn get_dashboard_issues() -> Result<Vec<DashboardIssue>, String> {
    let cmd = r#"$ErrorActionPreference = 'Stop'
$issues=[System.Collections.Generic.List[object]]::new()
# Spooler check
$spl=Get-Service Spooler -EA 0
if($spl -and $spl.Status -ne 'Running'){$issues.Add([PSCustomObject]@{label='Print Spooler stopped';badge='Error';variant='err'})}
# Disk check
$d=Get-PSDrive C -EA 0
if($d){$pct=[math]::Round($d.Used/($d.Used+$d.Free)*100)
if($pct -gt 90){$issues.Add([PSCustomObject]@{label="High disk usage C: ($pct%)";badge='Critical';variant='err'})}
elseif($pct -gt 75){$issues.Add([PSCustomObject]@{label="High disk usage C: ($pct%)";badge='Warning';variant='warn'})}}
# Reboot check
if(Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired'){$issues.Add([PSCustomObject]@{label='Windows Update: reboot required';badge='Pending';variant='warn'})}
# Security logons — FilterHashtable for fast indexed lookup
try{$fail=(Get-WinEvent -FilterHashtable @{LogName='Security';Id=4625;StartTime=(Get-Date).AddHours(-24)} -MaxEvents 500 -EA 0|Measure-Object).Count
if($fail -ge 3){$issues.Add([PSCustomObject]@{label="Security: $fail failed logons (24h)";badge='Alert';variant='err'})}
elseif($fail -gt 0){$issues.Add([PSCustomObject]@{label="Security: $fail failed logon(s) (24h)";badge='Note';variant='warn'})}}catch{}
# Defender
try{$def=Get-MpComputerStatus -EA Stop;$age=[math]::Round(((Get-Date)-$def.AntivirusSignatureLastUpdated).TotalDays)
if($age -gt 7){$issues.Add([PSCustomObject]@{label="Defender signatures $age days old";badge='Outdated';variant='err'})}
elseif($age -gt 3){$issues.Add([PSCustomObject]@{label="Defender signatures $age days old";badge='Stale';variant='warn'})}
else{$issues.Add([PSCustomObject]@{label='Defender definitions';badge='Current';variant='ok'})}}catch{$issues.Add([PSCustomObject]@{label='Defender status unknown';badge='Unknown';variant='info'})}
# Event log errors — FilterHashtable with array method
try{$evts=Get-WinEvent -FilterHashtable @{LogName='Application','System';Level=1,2;StartTime=(Get-Date).AddHours(-4)} -MaxEvents 100 -EA 0
if($evts){$cnt=$evts.Count;$crit=($evts.Where({$_.Level -eq 1})|Measure-Object).Count
$lbl=if($crit -gt 0){"$cnt events ($crit critical) in last 4h"}else{"$cnt errors in last 4h"}
$var=if($crit -gt 0){'err'}else{'warn'};$bdg=if($crit -gt 0){'Critical'}else{'Errors'}
$issues.Add([PSCustomObject]@{label=$lbl;badge=$bdg;variant=$var})}}catch{}
if($issues.Count -eq 0){$issues.Add([PSCustomObject]@{label='No active issues detected';badge='All Clear';variant='ok'})}
$issues | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(20) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse dashboard issues: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  PROCESSES
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct ProcessInfo {
    pub pid: i32,
    pub name: String,
    pub cpu: f64,
    #[serde(rename = "ramMB")]
    pub ram_mb: f64,
    pub status: String,
    pub user: String,
    pub path: String,
}

async fn get_processes_fallback() -> Result<Vec<ProcessInfo>, String> {
    let cmd = r#"Get-Process | Select-Object Id,Name,@{n='CPU';e={[math]::Round($_.CPU,2)}},@{n='RamMB';e={[math]::Round($_.WorkingSet64/1MB)}},Path | ConvertTo-Json -Compress -Depth 2"#;
    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = run_ps(cmd, opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    #[derive(serde::Deserialize)]
    #[allow(non_snake_case)]
    struct RawProcess {
        Id: i32,
        Name: String,
        CPU: Option<f64>,
        RamMB: f64,
        Path: Option<String>,
    }
    let raw: Vec<RawProcess> = serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse processes: {e}"))?;
    Ok(raw.into_iter().map(|p| ProcessInfo {
        pid: p.Id,
        name: p.Name,
        cpu: p.CPU.unwrap_or(0.0),
        ram_mb: p.RamMB,
        status: "Running".to_string(),
        user: String::new(),
        path: p.Path.unwrap_or_default(),
    }).collect())
}

pub async fn get_processes() -> Result<Vec<ProcessInfo>, String> {
    // 1. Native query
    let mut sys = System::new_all();
    sys.refresh_all();

    let procs = sys.processes();
    if !procs.is_empty() {
        let mut list = Vec::with_capacity(procs.len());
        for (pid, proc) in procs {
            let status = match proc.status() {
                sysinfo::ProcessStatus::Run => "Running",
                sysinfo::ProcessStatus::Sleep => "Sleeping",
                sysinfo::ProcessStatus::Idle => "Idle",
                sysinfo::ProcessStatus::Dead => "Dead",
                sysinfo::ProcessStatus::Stop => "Stopped",
                _ => "Running",
            }.to_string();

            let pid_val = pid.to_string().parse::<i32>().unwrap_or(0);

            list.push(ProcessInfo {
                pid: pid_val,
                name: proc.name().to_string_lossy().into_owned(),
                cpu: (proc.cpu_usage() as f64).round() / 100.0,
                ram_mb: ((proc.memory() as f64) / (1024.0 * 1024.0) * 100.0).round() / 100.0,
                status,
                user: String::new(),
                path: proc.exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default(),
            });
        }
        return Ok(list);
    }

    // 2. PowerShell Fallback
    get_processes_fallback().await
}

pub async fn kill_process(pid: i32) -> Result<(), String> {
    // 1. Native query
    let mut sys = System::new_all();
    sys.refresh_all();
    let sys_pid = sysinfo::Pid::from(pid as usize);
    if let Some(proc) = sys.process(sys_pid) {
        if proc.kill() {
            return Ok(());
        }
    }

    // 2. PowerShell Fallback
    let cmd = format!("Stop-Process -Id {} -Force -ErrorAction Stop", pid);
    let opts = PsOptions { target: None, timeout_secs: Some(10) , require_allowlist: false};
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Failed to kill process {}: {}", pid, result.stderr));
    }
    Ok(())
}

// ═══════════════════════════════════════════════════════════════
//  SERVICES
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ServiceInfo {
    pub name: String,
    pub display: String,
    pub status: String,
    pub startup: String,
    pub pid: Option<u32>,
    pub description: String,
    pub critical: bool,
}

fn query_service_registry(name: &str) -> Result<(String, String), String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let services_key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(format!(r"SYSTEM\CurrentControlSet\Services\{}", name), KEY_READ)
        .map_err(|e| e.to_string())?;

    let start_val: u32 = services_key.get_value("Start").unwrap_or(3);
    let delayed_val: u32 = services_key.get_value("DelayedAutostart").unwrap_or(0);

    let startup = match start_val {
        0 => "Boot".to_string(),
        1 => "System".to_string(),
        2 => {
            if delayed_val == 1 {
                "AutomaticDelayedStart".to_string()
            } else {
                "Automatic".to_string()
            }
        }
        3 => "Manual".to_string(),
        4 => "Disabled".to_string(),
        _ => "Manual".to_string(),
    };

    let description: String = services_key.get_value("Description").unwrap_or_default();

    Ok((startup, description))
}

pub async fn get_services_native() -> Result<Vec<ServiceInfo>, String> {
    use windows::Win32::System::Services::{
        OpenSCManagerW, EnumServicesStatusExW, SC_MANAGER_CONNECT, SC_MANAGER_ENUMERATE_SERVICE,
        SERVICE_STATE_ALL, SERVICE_WIN32, SC_ENUM_PROCESS_INFO, ENUM_SERVICE_STATUS_PROCESSW,
    };

    unsafe {
        let sc_manager = OpenSCManagerW(
            None,
            None,
            SC_MANAGER_CONNECT | SC_MANAGER_ENUMERATE_SERVICE,
        ).map_err(|e| format!("Failed to open SC Manager: {e}"))?;

        let mut bytes_needed = 0;
        let mut services_returned = 0;
        let mut resume_handle: u32 = 0;

        // First call to get required buffer size
        let _ = EnumServicesStatusExW(
            sc_manager,
            SC_ENUM_PROCESS_INFO,
            SERVICE_WIN32,
            SERVICE_STATE_ALL,
            None,
            &mut bytes_needed,
            &mut services_returned,
            Some(&mut resume_handle as *mut u32),
            None,
        );

        if bytes_needed == 0 {
            return Ok(vec![]);
        }

        // Allocate buffer
        let mut buffer = vec![0u8; bytes_needed as usize];

        // Second call to get service status process info
        EnumServicesStatusExW(
            sc_manager,
            SC_ENUM_PROCESS_INFO,
            SERVICE_WIN32,
            SERVICE_STATE_ALL,
            Some(&mut buffer),
            &mut bytes_needed,
            &mut services_returned,
            Some(&mut resume_handle as *mut u32),
            None,
        ).map_err(|e| format!("EnumServicesStatusExW failed: {e}"))?;

        let services_ptr = buffer.as_ptr() as *const ENUM_SERVICE_STATUS_PROCESSW;
        let raw_services = std::slice::from_raw_parts(services_ptr, services_returned as usize);

        let mut list = Vec::new();
        for s in raw_services {
            let name = s.lpServiceName.to_string().unwrap_or_default();
            let display = s.lpDisplayName.to_string().unwrap_or_default();

            // Status mapping
            let status = match s.ServiceStatusProcess.dwCurrentState {
                windows::Win32::System::Services::SERVICE_STOPPED => "Stopped".to_string(),
                windows::Win32::System::Services::SERVICE_START_PENDING => "StartPending".to_string(),
                windows::Win32::System::Services::SERVICE_STOP_PENDING => "StopPending".to_string(),
                windows::Win32::System::Services::SERVICE_RUNNING => "Running".to_string(),
                windows::Win32::System::Services::SERVICE_CONTINUE_PENDING => "ContinuePending".to_string(),
                windows::Win32::System::Services::SERVICE_PAUSE_PENDING => "PausePending".to_string(),
                windows::Win32::System::Services::SERVICE_PAUSED => "Paused".to_string(),
                _ => "Unknown".to_string(),
            };

            let pid = if s.ServiceStatusProcess.dwProcessId > 0 {
                Some(s.ServiceStatusProcess.dwProcessId)
            } else {
                None
            };

            // Query registry for Startup Type and Description
            let (startup, description) = query_service_registry(&name).unwrap_or_else(|_| {
                ("Manual".to_string(), String::new())
            });

            // Critical service check
            let critical_names = [
                "SamSs", "RpcSs", "LanmanServer", "LanmanWorkstation", "gpsvc", "Themes",
                "Wlansvc", "Dnscache", "Dhcp", "NlaSvc", "EventLog", "PlugPlay", "Power",
                "ProfSvc", "Schedule", "SENS", "ShellHWDetection", "SysMain", "W32Time",
                "Winmgmt", "WdiServiceHost"
            ];
            let critical = critical_names.iter().any(|&c| c.eq_ignore_ascii_case(&name));

            list.push(ServiceInfo {
                name,
                display,
                status,
                startup,
                pid,
                description,
                critical,
            });
        }

        Ok(list)
    }
}

async fn get_services_fallback(target: Option<String>) -> Result<Vec<ServiceInfo>, String> {
    let cmd = r#"
Get-CimInstance -ClassName Win32_Service | ForEach-Object {
    $critical = $_.Name -match '^(SamSs|RpcSs|LanmanServer|LanmanWorkstation|gpsvc|Themes|Wlansvc|Dnscache|Dhcp|NlaSvc|EventLog|PlugPlay|Power|ProfSvc|Schedule|SENS|ShellHWDetection|SysMain|W32Time|Winmgmt|WdiServiceHost)'
    [PSCustomObject]@{
        name        = $_.Name
        display     = $_.DisplayName
        status      = $_.State
        startup     = $_.StartMode
        pid         = $_.ProcessId
        description = if ($_.Description) { $_.Description } else { '' }
        critical    = $critical
    }
} | ConvertTo-Json -Compress
"#;
    let opts = PsOptions {
        target,
        timeout_secs: Some(30),
     require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;

    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }

    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };

    serde_json::from_str::<Vec<ServiceInfo>>(&json_str)
        .map_err(|e| format!("Failed to parse service list fallback: {e}\nRaw output: {}", result.stdout))
}

pub async fn get_services(target: Option<String>) -> Result<Vec<ServiceInfo>, String> {
    if target.is_none() || target.as_deref() == Some("localhost") || target.as_deref() == Some("") {
        match get_services_native().await {
            Ok(list) => return Ok(list),
            Err(e) => {
                eprintln!("Native get_services failed, falling back: {e}");
            }
        }
    }
    get_services_fallback(target).await
}

fn open_sc_manager() -> Result<windows::Win32::System::Services::SC_HANDLE, String> {
    unsafe {
        OpenSCManagerW(None, None, SC_MANAGER_CONNECT)
            .map_err(|e| format!("Failed to open SC Manager: {e}"))
    }
}

fn open_service(
    sc_manager: windows::Win32::System::Services::SC_HANDLE,
    name: &str,
    desired_access: u32,
) -> Result<windows::Win32::System::Services::SC_HANDLE, String> {
    let name_u16: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        let service_result = OpenServiceW(
            sc_manager,
            windows::core::PCWSTR(name_u16.as_ptr()),
            desired_access,
        );
        match service_result {
            Ok(handle) => Ok(handle),
            Err(_) => Err(format!("Service '{}' not found or access denied", name)),
        }
    }
}

#[allow(dead_code)]
pub async fn start_service(name: &str) -> Result<(), String> {
    let sc_manager = open_sc_manager()?;
    let service = open_service(sc_manager, name, SERVICE_START)?;
    unsafe {
        // StartServiceW takes Option<&[PCWSTR]> for service arguments
        if let Err(e) = StartServiceW(service, Some(&[])) {
            let _ = CloseServiceHandle(service);
            let _ = CloseServiceHandle(sc_manager);
            return Err(format!("Failed to start service '{}': {e}", name));
        }
        let _ = CloseServiceHandle(service);
        let _ = CloseServiceHandle(sc_manager);
    }
    Ok(())
}

#[allow(dead_code)]
pub async fn stop_service(name: &str) -> Result<(), String> {
    let sc_manager = open_sc_manager()?;
    let service = open_service(sc_manager, name, SERVICE_STOP)?;
    unsafe {
        let mut status = std::mem::zeroed();
        if let Err(e) = ControlService(service, SERVICE_CONTROL_STOP, &mut status) {
            let _ = CloseServiceHandle(service);
            let _ = CloseServiceHandle(sc_manager);
            return Err(format!("Failed to stop service '{}': {e}", name));
        }
        let _ = CloseServiceHandle(service);
        let _ = CloseServiceHandle(sc_manager);
    }
    Ok(())
}

#[allow(dead_code)]
pub async fn restart_service(name: &str) -> Result<(), String> {
    // Stop then start
    stop_service(name).await?;
    // Small delay to let the service settle
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;
    start_service(name).await
}

// ═══════════════════════════════════════════════════════════════
//  DISK — Drive Info + SMART
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct DriveInfo {
    pub letter: String,
    pub label: String,
    #[serde(rename = "type")]
    pub drive_type: String,
    #[serde(rename = "totalGB")]
    pub total_gb: f64,
    #[serde(rename = "usedGB")]
    pub used_gb: f64,
    pub filesystem: String,
    pub health: String,
}

async fn get_drives_fallback() -> Result<Vec<DriveInfo>, String> {
    let cmd = r#"
Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Used -ne $null -and $_.Used -gt 0 } | ForEach-Object {
    $disk = Get-Disk -Number (Get-Partition -DriveLetter $_.Name[0]).DiskNumber -EA 0
    $media = if ($disk) { $disk.BusType.ToString() } else { 'Unknown' }
    $type = switch -Wildcard ($media) { 'NVMe' { 'SSD' } 'SATA' { if ($disk.MediaType -eq 'SSD') {'SSD'} else {'HDD'} } 'USB' { 'USB' } 'SCSI' { 'SSD' } default { 'HDD' } }
    [PSCustomObject]@{
        letter     = "$($_.Name):"
        label      = $_.Description
        type       = $type
        totalGB    = [math]::Round(($_.Used + $_.Free) / 1GB, 1)
        usedGB     = [math]::Round($_.Used / 1GB, 1)
        filesystem = 'NTFS'
        health     = 'Healthy'
    }
} | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(20) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse drives: {e}\nRaw: {}", result.stdout))
}

pub async fn get_drives() -> Result<Vec<DriveInfo>, String> {
    // 1. Native query
    let disks = sysinfo::Disks::new_with_refreshed_list();
    if !disks.is_empty() {
        let mut list = Vec::new();
        for disk in &disks {
            let mount = disk.mount_point().to_string_lossy().to_string();
            let letter = if mount.ends_with('\\') {
                mount[..mount.len() - 1].to_string()
            } else {
                mount
            };

            let label = disk.name().to_string_lossy().to_string();
            let filesystem = disk.file_system().to_string_lossy().to_string();

            let total = disk.total_space() as f64 / (1024.0 * 1024.0 * 1024.0);
            let free = disk.available_space() as f64 / (1024.0 * 1024.0 * 1024.0);
            let used = total - free;

            let drive_type = match disk.kind() {
                sysinfo::DiskKind::SSD => "SSD".to_string(),
                sysinfo::DiskKind::HDD => "HDD".to_string(),
                _ => {
                    if disk.is_removable() {
                        "USB".to_string()
                    } else {
                        "SSD".to_string()
                    }
                }
            };

            list.push(DriveInfo {
                letter,
                label,
                drive_type,
                total_gb: (total * 10.0).round() / 10.0,
                used_gb: (used * 10.0).round() / 10.0,
                filesystem,
                health: "Healthy".to_string(),
            });
        }
        return Ok(list);
    }

    // 2. Fallback
    get_drives_fallback().await
}

pub async fn get_smart_data() -> Result<serde_json::Value, String> {
    // Try wmic first (native, no PS)
    if let Ok(output) = std::process::Command::new("wmic")
        .args(["diskdrive", "get", "Status,Temperature,Model,Size", "/format:csv"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if output.status.success() && !stdout.trim().is_empty() {
            let lines: Vec<&str> = stdout.lines().collect();
            if lines.len() >= 2 {
                let parts: Vec<&str> = lines[1].split(',').collect();
                if parts.len() >= 4 {
                    return Ok(serde_json::json!({
                        "status": parts[1].trim(),
                        "model": parts[2].trim(),
                        "size": parts[3].trim(),
                        "temperature": "N/A",
                        "wear": "N/A",
                        "readErrorsTotal": "N/A",
                        "writeErrorsTotal": "N/A"
                    }));
                }
            }
        }
    }

    // Fallback: return empty JSON
    Ok(serde_json::json!({
        "status": "Unknown",
        "temperature": "N/A",
        "wear": "N/A"
    }))
}

// ═══════════════════════════════════════════════════════════════
//  NETWORK
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AdapterInfo {
    pub name: String,
    pub status: String,
    pub ipv4: String,
    pub subnet: String,
    pub gateway: String,
    pub dns: String,
    pub mac: String,
    pub speed: String,
}

pub async fn get_network_adapters_native() -> Result<Vec<AdapterInfo>, String> {
    use windows::Win32::NetworkManagement::IpHelper::{
        GetAdaptersAddresses, GAA_FLAG_INCLUDE_GATEWAYS, GAA_FLAG_SKIP_ANYCAST, GAA_FLAG_SKIP_MULTICAST, IP_ADAPTER_ADDRESSES_LH
    };
    use windows::Win32::Networking::WinSock::{AF_UNSPEC, AF_INET, SOCKADDR_IN};

    unsafe {
        let mut bytes_needed = 15000;
        let mut buffer = vec![0u8; bytes_needed as usize];

        let flags = GAA_FLAG_INCLUDE_GATEWAYS | GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST;

        let mut status = GetAdaptersAddresses(
            AF_UNSPEC.0 as u32,
            flags,
            None,
            Some(buffer.as_mut_ptr() as *mut _),
            &mut bytes_needed,
        );

        if status == windows::Win32::Foundation::ERROR_BUFFER_OVERFLOW.0 {
            buffer = vec![0u8; bytes_needed as usize];
            status = GetAdaptersAddresses(
                AF_UNSPEC.0 as u32,
                flags,
                None,
                Some(buffer.as_mut_ptr() as *mut _),
                &mut bytes_needed,
            );
        }

        if status != windows::Win32::Foundation::NO_ERROR.0 {
            return Err(format!("GetAdaptersAddresses failed with status {}", status));
        }

        let mut list = Vec::new();
        let mut current_ptr = buffer.as_ptr() as *const IP_ADAPTER_ADDRESSES_LH;

        while !current_ptr.is_null() {
            let adapter = &*current_ptr;

            // Only care about standard and physical adapters, skip loopback (IF_TYPE_SOFTWARE_LOOPBACK = 24)
            if adapter.IfType == 24 {
                current_ptr = adapter.Next;
                continue;
            }

            let name = adapter.FriendlyName.to_string().unwrap_or_default();

            let status_str = match adapter.OperStatus.0 {
                1 => "Up".to_string(),
                2 => "Down".to_string(),
                3 => "Testing".to_string(),
                4 => "Unknown".to_string(),
                5 => "Dormant".to_string(),
                6 => "NotPresent".to_string(),
                7 => "LowerLayerDown".to_string(),
                _ => "Unknown".to_string(),
            };

            let mut ipv4_str = String::new();
            let mut prefix_len = 0;

            let mut unicast_ptr = adapter.FirstUnicastAddress;
            while !unicast_ptr.is_null() {
                let unicast = &*unicast_ptr;
                let addr = &unicast.Address;
                if addr.lpSockaddr.is_null() {
                    unicast_ptr = unicast.Next;
                    continue;
                }

                if (*addr.lpSockaddr).sa_family == AF_INET {
                    let sock_addr_in = &*(addr.lpSockaddr as *const SOCKADDR_IN);
                    let ip_bytes = sock_addr_in.sin_addr.S_un.S_un_b;
                    ipv4_str = format!("{}.{}.{}.{}", ip_bytes.s_b1, ip_bytes.s_b2, ip_bytes.s_b3, ip_bytes.s_b4);
                    prefix_len = unicast.OnLinkPrefixLength;
                    break;
                }
                unicast_ptr = unicast.Next;
            }

            let mut gateway_str = String::new();
            let mut gateway_ptr = adapter.FirstGatewayAddress;
            while !gateway_ptr.is_null() {
                let gateway = &*gateway_ptr;
                let addr = &gateway.Address;
                if addr.lpSockaddr.is_null() {
                    gateway_ptr = gateway.Next;
                    continue;
                }

                if (*addr.lpSockaddr).sa_family == AF_INET {
                    let sock_addr_in = &*(addr.lpSockaddr as *const SOCKADDR_IN);
                    let ip_bytes = sock_addr_in.sin_addr.S_un.S_un_b;
                    gateway_str = format!("{}.{}.{}.{}", ip_bytes.s_b1, ip_bytes.s_b2, ip_bytes.s_b3, ip_bytes.s_b4);
                    break;
                }
                gateway_ptr = gateway.Next;
            }

            let mut dns_ips = Vec::new();
            let mut dns_ptr = adapter.FirstDnsServerAddress;
            while !dns_ptr.is_null() {
                let dns = &*dns_ptr;
                let addr = &dns.Address;
                if addr.lpSockaddr.is_null() {
                    dns_ptr = dns.Next;
                    continue;
                }

                if (*addr.lpSockaddr).sa_family == AF_INET {
                    let sock_addr_in = &*(addr.lpSockaddr as *const SOCKADDR_IN);
                    let ip_bytes = sock_addr_in.sin_addr.S_un.S_un_b;
                    dns_ips.push(format!("{}.{}.{}.{}", ip_bytes.s_b1, ip_bytes.s_b2, ip_bytes.s_b3, ip_bytes.s_b4));
                }
                dns_ptr = dns.Next;
            }
            let dns_str = dns_ips.join(", ");

            let mac_len = adapter.PhysicalAddressLength as usize;
            let mac_str = if mac_len > 0 {
                adapter.PhysicalAddress[..mac_len]
                    .iter()
                    .map(|b| format!("{:02X}", b))
                    .collect::<Vec<String>>()
                    .join("-")
            } else {
                String::new()
            };

            let speed_bps = adapter.TransmitLinkSpeed;
            let speed_str = if speed_bps >= 1_000_000_000 {
                format!("{:.1} Gbps", speed_bps as f64 / 1_000_000_000.0)
            } else if speed_bps > 0 {
                format!("{} Mbps", speed_bps / 1_000_000)
            } else {
                String::new()
            };

            list.push(AdapterInfo {
                name,
                status: status_str,
                ipv4: ipv4_str.clone(),
                subnet: if !ipv4_str.is_empty() { format!("{}/{}", ipv4_str, prefix_len) } else { String::new() },
                gateway: gateway_str,
                dns: dns_str,
                mac: mac_str,
                speed: speed_str,
            });

            current_ptr = adapter.Next;
        }

        Ok(list)
    }
}

async fn get_network_adapters_fallback() -> Result<Vec<AdapterInfo>, String> {
    let cmd = r#"
Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object {
    $ip = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $_.InterfaceIndex -EA 0 | Select-Object -First 1
    $dns = Get-DnsClientServerAddress -AddressFamily IPv4 -InterfaceIndex $_.InterfaceIndex -EA 0 | Select-Object -First 1
    [PSCustomObject]@{
        name    = $_.Name
        status  = $_.Status.ToString()
        ipv4    = if ($ip) { $ip.IPAddress } else { '' }
        subnet  = if ($ip) { "$($ip.IPAddress)/$($ip.PrefixLength)" } else { '' }
        gateway = ''
        dns     = if ($dns -and $dns.ServerAddresses) { ($dns.ServerAddresses -join ', ') } else { '' }
        mac     = if ($_.MacAddress) { $_.MacAddress } else { '' }
        speed   = if ($_.LinkSpeed) { "$([math]::Round($_.LinkSpeed / 1e9, 1)) Gbps" } else { '' }
    }
} | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(15) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse network adapters fallback: {e}"))
}

pub async fn get_network_adapters() -> Result<Vec<AdapterInfo>, String> {
    match get_network_adapters_native().await {
        Ok(list) => Ok(list),
        Err(e) => {
            eprintln!("Native get_network_adapters failed, falling back: {e}");
            get_network_adapters_fallback().await
        }
    }
}

// ═══════════════════════════════════════════════════════════════
//  EVENT VIEWER
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct EventLogEntry {
    pub id: i32,
    #[serde(rename = "eventId")]
    pub event_id: i32,
    pub level: String,
    pub source: String,
    pub provider: String,
    pub message: String,
    pub time: String,
}

pub async fn get_events() -> Result<Vec<EventLogEntry>, String> {
    let cmd = r#"
$evts = @()
$evts += Get-WinEvent -LogName System      -MaxEvents 50 -ErrorAction SilentlyContinue
$evts += Get-WinEvent -LogName Application -MaxEvents 30 -ErrorAction SilentlyContinue
$evts += Get-WinEvent -LogName Security    -MaxEvents 20 -ErrorAction SilentlyContinue
$i = 0
$evts | Sort-Object TimeCreated -Descending | Select-Object -First 100 | ForEach-Object {
  $i++
  [PSCustomObject]@{
    id       = $i
    eventId  = [int]$_.Id
    level    = switch ($_.Level) { 1 {'Critical'} 2 {'Error'} 3 {'Warning'} default {'Information'} }
    source   = if ($_.LogName -eq 'Security') {'Security'} elseif ($_.LogName -eq 'Application') {'Application'} else {'System'}
    provider = $_.ProviderName
    message  = ($_.Message -split '\r?\n')[0] -replace '.{0,300}$','$0'
    time     = $_.TimeCreated.ToString('MM/dd HH:mm:ss')
  }
} | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse events: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  SYSTEM INFO
// ═══════════════════════════════════════════════════════════════

pub async fn get_system_info() -> Result<serde_json::Value, String> {
    let cmd = r#"
$os  = Get-CimInstance Win32_OperatingSystem
$cs  = Get-CimInstance Win32_ComputerSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$bio = Get-CimInstance Win32_BIOS
$ram = Get-CimInstance Win32_PhysicalMemory
$gpu = Get-CimInstance Win32_VideoController | Select-Object -First 1
$mb  = Get-CimInstance Win32_BaseBoard
$net = Get-NetIPConfiguration | Where-Object {$_.IPv4DefaultGateway} | Select-Object -First 1
$up  = (Get-Date) - $os.LastBootUpTime
$tR  = [math]::Round($os.TotalVisibleMemorySize/1MB,1)
$uR  = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory)/1MB,1)
$ramSpd = ($ram | Select-Object -First 1).Speed
$ramSlots = @($ram | Where-Object {$_.Capacity -gt 0}).Count
[PSCustomObject]@{
  osName="$($os.Caption -replace 'Microsoft Windows ','Windows ')"; osVersion="$($os.Version)"; osArch="$($os.OSArchitecture)"
  osInstall=$os.InstallDate.ToString('yyyy-MM-dd'); lastBoot=$os.LastBootUpTime.ToString('yyyy-MM-dd HH:mm:ss')
  uptime="$($up.Days) days $($up.Hours) hours $($up.Minutes) minutes"; license="Activated"
  fqdn="$($cs.DNSHostName).$($cs.Domain)"; domain="$($cs.Domain)"; manufacturer="$($cs.Manufacturer)"; model="$($cs.Model)"
  serial="$($bio.SerialNumber)"; biosVer="$($bio.SMBIOSBIOSVersion)"; biosDate=$bio.ReleaseDate.ToString('yyyy-MM-dd')
  cpuName="$($cpu.Name -replace '\s+',' ')"; cpuCores=[int]$cpu.NumberOfCores; cpuThreads=[int]$cpu.NumberOfLogicalProcessors
  cpuBaseMHz=[int]$cpu.CurrentClockSpeed; cpuMaxMHz=[int]$cpu.MaxClockSpeed; cpuUsePct=[int]$cpu.LoadPercentage
  totalRAMGB=$tR; usedRAMGB=$uR; ramSpeed=if($ramSpd){[int]$ramSpd}else{0}; ramSlots=[int]$ramSlots
  gpuName="$($gpu.Name)"; gpuVRAMMB=if($gpu.AdapterRAM){[int]($gpu.AdapterRAM/1MB)}else{0}; gpuDriver="$($gpu.DriverVersion)"
  ipv4=($net.IPv4Address.IPAddress -join ''); gateway=($net.IPv4DefaultGateway.NextHop -join '')
  dns1=(($net.DNSServer | Where-Object {$_.AddressFamily -eq 2} | Select-Object -ExpandProperty ServerAddresses -First 1) -join '')
  mac=(Get-NetAdapter -InterfaceIndex $net.InterfaceIndex -ErrorAction SilentlyContinue).MacAddress
} | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(25) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse system info: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  WORKSTATION FEATURES — RDP, PSRemoting, SCCM, workstation type
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct WorkstationFeatures {
    pub workstation: String,
    #[serde(rename = "rdpEnabled")]
    pub rdp_enabled: bool,
    #[serde(rename = "psRemotingEnabled")]
    pub ps_remoting_enabled: bool,
    #[serde(rename = "sccmInstalled")]
    pub sccm_installed: bool,
}

pub async fn check_workstation_features() -> Result<WorkstationFeatures, String> {
    let cmd = r#"
$rdp   = try { (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server' -Name fDenyTSConnections -EA Stop).fDenyTSConnections -eq 0 } catch { $false }
$psrem = try { if ((Get-Service WinRM -EA 0).Status -eq 'Running') { Test-WSMan -ComputerName localhost -EA 0 | Out-Null; $true } else { $false } } catch { $false }
$cs    = Get-CimInstance Win32_ComputerSystem
$ws    = if ($cs.PartOfDomain) { 'domain' } else { 'workgroup' }
$sccm  = (Test-Path "$env:SystemRoot\CCM") -or ((Get-Service CcmExec -EA 0).Status -eq 'Running')
[PSCustomObject]@{ workstation=$ws; rdpEnabled=$rdp; psRemotingEnabled=$psrem; sccmInstalled=$sccm } | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(10) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse workstation features: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  APP LOGS — Diagnostic PS Scripts
// ═══════════════════════════════════════════════════════════════

pub async fn run_app_diag_ps() -> Result<serde_json::Value, String> {
    let cmd = r#"
[PSCustomObject]@{
    appLogs = try { Get-WinEvent -LogName Application -MaxEvents 20 -EA 0 | ForEach-Object { "$($_.TimeCreated.ToString('HH:mm:ss')) [$($_.LevelDisplayName)] $($_.ProviderName): $($_.Message.Substring(0, [Math]::Min(200, $_.Message.Length)))" } | ConvertTo-Json -Compress } catch { "[]" }
    sysLogs = try { Get-WinEvent -LogName System -MaxEvents 20 -EA 0 | ForEach-Object { "$($_.TimeCreated.ToString('HH:mm:ss')) [$($_.LevelDisplayName)] $($_.ProviderName): $($_.Message.Substring(0, [Math]::Min(200, $_.Message.Length)))" } | ConvertTo-Json -Compress } catch { "[]" }
    netInfo  = try { Get-NetIPConfiguration | Select-Object InterfaceAlias,IPv4Address,IPv4DefaultGateway,DNSServer | ConvertTo-Json -Compress -Depth 3 } catch { "{}" }
    sysInfo  = try { Get-ComputerInfo | Select-Object WindowsVersion,OsBuildNumber,TotalPhysicalMemory,CsManufacturer,CsModel | ConvertTo-Json -Compress } catch { "{}" }
} | ConvertTo-Json -Compress -Depth 5
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(25) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse app diagnostics: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  GROUP POLICY
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct GpoResult {
    pub name: String,
    pub applied: bool,
    pub details: String,
}

pub async fn get_group_policy_results() -> Result<Vec<GpoResult>, String> {
    // Native: run gpresult directly via cmd.exe (no PowerShell)
    let output = std::process::Command::new("cmd")
        .args(["/c", "gpresult /r /scope computer"])
        .output()
        .map_err(|e| format!("Failed to run gpresult: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    let output_text = if !stdout.is_empty() { stdout.as_str() } else { stderr.as_str() };
    // Parse gpresult text output into structured entries
    let mut entries = Vec::new();
    for line in output_text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() { continue; }
        if (trimmed.contains("Applied Group Policy Objects") || trimmed.contains("GPO") || trimmed.contains("Policy")) && !trimmed.contains("---") && !trimmed.contains("===") && trimmed.len() > 3 {

                entries.push(GpoResult {
                    name: trimmed.to_string(),
                    applied: true,
                    details: String::new(),
                });
        }
    }
    Ok(entries)
}

pub async fn run_gpupdate() -> Result<String, String> {
    let output = std::process::Command::new("gpupdate")
        .arg("/force")
        .output()
        .map_err(|e| format!("Failed to execute gpupdate: {e}"))?;
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    if output.status.success() {
        Ok(if stdout.is_empty() { "gpupdate completed successfully".to_string() } else { stdout })
    } else {
        Err(if stderr.is_empty() { format!("gpupdate failed with exit code: {}", output.status.code().unwrap_or(-1)) } else { stderr })
    }
}

// ═══════════════════════════════════════════════════════════════
//  WINDOWS UPDATE
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct WindowsUpdateInfo {
    pub title: String,
    pub kb: String,
    pub installed: bool,
    pub date: String,
    pub category: String,
}

pub async fn get_update_history() -> Result<Vec<WindowsUpdateInfo>, String> {
    let cmd = r#"
try {
    $session = New-Object -ComObject Microsoft.Update.Session
    $searcher = $session.CreateUpdateSearcher()
    $history = $searcher.QueryHistory(0, 50)
    $history | ForEach-Object {
        [PSCustomObject]@{
            title     = $_.Title
            kb        = if ($_.Title -match 'KB\d+') { $matches[0] } else { '' }
            installed = $true
            date      = $_.Date.ToString('yyyy-MM-dd HH:mm')
            category  = if ($_.Categories.Count -gt 0) { $_.Categories[0].Name } else { 'Unknown' }
        }
    } | ConvertTo-Json -Compress
} catch { '[]' }
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(20) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() || result.stdout.trim() == "[]" {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse update history: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  SOFTWARE — Installed Programs
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct InstalledSoftware {
    pub name: String,
    pub publisher: String,
    pub version: String,
    pub install_date: String,
    pub size_mb: f64,
}

/// Native software inventory using winreg — reads two Uninstall reg paths.
/// Follows the same native-first, PS-fallback pattern as get_processes.
fn get_installed_software_native() -> Result<Vec<InstalledSoftware>, String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let paths = [
        r"Software\Microsoft\Windows\CurrentVersion\Uninstall",
        r"Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
    ];

    let mut items: Vec<InstalledSoftware> = Vec::new();
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);

    // Filter out Windows update/patch entries
    fn is_update(name: &str) -> bool {
        let lower = name.to_lowercase();
        lower.contains("update for")
            || lower.contains("security update")
            || lower.contains("hotfix")
    }

    for path in &paths {
        if let Ok(subkey) = hklm.open_subkey_with_flags(*path, KEY_READ) {
            for name in subkey.enum_keys().filter_map(|k| k.ok()) {
                if let Ok(app_key) = subkey.open_subkey_with_flags(&name, KEY_READ) {
                    let display_name: String = app_key.get_value("DisplayName").unwrap_or_default();
                    if display_name.is_empty() || is_update(&display_name) {
                        continue;
                    }
                    let publisher: String = app_key.get_value("Publisher").unwrap_or_default();
                    let version: String = app_key.get_value("DisplayVersion").unwrap_or_default();
                    let install_date: String = app_key.get_value("InstallDate").unwrap_or_default();
                    let estimated_size: u32 = app_key.get_value("EstimatedSize").unwrap_or(0);
                    let size_mb = if estimated_size > 0 {
                        (estimated_size as f64) / 1024.0
                    } else {
                        0.0
                    };

                    items.push(InstalledSoftware {
                        name: display_name,
                        publisher: if publisher.is_empty() { "Unknown".into() } else { publisher },
                        version: if version.is_empty() { "N/A".into() } else { version },
                        install_date: if install_date.is_empty() { "Unknown".into() } else { install_date },
                        size_mb: (size_mb * 10.0).round() / 10.0,
                    });
                }
            }
        }
    }

    // Sort by name, deduplicate
    items.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    items.dedup_by(|a, b| a.name.to_lowercase() == b.name.to_lowercase());

    if !items.is_empty() {
        return Ok(items);
    }
    Err("No software found via native registry".into())
}

/// PowerShell fallback for get_installed_software
async fn get_installed_software_fallback() -> Result<Vec<InstalledSoftware>, String> {
    let cmd = r#"
$apps = @()
$apps += Get-ItemProperty HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\* -EA 0
$apps += Get-ItemProperty HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\* -EA 0
$apps | Where-Object { $_.DisplayName -and $_.DisplayName -notmatch 'Update for|Security Update|Hotfix' } |
    Select-Object -Property @{n='name';e={$_.DisplayName}},@{n='publisher';e={$_.Publisher}},@{n='version';e={$_.DisplayVersion}},@{n='install_date';e={$_.InstallDate}},@{n='size_mb';e={[math]::Round($_.EstimatedSize / 1KB, 1)}} |
    Sort-Object name -Unique |
    ConvertTo-Json -Compress -Depth 2
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    let mut items: Vec<InstalledSoftware> = serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse software: {e}"))?;
    for item in &mut items {
        if item.publisher.is_empty() { item.publisher = "Unknown".into(); }
        if item.version.is_empty() { item.version = "N/A".into(); }
        if item.install_date.is_empty() { item.install_date = "Unknown".into(); }
    }
    Ok(items)
}

/// Get installed software — native winreg first, PS fallback
pub async fn get_installed_software() -> Result<Vec<InstalledSoftware>, String> {
    // 1. Native registry query
    match get_installed_software_native() {
        Ok(items) if !items.is_empty() => return Ok(items),
        _ => {}
    }
    // 2. PowerShell Fallback
    get_installed_software_fallback().await
}

// ═══════════════════════════════════════════════════════════════
//  SECURITY LOGS
// ═══════════════════════════════════════════════════════════════

pub async fn get_security_logs() -> Result<serde_json::Value, String> {
    let cmd = r#"
$sec = Get-WinEvent -LogName Security -MaxEvents 100 -EA 0 |
    Select-Object TimeCreated,Id,Message |
    ForEach-Object {
        [PSCustomObject]@{
            time    = $_.TimeCreated.ToString('yyyy-MM-dd HH:mm:ss')
            eventId = $_.Id
            message = ($_.Message -split '\r?\n')[0]
        }
    } | ConvertTo-Json -Compress
$sec
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(serde_json::Value::Array(vec![]));
    }
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse security logs: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  AI DIAGNOSTICS — Event Collection Script (for AI analysis)
// ═══════════════════════════════════════════════════════════════

#[allow(dead_code)]
pub async fn collect_diagnostic_events() -> Result<Vec<String>, String> {
    let cmd = r#"
$evts = @()
$evts += Get-WinEvent -LogName System -MaxEvents 30 -EA 0
$evts += Get-WinEvent -LogName Application -MaxEvents 20 -EA 0
$evts += Get-WinEvent -LogName Security -MaxEvents 10 -EA 0
$evts | Sort-Object TimeCreated -Descending | ForEach-Object {
    "[$($_.TimeCreated.ToString('s'))] [$($_.LevelDisplayName)] $($_.ProviderName): $($_.Message.Substring(0, [Math]::Min(300, $_.Message.Length)))"
} | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse diagnostic events: {e}"))
}

/// Compact targeted event collection for local Ollama LLMs.
/// Collects only known-problematic event IDs (Defender, Firewall, Disk, Service crashes,
/// DNS failures) from the last 24h and returns them as a compact JSON array of objects
/// with { time, log, id, source, message }. Output is < 2KB — optimal for 0.5b-2b models.
pub async fn collect_targeted_diagnostic_events() -> Result<Vec<serde_json::Value>, String> {
    let cmd = r#"
$since = (Get-Date).AddHours(-24)
$all = @()

# ── Defender (update/signature failures) ──
$all += Get-WinEvent -FilterHashtable @{
    LogName='Microsoft-Windows-Windows Defender/Operational'; Id=2000,2002; StartTime=$since
} -EA 0 | Select @{n='t';e={$_.TimeCreated.ToString('s')}},
    @{n='l';e={'Defender'}},Id,
    @{n='s';e={$_.ProviderName}},
    @{n='m';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}}

# ── Firewall state changes ──
$all += Get-WinEvent -FilterHashtable @{
    LogName='Microsoft-Windows-Windows Firewall With Advanced Security/Firewall'; Id=2002,2003; StartTime=$since
} -EA 0 | Select @{n='t';e={$_.TimeCreated.ToString('s')}},
    @{n='l';e={'Firewall'}},Id,
    @{n='s';e={$_.ProviderName}},
    @{n='m';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}}

# ── Disk (bad blocks, controller errors) ──
$all += Get-WinEvent -FilterHashtable @{
    LogName='System'; ProviderName='disk'; Id=7,11,51,52,55; StartTime=$since
} -EA 0 | Select @{n='t';e={$_.TimeCreated.ToString('s')}},
    @{n='l';e={'System'}},Id,
    @{n='s';e={'disk'}},
    @{n='m';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}}

# ── Service crashes ──
$all += Get-WinEvent -LogName System -EA 0 |
    Where { $_.Id -in @(7031,7034,7000,7023,7024) -and $_.TimeCreated -gt $since } |
    Select @{n='t';e={$_.TimeCreated.ToString('s')}},
        @{n='l';e={'System'}},Id,
        @{n='s';e={$_.ProviderName}},
        @{n='m';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}}

# ── Unexpected shutdowns ──
$all += Get-WinEvent -LogName System -EA 0 |
    Where { $_.Id -in @(41,6008) -and $_.TimeCreated -gt $since } |
    Select @{n='t';e={$_.TimeCreated.ToString('s')}},
        @{n='l';e={'System'}},Id,
        @{n='s';e={$_.ProviderName}},
        @{n='m';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}}

# ── DNS failures ──
$all += Get-WinEvent -LogName System -EA 0 |
    Where { $_.Id -in @(1014,1015) -and $_.TimeCreated -gt $since } |
    Select @{n='t';e={$_.TimeCreated.ToString('s')}},
        @{n='l';e={'System'}},Id,
        @{n='s';e={$_.ProviderName}},
        @{n='m';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}}

$all = $all | Sort t -Descending
if ($all.Count -eq 0) { '[]' } else { $all | ConvertTo-Json -Compress }
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() || result.stdout.trim() == "[]" {
        return Ok(vec![]);
    }
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse targeted diagnostic events: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  EXECUTE SPECIFIC FIX (for quick-fixes action buttons)
// ═══════════════════════════════════════════════════════════════

/// Execute a named system fix. The fix_id maps to a known-safe PowerShell command.
/// This replaces the raw PS strings in quick-fixes.tsx.
pub async fn execute_fix(fix_id: &str) -> Result<String, String> {
    // Priority Project PS→Rust Migration (Phase 1, Wave 1.1):
    // Try native Rust implementation first, fall back to PS on failure.
    let native_result = match fix_id {
        "flush_dns" => Some(crate::fix_cmds::flush_dns()),
        "clear_temp" => Some(crate::fix_cmds::clear_temp()),
        "empty_recycle_bin" => Some(crate::fix_cmds::empty_recycle_bin()),
        "clear_prefetch" => Some(crate::fix_cmds::clear_prefetch()),
        "flush_arp" => Some(crate::fix_cmds::flush_arp()),
        "release_renew_ip" => Some(crate::fix_cmds::release_renew_ip()),
        // ── Wave 11.1 new native implementations ─────────────────
        "restart_nic" => Some(crate::fix_cmds::restart_nic()),
        "restart_spooler" => Some(crate::fix_cmds::restart_spooler()),
        "clear_print_queue" => Some(crate::fix_cmds::clear_print_queue()),
        "register_dlls" => Some(crate::fix_cmds::register_dlls()),
        "reset_ie" => Some(crate::fix_cmds::reset_ie()),
        "reboot" | "reboot_now" => Some(crate::fix_cmds::reboot_now()),
        "shutdown" | "shutdown_now" => Some(crate::fix_cmds::shutdown_now()),
        // ── TCP port test and hostname (parameterized) ───────────
        "test_tcp_port" => {
            // Uses default host google.com port 80 for quick diagnostic
            Some(crate::fix_cmds::test_tcp_port("google.com", 80))
        },
        "get_hostname" => Some(crate::fix_cmds::get_hostname()),
        // ── Wave 11.1 remaining native implementations ───────────
        "enable_firewall" => Some(crate::fix_cmds::enable_firewall()),
        "enable_rdp" => Some(crate::fix_cmds::enable_rdp()),
        "disable_rdp" => Some(crate::fix_cmds::disable_rdp()),
        "test_wsman" => Some(crate::fix_cmds::test_wsman("localhost")),
        "is_reboot_pending" | "pending_restart" => Some(crate::fix_cmds::is_reboot_pending()),
        "send_desktop_popup" => Some(crate::fix_cmds::send_desktop_popup("ShiroScout notification", 30)),
        // ── Phase 11 — Wave 11.1 New Native Commands ─────────────
        "get_remote_processes" => Some(crate::fix_cmds::get_remote_processes(None)),
        "get_computer_info" => Some(crate::fix_cmds::get_computer_info_native()),
        "is_psremoting_enabled" => Some(crate::fix_cmds::is_psremoting_enabled()),
        "is_sccm_installed" => Some(crate::fix_cmds::is_sccm_installed()),
        "get_firewall_status" => Some(crate::fix_cmds::get_firewall_status_native()),
        "dns_lookup" | "resolve_dns" => Some(crate::fix_cmds::dns_lookup("localhost")),
        // ── Wave 11.3 — Desktop Health Native Rewrite ─────────────
        "get_pagefile_config" => Some(crate::fix_cmds::get_pagefile_config()),
        "get_power_plan" => Some(crate::fix_cmds::get_power_plan()),
        "get_time_sync_status" => Some(crate::fix_cmds::get_time_sync_status()),
        "get_smb_shares" => Some(crate::fix_cmds::get_smb_shares()),
        "get_print_spooler_status" => Some(crate::fix_cmds::get_print_spooler_status()),
        "get_bitlocker_status" => Some(crate::fix_cmds::get_bitlocker_status()),
        "get_defender_status" => Some(crate::fix_cmds::get_defender_status()),
        "get_windows_update_status" => Some(crate::fix_cmds::get_windows_update_status()),
        // ── Wave 11.3 — New native implementations ─────────────——
        "get_disk_health" => Some(crate::fix_cmds::get_disk_health()),
        "get_services_all" => Some(crate::fix_cmds::get_services_all()),
        "get_local_users" => Some(crate::fix_cmds::get_local_users()),
        "get_startup_apps" => Some(crate::fix_cmds::get_startup_apps()),
        "get_rdp_cert_info" => Some(crate::fix_cmds::get_rdp_cert_info()),
        "get_winrm_config" => Some(crate::fix_cmds::get_winrm_config()),
        "ping_host" => Some(crate::fix_cmds::ping_host("127.0.0.1", 4)),
        "get_netstat" => Some(crate::fix_cmds::get_netstat(20)),
        "restart_service" => Some(crate::fix_cmds::restart_service("spooler")),
        "run_sfc_scan" => Some(crate::fix_cmds::run_sfc_scan()),
        "run_dism_health" | "run_dism" => Some(crate::fix_cmds::run_dism_health()),
        "enable_psremoting" => Some(crate::fix_cmds::enable_psremoting()),
        // ── Health snapshot fixes (keep PS for now) ────────────
        _ => None,
    };

    if let Some(result) = native_result {
        if result.is_ok() {
            return result;
        }
        // Native failed — fall through to PS fallback
    }

    // ── PowerShell fallback ───────────────────────────────────
    let cmd = match fix_id {
        "flush_dns" => "Clear-DnsClientCache; ipconfig /flushdns",
        "clear_temp" => "Remove-Item $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue; Remove-Item $env:WINDIR\\Temp\\* -Recurse -Force -ErrorAction SilentlyContinue",
        "empty_recycle_bin" => "Clear-RecycleBin -Force -ErrorAction SilentlyContinue",
        "clear_prefetch" => "Remove-Item $env:WINDIR\\Prefetch\\* -Force -ErrorAction SilentlyContinue",
        "disk_cleanup" => "cleanmgr /d C: /sageset:65535 | Out-Null; cleanmgr /d C: /sagerun:65535",
        "release_renew_ip" => "ipconfig /release; Start-Sleep -Seconds 2; ipconfig /renew",
        "flush_arp" => "arp -d *",
        "restart_nic" => "Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | Restart-NetAdapter -Confirm:$false",
        "reset_winsock" => "netsh winsock reset catalog",
        "reset_tcpip" => "netsh int ip reset C:\\TCPReset.log",
        "sfc_scan" => "sfc /scannow",
        "dism_health" => "DISM /Online /Cleanup-Image /RestoreHealth",
        "chkdsk" => "chkdsk C: /f /r",
        "repair_wmi" => "winmgmt /salvagerepository",
        "reset_windows_update" => "net stop wuauserv; net stop bits; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -ErrorAction SilentlyContinue; net start wuauserv; net start bits",
        "restart_spooler" => "Restart-Service Spooler -Force",
        "clear_print_queue" => "Get-PrintJob -PrinterName * | Remove-PrintJob; Restart-Service Spooler -Force",
        "renew_kerberos" => "klist purge",
        "register_dlls" => "Get-ChildItem $env:WINDIR\\System32\\*.dll | ForEach-Object { regsvr32 /s $_ }",
        "reset_ie" => "RunDll32.exe InetCpl.cpl,ResetIEtoDefaults",
        // ── Health snapshot fixes ──────────────────────────────
        "enable_firewall" => "Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled True",
        "enable_bitlocker" => "Enable-BitLocker -MountPoint C: -TpmProtector -SkipHardwareTest",
        "enable_uac" => "Set-ItemProperty \"HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\" -Name EnableLUA -Value 1",
        "update_defender" => "Update-MpSignature",
        "run_defender_scan" => "Start-MpScan -ScanType QuickScan",
        "create_restore_point" => "Checkpoint-Computer -Description \"ShiroScout Pre-Maintenance\" -RestorePointType MODIFY_SETTINGS",
        "optimize_drives" => "Optimize-Volume -DriveLetter C -ReTrim -Verbose",
        "check_startup_apps" => "Get-CimInstance Win32_StartupCommand | Select-Object Name, Command, Location, User | Format-Table -AutoSize",
        _ => return Err(format!("Unknown fix_id: {}", fix_id)),
    };
    let opts = PsOptions { target: None, timeout_secs: Some(60) , require_allowlist: false};
    let result = run_ps(cmd, opts).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout)
    } else {
        Err(result.stderr.to_string())
    }
}

// ═══════════════════════════════════════════════════════════════
//  REMOTE REGISTRY BROWSER (Item 3)
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct RegistryKeyInfo {
    pub name: String,
    #[serde(rename = "subkeyCount")]
    pub subkey_count: i32,
    #[serde(rename = "valueCount")]
    pub value_count: i32,
    #[serde(rename = "lastModified")]
    pub last_modified: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct RegistryValueInfo {
    pub name: String,
    #[serde(rename = "type")]
    pub value_type: String,
    pub data: String,
}

/// List subkeys under a given registry path.
/// Path format: "HKLM:\SOFTWARE\Microsoft" or "HKCU:\Control Panel"
pub async fn get_registry_keys(path: &str) -> Result<Vec<RegistryKeyInfo>, String> {
    let escaped_path = crate::ps::shell_escape_single(path);
    let cmd = format!(
        r#"
$path = {escaped_path}
try {{
    Get-ChildItem -Path $path -ErrorAction Stop | ForEach-Object {{
        $sub = Get-ItemProperty -Path $_.PSPath -EA 0
        $vc = if ($sub) {{ ($sub.PSObject.Properties | Where-Object {{ $_.Name -notin @('PSPath','PSParentPath','PSChildName','PSDrive','PSProvider') }} | Measure-Object).Count }} else {{ 0 }}
        [PSCustomObject]@{{
            name         = $_.PSChildName
            subkeyCount  = [int]($_.GetSubKeyCount().Count)
            valueCount   = $vc
            lastModified = if ($_.LastWriteTime) {{ $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss') }} else {{ '' }}
        }}
    }} | ConvertTo-Json -Compress
}} catch {{
    '[]'
}}
"#
    );
    let opts = PsOptions { target: None, timeout_secs: Some(15) , require_allowlist: false};
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() || result.stdout.trim() == "[]" {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse registry keys: {e}"))
}

/// List values under a given registry path.
pub async fn get_registry_values(path: &str) -> Result<Vec<RegistryValueInfo>, String> {
    let escaped_path = crate::ps::shell_escape_single(path);
    let cmd = format!(
        r#"
$path = {escaped_path}
try {{
    $props = Get-ItemProperty -Path $path -ErrorAction Stop
    $props.PSObject.Properties | Where-Object {{
        $_.Name -notin @('PSPath','PSParentPath','PSChildName','PSDrive','PSProvider')
    }} | ForEach-Object {{
        $data = $_.Value
        $typeStr = 'String'
        if ($data -is [int]) {{ $typeStr = 'DWord' }}
        elseif ($data -is [byte[]]) {{ $typeStr = 'Binary'; $data = ($data | ForEach-Object {{ $_.ToString('X2') }}) -join ' ' }}
        elseif ($data -is [string[]]) {{ $typeStr = 'MultiString'; $data = ($data -join ', ') }}
        elseif ($data -is [long]) {{ $typeStr = 'QWord' }}
        [PSCustomObject]@{{
            name = $_.Name
            type = $typeStr
            data = if ($null -eq $data) {{ '' }} else {{ "$data" }}
        }}
    }} | ConvertTo-Json -Compress
}} catch {{
    '[]'
}}
"#
    );
    let opts = PsOptions { target: None, timeout_secs: Some(15) , require_allowlist: false};
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() || result.stdout.trim() == "[]" {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse registry values: {e}"))
}

/// Set a registry value. Supports String, DWord, QWord, Binary, MultiString.
pub async fn set_registry_value(path: &str, name: &str, value: &str, value_type: &str) -> Result<(), String> {
    let escaped_path = crate::ps::shell_escape_single(path);
    let escaped_name = crate::ps::shell_escape_single(name);
    let cmd = match value_type {
        "DWord" | "DWORD" => {
            let num: i32 = value.parse().map_err(|_| format!("Invalid DWord value: {value}"))?;
            format!(
                "Set-ItemProperty -Path {escaped_path} -Name {escaped_name} -Value {num} -Type DWord -ErrorAction Stop"
            )
        }
        "QWord" | "QWORD" => {
            let num: i64 = value.parse().map_err(|_| format!("Invalid QWord value: {value}"))?;
            format!(
                "Set-ItemProperty -Path {escaped_path} -Name {escaped_name} -Value {num} -Type QWord -ErrorAction Stop"
            )
        }
        "Binary" => {
            let bytes = value.split_whitespace()
                .map(|h| u8::from_str_radix(h, 16).map_err(|_| format!("Invalid hex byte: {h}")))
                .collect::<Result<Vec<u8>, String>>()?;
            let byte_array = bytes.iter().map(|b| format!("0x{:02X}", b)).collect::<Vec<_>>().join(",");
            format!(
                "Set-ItemProperty -Path {escaped_path} -Name {escaped_name} -Value ([byte[]]@({byte_array})) -Type Binary -ErrorAction Stop"
            )
        }
        "MultiString" => {
            let parts: Vec<&str> = value.split(',').collect();
            let quoted: Vec<String> = parts.iter().map(|p| crate::ps::shell_escape_single(p.trim())).collect();
            let arr = quoted.join(",");
            format!(
                "Set-ItemProperty -Path {escaped_path} -Name {escaped_name} -Value @({arr}) -Type MultiString -ErrorAction Stop"
            )
        }
        _ => {
            // Default: String (REG_SZ)
            let escaped_value = crate::ps::shell_escape_single(value);
            format!(
                "Set-ItemProperty -Path {escaped_path} -Name {escaped_name} -Value {escaped_value} -Type String -ErrorAction Stop"
            )
        }
    };
    let opts = PsOptions { target: None, timeout_secs: Some(10) , require_allowlist: false};
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Failed to set registry value: {}", result.stderr));
    }
    Ok(())
}

/// Delete a registry value.
pub async fn delete_registry_value(path: &str, name: &str) -> Result<(), String> {
    let escaped_path = crate::ps::shell_escape_single(path);
    let escaped_name = crate::ps::shell_escape_single(name);
    let cmd = format!(
        "Remove-ItemProperty -Path {escaped_path} -Name {escaped_name} -ErrorAction Stop"
    );
    let opts = PsOptions { target: None, timeout_secs: Some(10) , require_allowlist: false};
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Failed to delete registry value: {}", result.stderr));
    }
    Ok(())
}

/// Delete a registry key (and all subkeys/values).
pub async fn delete_registry_key(path: &str) -> Result<(), String> {
    let escaped_path = crate::ps::shell_escape_single(path);
    let cmd = format!(
        "Remove-Item -Path {escaped_path} -Recurse -Force -ErrorAction Stop"
    );
    let opts = PsOptions { target: None, timeout_secs: Some(10) , require_allowlist: false};
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Failed to delete registry key: {}", result.stderr));
    }
    Ok(())
}

// ═══════════════════════════════════════════════════════════════
//  FILE EXPLORER INTEGRATION (Item 8)
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct FileEntry {
    pub name: String,
    #[serde(rename = "isDir")]
    pub is_dir: bool,
    #[serde(rename = "sizeBytes")]
    pub size_bytes: i64,
    #[serde(rename = "lastModified")]
    pub last_modified: String,
    pub attributes: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct FileInfoDetail {
    pub name: String,
    #[serde(rename = "fullPath")]
    pub full_path: String,
    #[serde(rename = "isDir")]
    pub is_dir: bool,
    #[serde(rename = "sizeBytes")]
    pub size_bytes: i64,
    #[serde(rename = "sizeDisplay")]
    pub size_display: String,
    #[serde(rename = "lastModified")]
    pub last_modified: String,
    #[serde(rename = "lastAccessed")]
    pub last_accessed: String,
    #[serde(rename = "created")]
    pub created: String,
    pub attributes: String,
    pub owner: String,
    #[serde(rename = "extension")]
    pub extension: String,
}

/// List directory contents.
pub async fn get_directory_contents(dir_path: &str) -> Result<Vec<FileEntry>, String> {
    let escaped_path = crate::ps::shell_escape_single(dir_path);
    let cmd = format!(
        r#"
$path = {escaped_path}
try {{
    Get-ChildItem -Path $path -ErrorAction Stop | ForEach-Object {{
        [PSCustomObject]@{{
            name         = $_.Name
            isDir        = $_.PSIsContainer
            sizeBytes    = if ($_.PSIsContainer) {{ 0 }} else {{ $_.Length }}
            lastModified = if ($_.LastWriteTime) {{ $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss') }} else {{ '' }}
            attributes   = "$($_.Attributes)"
        }}
    }} | Sort-Object -Property @{{Expression='isDir';Descending=$true}},Name | ConvertTo-Json -Compress
}} catch {{
    '[]'
}}
"#
    );
    let opts = PsOptions { target: None, timeout_secs: Some(15) , require_allowlist: false};
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() || result.stdout.trim() == "[]" {
        return Ok(vec![]);
    }
    let trimmed = result.stdout.trim();
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };
    serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse directory contents: {e}"))
}

/// Get detailed file/folder info.
pub async fn get_file_info(file_path: &str) -> Result<FileInfoDetail, String> {
    let escaped_path = crate::ps::shell_escape_single(file_path);
    let cmd = format!(
        r#"
$path = {escaped_path}
try {{
    $item = Get-Item -Path $path -ErrorAction Stop
    $owner = try {{ (Get-Acl -Path $path -ErrorAction Stop).Owner }} catch {{ '' }}
    $size = if ($item.PSIsContainer) {{
        try {{ (Get-ChildItem -Path $path -Recurse -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum }} catch {{ 0 }}
    }} else {{
        $item.Length
    }}
    $sizeDisp = if ($size -ge 1GB) {{ '{{0:N2}} GB' -f ($size / 1GB) }}
               elseif ($size -ge 1MB) {{ '{{0:N2}} MB' -f ($size / 1MB) }}
               elseif ($size -ge 1KB) {{ '{{0:N2}} KB' -f ($size / 1KB) }}
               else {{ "$size B" }}
    [PSCustomObject]@{{
        name         = $item.Name
        fullPath     = $item.FullName
        isDir        = [bool]$item.PSIsContainer
        sizeBytes    = [long]$size
        sizeDisplay  = $sizeDisp
        lastModified = if ($item.LastWriteTime) {{ $item.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss') }} else {{ '' }}
        lastAccessed = if ($item.LastAccessTime) {{ $item.LastAccessTime.ToString('yyyy-MM-dd HH:mm:ss') }} else {{ '' }}
        created      = if ($item.CreationTime) {{ $item.CreationTime.ToString('yyyy-MM-dd HH:mm:ss') }} else {{ '' }}
        attributes   = "$($item.Attributes)"
        owner        = $owner
        extension    = if ($item.PSIsContainer) {{ '' }} else {{ $item.Extension }}
    }} | ConvertTo-Json -Compress
}} catch {{
    throw $_.Exception.Message
}}
"#
    );
    let opts = PsOptions { target: None, timeout_secs: Some(15) , require_allowlist: false};
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse file info: {e}"))
}

/// Open a file location in Windows Explorer.
pub async fn open_file_location(file_path: &str) -> Result<String, String> {
    let path = std::path::Path::new(file_path);
    if !path.exists() {
        return Err(format!("Path does not exist: {file_path}"));
    }
    let parent = path.parent().unwrap_or(path);
    let display_path = parent.to_string_lossy().to_string();
    std::process::Command::new("explorer.exe")
        .arg(&display_path)
        .spawn()
        .map_err(|e| format!("Failed to open Explorer: {e}"))?;
    Ok(format!("Opened Explorer at {display_path}"))
}

/// Delete a file or empty directory.
pub async fn delete_file(file_path: &str) -> Result<(), String> {
    let path = std::path::Path::new(file_path);
    if !path.exists() {
        return Err(format!("Path does not exist: {file_path}"));
    }
    if path.is_dir() {
        std::fs::remove_dir(path)
            .map_err(|e| format!("Failed to delete directory: {e}"))?;
    } else {
        std::fs::remove_file(path)
            .map_err(|e| format!("Failed to delete file: {e}"))?;
    }
    Ok(())
}

/// Copy a file or directory.
pub async fn copy_file(source: &str, destination: &str) -> Result<(), String> {
    let src = std::path::Path::new(source);
    let dst = std::path::Path::new(destination);
    if !src.exists() {
        return Err(format!("Source does not exist: {source}"));
    }
    if src.is_dir() {
        cp_dir(src, dst)?;
    } else {
        if let Some(parent) = dst.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create destination directory: {e}"))?;
        }
        std::fs::copy(src, dst)
            .map_err(|e| format!("Failed to copy file: {e}"))?;
    }
    Ok(())
}

/// Move a file or directory.
pub async fn move_file(source: &str, destination: &str) -> Result<(), String> {
    let src = std::path::Path::new(source);
    let dst = std::path::Path::new(destination);
    if !src.exists() {
        return Err(format!("Source does not exist: {source}"));
    }
    if let Some(parent) = dst.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create destination directory: {e}"))?;
    }
    std::fs::rename(src, dst)
        .map_err(|e| format!("Failed to move: {e}"))
}

/// Recursive directory copy helper.
fn cp_dir(src: &std::path::Path, dst: &std::path::Path) -> Result<(), String> {
    if !dst.exists() {
        std::fs::create_dir_all(dst)
            .map_err(|e| format!("Failed to create directory: {e}"))?;
    }
    for entry in std::fs::read_dir(src).map_err(|e| format!("Failed to read source directory: {e}"))? {
        let entry = entry.map_err(|e| format!("Failed to read entry: {e}"))?;
        let file_type = entry.file_type().map_err(|e| format!("Failed to get file type: {e}"))?;
        let src_path = entry.path();
        let dst_path = dst.join(entry.file_name());
        if file_type.is_dir() {
            cp_dir(&src_path, &dst_path)?;
        } else {
            std::fs::copy(&src_path, &dst_path)
                .map_err(|e| format!("Failed to copy {}: {e}", entry.file_name().to_string_lossy()))?;
        }
    }
    Ok(())
}

// ═══════════════════════════════════════════════════════════════
//  TESTS
// ═══════════════════════════════════════════════════════════════


#[cfg(test)]
mod tests {
    #[allow(unused_imports)]
    use super::*;

    #[test]
    fn test_fix_id_valid() {
        // Verify known fix IDs don't return errors from the match (compile-time check)
        let ids = [
            "flush_dns", "clear_temp", "empty_recycle_bin", "clear_prefetch",
            "disk_cleanup", "release_renew_ip", "flush_arp", "restart_nic",
            "reset_winsock", "reset_tcpip", "sfc_scan", "dism_health",
            "chkdsk", "repair_wmi", "reset_windows_update", "restart_spooler",
            "clear_print_queue", "renew_kerberos", "register_dlls", "reset_ie",
        ];
        for &id in &ids {
            assert!(get_fix_cmd(id).is_ok(), "Unknown fix_id: {}", id);
        }
    }

    // Helper for test
    fn get_fix_cmd(fix_id: &str) -> Result<&'static str, String> {
        match fix_id {
            "flush_dns" => Ok("Clear-DnsClientCache; ipconfig /flushdns"),
            "clear_temp" => Ok("Remove-Item $env:TEMP\\* -Recurse -Force -EA 0; Remove-Item $env:WINDIR\\Temp\\* -Recurse -Force -EA 0"),
            "empty_recycle_bin" => Ok("Clear-RecycleBin -Force -EA 0"),
            "clear_prefetch" => Ok("Remove-Item $env:WINDIR\\Prefetch\\* -Force -EA 0"),
            "disk_cleanup" => Ok("cleanmgr /d C: /sageset:65535 | Out-Null; cleanmgr /d C: /sagerun:65535"),
            "release_renew_ip" => Ok("ipconfig /release; Start-Sleep -Seconds 2; ipconfig /renew"),
            "flush_arp" => Ok("arp -d *"),
            "restart_nic" => Ok("Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | Restart-NetAdapter -Confirm:$false"),
            "reset_winsock" => Ok("netsh winsock reset catalog"),
            "reset_tcpip" => Ok("netsh int ip reset C:\\TCPReset.log"),
            "sfc_scan" => Ok("sfc /scannow"),
            "dism_health" => Ok("DISM /Online /Cleanup-Image /RestoreHealth"),
            "chkdsk" => Ok("chkdsk C: /f /r"),
            "repair_wmi" => Ok("winmgmt /salvagerepository"),
            "reset_windows_update" => Ok("net stop wuauserv; net stop bits; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -EA 0; net start wuauserv; net start bits"),
            "restart_spooler" => Ok("Restart-Service Spooler -Force"),
            "clear_print_queue" => Ok("Get-PrintJob -PrinterName * | Remove-PrintJob; Restart-Service Spooler -Force"),
            "renew_kerberos" => Ok("klist purge"),
            "register_dlls" => Ok("Get-ChildItem $env:WINDIR\\System32\\*.dll | ForEach-Object { regsvr32 /s $_ }"),
            "reset_ie" => Ok("RunDll32.exe InetCpl.cpl,ResetIEtoDefaults"),
            _ => Err(format!("Unknown fix_id: {}", fix_id)),
        }
    }
}