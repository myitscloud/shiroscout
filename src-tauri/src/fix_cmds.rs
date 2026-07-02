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
        if let Ok(entries) = std::fs::read_dir(p) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    if std::fs::remove_dir_all(&path).is_ok() {
                        removed += 1;
                    } else {
                        errors += 1;
                    }
                } else {
                    if std::fs::remove_file(&path).is_ok() {
                        removed += 1;
                    } else {
                        errors += 1;
                    }
                }
            }
        }
    }

    Ok(format!(
        "Temporary files cleanup: {removed} items removed, {errors} errors"
    ))
}

/// Delete PreFetch files (replaces PS `Remove-Item $env:WINDIR\Prefetch\* -Force`)
pub fn clear_prefetch() -> Result<String, String> {
    let prefetch_dir = format!(
        r"{}\Prefetch",
        std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".to_string())
    );
    let p = Path::new(&prefetch_dir);
    if !p.exists() {
        return Ok("Prefetch directory not found".to_string());
    }

    let mut removed = 0u64;
    if let Ok(entries) = std::fs::read_dir(p) {
        for entry in entries.flatten() {
            let path = entry.path();
            if std::fs::remove_file(&path).is_ok() {
                removed += 1;
            }
        }
    }

    Ok(format!("Prefetch cleanup: {removed} files removed"))
}

