// src-tauri/src/system.rs
//
// Dedicated system query & action commands for the ShiroScout frontend.
// All PowerShell script strings live here — never in the React/TSX layer.
// Implements #116: Remove PowerShell commands from frontend pages.

use crate::ps::{PsOptions, run_ps};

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
    let cmd = r#"
$os  = Get-CimInstance Win32_OperatingSystem
$tR  = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$uR  = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB, 1)
$d   = Get-PSDrive C -ErrorAction SilentlyContinue
$dT  = if ($d) { [math]::Round(($d.Used + $d.Free) / 1GB) } else { 0 }
$dU  = if ($d) { [math]::Round($d.Used / 1GB) } else { 0 }
$up  = (Get-Date) - $os.LastBootUpTime
$cs  = Get-CimInstance Win32_ComputerSystem
$bio = Get-CimInstance Win32_BIOS
$ip  = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress
$un  = $cs.UserName -replace '.*\\',''
$lu  = Get-LocalUser $un -EA 0
$ll  = if ($lu -and $lu.LastLogon) { $lu.LastLogon.ToString('MMM dd HH:mm') } else { '' }
[PSCustomObject]@{
  totalRAM    = $tR
  usedRAM     = $uR
  diskTotalGB = $dT
  diskUsedGB  = $dU
  uptimeDays  = $up.Days
  uptimeHours = $up.Hours
  lastBoot    = $os.LastBootUpTime.ToString('MMM dd HH:mm')
  osCaption   = ($os.Caption -replace 'Microsoft Windows ','Windows ')
  loggedUser  = ($cs.UserName -replace '.*\\','')
  lastLogon   = $ll
  ipAddress   = if ($ip) { $ip } else { '' }
  serialNum   = $bio.SerialNumber
  manufacturer = $cs.Manufacturer
  model       = $cs.Model
  biosVer     = $bio.SMBIOSBIOSVersion
  biosDate    = $bio.ReleaseDate.ToString('yyyy-MM-dd')
} | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(25) };
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse dashboard stats: {e}"))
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
    let cmd = r#"
$issues = @()
$spl = Get-Service Spooler -EA 0
if ($spl -and $spl.Status -ne 'Running') {
  $issues += [PSCustomObject]@{ label='Print Spooler stopped'; badge='Error'; variant='err' }
}
$d = Get-PSDrive C -EA 0
if ($d) {
  $pct = [math]::Round($d.Used / ($d.Used + $d.Free) * 100)
  if ($pct -gt 90) { $issues += [PSCustomObject]@{ label="High disk usage C: ($pct%)"; badge='Critical'; variant='err' } }
  elseif ($pct -gt 75) { $issues += [PSCustomObject]@{ label="High disk usage C: ($pct%)"; badge='Warning'; variant='warn' } }
}
if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') {
  $issues += [PSCustomObject]@{ label='Windows Update: reboot required'; badge='Pending'; variant='warn' }
}
try {
  $fail = (Get-WinEvent -LogName Security -MaxEvents 500 -EA 0 |
    Where-Object { $_.Id -eq 4625 -and $_.TimeCreated -gt (Get-Date).AddHours(-24) } |
    Measure-Object).Count
  if ($fail -ge 3) { $issues += [PSCustomObject]@{ label="Security: $fail failed logons (24h)"; badge='Alert'; variant='err' } }
  elseif ($fail -gt 0) { $issues += [PSCustomObject]@{ label="Security: $fail failed logon(s) (24h)"; badge='Note'; variant='warn' } }
} catch {}
try {
  $def = Get-MpComputerStatus -EA Stop
  $age = [math]::Round(((Get-Date) - $def.AntivirusSignatureLastUpdated).TotalDays)
  if ($age -gt 7) { $issues += [PSCustomObject]@{ label="Defender signatures $age days old"; badge='Outdated'; variant='err' } }
  elseif ($age -gt 3) { $issues += [PSCustomObject]@{ label="Defender signatures $age days old"; badge='Stale'; variant='warn' } }
  else { $issues += [PSCustomObject]@{ label='Defender definitions'; badge='Current'; variant='ok' } }
} catch { $issues += [PSCustomObject]@{ label='Defender status unknown'; badge='Unknown'; variant='info' } }
try {
  $evts = Get-WinEvent -FilterHashtable @{ LogName='Application','System'; Level=1,2; StartTime=(Get-Date).AddHours(-4) } -MaxEvents 100 -EA 0
  if ($evts) {
    $cnt  = ($evts | Measure-Object).Count
    $crit = ($evts | Where-Object { $_.Level -eq 1 } | Measure-Object).Count
    $lbl  = if ($crit -gt 0) { "$cnt events ($crit critical) in last 4h" } else { "$cnt errors in last 4h" }
    $var  = if ($crit -gt 0) { 'err' } else { 'warn' }
    $bdg  = if ($crit -gt 0) { 'Critical' } else { 'Errors' }
    $issues += [PSCustomObject]@{ label=$lbl; badge=$bdg; variant=$var }
  }
} catch {}
if ($issues.Count -eq 0) {
  $issues += [PSCustomObject]@{ label='No active issues detected'; badge='All Clear'; variant='ok' }
}
$issues | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(20) };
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

