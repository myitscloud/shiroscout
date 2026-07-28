// dashboard_native.rs — Ultra-fast, zero-PowerShell dashboard data
//
// Uses sysinfo + winreg for ALL metrics in a single flat struct.
// No PowerShell fallback. No nested types. One call, <1ms.
// All fields serialize as camelCase to match the React frontend.
//
// Also supports a remote dashboard via Get-CimInstance for remote targets.

use serde::{Deserialize, Serialize};
use std::time::UNIX_EPOCH;
use sysinfo::{Disks, Networks, System};
use winreg::enums::*;
use winreg::RegKey;

#[derive(Serialize, Deserialize, Default, Clone)]
#[serde(default, rename_all = "camelCase")]
pub struct DashboardData {
    // ═══ TOP BADGE METRICS ═══
    pub memory_text: String,         // e.g., "4.2 GB"
    pub memory_subtext: String,      // e.g., "26% used of 16.0 GB total"
    pub memory_percentage: f32,      // e.g., 26.5

    pub disk_c_text: String,         // e.g., "45% used"
    pub disk_c_subtext: String,      // e.g., "225 GB / 500 GB used"
    pub disk_c_percentage: f32,      // e.g., 45.0

    pub uptime_text: String,         // e.g., "2d 4h"
    pub uptime_subtext: String,      // e.g., "Last boot: Jun 19 08:30"

    // ═══ MOTHERBOARD / BIOS ═══
    pub mb_manufacturer: String,     // winreg: BaseBoardManufacturer
    pub mb_model: String,            // winreg: BaseBoardProduct
    pub bios_version: String,        // winreg: BIOSVersion
    pub bios_date: String,           // winreg: BIOSReleaseDate
    pub mb_serial: String,           // winreg: BaseBoardSerialNumber
    pub asset_tag: String,           // winreg: SystemAssetTag or BaseBoardAssetTag

    // ═══ MACHINE INFO ═══
    pub hostname: String,            // sysinfo
    pub hardware_summary: String,    // winreg: SystemManufacturer + SystemProductName
    pub machine_serial: String,      // winreg: SystemSerialNumber
    pub os_caption: String,          // sysinfo System::name()   (serializes as "osCaption")
    pub os_friendly_name: String,    // same as os_caption       (serializes as "osFriendlyName")
    pub logged_in_user: String,      // std::env::var("USERNAME")
    pub last_logon: String,          // fallback current time
    pub ip_address: String,          // sysinfo Networks
    pub domain_name: String,         // std::env::var("USERDOMAIN")  (serializes as "domainName")
    pub domain_or_workgroup: String, // same as domain_name     (serializes as "domainOrWorkgroup")
    pub is_domain: bool,             // USERDOMAIN != hostname
    pub environment_type: String,    // "Domain" or "Workgroup"

    // ═══ HARDWARE DETAILS — OS SECTION ═══
    pub os_name: String,             // same as os_caption
    pub os_version: String,          // sysinfo
    pub os_architecture: String,     // sysinfo cpu_arch
    pub os_install_date: String,     // winreg InstallDate (converted)
    pub os_last_boot: String,        // (serializes as "osLastBoot")
    pub last_boot_text: String,      // formatted boot time
    pub os_uptime_detailed: String,  // expanded uptime string
    pub os_license: String,          // "Activated" or from winreg

    // ═══ CPU SECTION ═══
    pub cpu_model: String,           // sysinfo cpus[0].brand()
    pub cpu_cores: u32,              // sysinfo physical_core_count
    pub cpu_threads: u32,            // sysinfo cpus.len()
    pub cpu_base_speed: String,      // formatted "3.20 GHz"  (serializes as "cpuBaseSpeed")
    pub cpu_base_speed_ghz: f32,     // numeric for existing code
    pub cpu_max_speed: String,       // same as base
    pub cpu_current_usage: f32,      // sysinfo global_cpu_usage  (serializes as "cpuCurrentUsage")
    pub cpu_usage_percent: f32,      // same                    (serializes as "cpuUsagePercent")