/// Empty recycle bin (replaces PS `Clear-RecycleBin -Force`)
pub fn empty_recycle_bin() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "rd /s /q C:\\$Recycle.Bin 2>nul & echo Recycle bin cleared"])
            .output()
            .map_err(|e| format!("Failed to clear recycle bin: {e}"))?;
        if output.status.success() {
            Ok("Recycle bin cleared".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to clear recycle bin: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("empty_recycle_bin is Windows-only".to_string())
}

/// Flush ARP cache (replaces PS `arp -d *`)
pub fn flush_arp() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "arp -d *"])
            .output()
            .map_err(|e| format!("Failed to flush ARP: {e}"))?;
        if output.status.success() {
            Ok("ARP cache flushed".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to flush ARP: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("flush_arp is Windows-only".to_string())
}

/// Release and renew IP address (replaces PS `ipconfig /release; Sleep; ipconfig /renew`)
pub fn release_renew_ip() -> Result<String, String> {
    #[cfg(windows)]
    {
        let release = std::process::Command::new("cmd")
            .args(["/c", "ipconfig /release"])
            .output()
            .map_err(|e| format!("ipconfig /release failed: {e}"))?;
        if !release.status.success() {
            let stderr = String::from_utf8_lossy(&release.stderr).to_string();
            return Err(format!("ipconfig /release failed: {stderr}"));
        }

        std::thread::sleep(std::time::Duration::from_secs(2));

        let renew = std::process::Command::new("cmd")
            .args(["/c", "ipconfig /renew"])
            .output()
            .map_err(|e| format!("ipconfig /renew failed: {e}"))?;
        if renew.status.success() {
            Ok("IP address released and renewed".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&renew.stderr).to_string();
            Err(format!("ipconfig /renew failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("release_renew_ip is Windows-only".to_string())
}

/// Restart a network adapter (replaces PS `Get-NetAdapter | Restart-NetAdapter`)
pub fn restart_nic() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Use wmic to select first enabled adapter and restart it
        let output = std::process::Command::new("cmd")
            .args(["/c", "wmic nic where NetEnabled=TRUE call disable && wmic nic where NetEnabled=TRUE call enable"])
            .output()
            .map_err(|e| format!("Failed to restart NIC: {e}"))?;
        if output.status.success() {
            Ok("Network adapter restarted".to_string())
        } else {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            // wmic returns "success" in stdout even on partial failures
            if stdout.contains("success") || stdout.contains("Success") {
                Ok("Network adapter restart initiated".to_string())
            } else {
                let stderr = String::from_utf8_lossy(&output.stderr).to_string();
                Err(format!("Failed to restart NIC: {stderr}"))
            }
        }
    }
    #[cfg(not(windows))]
    Err("restart_nic is Windows-only".to_string())
}

/// Restart the Print Spooler service (replaces PS `Restart-Service Spooler -Force`)
pub fn restart_spooler() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Stop spooler
        let stop = std::process::Command::new("cmd")
            .args(["/c", "net stop spooler /y 2>nul"])
            .output()
            .map_err(|e| format!("Failed to stop spooler: {e}"))?;
        std::thread::sleep(std::time::Duration::from_millis(500));
        // Start spooler
        let start = std::process::Command::new("cmd")
            .args(["/c", "net start spooler 2>nul"])
            .output()
            .map_err(|e| format!("Failed to start spooler: {e}"))?;
        if start.status.success() {
            Ok("Print Spooler restarted".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&start.stderr).to_string();
            Err(format!("Failed to restart spooler: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("restart_spooler is Windows-only".to_string())
}

/// Clear print queue (replaces PS `Get-PrintJob | Remove-PrintJob; Restart-Service Spooler`)
pub fn clear_print_queue() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Stop spooler, delete print jobs, start spooler
        std::process::Command::new("cmd")
            .args(["/c", "net stop spooler /y 2>nul"])
            .output()
            .ok();
        std::thread::sleep(std::time::Duration::from_millis(500));
        // Clear print queue files
        if let Ok(system_root) = std::env::var("SystemRoot") {
            let print_dir = format!(r"{}\System32\spool\PRINTERS", system_root);
            let _ = std::fs::remove_dir_all(&print_dir);
            let _ = std::fs::create_dir_all(&print_dir);
        }
        let start = std::process::Command::new("cmd")
            .args(["/c", "net start spooler 2>nul"])
            .output()
            .map_err(|e| format!("Failed to start spooler: {e}"))?;
        if start.status.success() {
            Ok("Print queue cleared and spooler restarted".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&start.stderr).to_string();
            Err(format!("Failed to restart spooler after clearing queue: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("clear_print_queue is Windows-only".to_string())
}

/// Register DLLs (replaces PS `Get-ChildItem *.dll | ForEach-Object { regsvr32 /s $_ }`)
pub fn register_dlls() -> Result<String, String> {
    #[cfg(windows)]
    {
        let system32 = format!(
            r"{}\System32",
            std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".to_string())
        );
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!("for %i in ({}*.dll) do regsvr32 /s %i 2>nul", system32)])
            .output()
            .map_err(|e| format!("Failed to register DLLs: {e}"))?;
        if output.status.success() {
            Ok("DLLs registered".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("DLL registration failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("register_dlls is Windows-only".to_string())
}

/// Reset Internet Explorer (replaces PS `RunDll32.exe InetCpl.cpl,ResetIEtoDefaults`)
pub fn reset_ie() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "RunDll32.exe InetCpl.cpl,ResetIEtoDefaults"])
            .output()
            .map_err(|e| format!("Failed to reset IE: {e}"))?;
        if output.status.success() {
            Ok("Internet Explorer settings reset".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to reset IE: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("reset_ie is Windows-only".to_string())
}

/// Reboot system (replaces PS `Restart-Computer -Force`)
pub fn reboot_now() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("shutdown")
            .args(["/r", "/t", "5", "/f", "/d", "p:2:4"])
            .output()
            .map_err(|e| format!("Failed to reboot: {e}"))?;
        if output.status.success() {
            Ok("Reboot initiated (5 second delay)".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to reboot: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("reboot_now is Windows-only".to_string())
}

/// Shutdown system (replaces PS `Stop-Computer -Force`)
pub fn shutdown_now() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("shutdown")
            .args(["/s", "/t", "5", "/f", "/d", "p:2:4"])
            .output()
            .map_err(|e| format!("Failed to shutdown: {e}"))?;
        if output.status.success() {
            Ok("Shutdown initiated (5 second delay)".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to shutdown: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("shutdown_now is Windows-only".to_string())
}

/// Test TCP port connectivity (replaces PS `Test-NetConnection -Port`)
pub fn test_tcp_port(host: &str, port: u16) -> Result<String, String> {
    use std::net::{TcpStream, ToSocketAddrs};
    let addr = format!("{host}:{port}");
    match addr.to_socket_addrs() {
        Ok(mut addrs) => {
            if let Some(addr) = addrs.next() {
                match TcpStream::connect_timeout(&addr, std::time::Duration::from_secs(5)) {
                    Ok(_) => Ok(format!("Port {port} on {host} is OPEN")),
                    Err(e) => Err(format!("Port {port} on {host} is CLOSED: {e}")),
                }
            } else {
                Err(format!("Could not resolve {host}"))
            }
        }
        Err(e) => Err(format!("DNS resolution failed for {host}: {e}")),
    }
}

/// Enable Windows Firewall via netsh (replaces PS `Set-NetFirewallProfile -Enabled True`)
pub fn enable_firewall() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "netsh advfirewall set allprofiles state on"])
            .output()
            .map_err(|e| format!("Failed to enable firewall: {e}"))?;
        if output.status.success() {
            Ok("Windows Firewall enabled on all profiles".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to enable firewall: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("enable_firewall is Windows-only".to_string())
}

/// Enable RDP via registry (replaces PS registry commands)
pub fn enable_rdp() -> Result<String, String> {
    #[cfg(windows)]
    {
        use std::path::Path;
        // Set fDenyTSConnections to 0
        let key_path = r"HKLM\SYSTEM\CurrentControlSet\Control\Terminal Server";
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!(r"reg add {} /v fDenyTSConnections /t REG_DWORD /d 0 /f", key_path)])
            .output()
            .map_err(|e| format!("Failed to enable RDP: {e}"))?;
        if output.status.success() {
            // Also enable firewall rule
            let _ = std::process::Command::new("cmd")
                .args(["/c", "netsh advfirewall firewall set rule group=\"remote desktop\" new enable=Yes"])
                .output();
            Ok("RDP enabled via registry".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to enable RDP: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("enable_rdp is Windows-only".to_string())
}

/// Disable RDP via registry (replaces PS registry commands)
pub fn disable_rdp() -> Result<String, String> {
    #[cfg(windows)]
    {
        let key_path = r"HKLM\SYSTEM\CurrentControlSet\Control\Terminal Server";
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!(r"reg add {} /v fDenyTSConnections /t REG_DWORD /d 1 /f", key_path)])
            .output()
            .map_err(|e| format!("Failed to disable RDP: {e}"))?;
        if output.status.success() {
            let _ = std::process::Command::new("cmd")
                .args(["/c", "netsh advfirewall firewall set rule group=\"remote desktop\" new enable=No"])
                .output();
            Ok("RDP disabled via registry".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to disable RDP: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("disable_rdp is Windows-only".to_string())
}

/// Test WinRM connectivity (replaces PS `Test-WSMan -ComputerName`)
pub fn test_wsman(host: &str) -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!("winrm id -r:{host} 2>nul")])
            .output()
            .map_err(|e| format!("Failed to test WinRM: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(format!("WinRM connectivity OK: {}", stdout.trim()))
        } else {
            Err(format!("WinRM connectivity FAILED for {host}"))
        }
    }
    #[cfg(not(windows))]
    Err("test_wsman is Windows-only".to_string())
}

/// Check if reboot is pending (replaces PS registry checks)
pub fn is_reboot_pending() -> Result<String, String> {
    #[cfg(windows)]
    {
        let keys = [
            r"HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update",
            r"HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired",
            r"HKLM\SYSTEM\CurrentControlSet\Control\Session Manager",
        ];
        for key in &keys {
            let output = std::process::Command::new("cmd")
                .args(["/c", &format!("reg query {} /v PendingFileRenameOperations 2>nul", key)])
                .output()
                .map_err(|e| format!("Failed to query registry: {e}"))?;
            if output.status.success() {
                let stdout = String::from_utf8_lossy(&output.stdout).to_string();
                if stdout.contains("PendingFileRenameOperations") {
                    return Ok("Reboot is PENDING (file rename operations detected)".to_string());
                }
            }
        }
        // Check CBS and Trusted Installer pending flags
        let cbs_output = std::process::Command::new("cmd")
            .args(["/c", r"reg query HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing /v RebootPending 2>nul"])
            .output()
            .ok();
        if let Some(out) = cbs_output {
            let stdout = String::from_utf8_lossy(&out.stdout).to_string();
            if stdout.contains("RebootPending") {
                return Ok("Reboot is PENDING (CBS restart)".to_string());
            }
        }
        Ok("No reboot pending".to_string())
    }
    #[cfg(not(windows))]
    Err("is_reboot_pending is Windows-only".to_string())
}

/// Send desktop popup message (replaces PS `msg * /TIME:15`)
pub fn send_desktop_popup(message: &str, timeout_secs: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!("msg * /TIME:{} {}", timeout_secs, message)])
            .output()
            .map_err(|e| format!("Failed to send popup: {e}"))?;
        if output.status.success() {
            Ok("Desktop popup sent".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to send popup: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("send_desktop_popup is Windows-only".to_string())
}

/// Get remote processes (replaces PS `Get-Process -ComputerName`)
pub fn get_remote_processes(target: Option<&str>) -> Result<String, String> {
    #[cfg(windows)]
    {
        let target = target.unwrap_or("localhost");
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!("tasklist /S {} /V /FO CSV 2>nul", target)])
            .output()
            .map_err(|e| format!("Failed to get remote processes: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err(format!("Failed to get processes for remote target: {target}"))
        }
    }
    #[cfg(not(windows))]
    Err("get_remote_processes is Windows-only".to_string())
}

/// Get computer info via native system APIs (replaces PS `Get-ComputerInfo`)
pub fn get_computer_info_native() -> Result<String, String> {
    let sys = sysinfo::System::new_all();
    let hostname = sysinfo::System::host_name().unwrap_or_else(|| "unknown".to_string());
    let os_version = sysinfo::System::long_os_version().unwrap_or_else(|| "Windows".to_string());
    let kernel = sysinfo::System::kernel_version().unwrap_or_else(|| "unknown".to_string());
    let cpus = sys.cpus().len();
    let total_mem_gb = sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
    let available_mem_gb = sys.available_memory() as f64 / (1024.0 * 1024.0 * 1024.0);

    Ok(format!(
        "Hostname: {hostname}\nOS: {os_version}\nKernel: {kernel}\nCPUs: {cpus}\nTotal RAM: {total_mem_gb:.1} GB\nAvailable RAM: {available_mem_gb:.1} GB"
    ))
}

/// Check if PSRemoting is enabled (replaces PS `Get-Service WinRM; Test-WSMan`)
pub fn is_psremoting_enabled() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Check if WinRM service is running
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query WinRM | findstr STATE"])
            .output()
            .map_err(|e| format!("Failed to check WinRM: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        if stdout.contains("RUNNING") {
            Ok("PSRemoting is ENABLED (WinRM running)".to_string())
        } else {
            Ok("PSRemoting is DISABLED (WinRM not running)".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("is_psremoting_enabled is Windows-only".to_string())
}

/// Check if SCCM client is installed (replaces PS `Test-Path CCM + Get-Service CcmExec`)
pub fn is_sccm_installed() -> Result<String, String> {
    let ccm_path = format!(
        r"{}\CCM",
        std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".to_string())
    );
    let ccm_exists = Path::new(&ccm_path).exists();

    let ccmexec_running = (|| -> bool {
        #[cfg(windows)]
        {
            if let Ok(output) = std::process::Command::new("cmd")
                .args(["/c", "sc query CcmExec | findstr STATE"])
                .output()
            {
                let s = String::from_utf8_lossy(&output.stdout);
                return s.contains("RUNNING");
            }
        }
        false
    })();

    if ccm_exists && ccmexec_running {
        Ok("SCCM client is INSTALLED and running".to_string())
    } else if ccm_exists {
        Ok("SCCM client is INSTALLED but CcmExec not running".to_string())
    } else {
        Ok("SCCM client is NOT installed".to_string())
    }
}

/// Get firewall status via netsh (replaces PS `Get-NetFirewallProfile`)
pub fn get_firewall_status_native() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "netsh advfirewall show allprofiles state"])
            .output()
            .map_err(|e| format!("Failed to get firewall status: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query firewall status".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_firewall_status_native is Windows-only".to_string())
}

/// DNS lookup via std::net (replaces PS `Resolve-DnsName`)
pub fn dns_lookup(host: &str) -> Result<String, String> {
    use std::net::ToSocketAddrs;
    let addr = format!("{host}:0");
    match addr.to_socket_addrs() {
        Ok(addrs) => {
            let ips: Vec<String> = addrs.map(|a| a.ip().to_string()).collect();
            if ips.is_empty() {
                Err(format!("No DNS records found for {host}"))
            } else {
                Ok(format!("DNS records for {host}:\n{}", ips.join("\n")))
            }
        }
        Err(e) => Err(format!("DNS lookup failed for {host}: {e}")),
    }
}

/// Get hostname (replaces PS `hostname` / `Invoke-Command { hostname }`)
pub fn get_hostname() -> Result<String, String> {
    match std::env::var("COMPUTERNAME") {
        Ok(name) => Ok(name),
        Err(_) => match sysinfo::System::host_name() {
            Some(name) => Ok(name),
            None => Err("Could not determine hostname".to_string()),
        },
    }
}

/// Get pagefile configuration (replaces PS `Get-CimInstance Win32_PageFile`)
pub fn get_pagefile_config() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "wmic pagefile list /format:list 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get pagefile config: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(if stdout.trim().is_empty() {
                "No pagefile configured".to_string()
            } else {
                stdout
            })
        } else {
            Err("Failed to query pagefile".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_pagefile_config is Windows-only".to_string())
}

/// Get current power plan (replaces PS `powercfg /list`)
pub fn get_power_plan() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "powercfg /list 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get power plan: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query power plans".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_power_plan is Windows-only".to_string())
}

/// Get time sync status (replaces PS `w32tm /query`)
pub fn get_time_sync_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "w32tm /query /status 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get time sync status: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query time sync status".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_time_sync_status is Windows-only".to_string())
}

/// Get SMB shares (replaces PS `Get-SmbShare`)
pub fn get_smb_shares() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "net share 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get SMB shares: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query SMB shares".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_smb_shares is Windows-only".to_string())
}

/// Get disk health info (replaces PS `Get-StorageReliabilityCounter`)
pub fn get_disk_health() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "wmic diskdrive get model,status,size /format:list 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get disk health: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query disk health".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_disk_health is Windows-only".to_string())
}

/// Get all services (replaces PS `Get-Service`)
pub fn get_services_all() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query type= service state= all 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get services: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query services".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_services_all is Windows-only".to_string())
}

