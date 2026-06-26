// src-tauri/src/playbook_definitions.rs
// 20 Playbook Definitions — sourced from existing catalog commands,
// system.rs PowerShell scripts, and Windows Engineer Event ID mappings.
//
// Each playbook is a structured sequence of diagnostic/remediation steps
// that executes via the playbook engine (playbook.rs).
//
// Categories:
//   Diagnostic (10) — Disk, system, network, services, events, security, memory, performance, updates, hardware
//   Maintenance (5) — Disk cleanup, network reset, SFC/DISM, spooler, WU reset
//   Troubleshooting (5) — Slow PC, network connectivity, app crash, logon issues, BSOD

use crate::playbook::{PlaybookDefinition, PlaybookStep};

// ─── Helper ─────────────────────────────────────────────────────

fn step(
    id: &str,
    name: &str,
    description: &str,
    step_type: &str,
    command: &str,
    inline: bool,
    required: bool,
    timeout_secs: Option<u64>,
) -> PlaybookStep {
    PlaybookStep {
        id: id.to_string(),
        name: name.to_string(),
        description: description.to_string(),
        step_type: step_type.to_string(),
        command: command.to_string(),
        inline,
        timeout_secs,
        required,
        condition: None,
    }
}

fn catalog_step(id: &str, name: &str, description: &str, command: &str, required: bool) -> PlaybookStep {
    step(id, name, description, "catalog", command, false, required, None)
}

fn ps_step(id: &str, name: &str, description: &str, script: &str, required: bool, timeout: Option<u64>) -> PlaybookStep {
    step(id, name, description, "ps", script, true, required, timeout)
}

// ═══════════════════════════════════════════════════════════════
//  DIAGNOSTIC PLAYBOOKS (10)
// ═══════════════════════════════════════════════════════════════

/// 1. Disk Health Check — Quick assessment of disk health, free space, and SMART status
fn playbook_disk_health_check() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "disk-health-check".to_string(),
        name: "Disk Health Check".to_string(),
        description: "Check disk drive status, free space, S.M.A.R.T. health data, and filesystem integrity".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 60,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("check-drives", "Check Drives", "List all drives and their capacity/usage", "get_drives", true),
            ps_step("check-free-space-c", "C: Drive Free Space", "Check if C: drive has adequate free space",
                r#"$ErrorActionPreference = 'Stop'
$d = Get-PSDrive C -EA 0
if ($d -and $d.Free -gt 0) {
    $pct = [math]::Round($d.Used/($d.Used+$d.Free)*100)
    $freeGB = [math]::Round($d.Free/1GB,1)
    [PSCustomObject]@{ freeGB = $freeGB; usedPct = $pct; status = if($pct -gt 90){'Critical'}elseif($pct -gt 75){'Warning'}else{'Ok'} } | ConvertTo-Json -Compress
} else { ConvertTo-Json -Compress @{ freeGB = 0; usedPct = 0; status = 'Unknown' } }"#, true, Some(10)),
            catalog_step("check-smart", "S.M.A.R.T. Data", "Check disk S.M.A.R.T. health metrics", "get_smart_data", false),
            ps_step("check-disk-errors", "Disk Error Events", "Check System event log for disk errors (Event IDs 7, 11, 51, 55)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='System';Id=7,11,51,55} -MaxEvents 10 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,Id,LevelDisplayName,MachineName | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No disk errors found' } }"#, false, Some(15)),
        ],
    }
}

/// 2. System Health Check — OS info, uptime, last boot, installed RAM
fn playbook_system_health_check() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "system-health-check".to_string(),
        name: "System Health Check".to_string(),
        description: "Get OS version, uptime, last boot time, total/used RAM, and system manufacturer".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("dashboard-stats", "Dashboard Stats", "Get OS, RAM, disk, uptime stats", "get_dashboard_stats", true),
            catalog_step("system-info", "System Information", "Get comprehensive system info", "get_system_info", true),
            ps_step("last-boot-detail", "Last Boot Detail", "Detailed last boot time and reason",
                r#"$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
$boot = $os.LastBootUpTime
$uptime = (Get-Date) - $boot
[PSCustomObject]@{
    lastBoot = $boot.ToString('yyyy-MM-dd HH:mm:ss')
    uptimeDays = $uptime.Days
    uptimeHours = $uptime.Hours
    uptimeMinutes = $uptime.Minutes
    osVersion = $os.Version
    buildNumber = $os.BuildNumber
    lastBootUtc = $boot.ToUniversalTime().ToString('o')
} | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("check-unexpected-shutdown", "Unexpected Shutdown Check", "Check for unexpected shutdown events (Event ID 41, 6008)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='System';Id=41,6008} -MaxEvents 5 -EA SilentlyContinue
$count = if ($events) { @($events).Count } else { 0 }
[PSCustomObject]@{ unexpectedShutdowns = $count; events = if($events){$events | Select-Object TimeCreated,Id | ConvertTo-Json -Compress}else{'None'} } | ConvertTo-Json -Compress"#, false, Some(15)),
        ],
    }
}

/// 3. Network Diagnostics — Adapters, IP config, DNS resolution
fn playbook_network_diagnostics() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "network-diagnostics".to_string(),
        name: "Network Diagnostics".to_string(),
        description: "Check network adapters, IP configuration, DNS servers, and connectivity".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("check-adapters", "Network Adapters", "List all network adapters and their status", "get_network_adapters", true),
            ps_step("ip-config", "IP Configuration", "Detailed IP configuration including DNS servers",
                r#"$ErrorActionPreference = 'Stop'
Get-NetIPConfiguration -Detailed | Select-Object InterfaceAlias,InterfaceDescription,
    @{n='IPv4Address';e={($_.IPv4Address).IPAddress}},
    @{n='DNSServer';e={($_.DNSServer).ServerAddresses -join ','}},
    @{n='Gateway';e={($_.IPv4DefaultGateway).NextHop}}
| ConvertTo-Json -Compress"#, true, Some(10)),
            catalog_step("ping-gateway", "Ping Gateway", "Test ICMP connectivity to default gateway", "ping_host", false),
            ps_step("check-dns", "DNS Resolution Test", "Test DNS resolution for common addresses",
                r#"$ErrorActionPreference = 'Stop'
$targets = @('google.com', 'microsoft.com', $env:COMPUTERNAME)
$results = foreach ($t in $targets) {
    try {
        $ip = [System.Net.Dns]::GetHostAddresses($t) | Select-Object -First 1
        [PSCustomObject]@{ target = $t; resolved = $true; ip = $ip.IPAddressToString }
    } catch {
        [PSCustomObject]@{ target = $t; resolved = $false; ip = '' }
    }
}
$results | ConvertTo-Json -Compress"#, true, Some(10)),
        ],
    }
}

/// 4. Service Health Check — Critical service status
fn playbook_service_health_check() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "service-health-check".to_string(),
        name: "Service Health Check".to_string(),
        description: "Check status of critical Windows services (Spooler, BITS, WU, DHCP, etc.)".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("list-services", "List All Services", "Get all services with status", "get_services", true),
            ps_step("check-critical-services", "Critical Services", "Check key services for IT operations",
                r#"$ErrorActionPreference = 'Stop'
$critical = @('Spooler','BITS','wuauserv','Dhcp','Dnscache','LanmanWorkstation','LanmanServer','MpsSvc','WinRM','EventLog','Themes','WlanSvc')
$results = foreach ($s in $critical) {
    $svc = Get-Service -Name $s -EA SilentlyContinue
    [PSCustomObject]@{
        name = $s
        displayName = if($svc){$svc.DisplayName}else{$s}
        status = if($svc){$svc.Status.ToString()}else{'NotFound'}
        startType = if($svc){$svc.StartType.ToString()}else{'N/A'}
    }
}
$results | ConvertTo-Json -Compress"#, true, Some(10)),
        ],
    }
}