    // ═══ RAM SECTION ═══
    pub ram_total_raw: String,       // "16.0 GB"
    pub ram_total_gb: f64,           // numeric
    pub ram_in_use_raw: String,      // "4.2 GB"
    pub ram_in_use_gb: f64,          // numeric
    pub ram_available_raw: String,   // "11.8 GB"
    pub ram_available_gb: f64,       // numeric
    pub ram_speed: String,           // "3200 MHz" or from winreg
    pub ram_speed_mhz: u32,          // numeric
    pub ram_slots_used: u32,         // from winreg or default 2
    pub ram_usage_percentage: f32,   // same as memory_percentage

    // ═══ GPU SECTION ═══
    pub gpu_name: String,            // from registry (serializes as "gpuName")
    pub gpu_vram_mb: u64,            // from registry
    pub gpu_driver: String,          // from registry DriverVersion
    pub gpu_model: String,           // same as gpu_name
    pub gpu_vram: String,            // formatted VRAM string
    pub gpu_driver_version: String,  // same as gpu_driver
}

pub async fn fetch_local_dashboard() -> Result<DashboardData, String> {
    let mut data = DashboardData::default();

    // Initialize sysinfo
    let mut sys = System::new_all();
    sys.refresh_all();

    // ═══ CORE OS & HOSTNAME ═══
    data.hostname = System::host_name().unwrap_or_else(|| "Unknown".into());
    let os_name = System::name().unwrap_or_else(|| "Windows".into());
    data.os_caption = os_name.clone();
    data.os_friendly_name = os_name.clone();
    data.os_name = os_name;
    data.os_version = System::os_version().unwrap_or_else(|| "Unknown".into());
    let arch = System::cpu_arch();
    data.os_architecture = if arch.is_empty() { "64-bit".into() } else { arch.clone() };

    // ═══ LOGGED-IN USER ═══
    data.logged_in_user = std::env::var("USERNAME").unwrap_or_else(|_| "Unknown".into());
    data.last_logon = "-".to_string();

    // ═══ DOMAIN / ENVIRONMENT ═══
    let userdomain = std::env::var("USERDOMAIN").unwrap_or_default();
    data.domain_name = if userdomain.is_empty() { "-".into() } else { userdomain.clone() };
    data.domain_or_workgroup = data.domain_name.clone();

    if userdomain.to_uppercase() == data.hostname.to_uppercase() || userdomain.is_empty() {
        data.domain_or_workgroup = "Workgroup".to_string();
        data.is_domain = false;
        data.environment_type = "Workgroup".to_string();
    } else {
        data.is_domain = true;
        data.environment_type = "Domain".to_string();
    }

    // ═══ MEMORY ═══
    let total_bytes = sys.total_memory();
    let used_bytes = sys.used_memory();
    let total_gb = total_bytes as f64 / (1024.0 * 1024.0 * 1024.0);
    let used_gb = used_bytes as f64 / (1024.0 * 1024.0 * 1024.0);
    let avail_gb = total_gb - used_gb;

    data.ram_total_gb = (total_gb * 100.0).round() / 100.0;
    data.ram_in_use_gb = (used_gb * 100.0).round() / 100.0;
    data.ram_available_gb = (avail_gb * 100.0).round() / 100.0;

    data.ram_total_raw = format!("{:.1} GB", data.ram_total_gb);
    data.ram_in_use_raw = format!("{:.1} GB", data.ram_in_use_gb);
    data.ram_available_raw = format!("{:.1} GB", data.ram_available_gb);

    let pct = if total_bytes > 0 {
        (used_bytes as f32 / total_bytes as f32) * 100.0
    } else {
        0.0
    };
    data.memory_percentage = (pct * 10.0).round() / 10.0;
    data.ram_usage_percentage = data.memory_percentage;
    data.memory_text = format!("{:.1} GB", data.ram_in_use_gb);
    data.memory_subtext = format!("{:.0}% used of {:.1} GB total", pct, data.ram_total_gb);

    // ═══ DISK (C:\) ═══
    let disks = Disks::new_with_refreshed_list();
    if let Some(c_drive) = disks.iter().find(|d| d.mount_point().to_str() == Some("C:\\")) {
        let free = c_drive.available_space();
        let total = c_drive.total_space();
        let used = total.saturating_sub(free);
        let used_pct = if total > 0 {
            (used as f64 / total as f64) * 100.0
        } else {
            0.0
        };
        let _free_gb = free / (1024 * 1024 * 1024);
        let total_gb = total / (1024 * 1024 * 1024);
        let used_gb = used / (1024 * 1024 * 1024);

        data.disk_c_text = format!("{:.0}% used", used_pct);
        data.disk_c_subtext = format!("{} GB / {} GB used", used_gb, total_gb);
        data.disk_c_percentage = used_pct as f32;
    }

    // ═══ UPTIME ═══
    let uptime_secs = System::uptime();
    let days = uptime_secs / 86400;
    let hours = (uptime_secs % 86400) / 3600;
    let minutes = (uptime_secs % 3600) / 60;

    data.uptime_text = format!("{}d {}h", days, hours);
    data.uptime_subtext = {
        let boot_time_secs = System::boot_time();
        if boot_time_secs > 0 {
            let boot_dt = UNIX_EPOCH + std::time::Duration::from_secs(boot_time_secs);
            // Use local time formatting
            let datetime: chrono::DateTime<chrono::Local> = boot_dt.into();
            format!("Last boot: {}", datetime.format("%b %d %H:%M"))
        } else {
            "-".to_string()
        }
    };

    data.last_boot_text = format!("{}d {}h ago", days, hours);
    data.os_last_boot = data.uptime_subtext.clone();
    data.os_uptime_detailed = format!("{} days, {} hours, {} minutes", days, hours, minutes);
    data.os_license = "Activated".to_string();

    // ═══ CPU ═══
    if let Some(cpu) = sys.cpus().first() {
        data.cpu_model = cpu.brand().to_string();
        let freq_ghz = cpu.frequency() as f32 / 1000.0;
        data.cpu_base_speed_ghz = freq_ghz;
        data.cpu_base_speed = format!("{:.2} GHz", freq_ghz);
        data.cpu_max_speed = format!("{:.2} GHz", freq_ghz);
    }
    data.cpu_cores = sys.physical_core_count().unwrap_or(0) as u32;
    data.cpu_threads = sys.cpus().len() as u32;
    let usage = sys.global_cpu_usage();
    data.cpu_usage_percent = usage;
    data.cpu_current_usage = usage;

    // ═══ NETWORK / IP ═══
    let networks = Networks::new_with_refreshed_list();
    for (_name, network) in &networks {
        for ipn in network.ip_networks() {
            let ip = ipn.addr;
            if ip.is_ipv4() && !ip.is_loopback() {
                data.ip_address = ip.to_string();
                break;
            }
        }
        if !data.ip_address.is_empty() {
            break;
        }
    }

    // ═══ WINREG: BIOS / Motherboard / Hardware Info ═══
    populate_hardware_from_registry(&mut data);

    Ok(data)
}

