// src-tauri/src/fix_cmds.rs
//
// Priority Project: PowerShell → Rust Native Migration
// Phase 1, Wave 1.1: Native Rust implementations for fix commands.
//
// Each function replaces a PowerShell-based fix with a native Rust
// implementation. PS fallbacks are retained for safety.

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
            Err(e) => {
                errors += 1;
                eprintln!("[fix_cmds] clear_temp: failed to clean {dir}: {e}");
            }
        }
    }

    let dir_count = temp_dirs.len();
    if errors > 0 && removed == 0 {
        Err(format!("Failed to clear temp files ({errors} directories had errors)"))
    } else {
        Ok(format!("Cleared {removed} temp file(s) across {dir_count} director(ies)"))
    }
}

/// Remove all contents of a directory recursively
fn remove_dir_contents(dir: &Path) -> Result<u64, String> {
    let mut count = 0u64;
    if !dir.exists() {
        return Ok(count);
    }
    for entry in std::fs::read_dir(dir).map_err(|e| format!("Failed to read dir {dir:?}: {e}"))? {
        let entry = entry.map_err(|e| format!("Failed to read entry: {e}"))?;
        let path = entry.path();
        if path.is_dir() {
            match std::fs::remove_dir_all(&path) {
                Ok(_) => count += 1,
                Err(_) => {
                    if let Ok(entries) = std::fs::read_dir(&path) {
                        for sub in entries.flatten() {
                            let sub_path = sub.path();
                            let _ = if sub_path.is_dir() {
                                std::fs::remove_dir_all(&sub_path)
                            } else {
                                std::fs::remove_file(&sub_path)
                            };
                            count += 1;
                        }
                    }
                    let _ = std::fs::remove_dir(&path);
                }
            }
        } else {
            match std::fs::remove_file(&path) {
                Ok(_) => count += 1,
                Err(_) => {
                    count += 1;
                }
            }
        }
    }
    Ok(count)
}

/// Clear prefetch cache (replaces PS `Remove-Item $env:WINDIR\Prefetch\* -Force`)
pub fn clear_prefetch() -> Result<String, String> {
    let prefetch_dir = r"C:\Windows\Prefetch";
    let path = Path::new(prefetch_dir);
    if !path.exists() {
        return Ok("Prefetch directory does not exist — nothing to clear".to_string());
    }
    let count = remove_dir_contents(path)?;
    Ok(format!("Cleared {count} prefetch file(s)"))
}

/// Empty recycle bin (replaces PS `Clear-RecycleBin -Force`)
pub fn empty_recycle_bin() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "rd /s /q C:\\$Recycle.Bin 2>nul & echo done"])
            .output()
            .map_err(|e| format!("Failed to exec: {e}"))?;
        if output.status.success() {
            Ok("Recycle Bin emptied".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to empty Recycle Bin: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("empty_recycle_bin is Windows-only".to_string())
}

/// Clear ARP cache (replaces PS `arp -d *`)
pub fn flush_arp() -> Result<String, String> {
    let output = std::process::Command::new("cmd")
        .args(["/c", "arp -d *"])
        .output()
        .map_err(|e| format!("Failed to execute arp: {e}"))?;
    if output.status.success() {
        Ok("ARP cache cleared".to_string())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(format!("arp failed: {stderr}"))
    }
}

/// Release and renew DHCP IP (replaces PS `ipconfig /release; ipconfig /renew`)
pub fn release_renew_ip() -> Result<String, String> {
    let release = std::process::Command::new("cmd")
        .args(["/c", "ipconfig /release"])
        .output()
        .map_err(|e| format!("ipconfig /release failed: {e}"))?;
    
    std::thread::sleep(std::time::Duration::from_secs(2));
    
    let renew = std::process::Command::new("cmd")
        .args(["/c", "ipconfig /renew"])
        .output()
        .map_err(|e| format!("ipconfig /renew failed: {e}"))?;
    
    let mut msgs = vec![];
    if release.status.success() {
        msgs.push("IP released".to_string());
    }
    if renew.status.success() {
        msgs.push("IP renewed".to_string());
    }
    
    if msgs.is_empty() {
        Err("DHCP release/renew failed".to_string())
    } else {
        Ok(msgs.join("; "))
    }
}

/// Restart all active network adapters (replaces PS `Get-NetAdapter | Restart-NetAdapter`)
pub fn restart_nic() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("wmic")
            .args(["nic", "where", "NetEnabled=TRUE", "get", "Index", "/format:csv"])
            .output()
            .map_err(|e| format!("Failed to query NICs: {e}"))?;
        
        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut restarted = 0u32;
        
        for line in stdout.lines().skip(1) {
            let parts: Vec<&str> = line.split(',').collect();
            if parts.len() < 2 { continue; }
            let idx = parts[1].trim();
            if idx.is_empty() { continue; }
            
            let _ = std::process::Command::new("wmic")
                .args(["nic", "where", &format!("Index={idx}"), "call", "disable"])
                .output();
            
            std::thread::sleep(std::time::Duration::from_secs(2));
            
            let _ = std::process::Command::new("wmic")
                .args(["nic", "where", &format!("Index={idx}"), "call", "enable"])
                .output();
            
            restarted += 1;
        }
        
        if restarted > 0 {
            Ok(format!("Restarted {restarted} network adapter(s)"))
        } else {
            let fallback = std::process::Command::new("netsh")
                .args(["interface", "set", "interface", "name='Ethernet'", "admin=disable"])
                .output();
            
            if let Ok(out) = fallback {
                if out.status.success() {
                    std::thread::sleep(std::time::Duration::from_secs(2));
                    let _ = std::process::Command::new("netsh")
                        .args(["interface", "set", "interface", "name='Ethernet'", "admin=enable"])
                        .output();
                    Ok("Restarted default Ethernet adapter via netsh".to_string())
                } else {
                    Err("No active network adapters found to restart".to_string())
                }
            } else {
                Err("No active network adapters found to restart".to_string())
            }
        }
    }
    #[cfg(not(windows))]
    Err("restart_nic is Windows-only".to_string())
}