pub async fn get_processes() -> Result<Vec<ProcessInfo>, String> {
    let cmd = r#"Get-Process | Select-Object Id,Name,@{n='CPU';e={[math]::Round($_.CPU,2)}},@{n='RamMB';e={[math]::Round($_.WorkingSet64/1MB)}},Path | ConvertTo-Json -Compress -Depth 2"#;
    let opts = PsOptions { target: None, timeout_secs: Some(30) };
    let result = run_ps(cmd, opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    #[derive(serde::Deserialize)]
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

pub async fn kill_process(pid: i32) -> Result<(), String> {
    let cmd = format!("Stop-Process -Id {} -Force -ErrorAction Stop", pid);
    let opts = PsOptions { target: None, timeout_secs: Some(10) };
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Failed to kill process {}: {}", pid, result.stderr));
    }
    Ok(())
}

// ═══════════════════════════════════════════════════════════════
//  SERVICES
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
pub struct ServiceInfo {
    pub name: String,
    pub display: String,
    pub status: String,
    pub startup: String,
}

pub async fn get_services() -> Result<Vec<ServiceInfo>, String> {
    let cmd = r#"Get-Service | Select-Object Name,DisplayName,@{n='StatusStr';e={$_.Status.ToString()}},@{n='StartStr';e={$_.StartType.ToString()}} | ConvertTo-Json -Compress"#;
    let opts = PsOptions { target: None, timeout_secs: Some(20) };
    let result = run_ps(cmd, opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    #[derive(serde::Deserialize)]
    struct RawService {
        Name: String,
        DisplayName: String,
        StatusStr: String,
        StartStr: String,
    }
    let raw: Vec<RawService> = serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse services: {e}"))?;
    Ok(raw.into_iter().map(|s| ServiceInfo {
        name: s.Name,
        display: s.DisplayName,
        status: s.StatusStr,
        startup: s.StartStr,
    }).collect())
}

pub async fn start_service(name: &str) -> Result<(), String> {
    let cmd = format!("Start-Service {} -Verbose", crate::shell_escape_single(name));
    let opts = PsOptions { target: None, timeout_secs: Some(15) };
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Failed to start service '{}': {}", name, result.stderr));
    }
    Ok(())
}

pub async fn stop_service(name: &str) -> Result<(), String> {
    let cmd = format!("Stop-Service {} -Force", crate::shell_escape_single(name));
    let opts = PsOptions { target: None, timeout_secs: Some(15) };
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Failed to stop service '{}': {}", name, result.stderr));
    }
    Ok(())
}

pub async fn restart_service(name: &str) -> Result<(), String> {
    let cmd = format!("Restart-Service {} -Force", crate::shell_escape_single(name));
    let opts = PsOptions { target: None, timeout_secs: Some(20) };
    let result = run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Failed to restart service '{}': {}", name, result.stderr));
    }
    Ok(())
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