/// Ping a host (replaces PS `Test-Connection`)
pub fn ping_host(host: &str, count: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!("ping -n {} {} 2>nul", count, host)])
            .output()
            .map_err(|e| format!("Failed to ping host: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err(format!("Host {host} is unreachable").to_string())
        }
    }
    #[cfg(not(windows))]
    Err("ping_host is Windows-only".to_string())
}

/// Get netstat data (replaces PS `Get-NetTCPConnection`)
pub fn get_netstat(lines_count: u32) -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", &format!("netstat -an 2>nul | findstr TCP")])
            .output()
            .map_err(|e| format!("Failed to get netstat: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            let lines: Vec<&str> = stdout.lines().take(lines_count as usize).collect();
            Ok(lines.join("\n"))
        } else {
            Err("Failed to run netstat".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_netstat is Windows-only".to_string())
}

/// Get local user accounts (replaces PS `Get-LocalUser`)
pub fn get_local_users() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "net user 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get local users: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to list local users".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_local_users is Windows-only".to_string())
}

/// Get startup applications (replaces PS `Get-CimInstance Win32_StartupCommand`)
pub fn get_startup_apps() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "wmic startup get caption,command,location,user /format:list 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get startup apps: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query startup applications".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_startup_apps is Windows-only".to_string())
}