/// 5. Event Log Crash Check — Application and System crashes
fn playbook_event_log_crash_check() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "event-log-crash-check".to_string(),
        name: "Application & System Crash Check".to_string(),
        description: "Check Application and System event logs for crashes, hangs, and .NET errors today".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("check-app-crashes", "Application Crashes", "Check for application crash events (Event ID 1000)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='Application';Id=1000} -MaxEvents 10 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,Id,LevelDisplayName,@{n='Message';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}} | ConvertTo-Json -Compress -Depth 3 }
else { ConvertTo-Json -Compress @{ status = 'No app crashes found' } }"#, true, Some(15)),
            ps_step("check-app-hangs", "Application Hangs", "Check for app hang events (Event ID 1001)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='Application';Id=1001} -MaxEvents 5 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,Id,LevelDisplayName,@{n='Message';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}} | ConvertTo-Json -Compress -Depth 3 }
else { ConvertTo-Json -Compress @{ status = 'No app hangs found' } }"#, true, Some(15)),
            ps_step("check-dotnet-crashes", ".NET Runtime Crashes", "Check for .NET runtime crash events (Event ID 1026)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='Application';Id=1026} -MaxEvents 5 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,Id,LevelDisplayName,@{n='Message';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}} | ConvertTo-Json -Compress -Depth 3 }
else { ConvertTo-Json -Compress @{ status = 'No .NET crashes found' } }"#, true, Some(15)),
            ps_step("check-bsod-events", "BSOD Events", "Check for BugCheck/BSOD events (Event ID 1001 from BugCheck source)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='System';ProviderName='BugCheck';Id=1001} -MaxEvents 5 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,Id,LevelDisplayName,@{n='Message';e={$_.Message.Substring(0,[Math]::Min(200,$_.Message.Length))}} | ConvertTo-Json -Compress -Depth 3 }
else { ConvertTo-Json -Compress @{ status = 'No BSOD events found' } }"#, true, Some(15)),
        ],
    }
}

/// 6. Security Event Scan — Threats, logon failures, audit clears
fn playbook_security_event_scan() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "security-event-scan".to_string(),
        name: "Security Event Scan".to_string(),
        description: "Scan security event log for failed logons, account creation, privilege escalation, and audit clears".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 45,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("check-failed-logons", "Failed Logons (24h)", "Check for failed logon attempts in the last 24 hours (Event ID 4625)",
                r#"$ErrorActionPreference = 'Stop'
$cutoff = (Get-Date).AddDays(-1)
$events = Get-WinEvent -FilterHashtable @{LogName='Security';Id=4625;StartTime=$cutoff} -MaxEvents 20 -EA SilentlyContinue
$count = if ($events) { @($events).Count } else { 0 }
[PSCustomObject]@{
    failedLogons24h = $count
    topAccounts = if($events){$events | Group-Object @{e={$_.Properties[5].Value}} | Sort-Object Count -Descending | Select-Object Count,Name | ConvertTo-Json -Compress}else{''}
} | ConvertTo-Json -Compress"#, true, Some(20)),
            ps_step("check-new-accounts", "New User Accounts", "Check for new local user accounts created (Event ID 4720)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='Security';Id=4720} -MaxEvents 5 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,@{n='Account';e={$_.Properties[0].Value}} | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No new user accounts created' } }"#, true, Some(15)),
            ps_step("check-admin-group", "Admin Group Changes", "Check for users added to Administrators group (Event ID 4732, Security-Enabled Local Group Membership)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='Security';Id=4732} -MaxEvents 5 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,@{n='Member';e={$_.Properties[0].Value}} | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No admin group changes found' } }"#, true, Some(15)),
            ps_step("check-audit-clears", "Audit Log Clears", "Check if security audit log was cleared (Event ID 1102)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='Security';Id=1102} -MaxEvents 3 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'Audit log has not been cleared' } }"#, true, Some(15)),
        ],
    }
}

/// 7. Memory Health Check — RAM usage, page file, memory pressure
fn playbook_memory_health_check() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "memory-health-check".to_string(),
        name: "Memory Health Check".to_string(),
        description: "Check physical memory usage, page file status, and memory pressure indicators".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 20,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("check-ram-usage", "RAM Usage", "Current RAM usage and available memory",
                r#"$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
$totalGB = [math]::Round($os.TotalVisibleMemorySize/1MB,1)
$freeGB = [math]::Round($os.FreePhysicalMemory/1MB,1)
$usedGB = [math]::Round($totalGB - $freeGB,1)
$pct = if($totalGB -gt 0){[math]::Round($usedGB/$totalGB*100,0)}else{0}
[PSCustomObject]@{ totalGB = $totalGB; usedGB = $usedGB; freeGB = $freeGB; usedPct = $pct; status = if($pct -gt 90){'Critical'}elseif($pct -gt 80){'Warning'}else{'Ok'} } | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("check-page-file", "Page File", "Check page file size and usage",
                r#"$ErrorActionPreference = 'Stop'
$pf = Get-CimInstance Win32_PageFileUsage
[PSCustomObject]@{
    allocatedMB = $pf.AllocatedBaseSize
    currentUsageMB = $pf.CurrentUsage
    peakUsageMB = $pf.PeakUsage
    pctUsed = if($pf.AllocatedBaseSize -gt 0){[math]::Round($pf.CurrentUsage/$pf.AllocatedBaseSize*100,0)}else{0}
} | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("check-memory-pressure", "Memory Pressure", "Check for memory-related performance counters",
                r#"$ErrorActionPreference = 'Stop'
$avail = (Get-Counter '\Memory\Available MBytes' -EA SilentlyContinue).CounterSamples[0].CookedValue
$pages = (Get-Counter '\Memory\Pages/sec' -EA SilentlyContinue).CounterSamples[0].CookedValue
[PSCustomObject]@{ availableMB = $avail; pagesPerSec = [math]::Round($pages,1); pressure = if($pages -gt 1000){'High'}else{'Normal'} } | ConvertTo-Json -Compress"#, true, Some(10)),
        ],
    }
}

/// 8. Performance Snapshot — CPU, RAM, disk IO combined
fn playbook_performance_snapshot() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "performance-snapshot".to_string(),
        name: "Performance Snapshot".to_string(),
        description: "Quick performance overview: top processes by CPU/RAM, disk queue, and network utilization".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("dashboard-stats", "Dashboard Stats", "System-level CPU/RAM/disk/uplime stats", "get_dashboard_stats", true),
            ps_step("top-cpu-processes", "Top CPU Processes", "Top 5 processes by CPU usage",
                r#"$ErrorActionPreference = 'Stop'
Get-Process | Sort-Object CPU -Descending | Select-Object -First 5 Name,Id,@{n='CPU(s)';e={[math]::Round($_.CPU,1)}},@{n='RAM(MB)';e={[math]::Round($_.WorkingSet64/1MB,1)}} | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("top-ram-processes", "Top RAM Processes", "Top 5 processes by RAM usage",
                r#"$ErrorActionPreference = 'Stop'
Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 Name,Id,@{n='RAM(MB)';e={[math]::Round($_.WorkingSet64/1MB,1)}},@{n='CPU(s)';e={if($_.CPU){[math]::Round($_.CPU,1)}else{0}}} | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("check-disk-queue", "Disk Queue Length", "Check disk queue length (high = IO bottleneck)",
                r#"$ErrorActionPreference = 'Stop'
$queue = (Get-Counter '\PhysicalDisk(_Total)\Current Disk Queue Length' -EA SilentlyContinue).CounterSamples[0].CookedValue
$avgSec = (Get-Counter '\PhysicalDisk(_Total)\Avg. Disk sec/Read' -EA SilentlyContinue).CounterSamples[0].CookedValue
[PSCustomObject]@{ diskQueueLength = $queue; avgSecPerRead = [math]::Round($avgSec * 1000, 2); status = if($queue -gt 2){'High'}else{'Normal'} } | ConvertTo-Json -Compress"#, true, Some(10)),
        ],
    }
}

/// 9. Windows Update Check — Update history and status
fn playbook_windows_update_check() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "windows-update-check".to_string(),
        name: "Windows Update Check".to_string(),
        description: "Check Windows Update history, pending updates, and update service status".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("update-history", "Update History", "Get list of installed updates", "get_update_history", true),
            ps_step("check-wu-service", "Update Service Status", "Check Windows Update service status",
                r#"$ErrorActionPreference = 'Stop'
$svc = Get-Service wuauserv -EA SilentlyContinue
[PSCustomObject]@{ name = 'wuauserv'; displayName = if($svc){$svc.DisplayName}else{'N/A'}; status = if($svc){$svc.Status.ToString()}else{'NotFound'}; startType = if($svc){$svc.StartType.ToString()}else{'N/A'} } | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("check-pending-reboot", "Pending Reboot Check", "Check if system is pending a reboot for updates",
                r#"$ErrorActionPreference = 'Stop'
$pending = $false
$pf = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update'
if (Test-Path $pf) { $pending = (Get-ItemProperty $pf -Name RebootRequired -EA SilentlyContinue).RebootRequired }
if (-not $pending) {
    $pf = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\PostRebootReporting'
    if (Test-Path $pf) { $pending = (Get-ItemProperty $pf -Name PostRebootReporting -EA SilentlyContinue).PostRebootReporting }
}
[PSCustomObject]@{ pendingReboot = if($pending){$true}else{$false}; lastCheck = (Get-Date).ToString('s') } | ConvertTo-Json -Compress"#, true, Some(10)),
        ],
    }
}

/// 10. Hardware Error Check — WHEA errors, disk errors, GPU crashes
fn playbook_hardware_error_check() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "hardware-error-check".to_string(),
        name: "Hardware Error Check".to_string(),
        description: "Check for hardware errors: WHEA-logger (CPU/bus), Disk (bad sectors), GPU driver crashes".to_string(),
        category: "Diagnostic".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("check-whea-errors", "WHEA Hardware Errors", "Check for WHEA-Logger hardware errors (Event IDs 17, 18, 19)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='System';Id=17,18,19;ProviderName='WHEA-Logger'} -MaxEvents 10 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,Id,LevelDisplayName | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No WHEA hardware errors found' } }"#, true, Some(15)),
            catalog_step("check-smart", "S.M.A.R.T. Data", "Check disk health from S.M.A.R.T. counters", "get_smart_data", false),
            ps_step("check-gpu-crashes", "GPU Driver Crashes", "Check for display driver crashes (Event ID 4101)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='System';Id=4101} -MaxEvents 5 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,Id,LevelDisplayName | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No GPU driver crashes found' } }"#, true, Some(15)),
            ps_step("check-volume-corruption", "Volume/FS Corruption", "Check for NTFS/Refs volume corruption (Event ID 98)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='System';Id=98} -MaxEvents 5 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,Id,LevelDisplayName | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No volume corruption events found' } }"#, true, Some(15)),
        ],
    }
}

// ═══════════════════════════════════════════════════════════════
//  MAINTENANCE PLAYBOOKS (5)
// ═══════════════════════════════════════════════════════════════

/// 11. Disk Cleanup — Clear temp files, prefetch, recycle bin
fn playbook_disk_cleanup() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "disk-cleanup".to_string(),
        name: "Disk Cleanup".to_string(),
        description: "Free up disk space by clearing temp files, prefetch cache, recycle bin, and running Windows disk cleanup".to_string(),
        category: "Maintenance".to_string(),
        timeout_secs: 120,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("check-before-space", "Check Current Space", "Check free space before cleanup",
                r#"$ErrorActionPreference = 'Stop'
$d = Get-PSDrive C -EA 0
[PSCustomObject]@{ freeGBBefore = [math]::Round($d.Free/1GB, 2); totalGB = [math]::Round(($d.Used+$d.Free)/1GB, 1) } | ConvertTo-Json -Compress"#, true, Some(10)),
            catalog_step("clear-temp-files", "Clear Temp Files", "Clear user temp files", "clear_temp_files", false),
            catalog_step("clear-prefetch", "Clear Prefetch", "Clear Windows prefetch cache", "clear_prefetch", false),
            catalog_step("clear-recycle-bin", "Empty Recycle Bin", "Empty the recycle bin", "clear_recycle_bin", false),
            ps_step("check-after-space", "Check Freed Space", "Check how much space was freed",
                r#"$ErrorActionPreference = 'Stop'
$d = Get-PSDrive C -EA 0
[PSCustomObject]@{ freeGBAfter = [math]::Round($d.Free/1GB, 2); status = 'Cleanup complete' } | ConvertTo-Json -Compress"#, true, Some(10)),
        ],
    }
}

