// src-tauri/src/fix_cmds.rs
//
// Priority Project: PowerShell → Rust Native Migration
// Phase 1, Wave 1.1: Native Rust implementations for fix commands.
//
// Each function replaces a PowerShell-based fix with a native Rust
// implementation. PS fallbacks are retained for safety.
//
// Phase 11, Wave 11.7.1: ICMP remote ping via std::process::Command (ping.exe)

use std::path::Path;

// ═══════════════════════════════════════════════════════════════
//  Fix Command Implementations
// ═══════════════════════════════════════════════════════════════

/// Clear DNS resolver cache (replaces `Clear-DnsClientCache; ipconfig /flushdns`)
pub fn flush_dns() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "ipconfig /flushdns"])
            .output()
            .map_err(|e| format!("Failed to execute ipconfig: {e}"))?;
        if output.status.success() {
            Ok("DNS cache flushed via ipconfig".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("ipconfig failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("flush_dns is Windows-only".to_string())
}

/// Delete temporary files (replaces PS `Remove-Item $env:TEMP\* -Recurse -Force`)
pub fn clear_temp() -> Result<String, String> {
    let temp_dirs = [
        std::env::var("TEMP").unwrap_or_else(|_| r"C:\Windows\Temp".to_string()),
        std::env::var("TMP").unwrap_or_else(|_| r"C:\Windows\Temp".to_string()),
        r"C:\Windows\Temp".to_string(),
    ];

    let mut removed = 0u64;
    let mut errors = 0u64;

    for dir in &temp_dirs {
        let p = Path::new(dir);
        if !p.exists() {
            continue;
        }
        match remove_dir_contents(p) {
            Ok(count) => removed += count,
            Err(_) => errors += 1,
        }
    }

    if errors == 0 {
        Ok(format!("Cleaned {removed} temporary files"))
    } else {
        Err(format!("Cleaned {removed} files with {errors} errors"))
    }
}

fn remove_dir_contents(path: &Path) -> Result<u64, std::io::Error> {
    let mut count = 0u64;
    if path.is_dir() {
        for entry in std::fs::read_dir(path)? {
            let entry = entry?;
            let p = entry.path();
            if p.is_dir() {
                match std::fs::remove_dir_all(&p) {
                    Ok(()) => count += 1,
                    Err(_) => {} // skip locked dirs
                }
            } else {
                match std::fs::remove_file(&p) {
                    Ok(()) => count += 1,
                    Err(_) => {} // skip locked files
                }
            }
        }
    }
    Ok(count)
}

/// Clear Windows prefetch directory
pub fn clear_prefetch() -> Result<String, String> {
    #[cfg(windows)]
    {
        let pf = r"C:\Windows\Prefetch";
        let p = Path::new(pf);
        if !p.exists() {
            return Ok("Prefetch directory not found".to_string());
        }
        match remove_dir_contents(p) {
            Ok(count) => Ok(format!("Cleaned {count} prefetch files")),
            Err(e) => Err(format!("Failed to clean prefetch: {e}")),
        }
    }
    #[cfg(not(windows))]
    Err("clear_prefetch is Windows-only".to_string())
}

/// Empty the recycle bin
pub fn empty_recycle_bin() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "rd /s /q C:\\$Recycle.Bin 2>nul & echo Done"])
            .output()
            .map_err(|e| format!("Failed to empty recycle bin: {e}"))?;
        if output.status.success() {
            Ok("Recycle bin emptied".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Recycle bin failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("empty_recycle_bin is Windows-only".to_string())
}

/// Flush ARP cache
pub fn flush_arp() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "netsh interface ip delete arpcache"])
            .output()
            .map_err(|e| format!("Failed to flush ARP: {e}"))?;
        if output.status.success() {
            Ok("ARP cache flushed".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("ARP flush failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("flush_arp is Windows-only".to_string())
}

/// Release and renew IP address
pub fn release_renew_ip() -> Result<String, String> {
    #[cfg(windows)]
    {
        let release = std::process::Command::new("cmd")
            .args(["/c", "ipconfig /release"])
            .output()
            .map_err(|e| format!("Failed to release IP: {e}"))?;
        if !release.status.success() {
            let stderr = String::from_utf8_lossy(&release.stderr).to_string();
            return Err(format!("IP release failed: {stderr}"));
        }
        let renew = std::process::Command::new("cmd")
            .args(["/c", "ipconfig /renew"])
            .output()
            .map_err(|e| format!("Failed to renew IP: {e}"))?;
        if renew.status.success() {
            Ok("IP released and renewed".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&renew.stderr).to_string();
            Err(format!("IP renew failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("release_renew_ip is Windows-only".to_string())
}

/// Restart a network adapter by name (replaces `Get-NetAdapter | Restart-NetAdapter`)
pub fn restart_nic() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "wmic path Win32_NetworkAdapter where NetEnabled=true call disable && wmic path Win32_NetworkAdapter where NetEnabled=true call enable"])
            .output()
            .map_err(|e| format!("Failed to restart NIC: {e}"))?;
        if output.status.success() {
            Ok("Network adapters restarted".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("NIC restart failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("restart_nic is Windows-only".to_string())
}

/// Restart the print spooler service (replaces `Restart-Service Spooler`)
pub fn restart_spooler() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "net stop Spooler && net start Spooler"])
            .output()
            .map_err(|e| format!("Failed to restart spooler: {e}"))?;
        if output.status.success() {
            Ok("Print spooler restarted".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Spooler restart failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("restart_spooler is Windows-only".to_string())
}

/// Clear the print queue (replaces `Get-PrintJob | Remove-PrintJob`)
pub fn clear_print_queue() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "net stop Spooler && del /F /S /Q %systemroot%\\System32\\spool\\PRINTERS\\* 2>nul && net start Spooler"])
            .output()
            .map_err(|e| format!("Failed to clear print queue: {e}"))?;
        if output.status.success() {
            Ok("Print queue cleared".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Print queue clear failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("clear_print_queue is Windows-only".to_string())
}

/// Register DLLs (replaces `regsvr32 /s` loop via PS)
pub fn register_dlls() -> Result<String, String> {
    #[cfg(windows)]
    {
        let dlls = [
            "mshtml.dll",
            "shdocvw.dll",
            "browseui.dll",
            "jscript.dll",
            "vbscript.dll",
            "scrrun.dll",
        ];
        let mut success_count = 0u32;
        let mut error_count = 0u32;
        for dll in &dlls {
            let output = std::process::Command::new("regsvr32")
                .args(["/s", dll])
                .output();
            match output {
                Ok(o) if o.status.success() => success_count += 1,
                _ => error_count += 1,
            }
        }
        Ok(format!("Registered {success_count} DLLs ({error_count} errors)"))
    }
    #[cfg(not(windows))]
    Err("register_dlls is Windows-only".to_string())
}

/// Reset Internet Explorer settings (replaces `RunDll32.exe InetCpl.cpl`)
pub fn reset_ie() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "RunDll32.exe InetCpl.cpl,ResetIEtoDefaults"])
            .output()
            .map_err(|e| format!("Failed to reset IE: {e}"))?;
        if output.status.success() {
            Ok("IE settings reset".to_string())
        } else {
            Err("IE reset may need interactive confirmation".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("reset_ie is Windows-only".to_string())
}

/// Reboot the computer (replaces `Restart-Computer -Force`)
pub fn reboot_now() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("shutdown")
            .args(["/r", "/t", "0", "/f"])
            .output()
            .map_err(|e| format!("Failed to reboot: {e}"))?;
        if output.status.success() {
            Ok("System rebooting now".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Reboot failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("reboot_now is Windows-only".to_string())
}

/// Shutdown the computer (replaces `Stop-Computer -Force`)
pub fn shutdown_now() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("shutdown")
            .args(["/s", "/t", "0", "/f"])
            .output()
            .map_err(|e| format!("Failed to shutdown: {e}"))?;
        if output.status.success() {
            Ok("System shutting down now".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Shutdown failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("shutdown_now is Windows-only".to_string())
}

/// Test TCP port connectivity (replaces `Test-NetConnection -Port`)
pub fn test_tcp_port(host: &str, port: u16) -> Result<String, String> {
    use std::net::{TcpStream, ToSocketAddrs};
    let addr = format!("{host}:{port}");
    let socket_addrs = addr.to_socket_addrs()
        .map_err(|e| format!("DNS resolution failed for {addr}: {e}"))?;
    for sa in socket_addrs {
        if TcpStream::connect_timeout(&sa, std::time::Duration::from_secs(5)).is_ok() {
            return Ok(format!("TCP port {port} on {host} is OPEN"));
        }
    }
    Err(format!("TCP port {port} on {host} is CLOSED or unreachable"))
}

/// Enable Windows Firewall for all profiles (replaces `Set-NetFirewallProfile -Enabled True`)
pub fn enable_firewall() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("netsh")
            .args(["advfirewall", "set", "allprofiles", "state", "on"])
            .output()
            .map_err(|e| format!("Failed to enable firewall: {e}"))?;
        if output.status.success() {
            Ok("Windows Firewall enabled for all profiles".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to enable firewall: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("enable_firewall is Windows-only".to_string())
}

/// Enable RDP (replaces PS registry + firewall changes)
pub fn enable_rdp() -> Result<String, String> {
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let path = r"SYSTEM\CurrentControlSet\Control\Terminal Server";
        let key = hklm.open_subkey_with_flags(path, KEY_SET_VALUE)
            .map_err(|e| format!("Failed to open TS registry key: {e}"))?;
        key.set_value("fDenyTSConnections", &0u32)
            .map_err(|e| format!("Failed to set fDenyTSConnections: {e}"))?;
        // Also enable firewall rule
        let _ = std::process::Command::new("netsh")
            .args(["advfirewall", "firewall", "set", "rule", "group=@FirewallAPI.dll,-28752", "new", "enable=Yes"])
            .output();
        Ok("RDP enabled".to_string())
    }
    #[cfg(not(windows))]
    Err("enable_rdp is Windows-only".to_string())
}

/// Disable RDP (replaces PS registry changes)
pub fn disable_rdp() -> Result<String, String> {
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let path = r"SYSTEM\CurrentControlSet\Control\Terminal Server";
        let key = hklm.open_subkey_with_flags(path, KEY_SET_VALUE)
            .map_err(|e| format!("Failed to open TS registry key: {e}"))?;
        key.set_value("fDenyTSConnections", &1u32)
            .map_err(|e| format!("Failed to set fDenyTSConnections: {e}"))?;
        Ok("RDP disabled".to_string())
    }
    #[cfg(not(windows))]
    Err("disable_rdp is Windows-only".to_string())
}

/// Test WSMan connectivity to a remote host (replaces `Test-WSMan -ComputerName`)
pub fn test_wsman(host: &str) -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!("winrm id -r:{host} 2>nul")])
            .output()
            .map_err(|e| format!("Failed to execute winrm: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(format!("WSMan to {host} OK: {stdout}"))
        } else {
            Err(format!("WSMan to {host} failed"))
        }
    }
    #[cfg(not(windows))]
    Err("test_wsman is Windows-only".to_string())
}

/// Check if a reboot is pending (replaces PS registry checks)
pub fn is_reboot_pending() -> Result<String, String> {
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let pending_keys = [
            (r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update", "RebootRequired"),
            (r"SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing", "RebootPending"),
            (r"SYSTEM\CurrentControlSet\Control\Session Manager", "PendingFileRenameOperations"),
        ];
        for (path, value) in &pending_keys {
            if let Ok(key) = hklm.open_subkey_with_flags(path, KEY_READ) {
                if let Ok(v) = key.get_value::<u32, _>(value) {
                    if v != 0 {
                        return Ok(format!("Reboot pending ({}: {})", path, value));
                    }
                }
                if *value == "PendingFileRenameOperations" {
                    if let Ok(v) = key.get_raw_value(value) {
                        if !v.bytes.is_empty() {
                            return Ok("Reboot pending (PendingFileRenameOperations)".to_string());
                        }
                    }
                }
            }
        }
        Ok("No reboot pending".to_string())
    }
    #[cfg(not(windows))]
    Err("is_reboot_pending is Windows-only".to_string())
}

/// Send a desktop popup message to the current user (replaces `msg *`)
pub fn send_desktop_popup(message: &str, timeout_secs: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("msg")
            .args(["*", "/TIME:{}".replace("{}", &timeout_secs.to_string()).as_str(), message])
            .output()
            .map_err(|e| format!("Failed to send popup: {e}"))?;
        if output.status.success() {
            Ok("Desktop popup sent".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Popup failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("send_desktop_popup is Windows-only".to_string())
}

/// Get remote processes (replaces `Get-Process -ComputerName`), local via sysinfo
pub fn get_remote_processes(target: Option<&str>) -> Result<String, String> {
    if let Some(_target) = target {
        return Err("Remote process listing via Sysinternals PsExec would be needed".to_string());
    }
    let mut sys = sysinfo::System::new_all();
    sys.refresh_all();
    let processes: Vec<String> = sys.processes()
        .iter()
        .take(50)
        .map(|(pid, proc)| {
            format!("{}: {} (CPU: {:.1}%, MEM: {} KB)",
                pid,
                proc.name().to_string_lossy(),
                proc.cpu_usage(),
                proc.memory() / 1024,
            )
        })
        .collect();
    Ok(processes.join("\n"))
}

/// Get computer info (replaces `Get-ComputerInfo` remote), local via sysinfo + winreg
pub fn get_computer_info_native() -> Result<String, String> {
    let mut sys = sysinfo::System::new_all();
    sys.refresh_all();

    let os = sysinfo::System::long_os_version().unwrap_or_else(|| "Unknown".to_string());
    let kernel = sysinfo::System::kernel_version().unwrap_or_else(|| "Unknown".to_string());
    let hostname = sysinfo::System::host_name().unwrap_or_else(|| "Unknown".to_string());
    let cpus = sys.cpus().len();
    let total_mem = sys.total_memory() / 1024 / 1024; // MB

    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let manufacturer = hklm.open_subkey_with_flags(r"HARDWARE\DESCRIPTION\System\BIOS", KEY_READ)
            .and_then(|k| k.get_value::<String, _>("SystemManufacturer"))
            .unwrap_or_else(|_| "Unknown".to_string());
        let model = hklm.open_subkey_with_flags(r"HARDWARE\DESCRIPTION\System\BIOS", KEY_READ)
            .and_then(|k| k.get_value::<String, _>("SystemProductName"))
            .unwrap_or_else(|_| "Unknown".to_string());

        Ok(format!(
            "Hostname: {hostname}\nOS: {os}\nKernel: {kernel}\nCPU Cores: {cpus}\nMemory: {total_mem} MB\nManufacturer: {manufacturer}\nModel: {model}"
        ))
    }
    #[cfg(not(windows))]
    Ok(format!(
        "Hostname: {hostname}\nOS: {os}\nKernel: {kernel}\nCPU Cores: {cpus}\nMemory: {total_mem} MB"
    ))
}

/// Check if PSRemoting is enabled on local machine
pub fn is_psremoting_enabled() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query WinRM | findstr STATE"])
            .output()
            .map_err(|e| format!("Failed to check WinRM: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout);
        if stdout.contains("RUNNING") {
            Ok("PSRemoting (WinRM) is enabled and running".to_string())
        } else {
            Ok("PSRemoting (WinRM) is not running".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("is_psremoting_enabled is Windows-only".to_string())
}

/// Check if SCCM client is installed
pub fn is_sccm_installed() -> Result<String, String> {
    #[cfg(windows)]
    {
        let ccm_path = format!("{}\\CCM", std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".to_string()));
        let path = std::path::Path::new(&ccm_path);
        let mut findings = Vec::new();

        if path.exists() {
            findings.push("CCM directory exists");
        } else {
            findings.push("CCM directory not found");
        }

        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query CcmExec | findstr STATE"])
            .output();
        if let Ok(o) = output {
            let stdout = String::from_utf8_lossy(&o.stdout);
            if stdout.contains("RUNNING") {
                findings.push("CcmExec service is running");
            } else if stdout.contains("STOPPED") {
                findings.push("CcmExec service is stopped");
            } else {
                findings.push("CcmExec service not found");
            }
        } else {
            findings.push("Could not query CcmExec service");
        }

        Ok(format!("SCCM Status: {}", findings.join("; ")))
    }
    #[cfg(not(windows))]
    Err("is_sccm_installed is Windows-only".to_string())
}

/// Get firewall status via native netsh
pub fn get_firewall_status_native() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("netsh")
            .args(["advfirewall", "show", "allprofiles"])
            .output()
            .map_err(|e| format!("Failed to get firewall status: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_firewall_status_native is Windows-only".to_string())
}

/// DNS lookup via std::net
pub fn dns_lookup(host: &str) -> Result<String, String> {
    use std::net::ToSocketAddrs;
    let addr = format!("{host}:0");
    let addrs: Vec<String> = addr.to_socket_addrs()
        .map_err(|e| format!("DNS lookup failed for {host}: {e}"))?
        .map(|sa| sa.ip().to_string())
        .collect();
    if addrs.is_empty() {
        Err(format!("No DNS records found for {host}"))
    } else {
        Ok(format!("DNS records for {host}: {}", addrs.join(", ")))
    }
}

/// Get hostname via native OS call
pub fn get_hostname() -> Result<String, String> {
    Ok(std::env::var("COMPUTERNAME")
        .or_else(|_| std::env::var("HOSTNAME"))
        .unwrap_or_else(|_| "Unknown".to_string()))
}

/// Get pagefile configuration
pub fn get_pagefile_config() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("wmic")
            .args(["pagefile", "list", "/format:list"])
            .output()
            .map_err(|e| format!("Failed to get pagefile config: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_pagefile_config is Windows-only".to_string())
}

/// Get current power plan
pub fn get_power_plan() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("powercfg")
            .args(["/getactivescheme"])
            .output()
            .map_err(|e| format!("Failed to get power plan: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_power_plan is Windows-only".to_string())
}

/// Get time sync status
pub fn get_time_sync_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("w32tm")
            .args(["/query", "/status"])
            .output()
            .map_err(|e| format!("Failed to get time sync status: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_time_sync_status is Windows-only".to_string())
}

/// Get SMB shares
pub fn get_smb_shares() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("net")
            .args(["share"])
            .output()
            .map_err(|e| format!("Failed to get SMB shares: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_smb_shares is Windows-only".to_string())
}

/// Get disk health info via wmic
pub fn get_disk_health() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("wmic")
            .args(["diskdrive", "get", "status"])
            .output()
            .map_err(|e| format!("Failed to get disk health: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_disk_health is Windows-only".to_string())
}

/// Get all services
pub fn get_services_all() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query type= service state= all | findstr /R /C:\"^SERVICE_NAME\" /C:\"^DISPLAY_NAME\" /C:\"^STATE\" /C:\"^WIN32_EXIT_CODE\""])
            .output()
            .map_err(|e| format!("Failed to get services: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_services_all is Windows-only".to_string())
}

/// Ping a host via ICMP (replaces PS `Test-Connection`)
/// Wave 11.7.1: Uses native ping.exe for both local and remote targets
pub fn ping_host(host: &str, count: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let count_str = count.to_string();
        let output = std::process::Command::new("ping")
            .args(["-n", &count_str, "-w", "3000", host])
            .output()
            .map_err(|e| format!("Failed to ping {host}: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        if stdout.contains("Reply from") || stdout.contains("bytes=") {
            Ok(stdout)
        } else if stdout.contains("Destination host unreachable") {
            Err(format!("Ping to {host}: destination unreachable"))
        } else if stdout.contains("Request timed out") {
            Err(format!("Ping to {host}: request timed out"))
        } else {
            // Return partial output even on failure
            Ok(stdout)
        }
    }
    #[cfg(not(windows))]
    {
        let count_str = count.to_string();
        let output = std::process::Command::new("ping")
            .args(["-c", &count_str, "-W", "3", host])
            .output()
            .map_err(|e| format!("Failed to ping {host}: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
}

/// Get network connections via netstat (replaces PS `Get-NetTCPConnection`)
pub fn get_netstat(lines_count: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("netstat")
            .args(["-ano"])
            .output()
            .map_err(|e| format!("Failed to run netstat: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        let lines: Vec<&str> = stdout.lines().collect();
        let total = lines.len();
        let start = if total > lines_count as usize { total - lines_count as usize } else { 0 };
        let result = lines[start..].join("\n");
        Ok(result)
    }
    #[cfg(not(windows))]
    Err("get_netstat is Windows-only".to_string())
}

/// Get local users via native command (replaces PS `Get-LocalUser` or `net user`)
pub fn get_local_users() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "net user"])
            .output()
            .map_err(|e| format!("Failed to get local users: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_local_users is Windows-only".to_string())
}

/// Get startup programs from registry (replaces PS `Get-CimInstance Win32_StartupCommand`)
pub fn get_startup_apps() -> Result<String, String> {
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let mut entries = Vec::new();
        let startup_paths = [
            (HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run"),
            (HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run"),
        ];
        for (hive, path) in &startup_paths {
            let predef = RegKey::predef(*hive);
            if let Ok(key) = predef.open_subkey_with_flags(path, KEY_READ) {
                for entry in key.enum_values() {
                    if let Ok((name, _val)) = entry {
                        if let Ok(s) = key.get_value::<String, _>(&name) {
                            entries.push(format!("{} => {}", name, s));
                        }
                    }
                }
            }
        }
        if entries.is_empty() {
            Ok("No startup programs found".to_string())
        } else {
            Ok(entries.join("\n"))
        }
    }
    #[cfg(not(windows))]
    Err("get_startup_apps is Windows-only".to_string())
}

/// Restart a service by name (replaces PS `Restart-Service`)
pub fn restart_service(service_name: &str) -> Result<String, String> {
    #[cfg(windows)]
    {
        let stop = std::process::Command::new("cmd")
            .args(["/c", &format!("net stop {} 2>nul", service_name)])
            .output()
            .map_err(|e| format!("Failed to stop service: {e}"))?;
        let start = std::process::Command::new("cmd")
            .args(["/c", &format!("net start {} 2>nul", service_name)])
            .output()
            .map_err(|e| format!("Failed to start service: {e}"))?;
        let stdout = String::from_utf8_lossy(&start.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("restart_service is Windows-only".to_string())
}

/// Run SFC scan (replaces PS `sfc /scannow`)
pub fn run_sfc_scan() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("sfc")
            .args(["/scannow"])
            .output()
            .map_err(|e| format!("Failed to run SFC: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("run_sfc_scan is Windows-only".to_string())
}

/// Run DISM health check (replaces PS `DISM /Online /Cleanup-Image /RestoreHealth`)
pub fn run_dism_health() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("dism")
            .args(["/Online", "/Cleanup-Image", "/RestoreHealth"])
            .output()
            .map_err(|e| format!("Failed to run DISM: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("run_dism_health is Windows-only".to_string())
}

/// Get RDP certificate info via native command
pub fn get_rdp_cert_info() -> Result<String, String> {
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let path = r"SYSTEM\CurrentControlSet\Control\Terminal Server\WinStations\RDP-Tcp";
        let cert_hash = hklm.open_subkey_with_flags(path, KEY_READ)
            .and_then(|k| k.get_value::<String, _>("SSLCertificateSHA1Hash"))
            .unwrap_or_else(|_| "Default (self-signed)".to_string());
        Ok(format!("RDP Certificate Hash: {}", cert_hash))
    }
    #[cfg(not(windows))]
    Err("get_rdp_cert_info is Windows-only".to_string())
}

/// Get WinRM configuration via native command
pub fn get_winrm_config() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "winrm enumerate winrm/config/listener"])
            .output()
            .map_err(|e| format!("Failed to get WinRM config: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_winrm_config is Windows-only".to_string())
}

/// Enable PSRemoting via native command
pub fn enable_psremoting() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "winrm quickconfig -q"])
            .output()
            .map_err(|e| format!("Failed to enable PSRemoting: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("enable_psremoting is Windows-only".to_string())
}

/// Get print spooler status
pub fn get_print_spooler_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query Spooler | findstr STATE"])
            .output()
            .map_err(|e| format!("Failed to query spooler: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_print_spooler_status is Windows-only".to_string())
}

/// Get BitLocker status via manage-bde
pub fn get_bitlocker_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("manage-bde")
            .args(["-status"])
            .output()
            .map_err(|e| format!("Failed to get BitLocker status: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        Ok(stdout)
    }
    #[cfg(not(windows))]
    Err("get_bitlocker_status is Windows-only".to_string())
}

/// Get Windows Defender status via sc query + winreg
pub fn get_defender_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let mut findings = Vec::new();
        // Check service state
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query WinDefend | findstr STATE"])
            .output();
        if let Ok(o) = output {
            let stdout = String::from_utf8_lossy(&o.stdout);
            if stdout.contains("RUNNING") {
                findings.push("WinDefend: Running");
            } else {
                findings.push("WinDefend: Not Running");
            }
        }
        // Check registry for real-time protection
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        if let Ok(key) = hklm.open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows Defender\Real-Time Protection",
            KEY_READ,
        ) {
            if let Ok(val) = key.get_value::<u32, _>("DisableRealtimeMonitoring") {
                if val == 0 {
                    findings.push("Real-time protection: ON");
                } else {
                    findings.push("Real-time protection: OFF");
                }
            }
        }
        Ok(findings.join("; "))
    }
    #[cfg(not(windows))]
    Err("get_defender_status is Windows-only".to_string())
}

/// Get Windows Update status via registry
pub fn get_windows_update_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let mut findings = Vec::new();
        // Check Windows Update service
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query wuauserv | findstr STATE"])
            .output();
        if let Ok(o) = output {
            let stdout = String::from_utf8_lossy(&o.stdout);
            if stdout.contains("RUNNING") {
                findings.push("Windows Update service: Running");
            } else {
                findings.push("Windows Update service: Not Running");
            }
        }
        // Check for pending updates
        let update_path = r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update";
        if let Ok(key) = hklm.open_subkey_with_flags(update_path, KEY_READ) {
            if let Ok(v) = key.get_value::<u32, _>("RebootRequired") {
                if v != 0 {
                    findings.push("Reboot required for updates");
                }
            }
        }
        Ok(findings.join("; "))
    }
    #[cfg(not(windows))]
    Err("get_windows_update_status is Windows-only".to_string())
}

/// Enable BitLocker on C: via manage-bde (native, no PowerShell)
pub fn enable_bitlocker() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "manage-bde -on C: -RecoveryPassword -SkipHardwareTest"])
            .output()
            .map_err(|e| format!("Failed to run manage-bde: {e}"))?;
        if output.status.success() {
            Ok("BitLocker encryption initiated on C:".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("manage-bde failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("enable_bitlocker is Windows-only".to_string())
}

/// Enable UAC via registry (native winreg, no PowerShell)
pub fn enable_uac() -> Result<String, String> {
    #[cfg(windows)]
    {
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let key = hklm.open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System",
            KEY_WRITE,
        ).map_err(|e| format!("Failed to open registry: {e}"))?;
        key.set_value("EnableLUA", &1u32)
            .map_err(|e| format!("Failed to enable UAC: {e}"))?;
        Ok("UAC enabled via registry".to_string())
    }
    #[cfg(not(windows))]
    Err("enable_uac is Windows-only".to_string())
}

/// Update Windows Defender definitions via MpCmdRun (native, no PowerShell)
pub fn update_defender() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "\"C:\\Program Files\\Windows Defender\\MpCmdRun.exe\" -SignatureUpdate"])
            .output()
            .map_err(|e| format!("Failed to update Defender: {e}"))?;
        if output.status.success() {
            Ok("Defender definitions updated".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Defender update failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("update_defender is Windows-only".to_string())
}

/// Run Windows Defender quick scan via MpCmdRun (native, no PowerShell)
pub fn run_defender_scan() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "\"C:\\Program Files\\Windows Defender\\MpCmdRun.exe\" -Scan -ScanType 1"])
            .output()
            .map_err(|e| format!("Failed to run Defender scan: {e}"))?;
        if output.status.success() {
            Ok("Defender quick scan completed".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Defender scan failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("run_defender_scan is Windows-only".to_string())
}

/// Create a system restore point via WMI (native COM via WMIC, no PowerShell)
pub fn create_restore_point() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "wmic.exe /Namespace:\\\\root\\default Path SystemRestore Call CreateRestorePoint \"ShiroScout Pre-Maintenance\", 0, 100"])
            .output()
            .map_err(|e| format!("Failed to create restore point: {e}"))?;
        if output.status.success() {
            Ok("System restore point created".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Restore point creation failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("create_restore_point is Windows-only".to_string())
}

/// Optimize C: drive (TRIM/defrag) via native defrag.exe (no PowerShell)
pub fn optimize_drives() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "defrag C: /L /H"])
            .output()
            .map_err(|e| format!("Failed to optimize drives: {e}"))?;
        if output.status.success() {
            Ok("Drive optimization (retrim) completed on C:".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("defrag failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("optimize_drives is Windows-only".to_string())
}