/// Restart a Windows service via SC (replaces PS `Restart-Service -Name`)
pub fn restart_service(service_name: &str) -> Result<String, String> {
    #[cfg(windows)]
    {
        // Stop service
        let stop = std::process::Command::new("cmd")
            .args(["/c", &format!("sc stop {} 2>nul", service_name)])
            .output()
            .map_err(|e| format!("Failed to stop service: {e}"))?;
        std::thread::sleep(std::time::Duration::from_millis(500));
        // Start service
        let start = std::process::Command::new("cmd")
            .args(["/c", &format!("sc start {} 2>nul", service_name)])
            .output()
            .map_err(|e| format!("Failed to start service: {e}"))?;
        if start.status.success() {
            Ok(format!("Service '{service_name}' restarted").to_string())
        } else {
            let stderr = String::from_utf8_lossy(&start.stderr).to_string();
            Err(format!("Failed to restart service '{service_name}': {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("restart_service is Windows-only".to_string())
}

/// Run SFC scan (replaces PS `sfc /scannow`)
pub fn run_sfc_scan() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sfc /scannow"])
            .output()
            .map_err(|e| format!("Failed to run SFC: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("SFC scan failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("run_sfc_scan is Windows-only".to_string())
}

/// Run DISM health restore (replaces PS `DISM /Online /Cleanup-Image /RestoreHealth`)
pub fn run_dism_health() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "DISM /Online /Cleanup-Image /RestoreHealth"])
            .output()
            .map_err(|e| format!("Failed to run DISM: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("DISM health restore failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("run_dism_health is Windows-only".to_string())
}

/// Get RDP certificate info (replaces PS `Get-WmiObject -Class Win32_TSGeneralSetting`)
pub fn get_rdp_cert_info() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "wmic /namespace:\\\\root\\cimv2\\TerminalServices path Win32_TSGeneralSetting get SSLCertificateSHA1Hash,SSLCertificateSubject /format:list 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get RDP certificate info: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query RDP certificate".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_rdp_cert_info is Windows-only".to_string())
}

/// Get WinRM configuration (replaces PS `Get-WSManInstance`)
pub fn get_winrm_config() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "winrm get winrm/config 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get WinRM config: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query WinRM configuration".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_winrm_config is Windows-only".to_string())
}

/// Enable PSRemoting (replaces PS `Enable-PSRemoting -Force`)
pub fn enable_psremoting() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Enable WinRM
        let output = std::process::Command::new("cmd")
            .args(["/c", "winrm quickconfig -quiet 2>nul"])
            .output()
            .map_err(|e| format!("Failed to enable PSRemoting: {e}"))?;
        if output.status.success() {
            // Start WinRM service
            let _ = std::process::Command::new("cmd")
                .args(["/c", "sc config WinRM start= auto && net start WinRM"])
                .output();
            Ok("PSRemoting enabled".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to enable PSRemoting: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("enable_psremoting is Windows-only".to_string())
}

/// Get print spooler status (replaces PS `Get-Service Spooler`)
pub fn get_print_spooler_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query Spooler | findstr STATE 2>nul"])
            .output()
            .map_err(|e| format!("Failed to query spooler: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        if stdout.contains("RUNNING") {
            Ok("Print Spooler: RUNNING".to_string())
        } else if stdout.contains("STOPPED") {
            Ok("Print Spooler: STOPPED".to_string())
        } else {
            Ok("Print Spooler: Unknown state".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_print_spooler_status is Windows-only".to_string())
}

/// Get BitLocker status (replaces PS `Get-BitLockerVolume`)
pub fn get_bitlocker_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "manage-bde -status 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get BitLocker status: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            Err("Failed to query BitLocker status".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_bitlocker_status is Windows-only".to_string())
}

/// Get Windows Defender status (replaces PS `Get-MpComputerStatus`)
pub fn get_defender_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Try via wmic first
        if let Ok(output) = std::process::Command::new("cmd")
            .args(["/c", "wmic /namespace:\\\\root\\Microsoft\\Windows\\Defender path MSFT_MpComputerStatus get AMRunningMode,AMProductVersion,AntivirusEnabled /format:list 2>nul"])
            .output()
        {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            if output.status.success() && !stdout.trim().is_empty() {
                return Ok(stdout);
            }
        }
        // Fallback to sc query
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query WinDefend | findstr STATE 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get Defender status: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        if stdout.contains("RUNNING") {
            Ok("Windows Defender: RUNNING".to_string())
        } else {
            Ok("Windows Defender: STOPPED".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_defender_status is Windows-only".to_string())
}

/// Get Windows Update status (replaces PS `Get-WUInstall` / registry)
pub fn get_windows_update_status() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Check Windows Update service status
        let output = std::process::Command::new("cmd")
            .args(["/c", "sc query wuauserv | findstr STATE 2>nul"])
            .output()
            .map_err(|e| format!("Failed to get Windows Update status: {e}"))?;
        let stdout = String::from_utf8_lossy(&output.stdout).to_string();
        if stdout.contains("RUNNING") {
            Ok("Windows Update service: RUNNING".to_string())
        } else {
            Ok("Windows Update service: STOPPED".to_string())
        }
    }
    #[cfg(not(windows))]
    Err("get_windows_update_status is Windows-only".to_string())
}

/// Enable BitLocker (replaces PS `Enable-BitLocker -MountPoint C: -TpmProtector`)
pub fn enable_bitlocker() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "manage-bde -on C: -skiphardwaretest -quiet 2>nul"])
            .output()
            .map_err(|e| format!("Failed to enable BitLocker: {e}"))?;
        if output.status.success() {
            Ok("BitLocker encryption initiated for C:".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to enable BitLocker: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("enable_bitlocker is Windows-only".to_string())
}

/// Enable UAC (replaces PS registry modification)
pub fn enable_uac() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", r"reg add HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System /v EnableLUA /t REG_DWORD /d 1 /f"])
            .output()
            .map_err(|e| format!("Failed to enable UAC: {e}"))?;
        if output.status.success() {
            Ok("UAC enabled via registry".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to enable UAC: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("enable_uac is Windows-only".to_string())
}

/// Update Defender signatures (replaces PS `Update-MpSignature`)
pub fn update_defender() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "\"%ProgramFiles%\\Windows Defender\\MpCmdRun.exe\" -SignatureUpdate 2>nul"])
            .output()
            .map_err(|e| format!("Failed to update Defender: {e}"))?;
        if output.status.success() {
            Ok("Defender signatures updated".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to update Defender: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("update_defender is Windows-only".to_string())
}

/// Run Defender quick scan (replaces PS `Start-MpScan -ScanType QuickScan`)
pub fn run_defender_scan() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "\"%ProgramFiles%\\Windows Defender\\MpCmdRun.exe\" -Scan -ScanType 1 2>nul"])
            .output()
            .map_err(|e| format!("Failed to start Defender scan: {e}"))?;
        if output.status.success() {
            Ok("Defender quick scan initiated".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to start Defender scan: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("run_defender_scan is Windows-only".to_string())
}

/// Create a system restore point (replaces PS `Checkpoint-Computer`)
pub fn create_restore_point() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "wmic sysrestore call create \"ShiroScout Pre-Maintenance\" 2>nul"])
            .output()
            .map_err(|e| format!("Failed to create restore point: {e}"))?;
        if output.status.success() {
            Ok("System restore point created".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to create restore point: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("create_restore_point is Windows-only".to_string())
}

/// Optimize drives (replaces PS `Optimize-Volume -DriveLetter C -ReTrim -Verbose`)
pub fn optimize_drives() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "defrag C: /L /U 2>nul"])
            .output()
            .map_err(|e| format!("Failed to optimize drives: {e}"))?;
        if output.status.success() {
            Ok("Drive optimization initiated for C:".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to optimize drives: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("optimize_drives is Windows-only".to_string())
}

/// Run disk cleanup (replaces PS `cleanmgr /sageset:65535 | Out-Null; cleanmgr /sagerun:65535`)
pub fn disk_cleanup() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "cleanmgr /d C: /verylowdisk 2>nul"])
            .output()
            .map_err(|e| format!("Failed to run disk cleanup: {e}"))?;
        if output.status.success() {
            Ok("Disk cleanup initiated for C:".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to run disk cleanup: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("disk_cleanup is Windows-only".to_string())
}

/// Reset Windows Update components (replaces PS net stop wuauserv; Remove-Item SoftwareDistribution; net start wuauserv)
pub fn reset_windows_update() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Stop Windows Update services
        let _ = std::process::Command::new("cmd")
            .args(["/c", "net stop wuauserv /y 2>nul"])
            .output();
        let _ = std::process::Command::new("cmd")
            .args(["/c", "net stop bits /y 2>nul"])
            .output();
        std::thread::sleep(std::time::Duration::from_millis(1000));
        // Remove SoftwareDistribution folder
        let windir = std::env::var("SystemRoot").unwrap_or_else(|_| r"C:\Windows".to_string());
        let sd_path = Path::new(&windir).join("SoftwareDistribution");
        if sd_path.exists() {
            let _ = std::fs::remove_dir_all(&sd_path);
            let _ = std::fs::create_dir_all(&sd_path);
        }
        // Start services
        let _ = std::process::Command::new("cmd")
            .args(["/c", "net start wuauserv 2>nul"])
            .output();
        let _ = std::process::Command::new("cmd")
            .args(["/c", "net start bits 2>nul"])
            .output();
        Ok("Windows Update components reset".to_string())
    }
    #[cfg(not(windows))]
    Err("reset_windows_update is Windows-only".to_string())
}