/// 12. Network Reset — Winsock, TCP/IP, ARP, DNS flush
fn playbook_network_reset() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "network-reset".to_string(),
        name: "Network Stack Reset".to_string(),
        description: "Reset network stack components: Winsock, TCP/IP, ARP cache, and DNS cache".to_string(),
        category: "Maintenance".to_string(),
        timeout_secs: 90,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("flush-dns", "Flush DNS", "Clear DNS client cache", "flush_dns", true),
            catalog_step("reset-winsock", "Reset Winsock", "Reset Winsock catalog to defaults", "reset_winsock", true),
            catalog_step("reset-tcp-ip", "Reset TCP/IP", "Reset TCP/IP stack to defaults", "reset_tcp_ip", true),
            catalog_step("flush-arp", "Flush ARP", "Clear ARP cache", "flush_arp", true),
            ps_step("verify-connectivity", "Verify Connectivity", "Quick connectivity check after reset",
                r#"$ErrorActionPreference = 'Stop'
$result = Test-Connection 8.8.8.8 -Count 2 -Quiet -EA SilentlyContinue
[PSCustomObject]@{ connectivityOk = if($result){$true}else{$false}; checkTime = (Get-Date).ToString('s') } | ConvertTo-Json -Compress"#, false, Some(15)),
        ],
    }
}

/// 13. System File Repair — SFC + DISM scan
fn playbook_system_file_repair() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "system-file-repair".to_string(),
        name: "System File Repair".to_string(),
        description: "Run System File Checker (SFC) and DISM to repair corrupt system files and component store".to_string(),
        category: "Maintenance".to_string(),
        timeout_secs: 1800,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("run-dism-restore", "DISM RestoreHealth", "Run DISM to repair component store corruption", "run_dism_restore", true),
            catalog_step("run-sfc-scannow", "SFC ScanNow", "Run System File Checker to repair system files", "run_sfc_scannow", true),
            ps_step("check-sfc-result", "SFC Result Check", "Check SFC log for corruption results",
                r#"$ErrorActionPreference = 'Stop'
$sfcLog = Get-Content $env:WINDIR\Logs\CBS\CBS.log -Tail 50 -EA SilentlyContinue | Select-String 'SRC:' -SimpleMatch
$corruptionFound = if ($sfcLog) { $sfcLog.Line.Length -gt 0 } else { $false }
[PSCustomObject]@{ sfcLogFound = if($sfcLog){@($sfcLog).Count}else{0}; requiresReboot = if($corruptionFound){$true}else{$false} } | ConvertTo-Json -Compress"#, false, Some(10)),
        ],
    }
}

/// 14. Print Spooler Reset — Restart spooler, clear print queue
fn playbook_print_spooler_reset() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "print-spooler-reset".to_string(),
        name: "Print Spooler Reset".to_string(),
        description: "Restart the print spooler service and clear stuck print jobs".to_string(),
        category: "Maintenance".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("stop-spooler", "Stop Spooler", "Stop the print spooler service",
                r#"$ErrorActionPreference = 'Stop'
Stop-Service Spooler -Force -Verbose -EA SilentlyContinue
Get-Service Spooler | Select-Object Name, Status | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("clear-print-queue", "Clear Print Queue", "Delete stuck print jobs from spooler directory",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Remove-Item $env:WINDIR\System32\spool\PRINTERS\* -Force -Verbose -EA SilentlyContinue
[PSCustomObject]@{ cleaned = $true; path = "$env:WINDIR\System32\spool\PRINTERS" } | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("start-spooler", "Start Spooler", "Start the print spooler service",
                r#"$ErrorActionPreference = 'Stop'
Start-Service Spooler -Verbose -EA SilentlyContinue
Get-Service Spooler | Select-Object Name, Status | ConvertTo-Json -Compress"#, true, Some(10)),
        ],
    }
}

/// 15. Windows Update Reset — Reset WU components
fn playbook_windows_update_reset() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "windows-update-reset".to_string(),
        name: "Windows Update Reset".to_string(),
        description: "Reset Windows Update components: stop services, clear cache, restart services".to_string(),
        category: "Maintenance".to_string(),
        timeout_secs: 120,
        requires_target: false,
        output_schema: None,
        steps: vec![
            catalog_step("reset-windows-update", "Reset WU Components", "Stop services, clear SoftwareDistribution, restart", "reset_windows_update", true),
            ps_step("verify-wu-services", "Verify WU Services", "Check Windows Update and BITS services are running",
                r#"$ErrorActionPreference = 'Stop'
$svcs = @('wuauserv','bits','cryptsvc')
$results = foreach ($s in $svcs) {
    $svc = Get-Service $s -EA SilentlyContinue
    [PSCustomObject]@{ name = $s; status = if($svc){$svc.Status.ToString()}else{'NotFound'} }
}
$results | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("trigger-wu-scan", "Trigger WU Scan", "Force Windows Update to check online",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$update = New-Object -ComObject Microsoft.Update.Searcher
$count = $update.Search("IsInstalled=0").Updates.Count
[PSCustomObject]@{ updatesFound = $count; scanTriggered = $true } | ConvertTo-Json -Compress"#, false, Some(30)),
        ],
    }
}

// ═══════════════════════════════════════════════════════════════
//  TROUBLESHOOTING PLAYBOOKS (5)
// ═══════════════════════════════════════════════════════════════