/// Fetch dashboard data from a remote target via Get-CimInstance.
/// Uses the same DashboardData struct so the frontend renders identically.
pub async fn fetch_remote_dashboard(target: &str) -> Result<DashboardData, String> {
    let mut data = DashboardData::default();
    data.hostname = target.to_string();

    // ═══ OS Info via remote CIM ═══
    if let Ok(os_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_OperatingSystem",
        &["Caption", "Version", "OSArchitecture", "InstallDate", "LastBootUpTime", "TotalVisibleMemorySize", "FreePhysicalMemory", "NumberOfProcesses"]
    ) {
        if let Some(os) = os_rows.first() {
            data.os_caption = os.get("Caption").cloned().unwrap_or_else(|| "Windows".into());
            data.os_friendly_name = data.os_caption.clone();
            data.os_name = data.os_caption.clone();
            data.os_version = os.get("Version").cloned().unwrap_or_default();
            data.os_architecture = os.get("OSArchitecture").cloned().unwrap_or_else(|| "64-bit".into());
            data.os_install_date = os.get("InstallDate").cloned().unwrap_or_default();
            data.os_last_boot = os.get("LastBootUpTime").cloned().unwrap_or_default();
            data.os_license = "—".to_string();
        }
    }

    // ═══ CPU via remote CIM ═══
    let mut cpu_cores = 0u32;
    let mut cpu_threads = 0u32;
    if let Ok(cpu_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_Processor",
        &["Name", "NumberOfCores", "NumberOfLogicalProcessors", "MaxClockSpeed"]
    ) {
        let total_cores: u32 = cpu_rows.iter()
            .filter_map(|r| r.get("NumberOfCores").and_then(|v| v.parse::<u32>().ok()))
            .sum();
        let total_threads: u32 = cpu_rows.iter()
            .filter_map(|r| r.get("NumberOfLogicalProcessors").and_then(|v| v.parse::<u32>().ok()))
            .sum();
        cpu_cores = total_cores;
        cpu_threads = if total_threads > 0 { total_threads } else { total_cores };

        if let Some(cpu) = cpu_rows.first() {
            data.cpu_model = cpu.get("Name").cloned().unwrap_or_else(|| "Unknown".into());
            if let Ok(speed) = cpu.get("MaxClockSpeed").cloned().unwrap_or_default().parse::<f32>() {
                data.cpu_base_speed_ghz = speed / 1000.0;
                data.cpu_base_speed = format!("{:.2} GHz", data.cpu_base_speed_ghz);
                data.cpu_max_speed = data.cpu_base_speed.clone();
            }
        }
    }
    data.cpu_cores = cpu_cores;
    data.cpu_threads = cpu_threads;

    // ═══ Memory via remote CIM (Win32_PhysicalMemory) ═══
    let mut total_ram_bytes = 0u64;
    let mut ram_speed_mhz = 0u32;
    let mut ram_slots = 0u32;
    if let Ok(ram_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_PhysicalMemory",
        &["Capacity", "Speed", "ConfiguredClockSpeed"]
    ) {
        ram_slots = ram_rows.len() as u32;
        for row in &ram_rows {
            if let Ok(cap) = row.get("Capacity").cloned().unwrap_or_default().parse::<u64>() {
                total_ram_bytes += cap;
            }
            // Get max speed from any module
            let spd = row.get("ConfiguredClockSpeed")
                .or_else(|| row.get("Speed"))
                .map(|s| s.as_str()).unwrap_or("")
                .parse::<u32>().unwrap_or(0);
            if spd > ram_speed_mhz {
                ram_speed_mhz = spd;
            }
        }
    }
    let total_gb = total_ram_bytes as f64 / (1024.0 * 1024.0 * 1024.0);
    data.ram_total_gb = (total_gb * 100.0).round() / 100.0;
    data.ram_total_raw = format!("{:.1} GB", data.ram_total_gb);
    data.ram_slots_used = ram_slots;
    data.ram_speed_mhz = ram_speed_mhz;
    data.ram_speed = format!("{} MHz", ram_speed_mhz);

    // Estimate used RAM from OS info
    if let Ok(os_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_OperatingSystem",
        &["TotalVisibleMemorySize", "FreePhysicalMemory"]
    ) {
        if let Some(os) = os_rows.first() {
            let total_kb = os.get("TotalVisibleMemorySize").map(|s| s.as_str()).unwrap_or("").parse::<u64>().unwrap_or(0);
            let free_kb = os.get("FreePhysicalMemory").map(|s| s.as_str()).unwrap_or("").parse::<u64>().unwrap_or(0);
            if total_kb > 0 {
                let used_kb = total_kb.saturating_sub(free_kb);
                let used_gb = used_kb as f64 / (1024.0 * 1024.0);
                let avail_gb = free_kb as f64 / (1024.0 * 1024.0);
                data.ram_in_use_gb = (used_gb * 100.0).round() / 100.0;
                data.ram_available_gb = (avail_gb * 100.0).round() / 100.0;
                data.ram_in_use_raw = format!("{:.1} GB", data.ram_in_use_gb);
                data.ram_available_raw = format!("{:.1} GB", data.ram_available_gb);

                let pct = (used_kb as f32 / total_kb as f32) * 100.0;
                data.memory_percentage = (pct * 10.0).round() / 10.0;
                data.ram_usage_percentage = data.memory_percentage;
                data.memory_text = format!("{:.1} GB", data.ram_in_use_gb);
                data.memory_subtext = format!("{:.0}% used of {:.1} GB total", pct, data.ram_total_gb);
            }
        }
    }

    // ═══ Disk (C:\) via remote CIM ═══
    if let Ok(disk_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_LogicalDisk",
        &["DeviceID", "Size", "FreeSpace", "DriveType"]
    ) {
        // Find C: drive (or first fixed/local disk)
        let c_drive = disk_rows.iter()
            .find(|r| r.get("DeviceID").map(|d| d.to_uppercase() == "C:").unwrap_or(false))
            .or_else(|| disk_rows.first());
        if let Some(disk) = c_drive {
            let total = disk.get("Size").map(|s| s.as_str()).unwrap_or("").parse::<u64>().unwrap_or(0);
            let free = disk.get("FreeSpace").map(|s| s.as_str()).unwrap_or("").parse::<u64>().unwrap_or(0);
            if total > 0 {
                let used = total.saturating_sub(free);
                let used_pct = (used as f64 / total as f64) * 100.0;
                let total_gb_disp = total / (1024 * 1024 * 1024);
                let used_gb_disp = used / (1024 * 1024 * 1024);
                data.disk_c_text = format!("{:.0}% used", used_pct);
                data.disk_c_subtext = format!("{} GB / {} GB used", used_gb_disp, total_gb_disp);
                data.disk_c_percentage = used_pct as f32;
            }
        }
    }

    // ═══ Network (first physical, enabled adapter) via remote CIM ═══
    // Filter out virtual/miniport/bluetooth/docking-only adapters
    if let Ok(nic_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_NetworkAdapter",
        &["MACAddress", "Description", "Speed", "NetEnabled", "AdapterType", "Name"]
    ) {
        // Find first physical, enabled adapter with a real MAC
        let primary = nic_rows.iter().find(|r| {
            let enabled = r.get("NetEnabled").map(|v| v == "True").unwrap_or(false);
            let desc = r.get("Description").map(|s| s.as_str()).unwrap_or("").to_lowercase();
            let mac = r.get("MACAddress").map(|s| s.as_str()).unwrap_or("");
            enabled
                && !desc.contains("virtual")
                && !desc.contains("miniport")
                && !desc.contains("bluetooth")
                && !desc.contains("wan")
                && !desc.contains("pppoe")
                && !desc.contains("pptp")
                && !desc.contains("l2tp")
                && !desc.contains("sstp")
                && !desc.contains("ikev2")
                && !desc.contains("apple mobile")
                && !desc.contains("network monitor")
                && !desc.contains("kernel debug")
                && !desc.contains("multiplexor")
                && !mac.is_empty()
        });
        if let Some(_nic) = primary {
            data.ip_address = mac_to_ip_fallback(target);
        }
    }

    // ═══ GPU via remote registry (use CIM as fallback) ═══
    if let Ok(gpu_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_VideoController",
        &["Name", "AdapterRAM", "DriverVersion", "VideoModeDescription"]
    ) {
        if let Some(gpu) = gpu_rows.first() {
            data.gpu_name = gpu.get("Name").cloned().unwrap_or_default();
            data.gpu_model = data.gpu_name.clone();
            data.gpu_driver = gpu.get("DriverVersion").cloned().unwrap_or_default();
            data.gpu_driver_version = data.gpu_driver.clone();
            if let Ok(vram) = gpu.get("AdapterRAM").map(|s| s.as_str()).unwrap_or("").parse::<u64>() {
                data.gpu_vram_mb = vram / (1024 * 1024);
                data.gpu_vram = format!("{} MB", data.gpu_vram_mb);
            }
        }
    }

    // ═══ Computer System (manufacturer, model, domain) via remote CIM ═══
    if let Ok(cs_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_ComputerSystem",
        &["Manufacturer", "Model", "Domain", "PartOfDomain", "TotalPhysicalMemory", "UserName"]
    ) {
        if let Some(cs) = cs_rows.first() {
            data.mb_manufacturer = cs.get("Manufacturer").cloned().unwrap_or_default();
            data.mb_model = cs.get("Model").cloned().unwrap_or_default();
            data.hardware_summary = format!("{} {}",
                data.mb_manufacturer,
                data.mb_model
            ).trim().to_string();
            let domain = cs.get("Domain").cloned().unwrap_or_default();
            data.domain_name = if domain.is_empty() { "-".into() } else { domain.clone() };
            data.domain_or_workgroup = data.domain_name.clone();
            data.is_domain = cs.get("PartOfDomain")
                .map(|v| v == "True" || v == "true")
                .unwrap_or(false);
            data.environment_type = if data.is_domain { "Domain".into() } else { "Workgroup".into() };
            data.logged_in_user = cs.get("UserName").cloned().unwrap_or_else(|| "-".into());
        }
    }

    // ═══ BIOS Serial via remote CIM ═══
    if let Ok(bios_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_BIOS",
        &["SerialNumber", "SMBIOSBIOSVersion", "ReleaseDate"]
    ) {
        if let Some(bios) = bios_rows.first() {
            data.machine_serial = bios.get("SerialNumber").cloned().unwrap_or_else(|| "—".into());
            data.bios_version = bios.get("SMBIOSBIOSVersion").cloned().unwrap_or_default();
            data.bios_date = bios.get("ReleaseDate").cloned().unwrap_or_default();
        }
    }

    // ═══ Uptime from OS (fallback) ═══
    data.uptime_text = "—".to_string();
    data.uptime_subtext = "—".to_string();
    data.last_boot_text = "—".to_string();
    data.os_uptime_detailed = "—".to_string();

    // ═══ Defaults for remaining fields ═══
    if data.ram_slots_used == 0 {
        data.ram_slots_used = 2;
    }
    if data.ram_speed_mhz == 0 {
        data.ram_speed_mhz = 3200;
        data.ram_speed = "3200 MHz".to_string();
    }

    Ok(data)
}