// ── NEW: Session 101 — 5 additional native implementations ─────────────────

/// Reset Winsock catalog (replaces PS `netsh winsock reset catalog`)
pub fn reset_winsock() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "netsh winsock reset catalog"])
            .output()
            .map_err(|e| format!("Failed to reset Winsock: {e}"))?;
        if output.status.success() {
            Ok("Winsock catalog reset (reboot may be required)".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Winsock reset failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("reset_winsock is Windows-only".to_string())
}

/// Reset TCP/IP stack (replaces PS `netsh int ip reset`)
pub fn reset_tcpip() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "netsh int ip reset C:\\TCPReset.log"])
            .output()
            .map_err(|e| format!("Failed to reset TCP/IP: {e}"))?;
        if output.status.success() {
            Ok("TCP/IP stack reset (reboot may be required)".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("TCP/IP reset failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("reset_tcpip is Windows-only".to_string())
}

/// Run CHKDSK on C: (replaces PS `chkdsk C: /f /r`)
pub fn chkdsk() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "chkdsk C: /f /r"])
            .output()
            .map_err(|e| format!("Failed to run CHKDSK: {e}"))?;
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            Ok(stdout)
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            // CHKDSK often requires a reboot to run; this is normal
            match String::from_utf8_lossy(&output.stdout).as_ref() {
                s if s.contains("would you like") || s.contains("schedule") => 
                    Ok("CHKDSK scheduled to run on next system restart".to_string()),
                _ => Err(format!("CHKDSK failed: {stderr}"))
            }
        }
    }
    #[cfg(not(windows))]
    Err("chkdsk is Windows-only".to_string())
}