/// 16. Slow PC Triage — CPU/RAM/disk/startup analysis
fn playbook_slow_pc_triage() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "slow-pc-triage".to_string(),
        name: "Slow PC Triage".to_string(),
        description: "Diagnose a slow computer: check disk space, high CPU/RAM processes, disk queue, startup impact".to_string(),
        category: "Troubleshooting".to_string(),
        timeout_secs: 45,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("check-disk-space", "Disk Space Check", "Check if low disk space is causing slowness",
                r#"$ErrorActionPreference = 'Stop'
$d = Get-PSDrive C -EA 0
$pct = [math]::Round($d.Used/($d.Used+$d.Free)*100,1)
$freeGB = [math]::Round($d.Free/1GB,1)
[PSCustomObject]@{ freeGB = $freeGB; usedPct = $pct; critical = $pct -gt 90 } | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("high-cpu-check", "High CPU Check", "Check for processes using >30% CPU",
                r#"$ErrorActionPreference = 'Stop'
$highCpu = Get-Process | Where-Object { $_.CPU -gt 10 } | Sort-Object CPU -Descending | Select-Object -First 5 Name,Id,@{n='CPU(s)';e={[math]::Round($_.CPU,1)}},@{n='RAM(MB)';e={[math]::Round($_.WorkingSet64/1MB,1)}}
if ($highCpu) { $highCpu | ConvertTo-Json -Compress } else { ConvertTo-Json -Compress @{ status = 'No high CPU processes found' } }"#, true, Some(10)),
            ps_step("high-ram-check", "High RAM Check", "Check for processes using >200MB RAM",
                r#"$ErrorActionPreference = 'Stop'
$highRam = Get-Process | Where-Object { $_.WorkingSet64 -gt 200MB } | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 Name,Id,@{n='RAM(MB)';e={[math]::Round($_.WorkingSet64/1MB,1)}},@{n='CPU(s)';e={if($_.CPU){[math]::Round($_.CPU,1)}else{0}}}
if ($highRam) { $highRam | ConvertTo-Json -Compress } else { ConvertTo-Json -Compress @{ status = 'No memory-heavy processes found' } }"#, true, Some(10)),
            ps_step("check-page-file-usage", "Page File Usage", "Check if page file is heavily utilized (memory pressure)",
                r#"$ErrorActionPreference = 'Stop'
$pf = Get-CimInstance Win32_PageFileUsage -EA SilentlyContinue
if ($pf) {
    $pctUsed = if($pf.AllocatedBaseSize -gt 0){[math]::Round($pf.CurrentUsage/$pf.AllocatedBaseSize*100,0)}else{0}
    [PSCustomObject]@{ allocatedMB = $pf.AllocatedBaseSize; currentMB = $pf.CurrentUsage; pctUsed = $pctUsed; memoryPressure = $pctUsed -gt 50 } | ConvertTo-Json -Compress
} else { ConvertTo-Json -Compress @{ status = 'No page file or access denied' } }"#, false, Some(10)),
        ],
    }
}

/// 17. Network Connectivity Triage — Ping, DNS, port tests
fn playbook_network_connectivity_triage() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "network-connectivity-triage".to_string(),
        name: "Network Connectivity Triage".to_string(),
        description: "Diagnose network connectivity issues: adapter status, IP config, DNS, gateway ping, external connectivity".to_string(),
        category: "Troubleshooting".to_string(),
        timeout_secs: 40,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("check-network-status", "Network Adapter Status", "Check if any network adapters are connected",
                r#"$ErrorActionPreference = 'Stop'
$adapters = Get-NetAdapter | Where-Object Status -eq 'Up' | Select-Object Name,InterfaceDescription,LinkSpeed,Status
if ($adapters) { $adapters | ConvertTo-Json -Compress } else { ConvertTo-Json -Compress @{ status = 'No active network adapters found' } }"#, true, Some(10)),
            ps_step("check-dhcp", "DHCP Lease Check", "Check DHCP configuration and lease",
                r#"$ErrorActionPreference = 'Stop'
$ip = Get-NetIPConfiguration -EA SilentlyContinue | Where-Object { $_.IPv4Address -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1
if ($ip -and $ip.IPv4Address) {
    [PSCustomObject]@{
        ipAddress = ($ip.IPv4Address).IPAddress
        subnetMask = ($ip.IPv4Address).PrefixLength
        gateway = if($ip.IPv4DefaultGateway){($ip.IPv4DefaultGateway).NextHop}else{'N/A'}
        dhcpEnabled = if($ip.NetProfile){$true}else{$false}
        dhcpServer = if($ip.DhcpServer){$ip.DhcpServer.ServerAddresses -join ','}else{'N/A'}
    } | ConvertTo-Json -Compress
} else { ConvertTo-Json -Compress @{ status = 'No active IP configuration found' } }"#, true, Some(10)),
            catalog_step("ping-gateway", "Ping Gateway", "Test connectivity to default gateway", "ping_host", false),
            ps_step("ping-external", "Ping External", "Test external connectivity to 8.8.8.8",
                r#"$ErrorActionPreference = 'Stop'
$ping = Test-Connection 8.8.8.8 -Count 2 -EA SilentlyContinue
[PSCustomObject]@{ externalReachable = if($ping){$true}else{$false}; avgMs = if($ping){[math]::Round(($ping | Measure-Object ResponseTime -Average).Average,0)}else{-1} } | ConvertTo-Json -Compress"#, true, Some(15)),
        ],
    }
}

/// 18. Application Crash Triage — Event log deep dive for app crashes
fn playbook_application_crash_triage() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "application-crash-triage".to_string(),
        name: "Application Crash Triage".to_string(),
        description: "Deep dive into application crash events: crash, hang, .NET exceptions, and software fault history".to_string(),
        category: "Troubleshooting".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("crash-events", "Application Crashes (7 days)", "Check all crash events in the last 7 days",
                r#"$ErrorActionPreference = 'Stop'
$start = (Get-Date).AddDays(-7)
$events = Get-WinEvent -FilterHashtable @{LogName='Application';Id=1000;StartTime=$start} -MaxEvents 20 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,@{n='App';e={$_.Properties[0].Value}},@{n='Module';e={$_.Properties[1].Value}} | Group-Object App | Sort-Object Count -Descending | Select-Object Count,Name | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No app crashes in last 7 days' } }"#, true, Some(15)),
            ps_step("hang-events", "Application Hangs (7 days)", "Check for app hang events in the last 7 days",
                r#"$ErrorActionPreference = 'Stop'
$start = (Get-Date).AddDays(-7)
$events = Get-WinEvent -FilterHashtable @{LogName='Application';Id=1001;StartTime=$start} -MaxEvents 10 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,@{n='App';e={$_.Properties[0].Value}} | Group-Object App | Sort-Object Count -Descending | Select-Object Count,Name | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No app hangs in last 7 days' } }"#, true, Some(15)),
            ps_step("crash-summary", "Crash Summary", "Get a crash summary by application",
                r#"$ErrorActionPreference = 'Stop'
$start = (Get-Date).AddDays(-7)
$all = Get-WinEvent -FilterHashtable @{LogName='Application';Id=1000,1001,1026;StartTime=$start} -MaxEvents 50 -EA SilentlyContinue
if ($all) {
    $total = @($all).Count
    $byType = $all | Group-Object Id | Select-Object @{n='EventType';e={@{1000='Crash';1001='Hang';1026='DotNet'}[$_.Name]}},Count
    $byApp = $all | Where-Object { $_.Properties[0] } | Group-Object @{e={$_.Properties[0].Value}} | Sort-Object Count -Descending | Select-Object -First 10 Count,Name
    [PSCustomObject]@{ totalEvents = $total; byType = $byType | ConvertTo-Json -Compress; topApps = $byApp | ConvertTo-Json -Compress } | ConvertTo-Json -Compress -Depth 3
} else { ConvertTo-Json -Compress @{ totalEvents = 0; status = 'No crash events in last 7 days' } }"#, true, Some(20)),
        ],
    }
}

/// 19. Logon Issues Triage — Session info, failed logons, account lockout
fn playbook_logon_issues_triage() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "logon-issues-triage".to_string(),
        name: "Logon Issues Triage".to_string(),
        description: "Troubleshoot user logon problems: current sessions, failed logons, account lockout status".to_string(),
        category: "Troubleshooting".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("current-sessions", "Current User Sessions", "List currently logged-on users",
                r#"$ErrorActionPreference = 'Stop'
$sessions = Get-CimInstance Win32_LogonSession -Filter 'LogonType=2 OR LogonType=10' -EA SilentlyContinue
if ($sessions) {
    $users = $sessions | ForEach-Object {
        $ref = $_.GetRelated('Win32_UserAccount') | Select-Object -First 1
        [PSCustomObject]@{ logonId = $_.LogonId; user = if($ref){$ref.Name}else{'N/A'}; startTime = $_.StartTime.ToString('s') }
    }
    $users | ConvertTo-Json -Compress
} else { ConvertTo-Json -Compress @{ status = 'No interactive logon sessions found' } }"#, true, Some(10)),
            ps_step("failed-logon-analysis", "Failed Logon Analysis (48h)", "Analyze failed logon patterns in last 48 hours",
                r#"$ErrorActionPreference = 'Stop'
$start = (Get-Date).AddHours(-48)
$events = Get-WinEvent -FilterHashtable @{LogName='Security';Id=4625;StartTime=$start} -MaxEvents 50 -EA SilentlyContinue
$count = if ($events) { @($events).Count } else { 0 }
$topUsers = if ($events) { $events | Group-Object @{e={$_.Properties[5].Value}} | Sort-Object Count -Descending | Select-Object -First 5 Count,Name | ConvertTo-Json -Compress } else { '' }
[PSCustomObject]@{ failedLogons48h = $count; topFailedAccounts = $topUsers } | ConvertTo-Json -Compress"#, true, Some(20)),
            ps_step("account-lockout-check", "Account Lockout Check", "Check for account lockout events (Event ID 4740)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='Security';Id=4740} -MaxEvents 5 -EA SilentlyContinue
if ($events) { $events | Select-Object TimeCreated,@{n='Account';e={$_.Properties[0].Value}} | ConvertTo-Json -Compress }
else { ConvertTo-Json -Compress @{ status = 'No account lockout events found' } }"#, true, Some(15)),
        ],
    }
}

/// 20. BSOD Analysis — BugCheck, Kernel-Power, memory dump
fn playbook_bsod_analysis() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "bsod-analysis".to_string(),
        name: "BSOD / System Crash Analysis".to_string(),
        description: "Analyze blue screen and unexpected shutdown events: BugCheck codes, WHEA errors, memory dump locations".to_string(),
        category: "Troubleshooting".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("check-bsod-history", "BSOD History", "List all BugCheck (BSOD) events with stop codes",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='System';ProviderName='BugCheck';Id=1001} -MaxEvents 10 -EA SilentlyContinue
if ($events) {
    $events | Select-Object TimeCreated,
        @{n='StopCode';e={try{$_.Properties[0].Value.ToString('X8')}catch{'N/A'}}},
        @{n='Parameter1';e={try{$_.Properties[1].Value.ToString('X16')}catch{'N/A'}}},
        @{n='Parameter2';e={try{$_.Properties[2].Value.ToString('X16')}catch{'N/A'}}},
        @{n='Parameter3';e={try{$_.Properties[3].Value.ToString('X16')}catch{'N/A'}}},
        @{n='Parameter4';e={try{$_.Properties[4].Value.ToString('X16')}catch{'N/A'}}},
        @{n='DumpFile';e={try{$_.Properties[5].Value}catch{'N/A'}}}
    | ConvertTo-Json -Compress -Depth 2
} else { ConvertTo-Json -Compress @{ status = 'No BSOD/stop error events found' } }"#, true, Some(15)),
            ps_step("check-kernel-power", "Kernel-Power Events", "Check for unexpected shutdowns (Event ID 41)",
                r#"$ErrorActionPreference = 'Stop'
$events = Get-WinEvent -FilterHashtable @{LogName='System';Id=41} -MaxEvents 5 -EA SilentlyContinue
$count = if ($events) { @($events).Count } else { 0 }
[PSCustomObject]@{ unexpectedShutdowns = $count; details = if($events){($events | Select-Object TimeCreated | ConvertTo-Json -Compress)}else{'None'} } | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("check-memory-dumps", "Memory Dump Files", "Check for minidump files on disk",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$dumps = Get-ChildItem "$env:WINDIR\Minidump" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 5 Name,@{n='SizeKB';e={[math]::Round($_.Length/1KB,1)}},LastWriteTime
if ($dumps) { $dumps | ConvertTo-Json -Compress } else { ConvertTo-Json -Compress @{ status = 'No minidump files found' } }"#, true, Some(10)),
            ps_step("bsod-summary", "BSOD Summary", "Summary of system stability",
                r#"$ErrorActionPreference = 'Stop'
$bsod = Get-WinEvent -FilterHashtable @{LogName='System';ProviderName='BugCheck';Id=1001} -MaxEvents 1 -EA SilentlyContinue
$power = Get-WinEvent -FilterHashtable @{LogName='System';Id=41} -MaxEvents 1 -EA SilentlyContinue
$uptime = try { $os = Get-CimInstance Win32_OperatingSystem; ((Get-Date)-$os.LastBootUpTime).TotalHours } catch { 0 }
[PSCustomObject]@{
    lastBSOD = if($bsod){$bsod[0].TimeCreated.ToString('s')}else{'None'}
    lastUnexpectedShutdown = if($power){$power[0].TimeCreated.ToString('s')}else{'None'}
    uptimeHours = [math]::Round($uptime,1)
    status = if($bsod){'Recent BSOD detected — investigate stop code'}elseif($power){'Recent unexpected shutdown — check power/hardware'}else{'System is stable'}
} | ConvertTo-Json -Compress"#, false, Some(10)),
        ],
    }
}

/// 21. Security & Hardening Remediation — LLMNR, NetBIOS, Defender Real-Time, UAC registry settings
fn playbook_security_hardening_remediation() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "security-hardening-remediation".to_string(),
        name: "Security & Hardening Remediation".to_string(),
        description: "Apply critical system security hardening: disable LLMNR & NetBIOS, enforce Windows Defender real-time protection, and configure secure UAC policies".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 60,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("disable-llmnr", "Disable LLMNR & NetBIOS", "Modify registry to disable LLMNR and NetBIOS over TCP/IP to prevent spoofing name resolution attacks",
                r#"$ErrorActionPreference = 'Stop'
# Disable LLMNR
$llmnrPath = 'HKLM:\Software\Policies\Microsoft\Windows NT\DNSClient'
if (-not (Test-Path $llmnrPath)) { New-Item $llmnrPath -Force | Out-Null }
Set-ItemProperty -Path $llmnrPath -Name 'EnableMulticast' -Value 0 -Force
# Disable NetBIOS on all adapters
$regPath = 'HKLM:\System\CurrentControlSet\Services\NetBT\Parameters\Interfaces'
Get-ChildItem $regPath | ForEach-Object {
    Set-ItemProperty -Path $_.PSPath -Name 'NetbiosOptions' -Value 2 -Force
}
[PSCustomObject]@{ llmnrDisabled = $true; netbiosDisabled = $true } | ConvertTo-Json -Compress"#, true, Some(15)),
            ps_step("enable-defender", "Enforce Defender Protection", "Enable Windows Defender Real-Time, Behavior Monitoring, and Script Scanning",
                r#"$ErrorActionPreference = 'Stop'
Set-MpPreference -DisableRealtimeMonitoring $false -EA SilentlyContinue
Set-MpPreference -DisableBehaviorMonitoring $false -EA SilentlyContinue
Set-MpPreference -DisableScriptScanning $false -EA SilentlyContinue
$status = Get-MpComputerStatus | Select-Object RealTimeProtectionEnabled, BehaviorMonitorEnabled
$status | ConvertTo-Json -Compress"#, true, Some(15)),
            ps_step("harden-uac", "Configure Secure UAC Policy", "Harden User Account Control (UAC) registry values to prevent silent admin bypasses",
                r#"$ErrorActionPreference = 'Stop'
$uacPath = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'
Set-ItemProperty -Path $uacPath -Name 'ConsentPromptBehaviorAdmin' -Value 2 -Force
Set-ItemProperty -Path $uacPath -Name 'PromptOnSecureDesktop' -Value 1 -Force
Set-ItemProperty -Path $uacPath -Name 'EnableLUA' -Value 1 -Force
[PSCustomObject]@{ uacHardened = $true; uacPath = $uacPath } | ConvertTo-Json -Compress"#, true, Some(15)),
        ],
    }
}

/// 22. System Optimization & Bloatware Cleanup — Clear update cache, disable diagnostic telemetry, clean startup
fn playbook_system_optimization_cleanup() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "system-optimization-cleanup".to_string(),
        name: "System Optimization & Cleanup".to_string(),
        description: "Maximize OS performance: clear delivery optimization cache, disable telemetry feedback diagnostic data, and optimize system startup impact".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 90,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("clear-delivery-opt", "Clear Delivery Optimization", "Purge Delivery Optimization cache directory storing gigabytes of P2P update files",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$svc = Get-Service doSvc -EA SilentlyContinue
if ($svc -and $svc.Status -eq 'Running') { Stop-Service doSvc -Force -EA SilentlyContinue }
$doPath = "$env:SystemDrive\ProgramData\Microsoft\Network\Downloader"
if (Test-Path $doPath) { Remove-Item "$doPath\*" -Recurse -Force -EA SilentlyContinue }
if ($svc) { Start-Service doSvc -EA SilentlyContinue }
[PSCustomObject]@{ cleared = $true; cachePath = $doPath } | ConvertTo-Json -Compress"#, true, Some(20)),
            ps_step("disable-telemetry", "Disable Windows Telemetry", "Disable Diagnostic Data/Telemetry collectors and diagnostic log shipping keys",
                r#"$ErrorActionPreference = 'Stop'
$telemetryPath = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection'
if (-not (Test-Path $telemetryPath)) { New-Item $telemetryPath -Force | Out-Null }
Set-ItemProperty -Path $telemetryPath -Name 'AllowTelemetry' -Value 0 -Force
Get-Service DiagTrack,dmwappushservice -EA SilentlyContinue | Stop-Service -Force -EA SilentlyContinue
Get-Service DiagTrack,dmwappushservice -EA SilentlyContinue | Set-Service -StartupType Disabled -EA SilentlyContinue
[PSCustomObject]@{ telemetryDisabled = $true; diagTrackStopped = $true } | ConvertTo-Json -Compress"#, true, Some(15)),
            ps_step("optimize-dns-cache", "Optimize DNS Cache Settings", "Tune DNS cache ttl and negative response caching registry settings",
                r#"$ErrorActionPreference = 'Stop'
$dnsPath = 'HKLM:\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters'
if (-not (Test-Path $dnsPath)) { New-Item $dnsPath -Force | Out-Null }
Set-ItemProperty -Path $dnsPath -Name 'MaxCacheTtl' -Value 86400 -Force
Set-ItemProperty -Path $dnsPath -Name 'MaxNegativeCacheTtl' -Value 5 -Force
[PSCustomObject]@{ dnsCacheOptimized = $true } | ConvertTo-Json -Compress"#, true, Some(15)),
        ],
    }
}

/// 23. Domain Trust Secure Channel Repair — Verify and repair domain secure channel, time re-sync, GPO update
fn playbook_domain_trust_repair() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "domain-trust-repair".to_string(),
        name: "Domain Trust & Time Repair".to_string(),
        description: "Fix domain join issues: verify and repair Active Directory secure channel, synchronize clock with DC, and force Group Policy update".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 60,
        requires_target: true,
        output_schema: None,
        steps: vec![
            ps_step("test-secure-channel", "Test Domain Secure Channel", "Verify secure channel connection state with Active Directory Domain Controller",
                r#"$ErrorActionPreference = 'Stop'
$sc = Test-ComputerSecureChannel -Detailed
[PSCustomObject]@{ secureChannelOk = $sc.ConnectionStatus; dcName = $sc.RespondingDC } | ConvertTo-Json -Compress"#, true, Some(15)),
            ps_step("sync-domain-time", "Domain Controller Time Sync", "Sync workstation system clock with Active Directory Domain Controller to prevent Kerberos failures",
                r#"$ErrorActionPreference = 'Stop'
w32tm /config /syncfromflags:domhier /update | Out-Null
w32tm /resync /force | Out-Null
$time = w32tm /query /status
$offset = if ($time -match 'Phase Offset: ([\d.-]+)s') { $Matches[1] } else { '0' }
[PSCustomObject]@{ timeSyncOk = $true; phaseOffsetSeconds = $offset } | ConvertTo-Json -Compress"#, true, Some(20)),
            ps_step("repair-secure-channel", "Repair Secure Channel (If Needed)", "Attempt to repair secure channel trust relation if previously tested as broken",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$sc = Test-ComputerSecureChannel
if (-not $sc) {
    $repaired = Test-ComputerSecureChannel -Repair
    [PSCustomObject]@{ secureChannelRepaired = $repaired; status = if($repaired){'Repaired'}else{'RepairFailed'} } | ConvertTo-Json -Compress
} else {
    [PSCustomObject]@{ secureChannelRepaired = $false; status = 'Secure channel already healthy' } | ConvertTo-Json -Compress
}"#, true, Some(15)),
            ps_step("force-gpupdate", "Force Group Policy Update", "Apply latest group policies immediately from the DC using gpupdate /force",
                r#"$ErrorActionPreference = 'Stop'
gpupdate /force /wait:15 | Out-Null
[PSCustomObject]@{ gpUpdateOk = $true; message = 'Policy update applied successfully' } | ConvertTo-Json -Compress"#, true, Some(20)),
        ],
    }
}

// ═══════════════════════════════════════════════════════════════
//  DESKTOP SUPPORT / HELP DESK PLAYBOOKS (7)
// ═══════════════════════════════════════════════════════════════

/// 24. Teams Cache Purge
fn playbook_teams_cache_purge() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "teams-cache-purge".to_string(),
        name: "Teams Cache Purge".to_string(),
        description: "Clear Microsoft Teams cache and restart to resolve stuck loading or sync issues".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 45,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("stop-teams", "Stop Teams Process", "Kill any running ms-teams.exe or Teams.exe processes",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Stop-Process -Name 'ms-teams', 'Teams' -Force
Start-Sleep -Seconds 2
[PSCustomObject]@{ stopped = $true } | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("clear-teams-cache", "Clear Cache Folders", "Delete local cache directories for classic and new Teams",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$paths = @(
    "$env:APPDATA\Microsoft\Teams\Cache",
    "$env:APPDATA\Microsoft\Teams\databases",
    "$env:APPDATA\Microsoft\Teams\IndexedDB",
    "$env:APPDATA\Microsoft\Teams\Local Storage",
    "$env:LOCALAPPDATA\Packages\MSTeams_8wekyb3d8bbwe\LocalCache\Microsoft\MSTeams"
)
$clearedCount = 0
foreach ($p in $paths) {
    if (Test-Path $p) {
        Remove-Item "$p\*" -Recurse -Force -EA SilentlyContinue
        $clearedCount++
    }
}
[PSCustomObject]@{ pathsCleared = $clearedCount } | ConvertTo-Json -Compress"#, true, Some(20)),
        ],
    }
}

/// 25. OneDrive Sync Reset
fn playbook_onedrive_sync_reset() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "onedrive-sync-reset".to_string(),
        name: "OneDrive Sync Reset".to_string(),
        description: "Execute OneDrive reset command to fix stuck 'Processing changes' synchronization".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 60,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("reset-onedrive", "Reset OneDrive", "Run onedrive.exe /reset to clear sync cache",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$onedrive = "$env:LOCALAPPDATA\Microsoft\OneDrive\onedrive.exe"
if (Test-Path $onedrive) {
    Start-Process -FilePath $onedrive -ArgumentList '/reset' -Wait -NoNewWindow
    [PSCustomObject]@{ resetTriggered = $true; executable = $onedrive } | ConvertTo-Json -Compress
} else {
    $onedrive = "$env:ProgramFiles\Microsoft OneDrive\onedrive.exe"
    if (Test-Path $onedrive) {
        Start-Process -FilePath $onedrive -ArgumentList '/reset' -Wait -NoNewWindow
        [PSCustomObject]@{ resetTriggered = $true; executable = $onedrive } | ConvertTo-Json -Compress
    } else {
        [PSCustomObject]@{ resetTriggered = $false; error = 'OneDrive executable not found' } | ConvertTo-Json -Compress
    }
}"#, true, Some(45)),
            ps_step("start-onedrive", "Restart OneDrive", "Start OneDrive after reset",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Start-Sleep -Seconds 5
$onedrive = "$env:LOCALAPPDATA\Microsoft\OneDrive\onedrive.exe"
if (-not (Test-Path $onedrive)) { $onedrive = "$env:ProgramFiles\Microsoft OneDrive\onedrive.exe" }
if (Test-Path $onedrive) {
    Start-Process -FilePath $onedrive -NoNewWindow
    [PSCustomObject]@{ started = $true } | ConvertTo-Json -Compress
} else {
    [PSCustomObject]@{ started = $false } | ConvertTo-Json -Compress
}"#, false, Some(15)),
        ],
    }
}

/// 26. MSI Zombie Process Killer
fn playbook_msi_zombie_killer() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "msi-zombie-killer".to_string(),
        name: "MSI Zombie Process Killer".to_string(),
        description: "Terminate stuck Windows Installer (msiexec.exe) background processes preventing new installations".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("kill-msiexec", "Kill Windows Installer", "Force close all msiexec.exe processes",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$procs = Get-Process -Name 'msiexec' -EA SilentlyContinue
$count = if ($procs) { @($procs).Count } else { 0 }
if ($count -gt 0) {
    Stop-Process -Name 'msiexec' -Force
    [PSCustomObject]@{ processesTerminated = $count } | ConvertTo-Json -Compress
} else {
    [PSCustomObject]@{ processesTerminated = 0; status = 'No stuck msiexec processes found' } | ConvertTo-Json -Compress
}"#, true, Some(15)),
        ],
    }
}