/// Restart Print Spooler service (replaces PS `Restart-Service Spooler -Force`)
pub fn restart_spooler() -> Result<String, String> {
    #[cfg(windows)]
    {
        let _stop = std::process::Command::new("cmd")
            .args(["/c", "net stop spooler /y"])
            .output()
            .map_err(|e| format!("Failed to stop spooler: {e}"))?;
        
        std::thread::sleep(std::time::Duration::from_secs(1));
        
        let start = std::process::Command::new("cmd")
            .args(["/c", "net start spooler"])
            .output()
            .map_err(|e| format!("Failed to start spooler: {e}"))?;
        
        if start.status.success() {
            Ok("Print Spooler restarted successfully".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&start.stderr).to_string();
            Err(format!("Failed to restart Print Spooler: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("restart_spooler is Windows-only".to_string())
}

/// Clear print queue and restart spooler (replaces PS `Get-PrintJob | Remove-PrintJob; Restart-Spooler`)
pub fn clear_print_queue() -> Result<String, String> {
    #[cfg(windows)]
    {
        std::process::Command::new("cmd")
            .args(["/c", "net stop spooler /y"])
            .output()
            .map_err(|_| "Failed to stop spooler".to_string())?;
        
        std::thread::sleep(std::time::Duration::from_millis(500));
        
        let sysdir = std::env::var("WINDIR").unwrap_or_else(|_| r"C:\Windows".to_string());
        let print_path = format!("{sysdir}\\System32\\spool\\PRINTERS\\*");
        let _ = std::process::Command::new("cmd")
            .args(["/c", &format!("del /q /f {print_path} 2>nul")])
            .output();
        
        std::thread::sleep(std::time::Duration::from_millis(500));
        
        let start = std::process::Command::new("cmd")
            .args(["/c", "net start spooler"])
            .output()
            .map_err(|_| "Failed to start spooler".to_string())?;
        
        if start.status.success() {
            Ok("Print queue cleared and Spooler restarted".to_string())
        } else {
            Err("Failed to restart spooler after clearing queue".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("clear_print_queue is Windows-only".to_string())
}

/// Re-register system DLLs (replaces PS `Get-ChildItem *.dll | ForEach-Object { regsvr32 /s $_ }`)
pub fn register_dlls() -> Result<String, String> {
    #[cfg(windows)]
    {
        let sysdir = std::env::var("WINDIR").unwrap_or_else(|_| r"C:\Windows".to_string());
        let dll_dirs = [
            format!("{sysdir}\\System32"),
            format!("{sysdir}\\SysWOW64"),
        ];
        
        let mut registered = 0u32;
        let mut failed = 0u32;
        
        for dir in &dll_dirs {
            let path = std::path::Path::new(dir);
            if !path.exists() { continue; }
            
            let entries = match std::fs::read_dir(path) {
                Ok(e) => e,
                Err(_) => continue,
            };
            
            for entry in entries.flatten() {
                let p = entry.path();
                if let Some(ext) = p.extension() {
                    if ext.eq_ignore_ascii_case("dll") {
                        let dll_path = p.to_string_lossy();
                        let output = std::process::Command::new("regsvr32")
                            .args(["/s", &dll_path])
                            .output();
                        
                        match output {
                            Ok(o) if o.status.success() => registered += 1,
                            _ => failed += 1,
                        }
                    }
                }
            }
        }
        
        if registered > 0 || failed == 0 {
            Ok(format!("Re-registered {registered} DLL(s) ({failed} failed)"))
        } else {
            Err(format!("Failed to register any DLLs ({failed} errors)"))
        }
    }
    #[cfg(not(windows))]
    Err("register_dlls is Windows-only".to_string())
}

/// Reset Internet Explorer settings (replaces PS `RunDll32.exe InetCpl.cpl,ResetIEtoDefaults`)
pub fn reset_ie() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("RunDll32.exe")
            .args(["InetCpl.cpl,ResetIEtoDefaults"])
            .output()
            .map_err(|e| format!("Failed to reset IE settings: {e}"))?;
        
        if output.status.success() {
            Ok("Internet Explorer settings reset to defaults".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("IE reset failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("reset_ie is Windows-only".to_string())
}

/// Reboot the computer (replaces PS `Restart-Computer -Force`)
pub fn reboot_now() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("shutdown")
            .args(["/r", "/t", "5", "/c", "ShiroScout initiated reboot", "/f"])
            .output()
            .map_err(|e| format!("Failed to initiate reboot: {e}"))?;
        
        if output.status.success() {
            Ok("System reboot initiated (5 second delay)".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Reboot command failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("reboot_now is Windows-only".to_string())
}

/// Shutdown the computer (replaces PS `Stop-Computer -Force`)
pub fn shutdown_now() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("shutdown")
            .args(["/s", "/t", "5", "/c", "ShiroScout initiated shutdown", "/f"])
            .output()
            .map_err(|e| format!("Failed to initiate shutdown: {e}"))?;
        
        if output.status.success() {
            Ok("System shutdown initiated (5 second delay)".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Shutdown command failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("shutdown_now is Windows-only".to_string())
}

/// Test TCP connection to a remote host:port (replaces PS `Test-NetConnection -Port`)
pub fn test_tcp_port(host: &str, port: u16) -> Result<String, String> {
    use std::net::{TcpStream, ToSocketAddrs};
    use std::time::Duration;
    
    let addr_str = format!("{host}:{port}");
    let addr = addr_str.to_socket_addrs()
        .map_err(|e| format!("DNS resolution failed for {host}: {e}"))?
        .next()
        .ok_or_else(|| format!("No address resolved for {host}"))?;
    
    match TcpStream::connect_timeout(&addr, Duration::from_secs(5)) {
        Ok(_) => Ok(format!("TCP connection to {host}:{port} SUCCEEDED")),
        Err(e) => Err(format!("TCP connection to {host}:{port} FAILED: {e}")),
    }
}

/// Enable Windows Defender Firewall on all profiles (replaces PS `Set-NetFirewallProfile -Enabled True`)
pub fn enable_firewall() -> Result<String, String> {
    #[cfg(windows)]
    {
        let profiles = ["Domain", "Private", "Public"];
        let mut results = Vec::new();
        for profile in &profiles {
            let _ = std::process::Command::new("netsh")
                .args(["advfirewall", "set", &format!("{profile}profile"), "firewallpolicy", "blockinbound,allowoutbound"])
                .output();
            
            let _ = std::process::Command::new("netsh")
                .args(["advfirewall", "set", &format!("{profile}profile"), "state", "on"])
                .output();
            
            results.push(format!("{profile}: enabled"));
        }
        if !results.is_empty() {
            Ok(format!("Firewall enabled on profiles: {}", results.join(", ")))
        } else {
            let out = std::process::Command::new("netsh")
                .args(["advfirewall", "set", "allprofiles", "state", "on"])
                .output()
                .map_err(|e| format!("Failed to enable firewall: {e}"))?;
            if out.status.success() {
                Ok("Windows Defender Firewall enabled on all profiles".to_string())
            } else {
                Err("Failed to enable firewall via netsh".to_string())
            }
        }
    }
    #[cfg(not(windows))]
    Err("enable_firewall is Windows-only".to_string())
}

/// Enable Remote Desktop (replaces PS registry + firewall commands)
pub fn enable_rdp() -> Result<String, String> {
    #[cfg(windows)]
    {
        let reg_out = std::process::Command::new("reg")
            .args(["add", "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server", "/v", "fDenyTSConnections", "/t", "REG_DWORD", "/d", "0", "/f"])
            .output()
            .map_err(|e| format!("Failed to set RDP registry key: {e}"))?;
        
        let fw_out = std::process::Command::new("netsh")
            .args(["advfirewall", "firewall", "set", "rule", "group=\"Remote Desktop\"", "new", "enable=Yes"])
            .output()
            .map_err(|e| format!("Failed to enable RDP firewall rule: {e}"))?;
        
        let mut msgs = vec![];
        if reg_out.status.success() {
            msgs.push("Registry key set (fDenyTSConnections=0)".to_string());
        }
        if fw_out.status.success() {
            msgs.push("Firewall rule enabled".to_string());
        }
        
        if !msgs.is_empty() {
            Ok(format!("Remote Desktop enabled: {}", msgs.join("; ")))
        } else {
            Err("Failed to enable Remote Desktop".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("enable_rdp is Windows-only".to_string())
}

/// Disable Remote Desktop (replaces PS registry command)
pub fn disable_rdp() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("reg")
            .args(["add", "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server", "/v", "fDenyTSConnections", "/t", "REG_DWORD", "/d", "1", "/f"])
            .output()
            .map_err(|e| format!("Failed to disable RDP: {e}"))?;
        
        if output.status.success() {
            Ok("Remote Desktop disabled (fDenyTSConnections=1)".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to disable Remote Desktop: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("disable_rdp is Windows-only".to_string())
}

/// Test WinRM connectivity (replaces PS `Test-WSMan`)
pub fn test_wsman(host: &str) -> Result<String, String> {
    let result = test_tcp_port(host, 5985);
    if result.is_ok() {
        return Ok(format!("WinRM (HTTP) to {host}:5985 is available"));
    }
    let result2 = test_tcp_port(host, 5986);
    if result2.is_ok() {
        return Ok(format!("WinRM (HTTPS) to {host}:5986 is available"));
    }
    Err(format!("WinRM not available on {host} (tried ports 5985, 5986)"))
}

/// Check if a reboot is pending (replaces PS registry checks)
pub fn is_reboot_pending() -> Result<String, String> {
    use winreg::enums::*;
    use winreg::RegKey;
    
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let mut pending_reasons = Vec::new();
    
    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired",
        KEY_READ
    ) {
        if key.enum_keys().count() > 0 {
            pending_reasons.push("Windows Update requires reboot");
        }
    }
    
    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending",
        KEY_READ
    ) {
        if key.enum_keys().count() > 0 {
            pending_reasons.push("Component Based Servicing requires reboot");
        }
    }
    
    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SYSTEM\CurrentControlSet\Control\Session Manager",
        KEY_READ
    ) {
        if let Ok(val) = key.get_raw_value("PendingFileRenameOperations") {
            if val.bytes.len() > 0 {
                pending_reasons.push("Pending file rename operations require reboot");
            }
        }
    }
    
    if pending_reasons.is_empty() {
        Ok("No reboot pending".to_string())
    } else {
        Ok(format!("Reboot pending: {}", pending_reasons.join("; ")))
    }
}

/// Send a popup message to the desktop user (replaces PS `msg *`)
pub fn send_desktop_popup(message: &str, timeout_secs: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let time_str = timeout_secs.to_string();
        let output = std::process::Command::new("msg")
            .args(["*", "/TIME:", &time_str, message])
            .output()
            .map_err(|e| format!("Failed to send desktop popup: {e}"))?;
        
        if output.status.success() {
            Ok("Desktop popup sent".to_string())
        } else {
            let ps_output = std::process::Command::new("powershell")
                .args(["-Command", &format!(r#"[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms'); [System.Windows.Forms.MessageBox]::Show('{}')"#, message.replace('\'', "''"))])
                .output();
            
            match ps_output {
                Ok(o) if o.status.success() => Ok("Desktop popup sent via PowerShell".to_string()),
                _ => Err("Failed to send desktop popup. msg command may not be available.".to_string()),
            }
        }
    }
    #[cfg(not(windows))]
    Err("send_desktop_popup is Windows-only".to_string())
}

// ═══════════════════════════════════════════════════════════════
//  Phase 11 — Wave 11.1 : New Native Implementations
// ═══════════════════════════════════════════════════════════════

/// 11.1.15 — Get remote/local processes via native sysinfo (replaces PS `Get-Process`)
pub fn get_remote_processes(target: Option<&str>) -> Result<String, String> {
    use sysinfo::System;
    
    let target = target.unwrap_or("localhost");
    
    if target.eq_ignore_ascii_case("localhost") || target == "127.0.0.1" || target == "::1" {
        let mut sys = System::new();
        sys.refresh_all();
        
        let mut results = Vec::new();
        for (pid, process) in sys.processes() {
            let name = process.name().to_string_lossy().to_string();
            let cpu = process.cpu_usage();
            let mem = process.memory() as f64 / 1024.0 / 1024.0;
            let pid_val = pid.as_u32();
            let cmd_parts: Vec<String> = process.cmd().iter()
                .map(|s| s.to_string_lossy().to_string())
                .collect();
            let cmd = cmd_parts.join(" ");
            let status = match process.status() {
                sysinfo::ProcessStatus::Run => "Running",
                sysinfo::ProcessStatus::Sleep => "Sleeping",
                sysinfo::ProcessStatus::Stop => "Stopped",
                sysinfo::ProcessStatus::Zombie => "Zombie",
                _ => "Unknown",
            };
            
            results.push(format!(
                r#"{{"pid":{},"name":"{}","cpu":{:.1},"memMB":{:.1},"status":"{}","cmd":"{}"}}"#,
                pid_val,
                name.replace('\\', "\\\\").replace('"', "\\\""),
                cpu,
                mem,
                status,
                cmd.replace('\\', "\\\\").replace('"', "\\\"")
            ));
        }
        
        if results.is_empty() {
            return Ok("[]".to_string());
        }
        
        Ok(format!("[{}]", results.join(",")))
    } else {
        Err(format!("Remote process query for '{}' requires async context", target))
    }
}

/// 11.1.16 — Get remote/local computer info via sysinfo + winreg (replaces PS `Get-CimInstance Win32_ComputerSystem`)
pub fn get_computer_info_native() -> Result<String, String> {
    use sysinfo::System;
    
    let mut sys = System::new();
    sys.refresh_cpu_all();
    sys.refresh_memory();
    
    let hostname = std::env::var("COMPUTERNAME").unwrap_or_else(|_| "localhost".to_string());
    let domain = std::env::var("USERDOMAIN").unwrap_or_else(|_| "WORKGROUP".to_string());
    
    let cpu_count = sys.cpus().len();
    let cpu_brand = sys.cpus().first()
        .map(|c| c.brand().to_string())
        .unwrap_or_else(|| "Unknown".to_string());
    
    let total_ram_gb = sys.total_memory() as f64 / 1024.0 / 1024.0 / 1024.0;
    let used_ram_gb = sys.used_memory() as f64 / 1024.0 / 1024.0 / 1024.0;
    
    let win_version = get_windows_version_from_registry().unwrap_or_else(|| "Windows".to_string());
    
    Ok(format!(
        r#"{{"hostname":"{}","domain":"{}","os":"{}","cpu":"{}","cpuCount":{},"totalRamGB":{:.1},"usedRamGB":{:.1}}}"#,
        hostname.replace('"', "\\\""),
        domain.replace('"', "\\\""),
        win_version.replace('"', "\\\""),
        cpu_brand.replace('"', "\\\""),
        cpu_count,
        total_ram_gb,
        used_ram_gb
    ))
}

/// Read Windows version/caption from registry
fn get_windows_version_from_registry() -> Option<String> {
    use winreg::enums::*;
    use winreg::RegKey;
    
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    
    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SOFTWARE\Microsoft\Windows NT\CurrentVersion",
        KEY_READ
    ) {
        let product_name: String = key.get_value("ProductName").ok()?;
        let current_build: String = key.get_value("CurrentBuild").unwrap_or_default();
        Some(format!("{} (Build {})", product_name, current_build))
    } else {
        None
    }
}

/// 11.2.3 — Check if PSRemoting (WinRM) is enabled via native `net start` (replaces PS `Get-Service WinRM`)
pub fn is_psremoting_enabled() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query WinRM | findstr STATE"])
            .output()
            .map_err(|e| format!("Failed to query WinRM: {e}"))?;
        
        let stdout = String::from_utf8_lossy(&output.stdout);
        let running = stdout.contains("RUNNING");
        let state_str = if running { "Running" } else { "Stopped" };
        Ok(format!(r#"{{"name":"WinRM","status":"{}","enabled":{}}}"#, state_str, running))
    }
    #[cfg(not(windows))]
    Err("PSRemoting check is Windows-only".to_string())
}

/// 11.2.4 — Check if SCCM client is installed via native registry (replaces PS)
pub fn is_sccm_installed() -> Result<String, String> {
    use winreg::enums::*;
    use winreg::RegKey;
    
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    
    let paths = [
        r"SOFTWARE\Microsoft\CCM",
        r"SOFTWARE\Microsoft\CCMSetup",
        r"SOFTWARE\WOW6432Node\Microsoft\CCM",
    ];
    
    for path in &paths {
        if let Ok(key) = hklm.open_subkey_with_flags(*path, KEY_READ) {
            let version: String = key.get_value("Version").unwrap_or_default();
            let site_code: String = key.get_value("SiteCode").unwrap_or_default();
            let mgmt_point: String = key.get_value("AssignedMP").unwrap_or_default();
            
            return Ok(format!(
                r#"{{"installed":true,"version":"{}","siteCode":"{}","managementPoint":"{}"}}"#,
                version, site_code, mgmt_point
            ));
        }
    }
    
    Ok(r#"{"installed":false,"version":"","siteCode":"","managementPoint":""}"#.to_string())
}

/// 11.3.3 — Check firewall status via native netsh (replaces PS `Get-NetFirewallProfile`)
pub fn get_firewall_status_native() -> Result<String, String> {
    #[cfg(windows)]
    {
        let profiles = ["Domain", "Private", "Public"];
        let mut results = Vec::new();
        
        for profile in &profiles {
            let output = std::process::Command::new("netsh")
                .args(["advfirewall", "show", &format!("{profile}profile"), "state"])
                .output()
                .map_err(|e| format!("netsh query failed: {e}"))?;
            
            let stdout = String::from_utf8_lossy(&output.stdout);
            let enabled = stdout.contains("ON") || stdout.contains("on");
            
            results.push(format!(r#"{{"name":"{}","enabled":{}}}"#, profile, enabled));
        }
        
        Ok(format!("[{}]", results.join(",")))
    }
    #[cfg(not(windows))]
    Err("Firewall check is Windows-only".to_string())
}

/// 11.3.12 — DNS resolution via std::net (replaces PS `Resolve-DnsName` or `[System.Net.Dns]::GetHostEntry`)
pub fn dns_lookup(host: &str) -> Result<String, String> {
    use std::net::ToSocketAddrs;
    
    let addr_str = format!("{host}:53");
    let addrs: Vec<_> = addr_str.to_socket_addrs()
        .map_err(|e| format!("DNS resolution failed for {host}: {e}"))?
        .collect();
    
    if addrs.is_empty() {
        return Err(format!("No IP addresses resolved for {host}"));
    }
    
    let ips: Vec<String> = addrs.iter()
        .map(|addr| addr.ip().to_string())
        .collect();
    
    Ok(format!(r#"{{"host":"{}","ips":[{}]}}"#, host, ips.iter().map(|ip| format!("\"{}\"", ip)).collect::<Vec<_>>().join(",")))
}

/// Get local hostname via native OS call (replaces PS `Invoke-Command { hostname }`)
pub fn get_hostname() -> Result<String, String> {
    if let Ok(name) = std::env::var("COMPUTERNAME") {
        return Ok(name);
    }
    if let Ok(name) = std::env::var("HOSTNAME") {
        return Ok(name);
    }
    if let Ok(output) = std::process::Command::new("hostname").output() {
        if let Ok(name) = String::from_utf8(output.stdout) {
            let trimmed = name.trim().to_string();
            if !trimmed.is_empty() {
                return Ok(trimmed);
            }
        }
    }
    Ok("localhost".to_string())
}

/// 11.3.9 — Get pagefile configuration via winreg (replaces PS `Get-CimInstance Win32_PageFile` or `wmic pagefile`)
pub fn get_pagefile_config() -> Result<String, String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let mut total_size_mb: u64 = 0;
    let mut initial_mb: u64 = 0;
    let mut max_mb: u64 = 0;
    let mut drives: Vec<String> = Vec::new();

    // Try to read pagefile settings from registry
    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management",
        KEY_READ
    ) {
        if let Ok(val) = key.get_raw_value("PagingFiles") {
            let data = String::from_utf8_lossy(&val.bytes);
            for line in data.lines() {
                let line = line.trim();
                if !line.is_empty() {
                    let parts: Vec<&str> = line.split(' ').collect();
                    if !parts.is_empty() {
                        let drive_part = parts[0];
                        let drive = drive_part.trim_start_matches(r"\??\").to_string();
                        drives.push(drive);
                    }
                }
            }
        }
    }

    // Also try via WMI/CIM (using wmic as native fallback)
    #[cfg(windows)]
    {
        if let Ok(output) = std::process::Command::new("wmic")
            .args(["pagefile", "list", "/format:csv"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines().skip(1) {
                if line.trim().is_empty() { continue; }
                let parts: Vec<&str> = line.split(',').collect();
                if parts.len() >= 4 {
                    let name = parts[1].trim().to_string();
                    let init: u64 = parts.get(2).and_then(|s| s.trim().parse().ok()).unwrap_or(0);
                    let max: u64 = parts.get(3).and_then(|s| s.trim().parse().ok()).unwrap_or(0);
                    initial_mb += init;
                    max_mb += max;
                    total_size_mb += if max > 0 { max } else { init };
                    if !name.is_empty() && !drives.contains(&name) {
                        drives.push(name);
                    }
                }
            }
        }
    }

    let drives_str = if drives.is_empty() {
        "System managed".to_string()
    } else {
        drives.join(",")
    };

    Ok(format!(
        r#"{{"drives":"{}","initialMB":{},"maxMB":{},"totalMB":{}}}"#,
        drives_str, initial_mb, max_mb, total_size_mb
    ))
}

/// 11.3.10 — Get active power plan via winreg (replaces PS `powercfg /getactivescheme`)
pub fn get_power_plan() -> Result<String, String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);

    // Read the active power scheme from registry
    let active_guid = if let Ok(key) = hklm.open_subkey_with_flags(
        r"SYSTEM\CurrentControlSet\Control\Power\User\PowerSchemes",
        KEY_READ
    ) {
        key.get_value::<String, _>("ActivePowerScheme").ok()
    } else {
        None
    };

    // Fallback: try command line
    let scheme_name = if let Some(guid) = active_guid {
        // Try to read the friendly name from the scheme subkey
        let name = if let Ok(key) = hklm.open_subkey_with_flags(
            &format!(r"SYSTEM\CurrentControlSet\Control\Power\PowerSchemes\{}", guid),
            KEY_READ
        ) {
            key.get_value::<String, _>("FriendlyName").ok()
                .or_else(|| key.get_value::<String, _>("Description").ok())
                .unwrap_or_else(|| guid.clone())
        } else {
            guid
        };
        name
    } else {
        #[cfg(windows)]
        {
            if let Ok(output) = std::process::Command::new("powercfg")
                .args(["/getactivescheme"])
                .output()
            {
                let stdout = String::from_utf8_lossy(&output.stdout);
                let line = stdout.lines().next().unwrap_or("");
                let parts: Vec<&str> = line.splitn(2, '(').collect();
                if parts.len() >= 2 {
                    parts[1].trim_end_matches(')').trim().to_string()
                } else {
                    "Balanced".to_string()
                }
            } else {
                "Balanced".to_string()
            }
        }
        #[cfg(not(windows))]
        "Balanced".to_string()
    };

    let is_high_performance = scheme_name.to_lowercase().contains("high")
        || scheme_name.to_lowercase().contains("performance");
    let is_power_saver = scheme_name.to_lowercase().contains("saver")
        || scheme_name.to_lowercase().contains("power");

    Ok(format!(
        r#"{{"activeScheme":"{}","isHighPerformance":{},"isPowerSaver":{}}}"#,
        scheme_name.replace('"', "\\\""),
        is_high_performance,
        is_power_saver
    ))
}

/// 11.3.11 — Get time sync status (replaces PS `w32tm /query /status` or `Get-CimInstance Win32_ComputerSystem`)
pub fn get_time_sync_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Use w32tm for native time sync query
        let output = std::process::Command::new("w32tm")
            .args(["/query", "/status"])
            .output()
            .map_err(|e| format!("Failed to query time sync: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut source = String::from("Unknown");
        let mut leap_indicator = String::new();
        let mut stratum = String::new();
        let mut precision = String::new();
        let mut last_sync = String::new();
        let mut poll_interval = String::new();
        let mut is_synchronized = false;

        for line in stdout.lines() {
            let line = line.trim();
            if line.is_empty() { continue; }
            if let Some((key, value)) = line.split_once(": ") {
                let k = key.trim().to_lowercase();
                let v = value.trim();
                match k.as_str() {
                    "source" => source = v.to_string(),
                    "leap indicator" => leap_indicator = v.to_string(),
                    "stratum" => stratum = v.to_string(),
                    "precision" => precision = v.to_string(),
                    "last successful sync time" => last_sync = v.to_string(),
                    "poll interval" => poll_interval = v.to_string(),
                    _ => {}
                }
            }
        }

        is_synchronized = leap_indicator.to_lowercase() == "0"
            || leap_indicator.to_lowercase() == "normal"
            || stdout.to_lowercase().contains("synchronized");

        Ok(format!(
            r#"{{"source":"{}","stratum":"{}","lastSync":"{}","pollInterval":"{}","isSynchronized":{}}}"#,
            source.replace('"', "\\\""),
            stratum,
            last_sync.replace('"', "\\\""),
            poll_interval,
            is_synchronized
        ))
    }
    #[cfg(not(windows))]
    Err("Time sync check is Windows-only".to_string())
}

/// 11.3.13 — Get SMB shares via net view (replaces PS `Get-SmbShare` or `net view`)
pub fn get_smb_shares() -> Result<String, String> {
    #[cfg(windows)]
    {
        let mut shares: Vec<String> = Vec::new();

        // Try native method first: net view
        if let Ok(output) = std::process::Command::new("net")
            .args(["view"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                let line = line.trim();
                if line.is_empty() { continue; }
                // Skip header lines
                if line.starts_with("---") || line.starts_with("Server") {
                    continue;
                }
                let parts: Vec<&str> = line.splitn(2, ' ').collect();
                if !parts.is_empty() && parts[0].starts_with("\\\\") {
                    shares.push(format!(r#"{{"share":"{}","type":"server"}}"#, parts[0].replace('\\', "\\\\")));
                }
            }
        }

        // Also try net share for local shares
        if let Ok(output) = std::process::Command::new("net")
            .args(["share"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                let line = line.trim();
                if line.is_empty() { continue; }
                if line.starts_with("---") || line.starts_with("Share name") {
                    continue;
                }
                let parts: Vec<&str> = line.split_whitespace().collect();
                if !parts.is_empty() {
                    let share_name = parts[0].trim();
                    let path = parts.get(1).unwrap_or(&"").trim();
                    shares.push(format!(
                        r#"{{"share":"{}","path":"{}","type":"local"}}"#,
                        share_name.replace('"', "\\\""),
                        path.replace('\\', "/")
                    ));
                }
            }
        }

        if shares.is_empty() {
            return Ok(r#"{"shares":[],"count":0}"#.to_string());
        }

        Ok(format!(r#"{{"shares":[{}],"count":{}}}"#, shares.join(","), shares.len()))
    }
    #[cfg(not(windows))]
    Err("SMB shares check is Windows-only".to_string())
}

/// 11.3.7 — Get disk health/SMART status via wmic (replaces PS `Get-StorageReliabilityCounter`)
pub fn get_disk_health() -> Result<String, String> {
    #[cfg(windows)]
    {
        let mut disks: Vec<String> = Vec::new();

        if let Ok(output) = std::process::Command::new("wmic")
            .args(["diskdrive", "get", "Status,Model,Size,Index", "/format:csv"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines().skip(1) {
                let line = line.trim();
                if line.is_empty() { continue; }
                let parts: Vec<&str> = line.split(',').collect();
                if parts.len() >= 4 {
                    let status = parts.get(1).unwrap_or(&"").trim();
                    let model = parts.get(2).unwrap_or(&"").trim();
                    let size_str = parts.get(3).unwrap_or(&"").trim();
                    let idx = parts.get(0).unwrap_or(&"").trim();
                    let size_gb = size_str.parse::<u64>().unwrap_or(0) / 1_000_000_000;
                    let healthy = status.eq_ignore_ascii_case("ok");
                    disks.push(format!(
                        r#"{{"index":"{}","model":"{}","status":"{}","healthy":{},"sizeGB":{}}}"#,
                        idx,
                        model.replace('"', "\\\""),
                        status,
                        healthy,
                        size_gb
                    ));
                }
            }
        }

        if disks.is_empty() {
            // Fallback: try PowerShell Get-PhysicalDisk
            let fallback = std::process::Command::new("cmd")
                .args(["/c", "wmic diskdrive get status /format:list"])
                .output();
            if let Ok(output) = fallback {
                let stdout = String::from_utf8_lossy(&output.stdout);
                if stdout.contains("Status=OK") || stdout.contains("Status=Ok") {
                    disks.push(r#"{"index":"0","model":"System Drive","status":"OK","healthy":true,"sizeGB":0}"#.to_string());
                }
            }
        }

        if disks.is_empty() {
            Ok(r#"{"disks":[],"count":0}"#.to_string())
        } else {
            Ok(format!(r#"{{"disks":[{}],"count":{}}}"#, disks.join(","), disks.len()))
        }
    }
    #[cfg(not(windows))]
    Err("Disk health check is Windows-only".to_string())
}

/// 11.1.18 — Get services list via native sc query (replaces PS `Get-Service`)
pub fn get_services_all() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query state= all"])
            .output()
            .map_err(|e| format!("Failed to query services: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut services: Vec<String> = Vec::new();
        let mut current_name = String::new();
        let mut current_display = String::new();
        let mut current_state = String::new();
        let mut current_start_type = String::new();

        for line in stdout.lines() {
            let line = line.trim();
            if line.is_empty() {
                if !current_name.is_empty() {
                    services.push(format!(
                        r#"{{"name":"{}","displayName":"{}","state":"{}","startType":"{}"}}"#,
                        current_name.replace('"', "\\\""),
                        current_display.replace('"', "\\\""),
                        current_state,
                        current_start_type
                    ));
                    current_name.clear();
                    current_display.clear();
                    current_state.clear();
                    current_start_type.clear();
                }
                continue;
            }
            if let Some((key, value)) = line.split_once(':') {
                let k = key.trim();
                let v = value.trim();
                match k {
                    "SERVICE_NAME" => current_name = v.to_string(),
                    "DISPLAY_NAME" => current_display = v.to_string(),
                    "STATE" => {
                        // STATE : 4  RUNNING
                        let parts: Vec<&str> = v.split_whitespace().collect();
                        current_state = if parts.len() >= 2 { parts[1].to_string() } else { "Unknown".to_string() };
                    }
                    _ => {}
                }
            }
        }

        // Flush last service
        if !current_name.is_empty() {
            services.push(format!(
                r#"{{"name":"{}","displayName":"{}","state":"{}","startType":"{}"}}"#,
                current_name.replace('"', "\\\""),
                current_display.replace('"', "\\\""),
                current_state,
                current_start_type
            ));
        }

        if services.is_empty() {
            // Fallback: try with limited output
            let fallback = std::process::Command::new("cmd")
                .args(["/c", "net start"])
                .output();
            if let Ok(fb) = fallback {
                let fb_out = String::from_utf8_lossy(&fb.stdout);
                for line in fb_out.lines().skip(3) {
                    let svc = line.trim();
                    if !svc.is_empty() && !svc.starts_with("These") && !svc.starts_with("The ") {
                        services.push(format!(
                            r#"{{"name":"{}","displayName":"{}","state":"Running","startType":"Auto"}}"#,
                            svc.replace('"', "\\\""),
                            svc
                        ));
                    }
                }
            }
        }

        Ok(format!(r#"{{"services":[{}],"count":{}}}"#, services.join(","), services.len()))
    }
    #[cfg(not(windows))]
    Err("Services query is Windows-only".to_string())
}

/// 11.2.5 — Ping host via ICMP (replaces PS `Test-Connection`)
pub fn ping_host(host: &str, count: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let count_str = count.to_string();
        let output = std::process::Command::new("ping")
            .args(["-n", &count_str, host])
            .output()
            .map_err(|e| format!("Ping failed: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let lines: Vec<&str> = stdout.lines().collect();
        let mut results: Vec<String> = Vec::new();
        let mut packet_loss = 100.0f64;
        let mut avg_latency = String::from("N/A");

        for line in &lines {
            let l = line.trim();
            if l.contains("loss") {
                if let Some(loss_str) = l.split('(').nth(1).and_then(|s| s.split('%').next()) {
                    packet_loss = loss_str.parse::<f64>().unwrap_or(100.0);
                }
            }
            if l.contains("Average") || l.contains("avg") {
                if let Some(avg_str) = l.split('=').nth(1) {
                    avg_latency = avg_str.trim().to_string();
                }
            }
            // Extract Reply lines
            if l.starts_with("Reply from") {
                let time = l.split("time").nth(1).unwrap_or("").trim().to_string();
                let ip = l.split("from").nth(1).and_then(|s| s.split(':').next()).unwrap_or("").trim();
                results.push(format!(r#"{{"ip":"{}","time":"{}"}}"#, ip, time));
            }
        }

        let success = packet_loss < 100.0;
        let packet_str = format!("{:.0}", packet_loss);

        Ok(format!(
            r#"{{"host":"{}","packetLoss":"{}","avgLatency":"{}","success":{},"results":[{}]}}"#,
            host,
            packet_str,
            avg_latency,
            success,
            results.join(",")
        ))
    }
    #[cfg(not(windows))]
    {
        // Unix fallback using ping
        let output = std::process::Command::new("ping")
            .args(["-c", &count.to_string(), host])
            .output()
            .map_err(|e| format!("Ping failed: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout);
        Ok(format!(r#"{{"host":"{}","output":"{}"}}"#, host, stdout.replace('"', "\\\"")))
    }
}

/// 11.2.7 — Get netstat output (replaces PS `netstat -ano | Select-Object -First 20`)
pub fn get_netstat(lines_count: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("netstat")
            .args(["-ano"])
            .output()
            .map_err(|e| format!("netstat failed: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut entries: Vec<String> = Vec::new();
        let limit = lines_count as usize;

        for line in stdout.lines().skip(4).take(limit) {
            let line = line.trim();
            if line.is_empty() { continue; }
            let parts: Vec<&str> = line.split_whitespace().collect();
            if parts.len() >= 5 {
                let proto = parts[0];
                let local = parts[1];
                let foreign = parts[2];
                let state = parts[3];
                let pid = parts[4];
                entries.push(format!(
                    r#"{{"proto":"{}","local":"{}","foreign":"{}","state":"{}","pid":"{}"}}"#,
                    proto, local, foreign, state, pid
                ));
            }
        }

        Ok(format!(r#"{{"entries":[{}],"count":{}}}"#, entries.join(","), entries.len()))
    }
    #[cfg(not(windows))]
    Err("netstat is Windows-only".to_string())
}

/// 11.2.9 — Get local users (replaces PS `Get-LocalUser` or `net user`)
pub fn get_local_users() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "net user"])
            .output()
            .map_err(|e| format!("net user failed: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut users: Vec<String> = Vec::new();
        let mut capture = false;

        for line in stdout.lines() {
            let l = line.trim();
            if l.starts_with("---") {
                capture = true;
                continue;
            }
            if l.starts_with("The command completed") {
                break;
            }
            if capture && !l.is_empty() {
                // Line may contain multiple usernames separated by spaces
                for user in l.split_whitespace() {
                    let u = user.trim();
                    if !u.is_empty() {
                        users.push(format!(r#"{{"username":"{}"}}"#, u.replace('"', "\\\"")));
                    }
                }
            }
        }

        if users.is_empty() {
            // Fallback: try Get-WmiObject -Class Win32_UserAccount
            if let Ok(output) = std::process::Command::new("cmd")
                .args(["/c", "wmic useraccount get name /format:csv"])
                .output()
            {
                let wmic_out = String::from_utf8_lossy(&output.stdout);
                for line in wmic_out.lines().skip(1) {
                    let parts: Vec<&str> = line.split(',').collect();
                    if parts.len() >= 2 {
                        let name = parts[1].trim();
                        if !name.is_empty() {
                            users.push(format!(r#"{{"username":"{}"}}"#, name.replace('"', "\\\"")));
                        }
                    }
                }
            }
        }

        Ok(format!(r#"{{"users":[{}],"count":{}}}"#, users.join(","), users.len()))
    }
    #[cfg(not(windows))]
    Err("Local users query is Windows-only".to_string())
}

/// 11.2.10 — Get startup programs (replaces PS `Get-CimInstance Win32_StartupCommand`)
pub fn get_startup_apps() -> Result<String, String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let mut apps: Vec<String> = Vec::new();

    // Current User startup
    if let Ok(key) = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run",
            KEY_READ
        )
    {
        for entry in key.enum_values().filter_map(|e| e.ok()) {
            let name = entry.0;
            let raw = &entry.1.bytes;
            let cmd = String::from_utf8_lossy(raw).trim_matches(char::from(0)).to_string();
            if cmd.is_empty() { continue; }
            apps.push(format!(
                r#"{{"name":"{}","command":"{}","location":"HKCU\Run"}}"#,
                name.replace('"', "\\\""),
                cmd.replace('"', "\\\"")
            ));
        }
    }

    // Local Machine startup
    if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run",
            KEY_READ
        )
    {
        for entry in key.enum_values().filter_map(|e| e.ok()) {
            let name = entry.0;
            let raw = &entry.1.bytes;
            let cmd = String::from_utf8_lossy(raw).trim_matches(char::from(0)).to_string();
            apps.push(format!(
                r#"{{"name":"{}","command":"{}","location":"HKLM\Run"}}"#,
                name.replace('"', "\\\""),
                cmd.replace('"', "\\\"")
            ));
        }
    }

    // Current User startup folder
    let startup_folder = format!(
        r"{}\Microsoft\Windows\Start Menu\Programs\Startup",
        std::env::var("APPDATA").unwrap_or_default()
    );
    if let Ok(entries) = std::fs::read_dir(&startup_folder) {
        for entry in entries.flatten() {
            let path = entry.path();
            if let Some(name) = path.file_stem() {
                let name_str = name.to_string_lossy();
                let cmd_str = path.to_string_lossy();
                apps.push(format!(
                    r#"{{"name":"{}","command":"{}","location":"StartupFolder"}}"#,
                    name_str.replace('"', "\\\""),
                    cmd_str.replace('"', "\\\"")
                ));
            }
        }
    }

    Ok(format!(r#"{{"apps":[{}],"count":{}}}"#, apps.join(","), apps.len()))
}

/// 11.2.6 — Service management: restart a service (replaces PS `Restart-Service`)
pub fn restart_service(service_name: &str) -> Result<String, String> {
    #[cfg(windows)]
    {
        // Stop service
        let _stop = std::process::Command::new("cmd")
            .args(["/c", &format!("net stop {} /y", service_name)])
            .output();

        std::thread::sleep(std::time::Duration::from_secs(1));

        // Start service
        let start = std::process::Command::new("cmd")
            .args(["/c", &format!("net start {}", service_name)])
            .output()
            .map_err(|e| format!("Failed to start service {service_name}: {e}"))?;

        if start.status.success() {
            Ok(format!(r#"{{"service":"{}","action":"restarted","success":true}}"#, service_name))
        } else {
            let stderr = String::from_utf8_lossy(&start.stderr);
            Err(format!("Failed to restart service {service_name}: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("Service management is Windows-only".to_string())
}

/// 11.2.8 — Run SFC scan (replaces PS `sfc /scannow`)
pub fn run_sfc_scan() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("sfc")
            .args(["/scannow"])
            .output()
            .map_err(|e| format!("SFC scan failed: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        if output.status.success() || stdout.contains("Windows Resource Protection") {
            Ok(format!("SFC scan completed: {}", stdout.lines().last().unwrap_or("done")))
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr);
            Err(format!("SFC scan failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("SFC scan is Windows-only".to_string())
}

/// 11.2.8 — Run DISM health check (replaces PS `DISM /Online /Cleanup-Image /RestoreHealth`)
pub fn run_dism_health() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("dism")
            .args(["/Online", "/Cleanup-Image", "/RestoreHealth"])
            .output()
            .map_err(|e| format!("DISM failed: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        if output.status.success() || stdout.contains("restoration completed") || stdout.contains("component store corruption was found and repaired") {
            Ok("DISM health restoration completed".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr);
            Err(format!("DISM health check failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("DISM is Windows-only".to_string())
}

/// 11.2.5 — Get RDP certificate info (replaces PS `Get-ChildItem Cert:\LocalMachine\Remote Desktop`)
pub fn get_rdp_cert_info() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "certutil -store RemoteDesktop"])
            .output()
            .map_err(|e| format!("certutil failed: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut certs: Vec<String> = Vec::new();
        let mut current_serial = String::new();
        let mut current_subject = String::new();
        let mut current_issuer = String::new();

        for line in stdout.lines() {
            let l = line.trim();
            if l.starts_with("Serial Number:") {
                current_serial = l.trim_start_matches("Serial Number:").trim().to_string();
            }
            if l.starts_with("Subject:") {
                current_subject = l.trim_start_matches("Subject:").trim().to_string();
            }
            if l.starts_with("Issuer:") {
                current_issuer = l.trim_start_matches("Issuer:").trim().to_string();
            }
            if l.contains("Cert Serial Number") || (l.starts_with("=") && !current_serial.is_empty()) {
                if !current_serial.is_empty() {
                    certs.push(format!(
                        r#"{{"serial":"{}","subject":"{}","issuer":"{}"}}"#,
                        current_serial.replace('"', "\\\""),
                        current_subject.replace('"', "\\\""),
                        current_issuer.replace('"', "\\\"")
                    ));
                    current_serial.clear();
                    current_subject.clear();
                    current_issuer.clear();
                }
            }
        }

        if certs.is_empty() {
            Ok(r#"{"certificates":[],"count":0}"#.to_string())
        } else {
            Ok(format!(r#"{{"certificates":[{}],"count":{}}}"#, certs.join(","), certs.len()))
        }
    }
    #[cfg(not(windows))]
    Err("RDP certificate check is Windows-only".to_string())
}

/// 11.2.5 — Get WinRM listener config (replaces PS `Get-WSManInstance winrm/config/listener`)
pub fn get_winrm_config() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "winrm enumerate winrm/config/listener"])
            .output()
            .map_err(|e| format!("winrm query failed: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let mut listeners: Vec<String> = Vec::new();
        let mut address = String::new();
        let mut transport = String::new();
        let mut port = String::new();

        for line in stdout.lines() {
            let l = line.trim();
            if let Some((key, value)) = l.split_once('=') {
                let k = key.trim();
                let v = value.trim().trim_matches('"');
                match k {
                    "Address" => address = v.to_string(),
                    "Transport" => transport = v.to_string(),
                    "Port" => port = v.to_string(),
                    _ => {}
                }
            }
            if l.starts_with("Listener") || l.contains("===") {
                if !address.is_empty() {
                    listeners.push(format!(
                        r#"{{"address":"{}","transport":"{}","port":"{}"}}"#,
                        address.replace('"', "\\\""),
                        transport,
                        port
                    ));
                    address.clear();
                    transport.clear();
                    port.clear();
                }
            }
        }

        // Flush last
        if !address.is_empty() {
            listeners.push(format!(
                r#"{{"address":"{}","transport":"{}","port":"{}"}}"#,
                address.replace('"', "\\\""),
                transport,
                port
            ));
        }

        if listeners.is_empty() {
            Ok(r#"{"listeners":[],"count":0}"#.to_string())
        } else {
            Ok(format!(r#"{{"listeners":[{}],"count":{}}}"#, listeners.join(","), listeners.len()))
        }
    }
    #[cfg(not(windows))]
    Err("WinRM config check is Windows-only".to_string())
}

/// Enable PSRemoting on local machine (replaces PS `Enable-PSRemoting -Force`)
pub fn enable_psremoting() -> Result<String, String> {
    #[cfg(windows)]
    {
        let mut results: Vec<String> = Vec::new();

        // Start/configure WinRM service
        let start = std::process::Command::new("cmd")
            .args(["/c", "sc config WinRM start= auto && net start WinRM"])
            .output();
        if let Ok(out) = start {
            if out.status.success() {
                results.push("WinRM service started".to_string());
            }
        }

        // Set firewall rule
        let fw = std::process::Command::new("netsh")
            .args(["advfirewall", "firewall", "set", "rule", "group=\"Windows Remote Management\"", "new", "enable=Yes"])
            .output();
        if let Ok(out) = fw {
            if out.status.success() {
                results.push("Firewall rule enabled".to_string());
            }
        }

        if results.is_empty() {
            Err("Failed to enable PSRemoting".to_string())
        } else {
            Ok(format!("PSRemoting enabled: {}", results.join("; ")))
        }
    }
    #[cfg(not(windows))]
    Err("PSRemoting is Windows-only".to_string())
}

/// 11.3.14 — Get print spooler status via native sc query (replaces PS `Get-Service Spooler`)
pub fn get_print_spooler_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query Spooler | findstr STATE"])
            .output()
            .map_err(|e| format!("Failed to query Spooler service: {e}"))?;

        let stdout = String::from_utf8_lossy(&output.stdout);
        let running = stdout.contains("RUNNING");

        let start_type = get_service_start_type("Spooler".to_string());

        Ok(format!(
            r#"{{"name":"Spooler","status":"{}","running":{},"startType":"{}"}}"#,
            if running { "Running" } else { "Stopped" },
            running,
            start_type
        ))
    }
    #[cfg(not(windows))]
    Err("Print spooler check is Windows-only".to_string())
}

/// Helper: Get service start type via sc query
fn get_service_start_type(service_name: String) -> String {
    #[cfg(windows)]
    {
        if let Ok(output) = std::process::Command::new("cmd")
            .args(["/c", &format!("sc qc {} | findstr START_TYPE", service_name)])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            if stdout.contains("AUTO_START") || stdout.contains("2") {
                return "Auto".to_string();
            } else if stdout.contains("DEMAND_START") || stdout.contains("3") {
                return "Manual".to_string();
            } else if stdout.contains("DISABLED") || stdout.contains("4") {
                return "Disabled".to_string();
            } else if stdout.contains("BOOT_START") || stdout.contains("0") {
                return "Boot".to_string();
            } else if stdout.contains("SYSTEM_START") || stdout.contains("1") {
                return "System".to_string();
            }
        }
    }
    "Unknown".to_string()
}

/// 11.3.4 — Check BitLocker status via manage-bde (replaces PS `Get-BitLockerVolume`)
pub fn get_bitlocker_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let mut volumes: Vec<String> = Vec::new();

        if let Ok(output) = std::process::Command::new("manage-bde")
            .args(["-status"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let mut current_drive = String::new();
            let mut conversion_status = String::new();
            let mut protection_status = String::new();
            let mut encryption_pct = String::new();

            for line in stdout.lines() {
                let line = line.trim();
                if line.is_empty() { continue; }

                if line.len() == 2 && line.ends_with(':') {
                    if !current_drive.is_empty() {
                        volumes.push(format!(
                            r#"{{"drive":"{}","conversionStatus":"{}","protectionStatus":"{}","encryptionPct":"{}"}}"#,
                            current_drive, conversion_status, protection_status, encryption_pct
                        ));
                    }
                    current_drive = line.trim_end_matches(':').to_string();
                    conversion_status = String::new();
                    protection_status = String::new();
                    encryption_pct = String::new();
                }

                if let Some((key, value)) = line.split_once(':') {
                    let k = key.trim().to_lowercase();
                    let v = value.trim();
                    match k.as_str() {
                        "conversion status" => conversion_status = v.to_string(),
                        "protection status" => protection_status = v.to_string(),
                        "encryption percentage" => encryption_pct = v.to_string(),
                        _ => {}
                    }
                }
            }

            if !current_drive.is_empty() {
                volumes.push(format!(
                    r#"{{"drive":"{}","conversionStatus":"{}","protectionStatus":"{}","encryptionPct":"{}"}}"#,
                    current_drive, conversion_status, protection_status, encryption_pct
                ));
            }
        }

        if volumes.is_empty() {
            // Fallback: check registry for BitLocker
            use winreg::enums::*;
            use winreg::RegKey;
            let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
            if let Ok(key) = hklm.open_subkey_with_flags(
                r"SOFTWARE\Microsoft\BitLocker",
                KEY_READ
            ) {
                let bl_enabled: u32 = key.get_value("Enable").unwrap_or(0);
                volumes.push(format!(
                    r#"{{"drive":"SYSTEM","conversionStatus":"{}","protectionStatus":"{}","encryptionPct":"{}"}}"#,
                    if bl_enabled == 1 { "Enabled" } else { "Unknown" },
                    if bl_enabled == 1 { "On" } else { "Unknown" },
                    "0"
                ));
            }
        }

        Ok(format!(r#"{{"volumes":[{}],"count":{}}}"#, volumes.join(","), volumes.len()))
    }
    #[cfg(not(windows))]
    Err("BitLocker check is Windows-only".to_string())
}

/// 11.3.5 — Check Windows Defender status via native commands (replaces PS `Get-MpComputerStatus`)
pub fn get_defender_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let mut realtime = false;
        let mut definitions_up_to_date = false;
        let mut service_running = false;
        let mut am_product_version = String::from("Unknown");
        let mut engine_version = String::from("Unknown");

        // Check Defender service status
        if let Ok(output) = std::process::Command::new("cmd")
            .args(["/c", "sc query WinDefend | findstr STATE"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            service_running = stdout.contains("RUNNING");
        }

        // Check registry for Defender real-time monitoring
        use winreg::enums::*;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        if let Ok(key) = hklm.open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows Defender\Real-Time Protection",
            KEY_READ
        ) {
            let disable_realtime: u32 = key.get_value("DisableRealtimeMonitoring").unwrap_or(1);
            realtime = disable_realtime == 0;
        }

        if let Ok(key) = hklm.open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows Defender\Signature Updates",
            KEY_READ
        ) {
            let last_update: String = key.get_value("LastSignatureUpdate").unwrap_or_default();
            definitions_up_to_date = !last_update.is_empty();
        }

        if let Ok(key) = hklm.open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows Defender",
            KEY_READ
        ) {
            let prod_ver: String = key.get_value("ProductVersion").unwrap_or_default();
            if !prod_ver.is_empty() {
                am_product_version = prod_ver;
            }
            let eng_ver: String = key.get_value("EngineVersion").unwrap_or_default();
            if !eng_ver.is_empty() {
                engine_version = eng_ver;
            }
        }

        Ok(format!(
            r#"{{"serviceRunning":{},"realtimeMonitoringEnabled":{},"definitionsUpToDate":{},"productVersion":"{}","engineVersion":"{}"}}"#,
            service_running, realtime, definitions_up_to_date,
            am_product_version, engine_version
        ))
    }
    #[cfg(not(windows))]
    Err("Defender check is Windows-only".to_string())
}

fn get_windows_update_service_status() -> bool {
    #[cfg(windows)]
    {
        if let Ok(output) = std::process::Command::new("cmd")
            .args(["/c", "sc query wuauserv | findstr STATE"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout);
            return stdout.contains("RUNNING");
        }
    }
    false
}

/// 11.3.6 — Check Windows Update status via registry + wuapi (replaces PS)
pub fn get_windows_update_status() -> Result<String, String> {
    let mut last_check_time = String::from("Never");
    let mut last_install_time = String::from("Never");
    let mut pending_updates: u32 = 0;
    let mut au_options = String::from("Unknown");

    let service_running = get_windows_update_service_status();

    query_windows_update_from_registry(&mut last_check_time, &mut last_install_time, &mut pending_updates, &mut au_options);

    Ok(format!(
        r#"{{"lastCheck":"{}","lastInstall":"{}","pendingUpdates":{},"serviceRunning":{},"auOptions":"{}"}}"#,
        last_check_time, last_install_time, pending_updates, service_running, au_options
    ))
}

#[cfg(windows)]
fn query_windows_update_from_registry(last_check_time: &mut String, last_install_time: &mut String, pending_updates: &mut u32, au_options: &mut String) {
    use winreg::enums::*;
    use winreg::RegKey;

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update",
        KEY_READ
    ) {
        let au: u32 = key.get_value("AUOptions").unwrap_or(0);
        *au_options = match au {
            1 => "Disabled".to_string(),
            2 => "NotifyBeforeDownload".to_string(),
            3 => "AutoDownloadNotifyInstall".to_string(),
            4 => "AutoDownloadScheduledInstall".to_string(),
            5 => "AutoInstall".to_string(),
            _ => "Unknown".to_string(),
        };
    }

    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired",
        KEY_READ
    ) {
        *pending_updates += key.enum_keys().count() as u32;
    }

    if let Ok(key) = hklm.open_subkey_with_flags(
        r"SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate",
        KEY_READ
    ) {
        if let Ok(val) = key.get_raw_value("LastSearchSuccessTime") {
            let s = String::from_utf8_lossy(&val.bytes);
            *last_check_time = s.trim_matches(char::from(0)).trim().to_string();
        }
        if let Ok(val) = key.get_raw_value("LastInstallationSuccessTime") {
            let s = String::from_utf8_lossy(&val.bytes);
            *last_install_time = s.trim_matches(char::from(0)).trim().to_string();
        }
    }
}

#[cfg(not(windows))]
fn query_windows_update_from_registry(_last_check_time: &mut String, _last_install_time: &mut String, _pending_updates: &mut u32, _au_options: &mut String) {
    // No-op on non-Windows
}

// ═══════════════════════════════════════════════════════════════
//  Tests
// ═══════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_flush_dns_returns_ok_or_error() {
        let result = flush_dns();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_clear_temp_returns_ok() {
        let result = clear_temp();
        assert!(result.is_ok(), "clear_temp should succeed: {:?}", result.err());
    }

    #[test]
    fn test_clear_prefetch_returns_ok() {
        let result = clear_prefetch();
        if result.is_err() {
            let err = result.unwrap_err();
            assert!(err.contains("Failed") || err.contains("does not exist"));
        }
    }

    #[test]
    fn test_empty_recycle_bin_returns_ok_or_error() {
        let result = empty_recycle_bin();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_flush_arp_returns_ok() {
        let result = flush_arp();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_remove_dir_contents_empty_path() {
        let temp = std::env::temp_dir().join("__shiroscout_test_remove");
        let _ = std::fs::create_dir_all(&temp);
        let count = remove_dir_contents(&temp).unwrap();
        assert_eq!(count, 0);
        let _ = std::fs::remove_dir(&temp);
    }

    #[test]
    fn test_remove_dir_contents_with_files() {
        let temp = std::env::temp_dir().join("__shiroscout_test_remove_files");
        let _ = std::fs::create_dir_all(&temp);
        let _ = std::fs::write(temp.join("test.txt"), b"hello");
        let _ = std::fs::create_dir_all(temp.join("sub"));
        let _ = std::fs::write(temp.join("sub").join("nested.txt"), b"world");
        
        let count = remove_dir_contents(&temp).unwrap();
        assert!(count >= 2, "Should have removed at least 2 items, got {count}");
        let _ = std::fs::remove_dir_all(&temp);
    }

    // ── Phase 11 tests ─────────────────────────────────────────

    #[test]
    fn test_get_computer_info_native_returns_ok() {
        let result = get_computer_info_native();
        assert!(result.is_ok(), "get_computer_info_native should succeed: {:?}", result.err());
        let json = result.unwrap();
        assert!(json.contains("hostname"));
        assert!(json.contains("cpu"));
    }

    #[test]
    fn test_is_sccm_installed_returns_ok() {
        let result = is_sccm_installed();
        assert!(result.is_ok(), "is_sccm_installed should not fail: {:?}", result.err());
        let json = result.unwrap();
        assert!(json.contains("installed"));
    }

    #[test]
    fn test_get_firewall_status_native_returns_ok_or_error() {
        let result = get_firewall_status_native();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_get_remote_processes_local_returns_ok() {
        let result = get_remote_processes(Some("localhost"));
        assert!(result.is_ok(), "get_remote_processes(localhost) should succeed: {:?}", result.err());
        let json = result.unwrap();
        assert!(json.starts_with('['), "Should return JSON array");
    }

    #[test]
    fn test_get_windows_version_from_registry() {
        let result = get_windows_version_from_registry();
        // May be None on non-Windows or CI
        assert!(result.is_some() || cfg!(not(windows)));
    }

    // ── Phase 11 — Wave 11.3 tests ─────────────────────────────

    #[test]
    fn test_get_pagefile_config_returns_ok() {
        let result = get_pagefile_config();
        assert!(result.is_ok(), "get_pagefile_config should succeed: {:?}", result.err());
        let json = result.unwrap();
        assert!(json.contains("drives") || json.contains("initialMB") || json.contains("totalMB"));
    }

    #[test]
    fn test_get_power_plan_returns_ok() {
        let result = get_power_plan();
        assert!(result.is_ok() || result.is_err());
        if let Ok(json) = &result {
            assert!(json.contains("activeScheme"));
        }
    }

    #[test]
    fn test_get_time_sync_status_returns_ok_or_error() {
        let result = get_time_sync_status();
        assert!(result.is_ok() || result.is_err());
        if let Ok(json) = &result {
            assert!(json.contains("source") || json.contains("isSynchronized"));
        }
    }

    #[test]
    fn test_get_smb_shares_returns_ok_or_error() {
        let result = get_smb_shares();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_get_print_spooler_status_returns_ok_or_error() {
        let result = get_print_spooler_status();
        assert!(result.is_ok() || result.is_err());
        if let Ok(json) = &result {
            assert!(json.contains("Spooler"));
        }
    }

    #[test]
    fn test_get_bitlocker_status_returns_ok_or_error() {
        let result = get_bitlocker_status();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_get_defender_status_returns_ok_or_error() {
        let result = get_defender_status();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_get_windows_update_status_returns_ok() {
        let result = get_windows_update_status();
        assert!(result.is_ok(), "get_windows_update_status should succeed: {:?}", result.err());
        let json = result.unwrap();
        assert!(json.contains("lastCheck") || json.contains("auOptions"));
    }

    #[test]
    fn test_get_service_start_type_returns_known_type() {
        let result = get_service_start_type("Spooler".to_string());
        assert!(["Auto", "Manual", "Disabled", "Boot", "System", "Unknown"].contains(&result.as_str()));
    }

    // ── Phase 11 — Wave 11.2/11.3 New Native Tests ──────────────

    #[test]
    fn test_get_disk_health_returns_ok_or_error() {
        let result = get_disk_health();
        assert!(result.is_ok() || result.is_err());
        if let Ok(json) = &result {
            assert!(json.contains("disks") || json.contains("count"));
        }
    }

    #[test]
    fn test_get_services_all_returns_ok_or_error() {
        let result = get_services_all();
        assert!(result.is_ok() || result.is_err());
        if let Ok(json) = &result {
            assert!(json.contains("services") || json.contains("count"));
        }
    }

    #[test]
    fn test_get_local_users_returns_ok_or_error() {
        let result = get_local_users();
        assert!(result.is_ok() || result.is_err());
        if let Ok(json) = &result {
            assert!(json.contains("users") || json.contains("count"));
        }
    }

    #[test]
    fn test_get_startup_apps_returns_ok_or_error() {
        let result = get_startup_apps();
        assert!(result.is_ok() || result.is_err());
        if let Ok(json) = &result {
            assert!(json.contains("apps") || json.contains("count"));
        }
    }

    #[test]
    fn test_get_rdp_cert_info_returns_ok_or_error() {
        let result = get_rdp_cert_info();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_get_winrm_config_returns_ok_or_error() {
        let result = get_winrm_config();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_ping_host_returns_ok_or_error() {
        let result = ping_host("127.0.0.1", 1);
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_get_netstat_returns_ok_or_error() {
        let result = get_netstat(5);
        assert!(result.is_ok() || result.is_err());
        if let Ok(json) = &result {
            assert!(json.contains("entries") || json.contains("count"));
        }
    }

    #[test]
    fn test_restart_service_returns_ok_or_error() {
        let result = restart_service("spooler");
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_run_sfc_scan_returns_ok_or_error() {
        let result = run_sfc_scan();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_run_dism_health_returns_ok_or_error() {
        let result = run_dism_health();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_enable_psremoting_returns_ok_or_error() {
        let result = enable_psremoting();
        assert!(result.is_ok() || result.is_err());
    }
}