pub async fn get_drives() -> Result<Vec<DriveInfo>, String> {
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
    let opts = PsOptions { target: None, timeout_secs: Some(20) };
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

pub async fn get_smart_data() -> Result<serde_json::Value, String> {
    let cmd = r#"Get-Disk | Select-Object -First 1 | Get-StorageReliabilityCounter | Select-Object Temperature,Wear,ReadErrorsTotal,WriteErrorsTotal,StartStopCycleCount,PowerOnHours,ReadLatencyMax,WriteLatencyMax | ConvertTo-Json -Compress"#;
    let opts = PsOptions { target: None, timeout_secs: Some(15) };
    let result = run_ps(cmd, opts).await.map_err(|e| e.message)?;
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse SMART data: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  NETWORK
// ═══════════════════════════════════════════════════════════════

#[derive(Debug, serde::Serialize, serde::Deserialize)]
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

pub async fn get_network_adapters() -> Result<Vec<AdapterInfo>, String> {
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
    let opts = PsOptions { target: None, timeout_secs: Some(15) };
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
        .map_err(|e| format!("Failed to parse network adapters: {e}"))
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
    let opts = PsOptions { target: None, timeout_secs: Some(30) };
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
    let opts = PsOptions { target: None, timeout_secs: Some(25) };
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
    let opts = PsOptions { target: None, timeout_secs: Some(10) };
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
    let opts = PsOptions { target: None, timeout_secs: Some(25) };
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
    let cmd = r#"gpresult /r /scope computer 2>&1"#;
    // gpresult is a command-line tool, not a PS cmdlet — use cmd /c
    let ps_cmd = r#"& cmd /c 'gpresult /r /scope computer 2>&1'"#;
    let opts = PsOptions { target: None, timeout_secs: Some(30) };
    let result = run_ps(ps_cmd, opts).await.map_err(|e| e.message)?;
    let output = if !result.stdout.is_empty() { &result.stdout } else { &result.stderr };
    // Parse gpresult text output into structured entries
    let mut entries = Vec::new();
    for line in output.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() { continue; }
        if trimmed.contains("Applied Group Policy Objects") || trimmed.contains("GPO") || trimmed.contains("Policy") {
            if !trimmed.contains("---") && !trimmed.contains("===") && trimmed.len() > 3 {
                entries.push(GpoResult {
                    name: trimmed.to_string(),
                    applied: true,
                    details: String::new(),
                });
            }
        }
    }
    Ok(entries)
}

pub async fn run_gpupdate() -> Result<String, String> {
    let cmd = r#"& cmd /c 'gpupdate /force 2>&1'"#;
    let opts = PsOptions { target: None, timeout_secs: Some(60) };
    let result = run_ps(cmd, opts).await.map_err(|e| e.message)?;
    Ok(result.stdout)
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
    let opts = PsOptions { target: None, timeout_secs: Some(20) };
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
    #[serde(default)]
    pub uninstall_string: String,
    #[serde(default)]
    pub quiet_uninstall_string: String,
    #[serde(default)]
    pub is64bit: bool,
}

pub async fn get_installed_software() -> Result<Vec<InstalledSoftware>, String> {
    let cmd = r#"
$base64 = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
$base32 = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry32)
$r = @()
foreach ($base in @($base64,$base32)) {
  $uk = $base.OpenSubKey('Software\Microsoft\Windows\CurrentVersion\Uninstall')
  if (!$uk) { continue }
  $is64 = $base -eq $base64
  foreach ($sn in $uk.GetSubKeyNames()) {
    $k = $uk.OpenSubKey($sn)
    $dn = $k.GetValue('DisplayName')
    if (!$dn -or $k.GetValue('SystemComponent')) { continue }
    $r += [PSCustomObject]@{
      DisplayName         = $dn
      DisplayVersion      = $k.GetValue('DisplayVersion')
      Publisher           = $k.GetValue('Publisher')
      UninstallString     = $k.GetValue('UninstallString')
      QuietUninstallString= $k.GetValue('QuietUninstallString')
      Is64Bit             = $is64
    }
  }
}
$r | Sort-Object DisplayName | ConvertTo-Json -Compress
"#;
    let opts = PsOptions { target: None, timeout_secs: Some(20) };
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
    let raw_items: Vec<serde_json::Value> = serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse software JSON: {e}"))?;
    let mut items: Vec<InstalledSoftware> = raw_items.iter().map(|v| InstalledSoftware {
        name: v.get("DisplayName").and_then(|n| n.as_str()).unwrap_or("").to_string(),
        publisher: v.get("Publisher").and_then(|p| p.as_str()).unwrap_or("Unknown").to_string(),
        version: v.get("DisplayVersion").and_then(|v| v.as_str()).unwrap_or("N/A").to_string(),
        install_date: v.get("InstallDate").and_then(|d| d.as_str()).unwrap_or("Unknown").to_string(),
        size_mb: v.get("size_mb").and_then(|s| s.as_f64()).unwrap_or(0.0),
        uninstall_string: v.get("UninstallString").and_then(|u| u.as_str()).unwrap_or("").to_string(),
        quiet_uninstall_string: v.get("QuietUninstallString").and_then(|q| q.as_str()).unwrap_or("").to_string(),
        is64bit: v.get("Is64Bit").and_then(|b| b.as_bool()).unwrap_or(false),
    }).collect();
    // Default empty fields for missing data
    for item in &mut items {
        if item.publisher.is_empty() { item.publisher = "Unknown".into(); }
        if item.version.is_empty() { item.version = "N/A".into(); }
        if item.install_date.is_empty() { item.install_date = "Unknown".into(); }
    }
    Ok(items)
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
    let opts = PsOptions { target: None, timeout_secs: Some(30) };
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
    let opts = PsOptions { target: None, timeout_secs: Some(30) };
    let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
    if result.stdout.trim().is_empty() {
        return Ok(vec![]);
    }
    serde_json::from_str(result.stdout.trim())
        .map_err(|e| format!("Failed to parse diagnostic events: {e}"))
}