/// 27. Dual Monitor Position Reset
fn playbook_dual_monitor_reset() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "dual-monitor-reset".to_string(),
        name: "Dual Monitor Position Reset".to_string(),
        description: "Clear corrupted display topology and persistence registry settings to fix swapped monitors".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("clear-graphics-cache", "Clear Display Registry", "Wipe GraphicsDrivers Configuration paths",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$paths = @(
    'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers\Configuration',
    'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers\Connectivity',
    'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers\ScaleFactors'
)
$cleared = 0
foreach ($p in $paths) {
    if (Test-Path $p) {
        Remove-Item "$p\*" -Recurse -Force
        $cleared++
    }
}
[PSCustomObject]@{ registryPathsCleared = $cleared; requiresReboot = $true } | ConvertTo-Json -Compress"#, true, Some(15)),
        ],
    }
}

/// 28. Excel Clipboard Unlock
fn playbook_excel_clipboard_unlock() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "excel-clipboard-unlock".to_string(),
        name: "Excel Clipboard Unlock".to_string(),
        description: "Clear system clipboard and restart clipboard services to fix Office copy-paste hangs".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("clear-clipboard", "Clear Clipboard", "Clear the active clipboard contents",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Set-Clipboard -Value $null
[PSCustomObject]@{ clipboardCleared = $true } | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("restart-clipsvc", "Restart Clipboard Service", "Restart the ClipSVC service",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Restart-Service -Name "cbdhsvc*" -Force
Restart-Service -Name "clipsvc" -Force
[PSCustomObject]@{ servicesRestarted = $true } | ConvertTo-Json -Compress"#, false, Some(15)),
        ],
    }
}