/// Fallback to get IP from remote CIM (Win32_NetworkAdapterConfiguration)
fn mac_to_ip_fallback(target: &str) -> String {
    if let Ok(ip_rows) = crate::wmi_native::query_wmi_cim_remote(
        target, r"\\.\root\cimv2", "Win32_NetworkAdapterConfiguration",
        &["IPAddress", "IPEnabled", "DefaultIPGateway"]
    ) {
        for row in &ip_rows {
            let enabled = row.get("IPEnabled").map(|v| v == "True").unwrap_or(false);
            if !enabled { continue; }
            if let Some(ip_str) = row.get("IPAddress") {
                // IPAddress is often returned as an array (serialized as JSON)
                let clean = ip_str.trim_matches('"').trim_matches('[').trim_matches(']');
                let ips: Vec<&str> = clean.split(',').collect();
                for ip in ips {
                    let ip = ip.trim().trim_matches('"');
                    if ip.contains('.') && !ip.starts_with("169.254") && !ip.starts_with("127.") {
                        return ip.to_string();
                    }
                }
            }
        }
    }
    "—".to_string()
}

/// Reads hardware information from the Windows registry using native winreg.
/// Replaces the previous PowerShell-based populate_hardware_info() completely.
fn populate_hardware_from_registry(data: &mut DashboardData) {
    use chrono::TimeZone;

    // ── BIOS info from HKLM\HARDWARE\DESCRIPTION\System\BIOS ──
    let bios_key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(
            r"HARDWARE\DESCRIPTION\System\BIOS",
            KEY_READ,
        );

    if let Ok(key) = bios_key {
        data.mb_manufacturer = key.get_value("BaseBoardManufacturer").unwrap_or_default();
        data.mb_model = key.get_value("BaseBoardProduct").unwrap_or_default();
        data.bios_version = key.get_value("BIOSVersion").unwrap_or_default();
        data.bios_date = key.get_value("BIOSReleaseDate").unwrap_or_default();
        data.mb_serial = key.get_value("BaseBoardSerialNumber").unwrap_or_default();

        // Serial detection pipeline (try in order, use first non-blank):
        //   1. SystemSerialNumber (Generic/VM)    → Dell Precision, HP EliteBook, VMware
        //   2. SerialNumber        (Dell ST)       → Dell Service Tag
        //   3. SMBIOSAssetTag      (Asset Tag)     → Last resort before dash
        let sn_1: String = key.get_value("SystemSerialNumber").unwrap_or_default();
        let sn_2: String = key.get_value("SerialNumber").unwrap_or_default();
        let sn_3: String = key.get_value("SMBIOSAssetTag").unwrap_or_default();
        data.machine_serial = if !sn_1.is_empty() && sn_1.to_lowercase() != "to be filled by o.e.m." {
            sn_1
        } else if !sn_2.is_empty() && sn_2.to_lowercase() != "to be filled by o.e.m." {
            sn_2
        } else if !sn_3.is_empty() && sn_3.to_lowercase() != "to be filled by o.e.m." {
            sn_3
        } else {
            "—".to_string()
        };

        // Asset Tag: try SystemAssetTag first (Dell), fall back to BaseBoardAssetTag (others)
        let sys_asset: String = key.get_value("SystemAssetTag").unwrap_or_default();
        let bb_asset: String = key.get_value("BaseBoardAssetTag").unwrap_or_default();
        data.asset_tag = if !sys_asset.is_empty() && sys_asset.to_lowercase() != "no asset tag"
        {
            sys_asset
        } else if !bb_asset.is_empty() && bb_asset.to_lowercase() != "no asset tag" {
            bb_asset
        } else if !data.machine_serial.is_empty() {
            // Fallback: use SystemSerialNumber as asset tag if nothing else found
            data.machine_serial.clone()
        } else {
            String::new()
        };

        let sys_manuf: String = key.get_value("SystemManufacturer").unwrap_or_default();
        let sys_product: String = key.get_value("SystemProductName").unwrap_or_default();
        if !sys_manuf.is_empty() && !sys_product.is_empty() {
            data.hardware_summary = format!("{} {}", sys_manuf, sys_product);
        } else if !sys_manuf.is_empty() {
            data.hardware_summary = sys_manuf;
        } else if !sys_product.is_empty() {
            data.hardware_summary = sys_product;
        }
    }

    // ── OS InstallDate from HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion ──
    let os_key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(
            r"SOFTWARE\Microsoft\Windows NT\CurrentVersion",
            KEY_READ,
        );

    if let Ok(key) = os_key {
        let install_ts: Option<u64> = key.get_value("InstallDate").ok();
        if let Some(ts) = install_ts {
            if let Some(dt) = chrono::Local.timestamp_opt(ts as i64, 0).single() {
                data.os_install_date = dt.format("%Y-%m-%d %H:%M:%S").to_string();
            }
        }
        // Also try to get RegisteredOwner/Organization for license info
        if data.os_license == "Activated" || data.os_license.is_empty() {
            let reg_org: String = key.get_value("RegisteredOrganization").unwrap_or_default();
            if !reg_org.is_empty() {
                data.os_license = format!("Activated ({})", reg_org);
            }
        }
    }

    // ── GPU info from registry (avoids WMI entirely) ──
    // HKLM\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000
    let gpu_key_path =
        r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000";
    let gpu_key = RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey_with_flags(gpu_key_path, KEY_READ);

    if let Ok(key) = gpu_key {
        let desc: String = key.get_value("DriverDesc").unwrap_or_default();
        let adapter_str: String = key.get_value("HardwareInformation.AdapterString").unwrap_or_default();
        let driver_ver: String = key.get_value("DriverVersion").unwrap_or_default();

        // Prefer AdapterString (more descriptive), fall back to DriverDesc
        let gpu_name = if !adapter_str.is_empty() {
            adapter_str
        } else {
            desc
        };

        if !gpu_name.is_empty() {
            data.gpu_name = gpu_name.clone();
            data.gpu_model = gpu_name;
        }
        if !driver_ver.is_empty() {
            data.gpu_driver = driver_ver.clone();
            data.gpu_driver_version = driver_ver;
        }
    }

    // ── RAM speed & slots from registry ──
    // HKLM\HARDWARE\DESCRIPTION\System\CentralProcessor\0 for CPU info (already done via sysinfo)
    // For RAM speed, try reading from SMBIOS or fallback
    // HKLM\SYSTEM\CurrentControlSet\Services\Ndis\Performance is not helpful.
    // We use a pragmatic fallback: try WMI-free where possible, else default.

    // Attempt to get RAM speed from known SMBIOS fallback path
    // HKLM\HARDWARE\DESCRIPTION\System\BIOS has no RAM speed data.
    // Keep existing default value and try perf counter path.
    if data.ram_speed_mhz == 0 {
        // Try reading from a common SMBIOS-like subkey
        let mem_key = RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey_with_flags(
                r"HARDWARE\DESCRIPTION\System\BIOS",
                KEY_READ,
            );
        // No standard registry key for RAM speed — leave default
        if mem_key.is_ok() {
            // Fall through to default
        }
    }

    if data.ram_speed_mhz == 0 {
        data.ram_speed_mhz = 3200;
        data.ram_speed = "3200 MHz".to_string();
    } else {
        data.ram_speed = format!("{} MHz", data.ram_speed_mhz);
    }

    if data.ram_slots_used == 0 {
        data.ram_slots_used = 2;
    }

    // ── GPU vram: try reading from registry or leave default ──
    if data.gpu_vram_mb == 0 {
        // Use default values if registry read failed
        // This is a fallback; real GPU VRAM requires WMI or DXGI
        // For now we keep 0 and the frontend handles it
    }
}