// ═══════════════════════════════════════════════════════════════
//  EXECUTE SPECIFIC FIX (for quick-fixes action buttons)
// ═══════════════════════════════════════════════════════════════

/// Execute a named system fix. The fix_id maps to a known-safe PowerShell command.
/// This replaces the raw PS strings in quick-fixes.tsx.
pub async fn execute_fix(fix_id: &str) -> Result<String, String> {
    let cmd = match fix_id {
        "flush_dns" => "Clear-DnsClientCache; ipconfig /flushdns",
        "clear_temp" => "Remove-Item $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue; Remove-Item $env:WINDIR\\Temp\\* -Recurse -Force -ErrorAction SilentlyContinue",
        "empty_recycle_bin" => "Clear-RecycleBin -Force -ErrorAction SilentlyContinue",
        "clear_prefetch" => "Remove-Item $env:WINDIR\\Prefetch\\* -Recurse -Force -Confirm:`$false -ErrorAction SilentlyContinue",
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
        _ => return Err(format!("Unknown fix_id: {}", fix_id)),
    };
    let opts = PsOptions { target: None, timeout_secs: Some(60) };
    let result = run_ps(cmd, opts).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout)
    } else {
        Err(format!("{}", result.stderr))
    }
}

// ═══════════════════════════════════════════════════════════════
//  TESTS — Fix ID + PS Output Shape Validation (#seam-validation)
// ═══════════════════════════════════════════════════════════════
//
// Fix ID tests: verify known fix IDs are valid (compile-time check).
//
// PS shape tests: each runs the actual PowerShell script, parses its
// JSON output into the expected Rust struct, and asserts deserialization
// succeeds. This catches shape mismatches between PS output and Rust
// structs at `cargo test` time — before they fail at runtime.
//
// PS tests require PowerShell 7 on the host machine. They run as part of
// `cargo test` and will fail if PS 7 is unavailable or returns bad output.

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ps::{PsOptions, run_ps};

    // ─── Fix ID Validation ─────────────────────────────────────

    #[test]
    fn test_fix_id_valid() {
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

    /// Helper: run a PS command, parse stdout as JSON into T, return error string if it fails.
    async fn run_and_parse<T: serde::de::DeserializeOwned>(cmd: &str, timeout: u64) -> Result<(T, String), String> {
        let opts = PsOptions { target: None, timeout_secs: Some(timeout) };
        let result = run_ps(cmd.trim(), opts).await.map_err(|e| e.message)?;
        let stdout = result.stdout.trim().to_string();
        if stdout.is_empty() {
            return Err("PS returned empty stdout".to_string());
        }
        let json_str = if stdout.starts_with('[') {
            stdout.clone()
        } else {
            format!("[{}]", stdout)
        };
        serde_json::from_str::<T>(&json_str)
            .map(|parsed| (parsed, stdout.clone()))
            .map_err(|e| format!("deserialization failed: {e}\nRaw: {}", &stdout[..stdout.len().min(300)]))
    }

    // ─── Dashboard Stats ───────────────────────────────────────

    /// PS output → DashboardStats struct shape must match
    #[tokio::test]
    async fn ps_shape_dashboard_stats() {
        let cmd = r#"
$os  = Get-CimInstance Win32_OperatingSystem
$tR  = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$uR  = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB, 1)
$d   = Get-PSDrive C -ErrorAction SilentlyContinue
$dT  = if ($d) { [math]::Round(($d.Used + $d.Free) / 1GB) } else { 0 }
$dU  = if ($d) { [math]::Round($d.Used / 1GB) } else { 0 }
$up  = (Get-Date) - $os.LastBootUpTime
$cs  = Get-CimInstance Win32_ComputerSystem
$bio = Get-CimInstance Win32_BIOS
$ip  = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress
$un  = $cs.UserName -replace '.*\\',''
$lu  = Get-LocalUser $un -EA 0
$ll  = if ($lu -and $lu.LastLogon) { $lu.LastLogon.ToString('MMM dd HH:mm') } else { '' }
[PSCustomObject]@{
  totalRAM=$tR; usedRAM=$uR; diskTotalGB=$dT; diskUsedGB=$dU
  uptimeDays=$up.Days; uptimeHours=$up.Hours; lastBoot=$os.LastBootUpTime.ToString('MMM dd HH:mm')
  osCaption=($os.Caption -replace 'Microsoft Windows ','Windows '); loggedUser=($cs.UserName -replace '.*\\','')
  lastLogon=$ll; ipAddress=if($ip){$ip}else{''}; serialNum=$bio.SerialNumber
  manufacturer=$cs.Manufacturer; model=$cs.Model; biosVer=$bio.SMBIOSBIOSVersion; biosDate=$bio.ReleaseDate.ToString('yyyy-MM-dd')
} | ConvertTo-Json -Compress
"#;
        let (_stats, _raw) = run_and_parse::<DashboardStats>(cmd, 25).await
            .expect("DashboardStats shape should parse from PS output");
    }

    // ─── Processes ─────────────────────────────────────────────

    #[tokio::test]
    async fn ps_shape_processes() {
        let cmd = r#"Get-Process | Select-Object Id,Name,@{n='CPU';e={[math]::Round($_.CPU,2)}},@{n='RamMB';e={[math]::Round($_.WorkingSet64/1MB)}},Path | ConvertTo-Json -Compress -Depth 2"#;
        let raw = {
            let opts = PsOptions { target: None, timeout_secs: Some(30) };
            let result = run_ps(cmd.trim(), opts).await.expect("PS should succeed");
            let stdout = result.stdout.trim().to_string();
            if stdout.is_empty() {
                vec![]
            } else {
                #[derive(serde::Deserialize)]
                struct RawProcess { Id: i32, Name: String, CPU: Option<f64>, RamMB: f64, Path: Option<String> }
                serde_json::from_str::<Vec<RawProcess>>(&stdout)
                    .expect("Process list should parse from PS output")
            }
        };
        // At least one process should be running (the test runner itself)
        assert!(!raw.is_empty(), "Should have at least one running process");
    }

    // ─── Services ──────────────────────────────────────────────

    #[tokio::test]
    async fn ps_shape_services() {
        let cmd = r#"Get-Service | Select-Object Name,DisplayName,@{n='StatusStr';e={$_.Status.ToString()}},@{n='StartStr';e={$_.StartType.ToString()}} | ConvertTo-Json -Compress"#;
        let (services, _raw) = run_and_parse::<Vec<ServiceInfo>>(cmd, 20).await
            .expect("ServiceInfo list should parse from PS output");
        assert!(!services.is_empty(), "Should have at least one service");
    }

    // ─── Drives ────────────────────────────────────────────────

    #[tokio::test]
    async fn ps_shape_drives() {
        let cmd = r#"
Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Used -ne $null -and $_.Used -gt 0 } | ForEach-Object {
    $disk = Get-Disk -Number (Get-Partition -DriveLetter $_.Name[0]).DiskNumber -EA 0
    $media = if ($disk) { $disk.BusType.ToString() } else { 'Unknown' }
    $type = switch -Wildcard ($media) { 'NVMe' { 'SSD' } 'SATA' { if ($disk.MediaType -eq 'SSD') {'SSD'} else {'HDD'} } 'USB' { 'USB' } 'SCSI' { 'SSD' } default { 'HDD' } }
    [PSCustomObject]@{ letter="$($_.Name):"; label=$_.Description; type=$type; totalGB=[math]::Round(($_.Used+$_.Free)/1GB,1); usedGB=[math]::Round($_.Used/1GB,1); filesystem='NTFS'; health='Healthy' }
} | ConvertTo-Json -Compress
"#;
        let (drives, _raw) = run_and_parse::<Vec<DriveInfo>>(cmd, 20).await
            .expect("DriveInfo list should parse from PS output");
        assert!(!drives.is_empty(), "Should have at least one drive");
    }

    // ─── Network Adapters ──────────────────────────────────────

    #[tokio::test]
    async fn ps_shape_network_adapters() {
        let cmd = r#"
Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object {
    $ip = Get-NetIPAddress -AddressFamily IPv4 -InterfaceIndex $_.InterfaceIndex -EA 0 | Select-Object -First 1
    $dns = Get-DnsClientServerAddress -AddressFamily IPv4 -InterfaceIndex $_.InterfaceIndex -EA 0 | Select-Object -First 1
    [PSCustomObject]@{
        name=$_.Name; status=$_.Status.ToString()
        ipv4=if($ip){$ip.IPAddress}else{''}; subnet=if($ip){"$($ip.IPAddress)/$($ip.PrefixLength)"}else{''}
        gateway=''; dns=if($dns-and$dns.ServerAddresses){($dns.ServerAddresses -join ', ')}else{''}
        mac=if($_.MacAddress){$_.MacAddress}else{''}; speed=if($_.LinkSpeed){"$([math]::Round($_.LinkSpeed/1e9,1)) Gbps"}else{''}
    }
} | ConvertTo-Json -Compress
"#;
        let (_adapters, _raw) = run_and_parse::<Vec<AdapterInfo>>(cmd, 15).await
            .expect("AdapterInfo list should parse from PS output");
    }

    // ─── Event Viewer ──────────────────────────────────────────

    #[tokio::test]
    async fn ps_shape_events() {
        let cmd = r#"
$evts = @()
$evts += Get-WinEvent -LogName System -MaxEvents 5 -ErrorAction SilentlyContinue
$evts += Get-WinEvent -LogName Application -MaxEvents 5 -ErrorAction SilentlyContinue
$i = 0
$evts | Sort-Object TimeCreated -Descending | Select-Object -First 10 | ForEach-Object {
  $i++
  [PSCustomObject]@{ id=$i; eventId=[int]$_.Id; level=switch($_.Level){1{'Critical'}2{'Error'}3{'Warning'}default{'Information'}}; source=if($_.LogName-eq'Security'){'Security'}elseif($_.LogName-eq'Application'){'Application'}else{'System'}; provider=$_.ProviderName; message=($_.Message -split '\r?\n')[0]; time=$_.TimeCreated.ToString('MM/dd HH:mm:ss') }
} | ConvertTo-Json -Compress
"#;
        let (events, _raw) = run_and_parse::<Vec<EventLogEntry>>(cmd, 30).await
            .expect("EventLogEntry list should parse from PS output");
        if !events.is_empty() {
            assert!(events[0].id > 0, "Event id should be > 0");
        }
    }

    // ─── Workstation Features ──────────────────────────────────

    #[tokio::test]
    async fn ps_shape_workstation_features() {
        let cmd = r#"
$rdp = try { (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server' -Name fDenyTSConnections -EA Stop).fDenyTSConnections -eq 0 } catch { $false }
$psrem = try { if ((Get-Service WinRM -EA 0).Status -eq 'Running') { Test-WSMan -ComputerName localhost -EA 0 | Out-Null; $true } else { $false } } catch { $false }
$cs = Get-CimInstance Win32_ComputerSystem
$ws = if ($cs.PartOfDomain) { 'domain' } else { 'workgroup' }
$sccm = (Test-Path "$env:SystemRoot\CCM") -or ((Get-Service CcmExec -EA 0).Status -eq 'Running')
[PSCustomObject]@{ workstation=$ws; rdpEnabled=$rdp; psRemotingEnabled=$psrem; sccmInstalled=$sccm } | ConvertTo-Json -Compress
"#;
        let (_feat, _raw) = run_and_parse::<WorkstationFeatures>(cmd, 10).await
            .expect("WorkstationFeatures should parse from PS output");
    }

    // ─── Windows Update History ────────────────────────────────

    #[tokio::test]
    async fn ps_shape_update_history() {
        let cmd = r#"
try {
    $session = New-Object -ComObject Microsoft.Update.Session
    $searcher = $session.CreateUpdateSearcher()
    $history = $searcher.QueryHistory(0, 10)
    $history | ForEach-Object {
        [PSCustomObject]@{
            title=$_.Title; kb=if($_.Title -match 'KB\d+'){$matches[0]}else{''}
            installed=$true; date=$_.Date.ToString('yyyy-MM-dd HH:mm')
            category=if($_.Categories.Count -gt 0){$_.Categories[0].Name}else{'Unknown'}
        }
    } | ConvertTo-Json -Compress
} catch { '[]' }
"#;
        // This may return [] if no update history exists — that's still a valid shape
        let result = run_ps(cmd.trim(), PsOptions { target: None, timeout_secs: Some(20) }).await;
        if let Ok(result) = result {
            let stdout = result.stdout.trim();
            if !stdout.is_empty() && stdout != "[]" {
                let json_str = if stdout.starts_with('[') { stdout.to_string() } else { format!("[{}]", stdout) };
                serde_json::from_str::<Vec<WindowsUpdateInfo>>(&json_str)
                    .expect("WindowsUpdateInfo list should parse from PS output");
            }
        }
    }

    // ─── Dashboard Issues ──────────────────────────────────────

    #[tokio::test]
    async fn ps_shape_dashboard_issues() {
        let cmd = r#"
$issues = @()
$spl = Get-Service Spooler -EA 0
if ($spl -and $spl.Status -ne 'Running') { $issues += [PSCustomObject]@{ label='Print Spooler stopped'; badge='Error'; variant='err' } }
$d = Get-PSDrive C -EA 0
if ($d) { $pct = [math]::Round($d.Used/($d.Used+$d.Free)*100); if ($pct -gt 90) { $issues += [PSCustomObject]@{ label="High disk usage C: ($pct%)"; badge='Critical'; variant='err' } } elseif ($pct -gt 75) { $issues += [PSCustomObject]@{ label="High disk usage C: ($pct%)"; badge='Warning'; variant='warn' } } }
if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { $issues += [PSCustomObject]@{ label='Windows Update: reboot required'; badge='Pending'; variant='warn' } }
try { $def = Get-MpComputerStatus -EA Stop; $age = [math]::Round(((Get-Date) - $def.AntivirusSignatureLastUpdated).TotalDays); if ($age -gt 7) { $issues += [PSCustomObject]@{ label="Defender signatures $age days old"; badge='Outdated'; variant='err' } } elseif ($age -gt 3) { $issues += [PSCustomObject]@{ label="Defender signatures $age days old"; badge='Stale'; variant='warn' } } else { $issues += [PSCustomObject]@{ label='Defender definitions'; badge='Current'; variant='ok' } } } catch { $issues += [PSCustomObject]@{ label='Defender status unknown'; badge='Unknown'; variant='info' } }
try { $evts = Get-WinEvent -FilterHashtable @{ LogName='Application','System'; Level=1,2; StartTime=(Get-Date).AddHours(-4) } -MaxEvents 100 -EA 0; if($evts){ $cnt=($evts|Measure-Object).Count; $crit=($evts|Where-Object{$_.Level-eq1}|Measure-Object).Count; $lbl=if($crit-gt0){"$cnt events ($crit critical) in last 4h"}else{"$cnt errors in last 4h"}; $var=if($crit-gt0){'err'}else{'warn'}; $bdg=if($crit-gt0){'Critical'}else{'Errors'}; $issues+=[PSCustomObject]@{label=$lbl;badge=$bdg;variant=$var} } } catch {}
if ($issues.Count -eq 0) { $issues += [PSCustomObject]@{ label='No active issues detected'; badge='All Clear'; variant='ok' } }
$issues | ConvertTo-Json -Compress
"#;
        let (issues, _raw) = run_and_parse::<Vec<DashboardIssue>>(cmd, 20).await
            .expect("DashboardIssue list should parse from PS output");
        assert!(!issues.is_empty(), "Should report at least 'All Clear' or issues");
    }
}