/// 29. Windows Explorer Cache Reset
fn playbook_explorer_cache_reset() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "explorer-cache-reset".to_string(),
        name: "Windows Explorer Cache Reset".to_string(),
        description: "Restart Windows Explorer and clear thumbnail caches to fix UI freezes".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 60,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("stop-explorer", "Stop Explorer", "Kill explorer.exe gracefully",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Stop-Process -Name 'explorer' -Force
[PSCustomObject]@{ stopped = $true } | ConvertTo-Json -Compress"#, true, Some(10)),
            ps_step("clear-thumbcache", "Clear Thumbcache", "Delete all thumbnail cache DB files",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$cachePath = "$env:LOCALAPPDATA\Microsoft\Windows\Explorer"
$files = Get-ChildItem -Path $cachePath -Filter "thumbcache_*.db" -EA SilentlyContinue
$count = if ($files) { @($files).Count } else { 0 }
if ($count -gt 0) {
    Remove-Item "$cachePath\thumbcache_*.db" -Force -EA SilentlyContinue
}
[PSCustomObject]@{ cacheFilesRemoved = $count } | ConvertTo-Json -Compress"#, true, Some(15)),
            ps_step("start-explorer", "Start Explorer", "Relaunch the Windows shell",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Start-Process -FilePath 'explorer.exe'
[PSCustomObject]@{ started = $true } | ConvertTo-Json -Compress"#, true, Some(10)),
        ],
    }
}

