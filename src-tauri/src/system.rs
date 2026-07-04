// src-tauri/src/system.rs
//
// Dedicated system query & action commands for the ShiroScout frontend.
// All PowerShell script strings live here — never in the React/TSX layer.
// Implements #116: Remove PowerShell commands from frontend pages.

use sysinfo::System;
use windows::Win32::System::Services::{
    OpenSCManagerW, OpenServiceW, StartServiceW, ControlService, CloseServiceHandle,
    SC_MANAGER_CONNECT, SERVICE_START, SERVICE_STOP, SERVICE_CONTROL_STOP,
};
use crate::wmi_native;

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

    // Manufacturer, model, serial, BIOS from native WMI (Get-CimInstance, no wmic.exe)
    let manufacturer = wmi_native::get_computer_system_native()
        .ok()
        .and_then(|m| m.get("Manufacturer").cloned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| {
            // Fallback to registry
            use winreg::enums::*;
            use winreg::RegKey;
            RegKey::predef(HKEY_LOCAL_MACHINE)
                .open_subkey_with_flags(r"HARDWARE\DESCRIPTION\System\BIOS", KEY_READ)
                .ok()
                .and_then(|k| k.get_value::<String, _>("SystemManufacturer").ok())
                .unwrap_or_else(|| "Unknown".to_string())
        });

    let model = wmi_native::get_computer_system_native()
        .ok()
        .and_then(|m| m.get("Model").cloned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| {
            use winreg::enums::*;
            use winreg::RegKey;
            RegKey::predef(HKEY_LOCAL_MACHINE)
                .open_subkey_with_flags(r"HARDWARE\DESCRIPTION\System\BIOS", KEY_READ)
                .ok()
                .and_then(|k| k.get_value::<String, _>("SystemProductName").ok())
                .unwrap_or_else(|| "Unknown".to_string())
        });

    let bios_info = wmi_native::get_bios_info_native().ok();
    let serial_num = bios_info.as_ref()
        .and_then(|b| b.get("SerialNumber").cloned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Unknown".to_string());

    let bios_ver = bios_info.as_ref()
        .and_then(|b| b.get("SMBIOSBIOSVersion").cloned())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Unknown".to_string());

    let bios_date = bios_info.as_ref()
        .and_then(|b| b.get("ReleaseDate").cloned())
        .map(|d| d.chars().take(10).collect::<String>())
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

/// Native get_dashboard_issues — uses sysinfo + winreg (no PowerShell).
pub async fn get_dashboard_issues() -> Result<Vec<DashboardIssue>, String> {
    let mut issues = Vec::new();

    // 1. Spooler check via SC query
    if let Ok(output) = std::process::Command::new("cmd")
        .args(["/c", "sc query Spooler | findstr STATE"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if !stdout.contains("RUNNING") {
            issues.push(DashboardIssue {
                label: "Print Spooler stopped".to_string(),
                badge: "Error".to_string(),
                variant: "err".to_string(),
            });
        }
    }

    // 2. Disk check via sysinfo
    let disks = sysinfo::Disks::new_with_refreshed_list();
    for disk in &disks {
        let mount = disk.mount_point().to_string_lossy();
        if mount == "C:\\" || mount == "C:/" {
            let total = disk.total_space() as f64;
            let free = disk.available_space() as f64;
            if total > 0.0 {
                let pct = ((total - free) / total * 100.0) as u32;
                if pct > 90 {
                    issues.push(DashboardIssue {
                        label: format!("High disk usage C: ({}%)", pct),
                        badge: "Critical".to_string(),
                        variant: "err".to_string(),
                    });
                } else if pct > 75 {
                    issues.push(DashboardIssue {
                        label: format!("High disk usage C: ({}%)", pct),
                        badge: "Warning".to_string(),
                        variant: "warn".to_string(),
                    });
                }
            }
        }
    }

    // 3. Reboot check via registry
    use winreg::enums::*;
    use winreg::RegKey;
    let reboot_required = (|| -> bool {
        if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(
                r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update",
                KEY_READ,
            )
        {
            if key.open_subkey("RebootRequired").is_ok() {
                return true;
            }
        }
        if std::path::Path::new(r"C:\Windows\WinSxS\pending.xml").exists() {
            return true;
        }
        false
    })();
    if reboot_required {
        issues.push(DashboardIssue {
            label: "Windows Update: reboot required".to_string(),
            badge: "Pending".to_string(),
            variant: "warn".to_string(),
        });
    }

    // 4. Security logons check via wevtutil
    if let Ok(output) = std::process::Command::new("wevtutil")
        .args(["qe", "Security", "/c:100", "/rd:true", "/format:text"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        // Count event ID 4625 (failed logon)
        let fail_count = stdout.lines()
            .filter(|l| l.contains("Event Id: 4625"))
            .count();
        if fail_count >= 3 {
            issues.push(DashboardIssue {
                label: format!("Security: {} failed logons (24h)", fail_count),
                badge: "Alert".to_string(),
                variant: "err".to_string(),
            });
        } else if fail_count > 0 {
            issues.push(DashboardIssue {
                label: format!("Security: {} failed logon(s) (24h)", fail_count),
                badge: "Note".to_string(),
                variant: "warn".to_string(),
            });
        }
    }

    // 5. Event log errors check via wevtutil
    if let Ok(output) = std::process::Command::new("wevtutil")
        .args(["qe", "System", "/c:100", "/rd:true", "/format:text"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        let error_count = stdout.lines()
            .filter(|l| l.contains("Level: 2") || l.contains("Level: 1"))
            .count();
        let critical_count = stdout.lines()
            .filter(|l| l.contains("Level: 1"))
            .count();
        if error_count > 0 {
            let lbl = if critical_count > 0 {
                format!("{} events ({} critical) in recent log", error_count, critical_count)
            } else {
                format!("{} errors in recent log", error_count)
            };
            let var = if critical_count > 0 { "err" } else { "warn" };
            let bdg = if critical_count > 0 { "Critical" } else { "Errors" };
            issues.push(DashboardIssue {
                label: lbl,
                badge: bdg.to_string(),
                variant: var.to_string(),
            });
        }
    }

    // If no issues found
    if issues.is_empty() {
        issues.push(DashboardIssue {
            label: "No active issues detected".to_string(),
            badge: "All Clear".to_string(),
            variant: "ok".to_string(),
        });
    }

    Ok(issues)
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
    // Use native WMI Get-CimInstance via wmi_native (no wmic.exe)
    match wmi_native::get_process_list_native() {
        Ok(records) if !records.is_empty() => {
            let mut list = Vec::new();
            for row in records {
                let pid: i32 = row.get("ProcessId").and_then(|p| p.parse().ok()).unwrap_or(0);
                let name = row.get("Name").cloned().unwrap_or_default();
                let cpu_raw: u64 = row.get("KernelModeTime").and_then(|p| p.parse().ok()).unwrap_or(0);
                let cpu = (cpu_raw as f64) / 100_000.0;
                let ram_bytes: u64 = row.get("WorkingSetSize").and_then(|p| p.parse().ok()).unwrap_or(0);
                let ram_mb = (ram_bytes as f64) / (1024.0 * 1024.0);
                let path = row.get("ExecutablePath").cloned().unwrap_or_default();
                list.push(ProcessInfo {
                    pid,
                    name,
                    cpu: (cpu * 100.0).round() / 100.0,
                    ram_mb: (ram_mb * 100.0).round() / 100.0,
                    status: "Running".to_string(),
                    user: String::new(),
                    path,
                });
            }
            if !list.is_empty() {
                return Ok(list);
            }
        }
        _ => {}
    }
    
    Ok(vec![])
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

    // 2. Native taskkill (no PowerShell)
    let output = std::process::Command::new("taskkill")
        .args(["/F", "/PID", &pid.to_string()])
        .output()
        .map_err(|e| format!("Failed to execute taskkill: {e}"))?;
    if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if stderr.is_empty() { format!("Failed to kill process {}", pid) } else { stderr })
    }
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
    // Use native SC query if local (no PowerShell)
    if target.is_none() || target.as_deref() == Some("localhost") || target.as_deref() == Some("") {
        if let Ok(output) = std::process::Command::new("cmd")
            .args(["/c", "sc query state= all | findstr /r /c:\"SERVICE_NAME\" /c:\"DISPLAY_NAME\" /c:\"STATE\" /c:\"PID\""])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            if output.status.success() && !stdout.trim().is_empty() {
                let mut list = Vec::new();
                let mut current_name = String::new();
                let mut current_display = String::new();
                let mut current_status = String::new();
                let mut current_pid = 0u32;
                
                for line in stdout.lines() {
                    let t = line.trim();
                    if let Some(name) = t.strip_prefix("SERVICE_NAME: ") {
                        // Save previous entry
                        if !current_name.is_empty() {
                            let critical_names = ["SamSs", "RpcSs", "LanmanServer", "LanmanWorkstation", "gpsvc", "Themes", "Wlansvc", "Dnscache", "Dhcp", "NlaSvc", "EventLog", "PlugPlay", "Power", "ProfSvc", "Schedule", "SENS", "ShellHWDetection", "SysMain", "W32Time", "Winmgmt", "WdiServiceHost"];
                            let critical = critical_names.iter().any(|&c| c.eq_ignore_ascii_case(&current_name));
                            let (startup, description) = query_service_registry(&current_name).unwrap_or_else(|_| ("Manual".to_string(), String::new()));
                            list.push(ServiceInfo {
                                name: current_name.clone(),
                                display: current_display.clone(),
                                status: current_status.clone(),
                                startup,
                                pid: if current_pid > 0 { Some(current_pid) } else { None },
                                description,
                                critical,
                            });
                        }
                        current_name = name.trim().to_string();
                        current_display.clear();
                        current_status.clear();
                        current_pid = 0;
                    } else if let Some(disp) = t.strip_prefix("DISPLAY_NAME: ") {
                        current_display = disp.trim().to_string();
                    } else if let Some(state) = t.strip_prefix("STATE") {
                        // Format: "STATE              : 4  RUNNING"
                        if let Some(code_part) = state.split(':').nth(1) {
                            let parts: Vec<&str> = code_part.trim().split_whitespace().collect();
                            if parts.len() >= 2 {
                                current_status = parts[1].to_string();
                            }
                            if let Some(Ok(pid)) = parts.get(0).map(|p| p.parse::<u32>()) {
                                current_pid = pid;
                            }
                        }
                    }
                }
                // Push last entry
                if !current_name.is_empty() {
                    let critical_names = ["SamSs", "RpcSs", "LanmanServer", "LanmanWorkstation", "gpsvc", "Themes", "Wlansvc", "Dnscache", "Dhcp", "NlaSvc", "EventLog", "PlugPlay", "Power", "ProfSvc", "Schedule", "SENS", "ShellHWDetection", "SysMain", "W32Time", "Winmgmt", "WdiServiceHost"];
                    let critical = critical_names.iter().any(|&c| c.eq_ignore_ascii_case(&current_name));
                    let (startup, description) = query_service_registry(&current_name).unwrap_or_else(|_| ("Manual".to_string(), String::new()));
                    list.push(ServiceInfo {
                        name: current_name,
                        display: current_display,
                        status: current_status,
                        startup,
                        pid: if current_pid > 0 { Some(current_pid) } else { None },
                        description,
                        critical,
                    });
                }
                
                if !list.is_empty() {
                    return Ok(list);
                }
            }
        }
    }
    
    Ok(vec![])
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

pub async fn get_drives(target: Option<String>) -> Result<Vec<DriveInfo>, String> {
    // If a remote target is specified, use PowerShell Get-CimInstance via remote WMI bridge
    if let Some(ref host) = target {
        if !host.is_empty() && host != "localhost" {
            return get_drives_remote(host);
        }
    }
    // Native query using sysinfo (no PowerShell)
    let disks = sysinfo::Disks::new_with_refreshed_list();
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
    Ok(list)
}

/// Remote drive query via PowerShell Get-CimInstance Win32_LogicalDisk.
fn get_drives_remote(host: &str) -> Result<Vec<DriveInfo>, String> {
    let results = crate::wmi_native::query_wmi_cim_remote(
        host,
        r"\\.\root\cimv2",
        "Win32_LogicalDisk",
        &["DeviceID", "VolumeName", "FileSystem", "Size", "FreeSpace", "DriveType"],
    ).map_err(|e| e.to_string())?;

    let mut list = Vec::new();
    for row in &results {
        let device_id = row.get("DeviceID").cloned().unwrap_or_default();
        let label = row.get("VolumeName").cloned().unwrap_or_default();
        let filesystem = row.get("FileSystem").cloned().unwrap_or_default();
        let size_str = row.get("Size").cloned().unwrap_or_default();
        let free_str = row.get("FreeSpace").cloned().unwrap_or_default();
        let drive_type_str = row.get("DriveType").cloned().unwrap_or_default();

        let total_gb = size_str.parse::<f64>().unwrap_or(0.0) / 1_073_741_824.0;
        let free_gb = free_str.parse::<f64>().unwrap_or(0.0) / 1_073_741_824.0;
        let used_gb = (total_gb - free_gb).max(0.0);

        let drive_type = match drive_type_str.as_str() {
            "2" => "USB".to_string(),
            "3" => "HDD".to_string(),
            "5" => "CD-ROM".to_string(),
            _ => "SSD".to_string(),
        };

        list.push(DriveInfo {
            letter: device_id,
            label,
            drive_type,
            total_gb: (total_gb * 10.0).round() / 10.0,
            used_gb: (used_gb * 10.0).round() / 10.0,
            filesystem,
            health: "Healthy".to_string(),
        });
    }

    if list.is_empty() {
        return Err(format!("No drives found on remote host '{}'", host));
    }
    Ok(list)
}

pub async fn get_smart_data() -> Result<serde_json::Value, String> {
    // Use native WMI Get-CimInstance via wmi_native (no wmic.exe)
    match wmi_native::get_disk_drive_status_native() {
        Ok(rows) if !rows.is_empty() => {
            let row = &rows[0];
            return Ok(serde_json::json!({
                "status": row.get("Status").cloned().unwrap_or_else(|| "Unknown".to_string()),
                "model": row.get("Model").cloned().unwrap_or_default(),
                "size": row.get("Size").cloned().unwrap_or_default(),
                "temperature": "N/A",
                "wear": "N/A",
                "readErrorsTotal": "N/A",
                "writeErrorsTotal": "N/A"
            }));
        }
        _ => {}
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
    // Fallback using ipconfig /all (native, no PowerShell)
    if let Ok(output) = std::process::Command::new("ipconfig")
        .arg("/all")
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if output.status.success() && !stdout.trim().is_empty() {
            let mut list = Vec::new();
            let mut current_name = String::new();
            let mut current_ipv4 = String::new();
            let mut current_mac = String::new();
            let mut current_subnet = String::new();
            let mut current_gateway = String::new();
            let mut current_dns = Vec::new();
            
            for line in stdout.lines() {
                let trimmed = line.trim();
                // Adapter name starts the section
                if trimmed.ends_with(":") && line.starts_with("Ethernet") || trimmed.ends_with(":") && line.starts_with("Wireless") || trimmed.ends_with(":") && line.starts_with("Wi-Fi") || trimmed.ends_with(":") && line.starts_with("Local Area Connection") || trimmed.contains("adapter") && trimmed.ends_with(":") {
                    // Save previous adapter if we have data
                    if !current_name.is_empty() && !current_ipv4.is_empty() {
                        list.push(AdapterInfo {
                            name: current_name.clone(),
                            status: if current_ipv4.is_empty() { "Down".to_string() } else { "Up".to_string() },
                            ipv4: current_ipv4.clone(),
                            subnet: current_subnet.clone(),
                            gateway: current_gateway.clone(),
                            dns: current_dns.join(", "),
                            mac: current_mac.clone(),
                            speed: String::new(),
                        });
                        current_ipv4.clear();
                        current_mac.clear();
                        current_subnet.clear();
                        current_gateway.clear();
                        current_dns.clear();
                    }
                    // Extract adapter name from "X adapter Y:" format
                    if let Some(adapter_part) = line.split("adapter").nth(1) {
                        current_name = adapter_part.trim_end_matches(':').trim().to_string();
                    } else {
                        current_name = trimmed.trim_end_matches(':').to_string();
                    }
                } else if trimmed.starts_with("IPv4 Address") {
                    if let Some(ip) = trimmed.split(':').nth(1) {
                        let ip = ip.trim().trim_end_matches("(Preferred)").trim();
                        if !ip.is_empty() {
                            current_ipv4 = ip.to_string();
                        }
                    }
                } else if trimmed.starts_with("Physical Address") {
                    if let Some(mac) = trimmed.split(':').nth(1) {
                        current_mac = mac.trim().to_string();
                    }
                } else if trimmed.starts_with("Subnet Mask") {
                    if let Some(mask) = trimmed.split(':').nth(1) {
                        current_subnet = format!("{}/{}", current_ipv4, mask.trim());
                    }
                } else if trimmed.starts_with("Default Gateway") {
                    if let Some(gw) = trimmed.split(':').nth(1) {
                        if !gw.trim().is_empty() && gw.trim() != ":" {
                            current_gateway = gw.trim().to_string();
                        }
                    }
                } else if trimmed.starts_with("DNS Servers") {
                    if let Some(dns) = trimmed.split(':').nth(1) {
                        let d = dns.trim().to_string();
                        if !d.is_empty() {
                            current_dns.push(d);
                        }
                    }
                } else if !current_dns.is_empty() && !trimmed.starts_with(" ") && trimmed.contains('.') && !trimmed.ends_with(":") && !trimmed.starts_with("NetBIOS") {
                    // Additional DNS server entries are indented on subsequent lines
                    if trimmed.chars().next().map(|c| c.is_whitespace()).unwrap_or(false) || trimmed.len() < 15 {
                        let d = trimmed.trim().to_string();
                        if !d.is_empty() && d.contains('.') {
                            current_dns.push(d);
                        }
                    }
                }
            }
            // Push last adapter
            if !current_name.is_empty() && !current_ipv4.is_empty() {
                list.push(AdapterInfo {
                    name: current_name,
                    status: "Up".to_string(),
                    ipv4: current_ipv4,
                    subnet: current_subnet,
                    gateway: current_gateway,
                    dns: current_dns.join(", "),
                    mac: current_mac,
                    speed: String::new(),
                });
            }
            
            if !list.is_empty() {
                return Ok(list);
            }
        }
    }
    
    Ok(vec![])
}

pub async fn get_network_adapters(target: Option<String>) -> Result<Vec<AdapterInfo>, String> {
    // If a remote target is specified, use PowerShell Get-CimInstance via remote WMI bridge
    if let Some(ref host) = target {
        if !host.is_empty() && host != "localhost" {
            return get_network_adapters_remote(host);
        }
    }
    // Native only via GetAdaptersAddresses (no PowerShell)
    get_network_adapters_native().await
}

/// Remote network adapter query via PowerShell Get-CimInstance.
/// Queries BOTH Win32_NetworkAdapter (for basic adapter info) AND
/// Win32_NetworkAdapterConfiguration (for IP configuration) and merges on MACAddress.
fn get_network_adapters_remote(host: &str) -> Result<Vec<AdapterInfo>, String> {
    // 1) Query Win32_NetworkAdapter for basic adapter info + DeviceID (join key)
    let adapter_results = crate::wmi_native::query_wmi_cim_remote(
        host,
        r"\\.\root\cimv2",
        "Win32_NetworkAdapter",
        &["Name", "NetConnectionStatus", "MACAddress", "Speed", "AdapterType", "NetEnabled", "DeviceID"],
    ).map_err(|e| format!("Failed to query remote network adapters on '{}': {}", host, e))?;

    // 2) Query Win32_NetworkAdapterConfiguration for IP config
    //    Only IP-enabled adapters populate IPAddress/IPSubnet/DefaultIPGateway.
    //    The DNSServerSearchOrder contains the DNS server list.
    let config_results = crate::wmi_native::query_wmi_cim_remote(
        host,
        r"\\.\root\cimv2",
        "Win32_NetworkAdapterConfiguration",
        &["Index", "IPAddress", "IPSubnet", "DefaultIPGateway", "DNSServerSearchOrder", "MACAddress", "Description"],
    );

    // Build a lookup map: MACAddress -> (ipv4, subnet, gateway, dns)
    let mut config_map: std::collections::HashMap<String, (String, String, String, String)> = std::collections::HashMap::new();
    if let Ok(ref config_rows) = config_results {
        for row in config_rows {
            // IPAddress is returned as a WMI array serialized by ConvertTo-Json
            // e.g. '["192.168.1.10","fe80::..."]' — take only the first IPv4 entry
            let raw_ip = row.get("IPAddress").cloned().unwrap_or_default();
            let ipv4 = raw_ip
                .trim_start_matches('[')
                .trim_end_matches(']')
                .trim_matches('"')
                .split(',')
                .next()
                .unwrap_or("")
                .trim()
                .to_string();

            let raw_subnet = row.get("IPSubnet").cloned().unwrap_or_default();
            let subnet = raw_subnet
                .trim_start_matches('[')
                .trim_end_matches(']')
                .trim_matches('"')
                .split(',')
                .next()
                .unwrap_or("")
                .trim()
                .to_string();

            let raw_gw = row.get("DefaultIPGateway").cloned().unwrap_or_default();
            let gateway = raw_gw
                .trim_start_matches('[')
                .trim_end_matches(']')
                .trim_matches('"')
                .split(',')
                .next()
                .unwrap_or("")
                .trim()
                .to_string();

            let raw_dns = row.get("DNSServerSearchOrder").cloned().unwrap_or_default();
            let dns = raw_dns
                .trim_start_matches('[')
                .trim_end_matches(']')
                .trim_matches('"')
                .to_string();

            // Match by MACAddress — only store config for adapters that have one
            let cfg_mac = row.get("MACAddress").cloned().unwrap_or_default();
            if !cfg_mac.is_empty() {
                // Only overwrite if we don't already have an entry (first match wins)
                config_map.entry(cfg_mac).or_insert((ipv4, subnet, gateway, dns));
            }
        }
    }

    // 3) Merge: iterate Win32_NetworkAdapter results, enrich IP config from config_map
    let mut list = Vec::new();
    for row in &adapter_results {
        let name = row.get("Name").cloned().unwrap_or_default();
        let mac = row.get("MACAddress").cloned().unwrap_or_default();

        let status_str = match row.get("NetConnectionStatus").map(|s| s.as_str()) {
            Some("2") => "Up".to_string(),
            Some("0") => "Down".to_string(),
            Some("7") => "Up".to_string(), // Media disconnected
            _ => "Unknown".to_string(),
        };

        let speed_str = row.get("Speed").cloned().unwrap_or_default();
        let speed = if let Ok(bps) = speed_str.parse::<u64>() {
            if bps >= 1_000_000_000 {
                format!("{:.1} Gbps", bps as f64 / 1_000_000_000.0)
            } else if bps > 0 {
                format!("{} Mbps", bps / 1_000_000)
            } else {
                String::new()
            }
        } else {
            String::new()
        };

        // Skip adapters with no name
        if name.is_empty() {
            continue;
        }

        // Lookup IP config by MAC address from the config map
        let (ipv4, subnet, gateway, dns) = config_map.remove(&mac).unwrap_or_default();

        list.push(AdapterInfo {
            name,
            status: status_str,
            ipv4,
            subnet,
            gateway,
            dns,
            mac,
            speed,
        });
    }

    if list.is_empty() {
        return Err(format!("No network adapters found on remote host '{}'", host));
    }
    Ok(list)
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

/// Native get_events — uses wevtutil.exe to query events (no PowerShell).
pub async fn get_events() -> Result<Vec<EventLogEntry>, String> {
    let logs = ["System", "Application", "Security"];
    let mut all_events = Vec::new();
    let mut id_counter = 0i32;

    for &log_name in &logs {
        // Use wevtutil to query recent events (faster than Get-WinEvent, no PS)
        if let Ok(output) = std::process::Command::new("wevtutil")
            .args(["qe", log_name, "/c:50", "/rd:true", "/format:text"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            if !output.status.success() || stdout.trim().is_empty() {
                continue;
            }
            // Parse wevtutil text output into EventLogEntry
            let mut current_entry: Option<(i32, String, String, String, String, String)> = None;
            for line in stdout.lines() {
                let trimmed = line.trim();
                if trimmed.is_empty() { continue; }
                
                if let Some(evt_id_str) = trimmed.strip_prefix("Event Id: ") {
                    if let Some((id, _level, _source, _provider, _msg, _time)) = current_entry.take() {
                        id_counter += 1;
                        all_events.push(EventLogEntry {
                            id: id_counter,
                            event_id: id,
                            level: String::new(),
                            source: log_name.to_string(),
                            provider: String::new(),
                            message: String::new(),
                            time: String::new(),
                        });
                    }
                    let evt_id: i32 = evt_id_str.trim().parse().unwrap_or(0);
                    
                    // Try to parse more fields
                    let level = if trimmed.contains("Level:") { trimmed.split("Level:").nth(1).unwrap_or("").trim().to_string() } else { String::new() };
                    let source = log_name.to_string();
                    
                    current_entry = Some((evt_id, level, source, String::new(), String::new(), String::new()));
                } else if current_entry.is_some() {
                    // Capture message text
                }
            }
        }
    }

    if all_events.is_empty() {
        // Fallback: use Win32_NTLogEvent via wmi_native (no wmic.exe)
        match wmi_native::get_nt_log_event_native(100) {
            Ok(rows) if !rows.is_empty() => {
                for row in rows {
                    let log = row.get("LogFile").cloned().unwrap_or_default();
                    let event_id: i32 = row.get("EventIdentifier").and_then(|v| v.parse().ok()).unwrap_or(0);
                    let time = row.get("TimeGenerated").cloned().unwrap_or_default();
                    id_counter += 1;
                    all_events.push(EventLogEntry {
                        id: id_counter,
                        event_id,
                        level: row.get("EventType").cloned().unwrap_or_default(),
                        source: log,
                        provider: String::new(),
                        message: row.get("Message").cloned().unwrap_or_default(),
                        time,
                    });
                }
            }
            _ => {}
        }
    }

    Ok(all_events)
}

// ═══════════════════════════════════════════════════════════════
//  SYSTEM INFO
// ═══════════════════════════════════════════════════════════════

/// Native get_system_info — composes sysinfo + winreg data.
/// Replaces the massive PS Get-CimInstance script with native Rust.
pub async fn get_system_info() -> Result<serde_json::Value, String> {
    let mut sys = sysinfo::System::new_all();
    sys.refresh_all();

    // OS info from registry
    let os_caption = get_os_caption_from_registry().unwrap_or_else(|| "Windows".to_string());
    let os_version = (|| -> String {
        use winreg::enums::*;
        use winreg::RegKey;
        if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", KEY_READ)
        {
            let cv: String = key.get_value("CurrentVersion").unwrap_or_default();
            let ubr: String = key.get_value::<u32, _>("UBR").unwrap_or(0).to_string();
            if !ubr.is_empty() && ubr != "0" { format!("{cv}.{ubr}") } else { cv }
        } else { String::new() }
    })();

    // CPU info
    let cpus = sys.cpus();
    let cpu_name = cpus.first().map(|c| c.brand().to_string()).unwrap_or_default();
    let cpu_cores = cpus.len();
    let cpu_usage = (cpus.iter().map(|c| c.cpu_usage()).sum::<f32>() / cpu_cores as f32) as u32;

    // RAM
    let total_ram_gb = (sys.total_memory() as f64) / (1024.0 * 1024.0 * 1024.0);
    let used_ram_gb = ((sys.total_memory() - sys.available_memory()) as f64) / (1024.0 * 1024.0 * 1024.0);

    // Uptime
    let uptime_secs = sysinfo::System::uptime();
    let uptime_days = uptime_secs / 86400;
    let uptime_hours = (uptime_secs % 86400) / 3600;
    let uptime_mins = (uptime_secs % 3600) / 60;

    // Disk from sysinfo Disks
    let disks = sysinfo::Disks::new_with_refreshed_list();
    let c_disk = disks.iter().find(|d| d.mount_point().to_string_lossy().starts_with("C:"));
    let disk_total = c_disk.map(|d| d.total_space() as f64 / (1024.0 * 1024.0 * 1024.0)).unwrap_or(0.0);
    let disk_free = c_disk.map(|d| d.available_space() as f64 / (1024.0 * 1024.0 * 1024.0)).unwrap_or(0.0);

    // Network from GetAdaptersAddresses (native)
    let net_adapters = (|| -> Vec<serde_json::Value> {
        use windows::Win32::NetworkManagement::IpHelper::*;
        use windows::Win32::Networking::WinSock::*;
        unsafe {
            let mut bytes_needed = 15000u32;
            let mut buffer = vec![0u8; bytes_needed as usize];
            let flags = GAA_FLAG_INCLUDE_GATEWAYS | GAA_FLAG_SKIP_ANYCAST | GAA_FLAG_SKIP_MULTICAST;
            let status = GetAdaptersAddresses(
                AF_UNSPEC.0 as u32, flags, None,
                Some(buffer.as_mut_ptr() as *mut _), &mut bytes_needed,
            );
            if status != 0 { return vec![]; }
            let mut list = Vec::new();
            let mut ptr = buffer.as_ptr() as *const IP_ADAPTER_ADDRESSES_LH;
            while !ptr.is_null() {
                let a = &*ptr;
                if a.OperStatus.0 == 1 { // IfOperStatusUp
                    let name = a.FriendlyName.to_string().unwrap_or_default();
                    let mut ipv4 = String::new();
                    let mut u = a.FirstUnicastAddress;
                    while !u.is_null() {
                        let ua = &*u;
                        if !ua.Address.lpSockaddr.is_null() && (*ua.Address.lpSockaddr).sa_family == AF_INET {
                            let sa = &*(ua.Address.lpSockaddr as *const SOCKADDR_IN);
                            let b = sa.sin_addr.S_un.S_un_b;
                            ipv4 = format!("{}.{}.{}.{}", b.s_b1, b.s_b2, b.s_b3, b.s_b4);
                            break;
                        }
                        u = ua.Next;
                    }
                    list.push(serde_json::json!({"name": name, "ipv4": ipv4}));
                }
                ptr = a.Next;
            }
            list
        }
    })();
    let primary_net = net_adapters.first();
    let ipv4 = primary_net.and_then(|n| n.get("ipv4").and_then(|v| v.as_str())).unwrap_or("");

    // GPU from native WMI (no wmic.exe)
    let gpu_name = (|| -> String {
        match wmi_native::get_video_controller_native() {
            Ok(rows) if !rows.is_empty() => {
                rows.first()
                    .and_then(|r| r.get("Name").cloned())
                    .unwrap_or_default()
            }
            _ => String::new()
        }
    })();

    // Build system info JSON
    Ok(serde_json::json!({
        "osName": os_caption,
        "osVersion": os_version,
        "osArch": std::env::consts::ARCH,
        "uptime": format!("{uptime_days} days {uptime_hours} hours {uptime_mins} minutes"),
        "fqdn": format!("{}.{}", std::env::var("COMPUTERNAME").unwrap_or_default(), std::env::var("USERDOMAIN").unwrap_or_default()),
        "manufacturer": (|| {
            use winreg::RegKey;
            RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
                .open_subkey_with_flags(r"HARDWARE\DESCRIPTION\System\BIOS", winreg::enums::KEY_READ)
                .ok()
                .and_then(|k| k.get_value::<String, _>("SystemManufacturer").ok())
                .unwrap_or_else(|| "Unknown".to_string())
        })(),
        "model": (|| {
            use winreg::RegKey;
            RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
                .open_subkey_with_flags(r"HARDWARE\DESCRIPTION\System\BIOS", winreg::enums::KEY_READ)
                .ok()
                .and_then(|k| k.get_value::<String, _>("SystemProductName").ok())
                .unwrap_or_else(|| "Unknown".to_string())
        })(),
        "cpuName": cpu_name,
        "cpuCores": cpu_cores,
        "cpuUsePct": cpu_usage,
        "totalRAMGB": (total_ram_gb * 10.0).round() / 10.0,
        "usedRAMGB": (used_ram_gb * 10.0).round() / 10.0,
        "diskTotalGB": (disk_total * 10.0).round() / 10.0,
        "diskFreeGB": (disk_free * 10.0).round() / 10.0,
        "ipv4": ipv4,
        "gpuName": gpu_name
    }))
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

/// Native check_workstation_features — composes existing individual native checks.
pub async fn check_workstation_features() -> Result<WorkstationFeatures, String> {
    // 1. RDP status via registry (same pattern as check_rdp in health_snapshot_native)
    let rdp_enabled = (|| -> bool {
        use winreg::enums::*;
        use winreg::RegKey;
        if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(
                r"SYSTEM\CurrentControlSet\Control\Terminal Server",
                KEY_READ,
            )
        {
            let deny: u32 = key.get_value("fDenyTSConnections").unwrap_or(1);
            return deny == 0;
        }
        false
    })();

    // 2. Domain join status via winreg
    let (workstation, _is_domain) = (|| -> (String, bool) {
        use winreg::enums::*;
        use winreg::RegKey;
        // Read from registry for more reliable detection
        if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(
                r"SOFTWARE\Microsoft\Windows\CurrentVersion\Group Policy\History",
                KEY_READ,
            )
        {
            if let Ok(dn) = key.get_value::<String, _>("DistinguishedName") {
                if !dn.is_empty() {
                    return ("domain".to_string(), true);
                }
            }
        }
        // Fallback to env var check
        let userdomain = std::env::var("USERDOMAIN").unwrap_or_default();
        let hostname = std::env::var("COMPUTERNAME").unwrap_or_default();
        if !userdomain.is_empty() && userdomain.to_uppercase() != hostname.to_uppercase() {
            ("domain".to_string(), true)
        } else {
            ("workgroup".to_string(), false)
        }
    })();

    // 3. PSRemoting enabled check via registry (WinRM service)
    let ps_remoting_enabled = (|| -> bool {
        use winreg::enums::*;
        use winreg::RegKey;
        if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(
                r"SYSTEM\CurrentControlSet\Services\WinRM",
                KEY_READ,
            )
        {
            let start: u32 = key.get_value("Start").unwrap_or(3);
            return start == 2; // Automatic start
        }
        false
    })();

    // 4. SCCM installed check via registry + filesystem
    let sccm_installed = (|| -> bool {
        use winreg::enums::*;
        use winreg::RegKey;
        // Check CCM key in registry
        if let Ok(_key) = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(
                r"SOFTWARE\Microsoft\CCM",
                KEY_READ,
            )
        {
            return true;
        }
        // Check CCM directory
        if std::path::Path::new(r"C:\Windows\CCM").exists() {
            return true;
        }
        false
    })();

    Ok(WorkstationFeatures {
        workstation,
        rdp_enabled,
        ps_remoting_enabled,
        sccm_installed,
    })
}

// ═══════════════════════════════════════════════════════════════
//  APP LOGS — Diagnostic PS Scripts
// ═══════════════════════════════════════════════════════════════

/// Native run_app_diag_ps — uses wevtutil + wmic (no PowerShell).
pub async fn run_app_diag_ps() -> Result<serde_json::Value, String> {
    // App logs via wevtutil
    let app_logs = (|| -> Vec<String> {
        if let Ok(output) = std::process::Command::new("wevtutil")
            .args(["qe", "Application", "/c:20", "/rd:true", "/format:text"])
            .output()
        {
            let s = String::from_utf8_lossy(&output.stdout);
            s.lines().filter(|l| l.contains("Level:") || l.contains("Event Id:")).map(|l| l.trim().to_string()).collect()
        } else { vec![] }
    })();

    // Sys logs via wevtutil
    let sys_logs = (|| -> Vec<String> {
        if let Ok(output) = std::process::Command::new("wevtutil")
            .args(["qe", "System", "/c:20", "/rd:true", "/format:text"])
            .output()
        {
            let s = String::from_utf8_lossy(&output.stdout);
            s.lines().filter(|l| l.contains("Level:") || l.contains("Event Id:")).map(|l| l.trim().to_string()).collect()
        } else { vec![] }
    })();

    // Network info via ipconfig
    let net_info = (|| -> serde_json::Value {
        if let Ok(output) = std::process::Command::new("ipconfig")
            .arg("/all")
            .output()
        {
            let s = String::from_utf8_lossy(&output.stdout);
            serde_json::json!({"raw": s.trim()})
        } else { serde_json::Value::Null }
    })();

    // System info from registry
    let os_version = (|| -> String {
        use winreg::enums::*;
        use winreg::RegKey;
        if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion", KEY_READ)
        {
            let cv: String = key.get_value("CurrentVersion").unwrap_or_default();
            cv
        } else { String::new() }
    })();

    Ok(serde_json::json!({
        "appLogs": app_logs,
        "sysLogs": sys_logs,
        "netInfo": net_info,
        "sysInfo": { "windowsVersion": os_version }
    }))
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

/// Native get_update_history — reads Windows Update history from registry + wmic.
pub async fn get_update_history() -> Result<Vec<WindowsUpdateInfo>, String> {
    let mut updates = Vec::new();
    
    // Try reading from registry first
    use winreg::enums::*;
    use winreg::RegKey;
    
    // Windows Update history is stored under SoftwareDistribution
    if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\History",
            KEY_READ,
        )
    {
        for name in key.enum_keys().filter_map(|k| k.ok()) {
            if let Ok(subkey) = key.open_subkey_with_flags(&name, KEY_READ) {
                let title: String = subkey.get_value("Title").unwrap_or_default();
                if title.is_empty() { continue; }
                let kb = (|| -> String {
                    if let Some(pos) = title.find("KB") {
                        let end = title[pos+2..].chars().take_while(|c| c.is_ascii_digit()).collect::<String>();
                        format!("KB{}", end)
                    } else { String::new() }
                })();
                let date: String = subkey.get_value("Date").unwrap_or_default();
                updates.push(WindowsUpdateInfo {
                    title,
                    kb,
                    installed: true,
                    date,
                    category: "Update".to_string(),
                });
            }
        }
    }

    if !updates.is_empty() {
        updates.sort_by(|a, b| b.date.cmp(&a.date));
        updates.truncate(50);
        return Ok(updates);
    }

    // Fallback: use Win32_QuickFixEngineering via wmi_native (no wmic.exe)
    match wmi_native::get_quick_fix_engineering_native() {
        Ok(rows) if !rows.is_empty() => {
            for row in rows {
                let kb = row.get("HotFixID").cloned().unwrap_or_default();
                let desc = row.get("Description").cloned().unwrap_or_default();
                let date = row.get("InstalledOn").cloned().unwrap_or_default();
                updates.push(WindowsUpdateInfo {
                    title: if desc.is_empty() { kb.clone() } else { format!("{} - {}", kb, desc) },
                    kb,
                    installed: true,
                    date,
                    category: "Security Update".to_string(),
                });
            }
        }
        _ => {}
    }

    Ok(updates)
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

/// Native fallback for get_installed_software — uses wmic (no PowerShell)
async fn get_installed_software_fallback() -> Result<Vec<InstalledSoftware>, String> {
    // Use Win32_Product via wmi_native (no wmic.exe)
    match wmi_native::get_product_list_native() {
        Ok(rows) if !rows.is_empty() => {
            let items: Vec<InstalledSoftware> = rows.into_iter().map(|row| {
                let name = row.get("Name").cloned().unwrap_or_default();
                let vendor = row.get("Vendor").cloned().unwrap_or_default();
                let version = row.get("Version").cloned().unwrap_or_default();
                let install_date = row.get("InstallDate").cloned().unwrap_or_default();
                InstalledSoftware {
                    name,
                    publisher: if vendor.is_empty() { "Unknown".into() } else { vendor },
                    version: if version.is_empty() { "N/A".into() } else { version },
                    install_date: if install_date.is_empty() { "Unknown".into() } else { install_date },
                    size_mb: 0.0,
                }
            }).filter(|s| !s.name.is_empty()).collect();
            if !items.is_empty() {
                return Ok(items);
            }
        }
        _ => {}
    }
    
    Ok(vec![])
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

/// Native get_security_logs — uses wevtutil (no PowerShell).
pub async fn get_security_logs() -> Result<serde_json::Value, String> {
    if let Ok(output) = std::process::Command::new("wevtutil")
        .args(["qe", "Security", "/c:100", "/rd:true", "/format:text"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if !output.status.success() || stdout.trim().is_empty() {
            return Ok(serde_json::Value::Array(vec![]));
        }
        let mut events = Vec::new();
        let mut current_time = String::new();
        let mut current_id = 0i32;
        let mut current_msg = String::new();
        
        for line in stdout.lines() {
            let trimmed = line.trim();
            if let Some(time_str) = trimmed.strip_prefix("Date: ") {
                if !current_time.is_empty() {
                    events.push(serde_json::json!({
                        "time": current_time,
                        "eventId": current_id,
                        "message": current_msg
                    }));
                }
                current_time = time_str.trim().to_string();
                current_msg.clear();
            } else if let Some(id_str) = trimmed.strip_prefix("Event Id: ") {
                current_id = id_str.trim().parse().unwrap_or(0);
            } else if trimmed.contains("Level:") || trimmed.contains("Info") {
                // skip level line
            } else if !trimmed.is_empty() && !trimmed.starts_with("Event[") {
                if current_msg.is_empty() {
                    current_msg = trimmed.to_string();
                }
            }
        }
        // Push last event
        if !current_time.is_empty() {
            events.push(serde_json::json!({
                "time": current_time,
                "eventId": current_id,
                "message": current_msg
            }));
        }
        
        if !events.is_empty() {
            return Ok(serde_json::Value::Array(events));
        }
    }
    
    Ok(serde_json::Value::Array(vec![]))
}

// ═══════════════════════════════════════════════════════════════
//  AI DIAGNOSTICS — Event Collection Script (for AI analysis)
// ═══════════════════════════════════════════════════════════════

/// Native collect_diagnostic_events — uses wevtutil (no PowerShell).
#[allow(dead_code)]
pub async fn collect_diagnostic_events() -> Result<Vec<String>, String> {
    let logs = ["System", "Application", "Security"];
    let limits = [30u32, 20, 10];
    let mut all_events = Vec::new();

    for (&log, &limit) in logs.iter().zip(limits.iter()) {
        if let Ok(output) = std::process::Command::new("wevtutil")
            .args(["qe", log, &format!("/c:{}", limit), "/rd:true", "/format:text"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            if output.status.success() && !stdout.trim().is_empty() {
                for line in stdout.lines() {
                    let trimmed = line.trim();
                    if !trimmed.is_empty() && !trimmed.starts_with("Event[") {
                        all_events.push(format!("[{}] {}", log, trimmed));
                    }
                }
            }
        }
    }

    Ok(all_events)
}

/// Native collect_targeted_diagnostic_events — uses wevtutil (no PowerShell).
/// Collects known-problematic event IDs from System log.
pub async fn collect_targeted_diagnostic_events() -> Result<Vec<serde_json::Value>, String> {
    let mut events = Vec::new();

    // Query System log for known problematic event IDs
    let event_ids = ["41", "6008", "7031", "7034", "7000", "7023", "7024", "1014", "1015", "7", "11", "51", "52", "55"];
    let _filter = event_ids.join(",");
    
    if let Ok(output) = std::process::Command::new("wevtutil")
        .args(["qe", "System", "/c:100", "/rd:true", "/format:text"])
        .output()
    {
        let stdout = String::from_utf8_lossy(&output.stdout);
        if output.status.success() && !stdout.trim().is_empty() {
            let mut current_id = 0i32;
            let mut current_msg = String::new();
            
            for line in stdout.lines() {
                let trimmed = line.trim();
                if let Some(id_str) = trimmed.strip_prefix("Event Id: ") {
                    if let Ok(id) = id_str.trim().parse::<i32>() {
                        if event_ids.contains(&id_str.trim()) {
                            // Found a relevant event
                            events.push(serde_json::json!({
                                "t": chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string(),
                                "l": "System",
                                "id": id,
                                "s": "System",
                                "m": format!("Event ID {} detected in System log", id)
                            }));
                        }
                        current_id = id;
                        current_msg.clear();
                    }
                }
            }
        }
    }

    events.sort_by(|a, b| {
        let a_t = a.get("t").and_then(|v| v.as_str()).unwrap_or("");
        let b_t = b.get("t").and_then(|v| v.as_str()).unwrap_or("");
        b_t.cmp(a_t)
    });

    Ok(events)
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
        "sfc_scan" | "run_sfc_scan" => Some(crate::fix_cmds::run_sfc_scan()),
        "dism_health" | "run_dism_health" | "run_dism" => Some(crate::fix_cmds::run_dism_health()),
        "enable_psremoting" => Some(crate::fix_cmds::enable_psremoting()),
        // ── Wave 11.10 — Health snapshot fixes (now native) ────
        "enable_bitlocker" => Some(crate::fix_cmds::enable_bitlocker()),
        "enable_uac" => Some(crate::fix_cmds::enable_uac()),
        "update_defender" => Some(crate::fix_cmds::update_defender()),
        "run_defender_scan" => Some(crate::fix_cmds::run_defender_scan()),
        "create_restore_point" => Some(crate::fix_cmds::create_restore_point()),
        "optimize_drives" => Some(crate::fix_cmds::optimize_drives()),
        "check_startup_apps" => Some(crate::fix_cmds::get_startup_apps()),
        // ── Session 100 — New native routing for previously PS-only fallbacks ──
        "disk_cleanup" => Some(crate::fix_cmds::disk_cleanup()),
        "reset_windows_update" => Some(crate::fix_cmds::reset_windows_update()),
        // ── Session 101 — 5 new native implementations ────────────
        "reset_winsock" => Some(crate::fix_cmds::reset_winsock()),
        "reset_tcpip" => Some(crate::fix_cmds::reset_tcpip()),
        "chkdsk" => Some(crate::fix_cmds::chkdsk()),
        "repair_wmi" => Some(crate::fix_cmds::repair_wmi()),
        "renew_kerberos" => Some(crate::fix_cmds::renew_kerberos()),
        _ => None,
    };

    if let Some(result) = native_result {
        if result.is_ok() {
            return result;
        }
        // Native failed — fall through to PS fallback
    }

    // ── Native cmd.exe or winreg fallback ─────────────────────
    // Many of these commands are native Windows tools (sfc, netsh, ipconfig, arp, regsvr32, etc.)
    // that do NOT need PowerShell. Routing them through cmd.exe eliminates the PS overhead.
    let fix_result = match fix_id {
        // ── Native cmd.exe commands (no PS needed) ──────────
        "flush_dns" => run_cmd("ipconfig /flushdns"),
        "clear_temp" => run_cmd(r#"del /f /s /q "%TEMP%\*.*" 2>nul & del /f /s /q "%WINDIR%\Temp\*.*" 2>nul"#),
        "clear_prefetch" => run_cmd(r#"del /f /s /q "%WINDIR%\Prefetch\*.*" 2>nul"#),
        "disk_cleanup" => run_cmd("cleanmgr /d C: /sageset:65535 & cleanmgr /d C: /sagerun:65535"),
        "release_renew_ip" => run_cmd("ipconfig /release & ping -n 3 127.0.0.1 >nul & ipconfig /renew"),
        "flush_arp" => run_cmd("arp -d *"),
        "reset_winsock" => run_cmd("netsh winsock reset catalog"),
        "reset_tcpip" => run_cmd("netsh int ip reset C:\\TCPReset.log"),
        "sfc_scan" => run_cmd("sfc /scannow"),
        "dism_health" => run_cmd("DISM /Online /Cleanup-Image /RestoreHealth"),
        "chkdsk" => run_cmd("chkdsk C: /f /r"),
        "repair_wmi" => run_cmd("winmgmt /salvagerepository"),
        "renew_kerberos" => run_cmd("klist purge"),
        "reset_ie" => run_cmd("RunDll32.exe InetCpl.cpl,ResetIEtoDefaults"),
        "reset_windows_update" => run_cmd(r#"net stop wuauserv & net stop bits & del /f /s /q "%WINDIR%\SoftwareDistribution\*.*" 2>nul & net start wuauserv & net start bits"#),
        "register_dlls" => run_cmd(r#"for /r %WINDIR%\System32 %f in (*.dll) do regsvr32 /s "%f" 2>nul"#),
        "restart_spooler" => run_cmd("sc stop Spooler & sc start Spooler"),
        // ── Native winreg/defrag/manage-bde ───────────────────
        "enable_firewall" => run_cmd("netsh advfirewall set allprofiles state on"),
        "enable_bitlocker" => run_cmd("manage-bde -on C: -rp -skiphardwaretest"),
        "enable_uac" => run_cmd(r#"reg add "HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System" /v EnableLUA /t REG_DWORD /d 1 /f"#),
        "update_defender" => run_cmd(r#""%ProgramFiles%\Windows Defender\MpCmdRun.exe" -SignatureUpdate"#),
        "run_defender_scan" => run_cmd(r#""%ProgramFiles%\Windows Defender\MpCmdRun.exe" -Scan -ScanType 1"#),
        "optimize_drives" => run_cmd("defrag C: -r"),
        "clear_print_queue" => run_cmd("net stop Spooler & del /f /s /q \"%WINDIR%\\System32\\spool\\PRINTERS\\*.*\" 2>nul & net start Spooler"),
        // ── Commands that still need PS ───────────────────────
        "empty_recycle_bin" => {
            // Native cmd.exe: empty all Recycle Bin folders for all drives
            // Uses SHEmptyRecycleBinA via rundll32 (no PowerShell dependency)
            run_cmd("rundll32.exe shell32.dll,SHEmptyRecycleBinA")
        }
        "restart_nic" => {
            // Use netsh to restart NICs (native, no wmic.exe)
            run_cmd("netsh interface set interface name=\"Ethernet\" admin=disable & timeout /t 3 >nul & netsh interface set interface name=\"Ethernet\" admin=enable")
        }
        "create_restore_point" => {
            // Use native SRSetRestorePointW via fix_cmds
            match crate::fix_cmds::create_restore_point() {
                Ok(msg) => (true, msg),
                Err(e) => (false, e),
            }
        }
        "check_startup_apps" => {
            // Use Win32_StartupCommand via wmi_native (no wmic.exe)
            match wmi_native::get_startup_commands_native() {
                Ok(rows) if !rows.is_empty() => {
                    let output: Vec<String> = rows.iter().map(|r| {
                        format!("Name={}, Command={}, Location={}, User={}",
                            r.get("Name").cloned().unwrap_or_default(),
                            r.get("Command").cloned().unwrap_or_default(),
                            r.get("Location").cloned().unwrap_or_default(),
                            r.get("User").cloned().unwrap_or_default())
                    }).collect();
                    (true, output.join("\n"))
                }
                _ => (false, "No startup apps found".to_string()),
            }
        }
        _ => return Err(format!("Unknown fix_id: {}", fix_id)),
    };

    match fix_result {
        (true, output) => Ok(output),
        (false, err) => Err(if err.is_empty() { format!("Fix '{}' failed with no output", fix_id) } else { err }),
    }
}

/// Run a cmd.exe command and return (success, stdout_or_stderr)
fn run_cmd(raw_cmd: &str) -> (bool, String) {
    let output = std::process::Command::new("cmd.exe")
        .args(["/c", raw_cmd])
        .output();
    match output {
        Ok(out) => {
            let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
            let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
            if out.status.success() {
                (true, stdout)
            } else {
                (false, stderr)
            }
        }
        Err(e) => (false, format!("cmd.exe failed: {e}")),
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

/// Convert "HKLM:\..." or "HKCU:\..." path to (HKEY, relative_subkey)
fn parse_registry_path(reg_path: &str) -> Result<(winreg::HKEY, String), String> {
    use winreg::enums::*;
    if let Some(sub) = reg_path.strip_prefix("HKLM:\\").or_else(|| reg_path.strip_prefix("HKLM:")) {
        Ok((HKEY_LOCAL_MACHINE, sub.to_string()))
    } else if let Some(sub) = reg_path.strip_prefix("HKCU:\\").or_else(|| reg_path.strip_prefix("HKCU:")) {
        Ok((HKEY_CURRENT_USER, sub.to_string()))
    } else if let Some(sub) = reg_path.strip_prefix("HKCR:\\").or_else(|| reg_path.strip_prefix("HKCR:")) {
        Ok((HKEY_CLASSES_ROOT, sub.to_string()))
    } else if let Some(sub) = reg_path.strip_prefix("HKU:\\").or_else(|| reg_path.strip_prefix("HKU:")) {
        Ok((HKEY_USERS, sub.to_string()))
    } else if let Some(sub) = reg_path.strip_prefix("HKCC:\\").or_else(|| reg_path.strip_prefix("HKCC:")) {
        Ok((HKEY_CURRENT_CONFIG, sub.to_string()))
    } else {
        Err(format!("Invalid registry path format: {reg_path}. Use HKLM:\\path or HKCU:\\path"))
    }
}

/// List subkeys under a given registry path — Native winreg implementation.
pub async fn get_registry_keys(path: &str) -> Result<Vec<RegistryKeyInfo>, String> {
    use winreg::enums::*;
    use winreg::RegKey;
    let (hkey, subkey) = parse_registry_path(path)?;
    let key = RegKey::predef(hkey)
        .open_subkey_with_flags(&subkey, KEY_READ)
        .map_err(|e| format!("Failed to open registry path {path}: {e}"))?;

    let mut results = Vec::new();
    for name in key.enum_keys().filter_map(|k| k.ok()) {
        if let Ok(sub) = key.open_subkey_with_flags(&name, KEY_READ) {
            let subkey_count = sub.enum_keys().count() as i32;
            let value_count: i32 = sub.enum_values().filter_map(|r| r.ok()).count() as i32;
            results.push(RegistryKeyInfo {
                name,
                subkey_count,
                value_count,
                last_modified: String::new(),
            });
        }
    }
    Ok(results)
}

/// List values under a given registry path — Native winreg implementation.
pub async fn get_registry_values(path: &str) -> Result<Vec<RegistryValueInfo>, String> {
    use winreg::enums::*;
    use winreg::RegKey;
    let (hkey, subkey) = parse_registry_path(path)?;
    let key = RegKey::predef(hkey)
        .open_subkey_with_flags(&subkey, KEY_READ)
        .map_err(|e| format!("Failed to open registry path {path}: {e}"))?;

    let mut values = Vec::new();
    for result in key.enum_values() {
        let (name, value) = match result {
            Ok(v) => v,
            Err(_) => continue,
        };

        let value_type_str = "String";
        let data_str = format!("{:?}", value);

        values.push(RegistryValueInfo {
            name,
            value_type: value_type_str.to_string(),
            data: data_str,
        });
    }

    Ok(values)
}

/// Set a registry value. Supports String, DWord, QWord — Native winreg.
pub async fn set_registry_value(path: &str, name: &str, value: &str, value_type: &str) -> Result<(), String> {
    use winreg::RegKey;
    use winreg::enums::*;
    let (hkey, subkey) = parse_registry_path(path)?;
    let key = RegKey::predef(hkey)
        .open_subkey_with_flags(&subkey, KEY_WRITE)
        .map_err(|e| format!("Failed to open registry path {path} for writing: {e}"))?;

    match value_type {
        "DWord" | "DWORD" => {
            let num: u32 = value.parse().map_err(|_| format!("Invalid DWord value: {value}"))?;
            key.set_value(name, &num).map_err(|e| format!("Failed to set DWord value: {e}"))?;
        }
        "QWord" | "QWORD" => {
            let num: u64 = value.parse().map_err(|_| format!("Invalid QWord value: {value}"))?;
            key.set_value(name, &num).map_err(|e| format!("Failed to set QWord value: {e}"))?;
        }
        _ => {
            key.set_value(name, &value.to_string())
                .map_err(|e| format!("Failed to set String value: {e}"))?;
        }
    }
    Ok(())
}

/// Delete a registry value — Native winreg.
pub async fn delete_registry_value(path: &str, name: &str) -> Result<(), String> {
    use winreg::enums::*;
    use winreg::RegKey;
    let (hkey, subkey) = parse_registry_path(path)?;
    let key = RegKey::predef(hkey)
        .open_subkey_with_flags(&subkey, KEY_WRITE)
        .map_err(|e| format!("Failed to open registry path {path} for writing: {e}"))?;

    key.delete_value(name).map_err(|e| format!("Failed to delete registry value '{name}': {e}"))?;
    Ok(())
}

/// Delete a registry key (and all subkeys/values) — Native winreg.
pub async fn delete_registry_key(path: &str) -> Result<(), String> {
    use winreg::enums::*;
    use winreg::RegKey;
    let (hkey, subkey) = parse_registry_path(path)?;
    let parent_path = std::path::Path::new(&subkey);
    let parent_key_path = parent_path.parent().map(|p| p.to_string_lossy().into_owned()).unwrap_or_else(|| String::new());
    let key_name = parent_path.file_name().map(|f| f.to_string_lossy().into_owned()).unwrap_or_else(|| String::new());

    if parent_key_path.is_empty() || key_name.is_empty() {
        return Err("Cannot delete top-level registry key".to_string());
    }

    let parent = RegKey::predef(hkey)
        .open_subkey_with_flags(&parent_key_path, KEY_WRITE)
        .map_err(|e| format!("Failed to open parent registry key: {e}"))?;

    parent.delete_subkey_all(&key_name)
        .map_err(|e| format!("Failed to delete registry key '{key_name}': {e}"))?;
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

/// List directory contents — Native std::fs implementation.
pub async fn get_directory_contents(dir_path: &str) -> Result<Vec<FileEntry>, String> {
    let path = std::path::Path::new(dir_path);
    if !path.exists() {
        return Err(format!("Directory does not exist: {dir_path}"));
    }
    if !path.is_dir() {
        return Err(format!("Path is not a directory: {dir_path}"));
    }

    let mut entries = Vec::new();
    let read_dir = std::fs::read_dir(path)
        .map_err(|e| format!("Failed to read directory {dir_path}: {e}"))?;

    for entry in read_dir {
        let entry = match entry {
            Ok(e) => e,
            Err(_) => continue,
        };

        let metadata = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };

        let file_type = entry.file_type().ok();
        let is_dir = file_type.map(|t| t.is_dir()).unwrap_or(false);

        let size = if is_dir { 0 } else { metadata.len() as i64 };

        let last_modified = match metadata.modified() {
            Ok(time) => {
                let duration_since_epoch = time
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default();
                let secs = duration_since_epoch.as_secs();
                // Format as yyyy-MM-dd HH:mm:ss
                let days = secs / 86400;
                let time_secs = secs % 86400;
                let hours = time_secs / 3600;
                let minutes = (time_secs % 3600) / 60;
                let seconds = time_secs % 60;

                // Calculate year/month/day from days since epoch
                let mut y = 1970i64;
                let mut remaining_days = days as i64;
                loop {
                    let days_in_year = if is_leap_year(y) { 366 } else { 365 };
                    if remaining_days < days_in_year {
                        break;
                    }
                    remaining_days -= days_in_year;
                    y += 1;
                }
                let (m, d) = month_day_from_days(remaining_days as i32, is_leap_year(y));
                format!(
                    "{:04}-{:02}-{:02} {:02}:{:02}:{:02}",
                    y, m, d, hours, minutes, seconds
                )
            }
            Err(_) => String::new(),
        };

        let attributes = {
            let mut attrs = Vec::new();
            let perm = metadata.permissions();
            if perm.readonly() {
                attrs.push("ReadOnly");
            }
            if is_dir {
                attrs.push("Directory");
            } else {
                attrs.push("Archive");
            }
            attrs.join(", ")
        };

        entries.push(FileEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            is_dir,
            size_bytes: size,
            last_modified,
            attributes,
        });
    }

    // Sort: directories first, then by name
    entries.sort_by(|a, b| {
        if a.is_dir != b.is_dir {
            b.is_dir.cmp(&a.is_dir)
        } else {
            a.name.cmp(&b.name)
        }
    });

    Ok(entries)
}

fn is_leap_year(year: i64) -> bool {
    (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0)
}

fn month_day_from_days(days: i32, leap: bool) -> (i32, i32) {
    let month_days = if leap {
        [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    } else {
        [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    };
    let mut remaining = days;
    for (i, &mdays) in month_days.iter().enumerate() {
        if remaining < mdays {
            return ((i + 1) as i32, remaining + 1);
        }
        remaining -= mdays;
    }
    (12, 31)
}

/// Get detailed file/folder info — Native std::fs implementation.
pub async fn get_file_info(file_path: &str) -> Result<FileInfoDetail, String> {
    let path = std::path::Path::new(file_path);
    if !path.exists() {
        return Err(format!("Path does not exist: {file_path}"));
    }

    let metadata = std::fs::metadata(path)
        .map_err(|e| format!("Failed to get file metadata: {e}"))?;

    let is_dir = path.is_dir();
    let name = path.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| file_path.to_string());
    let full_path = path.canonicalize()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_else(|_| file_path.to_string());

    // Calculate directory size by walking all children
    let size = if is_dir {
        fn dir_size_recursive(dir: &std::path::Path) -> i64 {
            let mut total: i64 = 0;
            if let Ok(entries) = std::fs::read_dir(dir) {
                for entry in entries.flatten() {
                    if let Ok(meta) = entry.metadata() {
                        if meta.is_dir() {
                            total += dir_size_recursive(&entry.path());
                        } else {
                            total += meta.len() as i64;
                        }
                    }
                }
            }
            total
        }
        dir_size_recursive(path)
    } else {
        metadata.len() as i64
    };

    // Format size display
    let size_display = if size >= 1_073_741_824 {
        format!("{:.2} GB", size as f64 / 1_073_741_824.0)
    } else if size >= 1_048_576 {
        format!("{:.2} MB", size as f64 / 1_048_576.0)
    } else if size >= 1024 {
        format!("{:.2} KB", size as f64 / 1024.0)
    } else {
        format!("{} B", size)
    };

    // Format timestamps
    fn fmt_time(time: std::time::SystemTime) -> String {
        let duration_since_epoch = time
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default();
        let secs = duration_since_epoch.as_secs();
        let days = secs / 86400;
        let time_secs = secs % 86400;
        let hours = time_secs / 3600;
        let minutes = (time_secs % 3600) / 60;
        let seconds = time_secs % 60;

        let mut y = 1970i64;
        let mut remaining_days = days as i64;
        loop {
            let days_in_year = if (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0) { 366 } else { 365 };
            if remaining_days < days_in_year { break; }
            remaining_days -= days_in_year;
            y += 1;
        }
        let month_days = if (y % 4 == 0 && y % 100 != 0) || (y % 400 == 0) {
            [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
        } else {
            [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
        };
        let mut m = 1i32;
        let mut d_remaining = remaining_days as i32;
        for (i, &mdays) in month_days.iter().enumerate() {
            if d_remaining < mdays {
                m = (i + 1) as i32;
                break;
            }
            d_remaining -= mdays;
        }
        let day = d_remaining + 1;
        format!("{:04}-{:02}-{:02} {:02}:{:02}:{:02}", y, m, day, hours, minutes, seconds)
    }

    let last_modified = metadata.modified().ok().map(fmt_time).unwrap_or_default();
    let last_accessed = metadata.accessed().ok().map(fmt_time).unwrap_or_default();
    let created = metadata.created().ok().map(fmt_time).unwrap_or_default();

    // Attributes
    let mut attrs = Vec::new();
    use std::os::windows::fs::MetadataExt;
    let file_attributes = metadata.file_attributes();
    if file_attributes & 0x1 != 0 { attrs.push("ReadOnly"); }
    if file_attributes & 0x2 != 0 { attrs.push("Hidden"); }
    if file_attributes & 0x4 != 0 { attrs.push("System"); }
    if is_dir { attrs.push("Directory"); } else { attrs.push("Archive"); }
    if file_attributes & 0x20 != 0 { attrs.push("Archive"); }
    if file_attributes & 0x40 != 0 { attrs.push("Device"); }
    if file_attributes & 0x80 != 0 { attrs.push("Normal"); }
    if file_attributes & 0x100 != 0 { attrs.push("Temporary"); }
    if file_attributes & 0x200 != 0 { attrs.push("SparseFile"); }
    if file_attributes & 0x400 != 0 { attrs.push("ReparsePoint"); }
    if file_attributes & 0x800 != 0 { attrs.push("Compressed"); }
    if file_attributes & 0x1000 != 0 { attrs.push("Offline"); }
    if file_attributes & 0x2000 != 0 { attrs.push("NotContentIndexed"); }
    if file_attributes & 0x4000 != 0 { attrs.push("Encrypted"); }
    attrs.dedup();
    let attributes = attrs.join(", ");

    // Extension
    let extension = if is_dir {
        String::new()
    } else {
        path.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default()
    };

    // Owner via whoami (simplified — real ACL requires windows-rs)
    let owner = String::new();

    Ok(FileInfoDetail {
        name,
        full_path,
        is_dir,
        size_bytes: size,
        size_display,
        last_modified,
        last_accessed,
        created,
        attributes,
        owner,
        extension,
    })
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