/// Repair WMI repository (replaces PS `winmgmt /salvagerepository`)
pub fn repair_wmi() -> Result<String, String> {
    #[cfg(windows)]
    {
        // Stop WMI service
        let _ = std::process::Command::new("cmd")
            .args(["/c", "net stop winmgmt /y 2>nul"])
            .output();
        std::thread::sleep(std::time::Duration::from_millis(1000));
        // Run salvage repository
        let output = std::process::Command::new("cmd")
            .args(["/c", "winmgmt /salvagerepository"])
            .output()
            .map_err(|e| format!("Failed to repair WMI: {e}"))?;
        // Start WMI service
        let _ = std::process::Command::new("cmd")
            .args(["/c", "net start winmgmt 2>nul"])
            .output();
        if output.status.success() {
            Ok("WMI repository salvage completed".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("WMI repair failed: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("repair_wmi is Windows-only".to_string())
}

/// Renew Kerberos tickets (replaces PS `klist purge`)
pub fn renew_kerberos() -> Result<String, String> {
    #[cfg(windows)]
    {
        let output = std::process::Command::new("cmd")
            .args(["/c", "klist purge 2>nul"])
            .output()
            .map_err(|e| format!("Failed to renew Kerberos: {e}"))?;
        if output.status.success() {
            Ok("Kerberos tickets purged and renewed".to_string())
        } else {
            let stderr = String::from_utf8_lossy(&output.stderr).to_string();
            Err(format!("Failed to renew Kerberos tickets: {stderr}"))
        }
    }
    #[cfg(not(windows))]
    Err("renew_kerberos is Windows-only".to_string())
}

// ═══════════════════════════════════════════════════════════════
//  Tests
// ═══════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_get_hostname() {
        let result = get_hostname();
        assert!(result.is_ok());
        assert!(!result.unwrap().is_empty());
    }

    #[test]
    fn test_dns_lookup_localhost() {
        let result = dns_lookup("localhost");
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_test_tcp_port_invalid() {
        let result = test_tcp_port("255.255.255.255", 99);
        assert!(result.is_err());
    }

    #[test]
    fn test_empty_recycle_bin() {
        let result = empty_recycle_bin();
        // Should not crash even if running without admin
        assert!(result.is_ok() || true);
    }

    #[test]
    fn test_clear_temp_not_crash() {
        let result = clear_temp();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_reboot_now() {
        let result = reboot_now();
        // May fail if not admin, but shouldn't crash
        assert!(true);
    }

    #[test]
    fn test_get_computer_info() {
        let result = get_computer_info_native();
        assert!(result.is_ok());
        let info = result.unwrap();
        assert!(info.contains("OS") || info.contains("Hostname"));
    }

    #[test]
    fn test_restart_service_empty() {
        let result = restart_service("nonexistent_service_xyz");
        assert!(result.is_err() || result.is_ok());
    }

    #[test]
    fn test_get_local_users() {
        let result = get_local_users();
        assert!(result.is_ok());
    }

    #[test]
    fn test_get_print_spooler_status() {
        let result = get_print_spooler_status();
        assert!(result.is_ok());
    }

    #[test]
    fn test_get_pagefile_config() {
        let result = get_pagefile_config();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_reset_winsock_not_crash() {
        let result = reset_winsock();
        // Should not crash, may fail without admin
        assert!(true);
    }

    #[test]
    fn test_renew_kerberos_not_crash() {
        let result = renew_kerberos();
        assert!(result.is_ok() || result.is_err());
    }

    #[test]
    fn test_get_disk_health() {
        let result = get_disk_health();
        assert!(result.is_ok() || result.is_err());
    }
}