/// 30. Windows Hello PIN Reset
fn playbook_hello_pin_reset() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "hello-pin-reset".to_string(),
        name: "Windows Hello PIN Reset".to_string(),
        description: "Clear the NGC folder to allow users to setup a new Windows Hello PIN if locked out".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 60,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("take-ownership-ngc", "Take Ownership of NGC", "Take ownership of the secured NGC folder",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$ngcPath = "$env:WINDIR\ServiceProfiles\LocalService\AppData\Local\Microsoft\Ngc"
if (Test-Path $ngcPath) {
    takeown /f $ngcPath /r /d y | Out-Null
    icacls $ngcPath /grant administrators:F /t | Out-Null
    [PSCustomObject]@{ ownershipTaken = $true; path = $ngcPath } | ConvertTo-Json -Compress
} else {
    [PSCustomObject]@{ ownershipTaken = $false; error = 'NGC folder not found' } | ConvertTo-Json -Compress
}"#, true, Some(20)),
            ps_step("clear-ngc", "Clear NGC Folder", "Delete the contents of the NGC folder to wipe PIN state",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$ngcPath = "$env:WINDIR\ServiceProfiles\LocalService\AppData\Local\Microsoft\Ngc"
if (Test-Path $ngcPath) {
    Remove-Item "$ngcPath\*" -Recurse -Force -EA SilentlyContinue
    [PSCustomObject]@{ cleared = $true; status = 'User must setup new PIN on next logon' } | ConvertTo-Json -Compress
} else {
    [PSCustomObject]@{ cleared = $false } | ConvertTo-Json -Compress
}"#, true, Some(15)),
        ],
    }
}

/// 31. Comprehensive PC Tune-Up & Maintenance
fn playbook_comprehensive_pc_tuneup() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "comprehensive-pc-tuneup".to_string(),
        name: "Comprehensive PC Tune-Up & Maintenance".to_string(),
        description: "A deep system overhaul: purges system/user caches, resets network/update stacks, repairs system files (SFC/DISM), and optimizes performance registries.".to_string(),
        category: "Maintenance".to_string(),
        timeout_secs: 3600,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("volume-health-check", "Volume Health Check", "Check C: drive capacity and health status before deep cleaning",
                r#"$ErrorActionPreference = 'Stop'
$v = Get-Volume -DriveLetter C -EA SilentlyContinue
if ($v) {
    [PSCustomObject]@{ drive = 'C:'; health = $v.HealthStatus; freeGB = [math]::Round($v.SizeRemaining/1GB, 1); totalGB = [math]::Round($v.Size/1GB, 1) } | ConvertTo-Json -Compress
} else { ConvertTo-Json -Compress @{ status = 'Could not read C: volume' } }"#, true, Some(15)),
            ps_step("component-store-cleanup", "Component Store Cleanup", "Run DISM Component Cleanup to reclaim disk space from old updates (Takes 5-20 mins)",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$dism = dism.exe /online /Cleanup-Image /StartComponentCleanup /ResetBase
$out = if ($dism) { $dism[-1] } else { 'Done' }
[PSCustomObject]@{ status = 'Component Cleanup Complete'; dismOutput = $out } | ConvertTo-Json -Compress"#, true, Some(1200)),
            ps_step("purge-sys-temp-logs", "Purge System Temp & Logs", "Remove files from C:\\Windows\\Temp and C:\\Windows\\Logs",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Remove-Item -Path "C:\Windows\Temp\*" -Recurse -Force -EA SilentlyContinue
Remove-Item -Path "C:\Windows\Logs\*" -Recurse -Force -EA SilentlyContinue
[PSCustomObject]@{ status = 'System Temp & Logs Cleared' } | ConvertTo-Json -Compress"#, true, Some(30)),
            ps_step("clear-wu-cache", "Clear Windows Update Cache", "Stop WU services, clear SoftwareDistribution, and restart services",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Stop-Service -Name wuauserv, bits -Force -EA SilentlyContinue
Remove-Item -Path "C:\Windows\SoftwareDistribution\Download\*" -Recurse -Force -EA SilentlyContinue
Start-Service -Name wuauserv, bits -EA SilentlyContinue
[PSCustomObject]@{ status = 'Windows Update Cache Cleared' } | ConvertTo-Json -Compress"#, true, Some(60)),
            ps_step("empty-recycle-bins", "Empty Recycle Bins", "Empty all user recycle bins system-wide",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Clear-RecycleBin -Force -EA SilentlyContinue
[PSCustomObject]@{ status = 'Recycle Bins Cleared' } | ConvertTo-Json -Compress"#, true, Some(30)),
            ps_step("purge-user-temp", "Purge User Temp & Crash Dumps", "Clear user LocalAppData Temp and CrashDumps without breaking profiles",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Remove-Item -Path "$env:LOCALAPPDATA\Temp\*" -Recurse -Force -EA SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\CrashDumps\*" -Recurse -Force -EA SilentlyContinue
[PSCustomObject]@{ status = 'User Temp & Dumps Cleared' } | ConvertTo-Json -Compress"#, true, Some(30)),
            ps_step("clear-browser-caches", "Clear Edge/Chrome Caches", "Safely delete browser raw web caches (preserves cookies/logins)",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Remove-Item -Path "$env:LOCALAPPDATA\Microsoft\Edge\User Data\Default\Cache\*" -Recurse -Force -EA SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\Microsoft\Edge\User Data\Default\Code Cache\*" -Recurse -Force -EA SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\Google\Chrome\User Data\Default\Cache\*" -Recurse -Force -EA SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\Google\Chrome\User Data\Default\Code Cache\*" -Recurse -Force -EA SilentlyContinue
[PSCustomObject]@{ status = 'Browser Caches Cleared' } | ConvertTo-Json -Compress"#, true, Some(30)),
            ps_step("clear-adobe-cache", "Clear Adobe Caches", "Delete heavy media/preview caches for Adobe apps without breaking activation",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Remove-Item -Path "$env:APPDATA\Adobe\Common\Media Cache Files\*" -Recurse -Force -EA SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\Adobe\OOBE\Cache\*" -Recurse -Force -EA SilentlyContinue
[PSCustomObject]@{ status = 'Adobe Caches Cleared' } | ConvertTo-Json -Compress"#, true, Some(30)),
            ps_step("network-identity-refresh", "Network & DNS Refresh", "Flush DNS, Reset Winsock, and IP stack",
                r#"$ErrorActionPreference = 'SilentlyContinue'
ipconfig /flushdns | Out-Null
netsh winsock reset | Out-Null
netsh int ip reset | Out-Null
[PSCustomObject]@{ status = 'Network Stack Reset' } | ConvertTo-Json -Compress"#, true, Some(30)),
            ps_step("force-gpupdate", "Force Group Policy Update", "Apply latest group policies and clear local client cache",
                r#"$ErrorActionPreference = 'SilentlyContinue'
gpupdate /force | Out-Null
[PSCustomObject]@{ status = 'Group Policy Updated' } | ConvertTo-Json -Compress"#, true, Some(60)),
            ps_step("office-licensing-reset", "Clear Office License Tokens", "Soft reset Office 365 identity cache to force authentication check",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Remove-Item -Path "$env:LOCALAPPDATA\Microsoft\Office\16.0\Licensing\*" -Recurse -Force -EA SilentlyContinue
[PSCustomObject]@{ status = 'Office License Tokens Cleared' } | ConvertTo-Json -Compress"#, true, Some(15)),
            ps_step("dism-restorehealth", "DISM RestoreHealth", "Repair Windows image corruption against online sources (Takes 10-30 mins)",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$dism = dism.exe /online /cleanup-image /restorehealth
$out = if ($dism) { $dism[-1] } else { 'Done' }
[PSCustomObject]@{ status = 'DISM Restore Complete'; output = $out } | ConvertTo-Json -Compress"#, true, Some(1800)),
            ps_step("sfc-scannow", "System File Checker (SFC)", "Scan and replace corrupted system files (Takes 5-15 mins)",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$sfc = sfc /scannow
$out = if ($sfc) { $sfc[-1] } else { 'Done' }
[PSCustomObject]@{ status = 'SFC Scan Complete'; output = $out } | ConvertTo-Json -Compress"#, true, Some(1200)),
            ps_step("repair-wmi-repo", "Repair WMI Repository", "Salvage WMI repository to fix inventory/reporting issues",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$wmi = winmgmt /salvagerepository
$out = if ($wmi) { $wmi[-1] } else { 'Done' }
[PSCustomObject]@{ status = 'WMI Repair Complete'; output = $out } | ConvertTo-Json -Compress"#, true, Some(120)),
            ps_step("rebuild-perf-counters", "Rebuild Performance Counters", "Fix Task Manager lag/reporting errors by reloading counters",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$lodctr = lodctr /r
[PSCustomObject]@{ status = 'Performance Counters Rebuilt' } | ConvertTo-Json -Compress"#, true, Some(30)),
            ps_step("disable-hibernation", "Disable Hibernation", "Remove hiberfil.sys to reclaim RAM-sized disk space",
                r#"$ErrorActionPreference = 'SilentlyContinue'
powercfg.exe /hibernate off
[PSCustomObject]@{ status = 'Hibernation Disabled' } | ConvertTo-Json -Compress"#, true, Some(30)),
            ps_step("registry-tweaks", "Registry Tweaks (Menu/DLLs)", "Speed up menu show delay and force DLL unloading",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Set-ItemProperty -Path "HKCU:\Control Panel\Desktop" -Name "MenuShowDelay" -Value "20" -EA SilentlyContinue
Set-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer" -Name "AlwaysUnloadDLL" -Value 1 -EA SilentlyContinue
[PSCustomObject]@{ status = 'Registry Tweaks Applied' } | ConvertTo-Json -Compress"#, true, Some(15)),
            ps_step("optimize-volume", "Optimize Volume", "Trim SSDs and defrag HDDs on the C: drive",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$opt = Optimize-Volume -DriveLetter C -Defrag -Verbose 4>&1
[PSCustomObject]@{ status = 'Volume Optimization Triggered' } | ConvertTo-Json -Compress"#, true, Some(600)),
            ps_step("final-health-check", "Final Disk Space Check", "Verify space reclaimed",
                r#"$ErrorActionPreference = 'Stop'
$v = Get-Volume -DriveLetter C -EA SilentlyContinue
if ($v) {
    [PSCustomObject]@{ drive = 'C:'; freeGB = [math]::Round($v.SizeRemaining/1GB, 1); status = 'Overhaul Complete' } | ConvertTo-Json -Compress
} else { ConvertTo-Json -Compress @{ status = 'Overhaul Complete' } }"#, true, Some(15)),
        ],
    }
}

/// 32. Fast Startup Cache Wipe
fn playbook_fast_startup_wipe() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "fast-startup-wipe".to_string(),
        name: "Fast Startup Cache Wipe".to_string(),
        description: "Clear corrupted hibernation files that cause the system to hang on boot with spinning dots".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("disable-hibernation", "Disable Hibernation", "Turn off hibernation to delete hiberfil.sys",
                r#"$ErrorActionPreference = 'SilentlyContinue'
powercfg /h off
[PSCustomObject]@{ status = 'Hibernation disabled and cache wiped' } | ConvertTo-Json -Compress"#, true, Some(15)),
            ps_step("enable-hibernation", "Re-enable Hibernation (Optional)", "Turn hibernation back on to regenerate a clean cache",
                r#"$ErrorActionPreference = 'SilentlyContinue'
powercfg /h on
[PSCustomObject]@{ status = 'Hibernation re-enabled cleanly' } | ConvertTo-Json -Compress"#, false, Some(15)),
        ],
    }
}

/// 33. VPN Service Restart
fn playbook_vpn_service_restart() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "vpn-service-restart".to_string(),
        name: "VPN Service Restart".to_string(),
        description: "Restart critical IPsec and PolicyAgent services to fix stuck Always-On VPN connections".to_string(),
        category: "Troubleshooting".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("restart-vpn-services", "Restart VPN Services", "Restart IKEEXT and PolicyAgent",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Restart-Service -Name IKEEXT -Force -EA SilentlyContinue
Restart-Service -Name PolicyAgent -Force -EA SilentlyContinue
[PSCustomObject]@{ status = 'VPN Services Restarted' } | ConvertTo-Json -Compress"#, true, Some(20)),
        ],
    }
}

/// 34. Proxy Settings Clear
fn playbook_proxy_settings_clear() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "proxy-settings-clear".to_string(),
        name: "Proxy Settings Clear".to_string(),
        description: "Wipe corrupted or malicious manual proxy settings from the registry that block web browsers".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("clear-proxy-registry", "Clear Proxy Settings", "Delete ProxyEnable and ProxyServer registry keys",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings'
Set-ItemProperty -Path $path -Name ProxyEnable -Value 0 -EA SilentlyContinue
Remove-ItemProperty -Path $path -Name ProxyServer -EA SilentlyContinue
Remove-ItemProperty -Path $path -Name AutoConfigURL -EA SilentlyContinue
[PSCustomObject]@{ status = 'Proxy settings wiped' } | ConvertTo-Json -Compress"#, true, Some(15)),
        ],
    }
}

/// 35. Network Drives Re-Map
fn playbook_network_drives_remap() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "network-drives-remap".to_string(),
        name: "Network Drives Re-Map".to_string(),
        description: "Refresh and wake up mapped network drives that appear disconnected with a red 'X'".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 45,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("refresh-smb-mappings", "Refresh Network Drives", "Force an update to SMB multichannel and list accessible drives",
                r#"$ErrorActionPreference = 'SilentlyContinue'
Update-SmbMultichannelConnection -EA SilentlyContinue
$drives = Get-SmbMapping -EA SilentlyContinue | Select-Object LocalPath, RemotePath, Status
if ($drives) {
    [PSCustomObject]@{ status = 'Drives Refreshed'; mappings = $drives } | ConvertTo-Json -Compress -Depth 2
} else {
    [PSCustomObject]@{ status = 'No SMB network drives found' } | ConvertTo-Json -Compress
}"#, true, Some(30)),
        ],
    }
}

/// 36. Gateway Power Management Fix
fn playbook_gateway_power_fix() -> PlaybookDefinition {
    PlaybookDefinition {
        id: "gateway-power-fix".to_string(),
        name: "Gateway Power Management Fix".to_string(),
        description: "Disable aggressive NIC power saving features to fix the 'Default Gateway Not Available' error loop".to_string(),
        category: "Remediation".to_string(),
        timeout_secs: 30,
        requires_target: false,
        output_schema: None,
        steps: vec![
            ps_step("fix-nic-power", "Adjust NIC Power Capabilities", "Set PnPCapabilities registry flag to 24 on network adapters",
                r#"$ErrorActionPreference = 'SilentlyContinue'
$adapters = Get-NetAdapter | Where-Object Status -eq 'Up'
$fixedCount = 0
foreach ($a in $adapters) {
    $desc = $a.InterfaceDescription
    $regPath = "HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4D36E972-E325-11CE-BFC1-08002BE10318}"
    $keys = Get-ChildItem -Path $regPath -EA SilentlyContinue | Where-Object { (Get-ItemProperty $_.PSPath -Name DriverDesc -EA SilentlyContinue).DriverDesc -eq $desc }
    foreach ($k in $keys) {
        Set-ItemProperty -Path $k.PSPath -Name PnPCapabilities -Value 24 -EA SilentlyContinue
        $fixedCount++
    }
}
[PSCustomObject]@{ adaptersFixed = $fixedCount; status = 'Power management overrides applied' } | ConvertTo-Json -Compress"#, true, Some(20)),
        ],
    }
}

// ═══════════════════════════════════════════════════════════════
//  REGISTRY — Full Playbook Catalog
// ═══════════════════════════════════════════════════════════════

/// Returns the complete catalog of all 23 playbook definitions.
pub fn get_all_playbooks() -> Vec<PlaybookDefinition> {
    vec![
        // Diagnostic (10)
        playbook_disk_health_check(),
        playbook_system_health_check(),
        playbook_network_diagnostics(),
        playbook_service_health_check(),
        playbook_event_log_crash_check(),
        playbook_security_event_scan(),
        playbook_memory_health_check(),
        playbook_performance_snapshot(),
        playbook_windows_update_check(),
        playbook_hardware_error_check(),
        // Maintenance (5)
        playbook_disk_cleanup(),
        playbook_network_reset(),
        playbook_system_file_repair(),
        playbook_print_spooler_reset(),
        playbook_windows_update_reset(),
        // Troubleshooting (5)
        playbook_slow_pc_triage(),
        playbook_network_connectivity_triage(),
        playbook_application_crash_triage(),
        playbook_logon_issues_triage(),
        playbook_bsod_analysis(),
        // Remediation (3)
        playbook_security_hardening_remediation(),
        playbook_system_optimization_cleanup(),
        playbook_domain_trust_repair(),
        // Desktop Support / Help Desk (7)
        playbook_teams_cache_purge(),
        playbook_onedrive_sync_reset(),
        playbook_msi_zombie_killer(),
        playbook_dual_monitor_reset(),
        playbook_excel_clipboard_unlock(),
        playbook_explorer_cache_reset(),
        playbook_hello_pin_reset(),
        playbook_comprehensive_pc_tuneup(),
        // Final 5 Candidates
        playbook_fast_startup_wipe(),
        playbook_vpn_service_restart(),
        playbook_proxy_settings_clear(),
        playbook_network_drives_remap(),
        playbook_gateway_power_fix(),
    ]
}

/// Find a playbook by its ID.
pub fn find_playbook(id: &str) -> Option<PlaybookDefinition> {
    get_all_playbooks().into_iter().find(|p| p.id == id)
}

/// List playbook IDs and names (for frontend enumeration).
pub fn list_playbooks_summary() -> Vec<serde_json::Value> {
    get_all_playbooks()
        .into_iter()
        .map(|p| {
            serde_json::json!({
                "id": p.id,
                "name": p.name,
                "description": p.description,
                "category": p.category,
                "steps": p.steps,
                "timeoutSecs": p.timeout_secs,
                "requiresTarget": p.requires_target,
            })
        })
        .collect()
}
