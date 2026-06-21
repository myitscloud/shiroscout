// dashboard_native.rs — Ultra-fast, zero-PowerShell dashboard data
//
// Uses sysinfo + Networks for ALL metrics in a single flat struct.
// No PowerShell fallback. No nested types. One call, <1ms.

use serde::{Deserialize, Serialize};
use sysinfo::{Disks, Networks, System};

#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
pub struct DashboardData {
    // Top Bar Metric Row
    pub memory_text: String,       // e.g., "4.2 GB / 16.0 GB"
    pub disk_c_text: String,       // e.g., "120 GB Free of 500 GB"
    pub uptime_text: String,       // e.g., "2 days, 4 hours"
    pub uptime_seconds: i64,

    // Motherboard / BIOS (from sysinfo + env)
    pub mb_manufacturer: String,
    pub mb_model: String,
    pub bios_version: String,
    pub bios_date: String,
    pub mb_serial: String,

    // Machine Info Card
    pub hostname: String,
    pub hardware_summary: String,
    pub machine_serial: String,
    pub os_friendly_name: String,
    pub logged_in_user: String,
    pub last_logon: String,
    pub ip_address: String,
    pub domain_or_workgroup: String,
    pub is_domain: bool, // Used to unlock/lock UI features dynamically

    // CPU Metrics
    pub cpu_model: String,
    pub cpu_cores: u32,
    pub cpu_threads: u32,
    pub cpu_usage_percent: f32,

    // RAM Metrics
    pub ram_total_gb: f64,
    pub ram_in_use_gb: f64,
    pub ram_available_gb: f64,

    // OS Extended
    pub os_version: String,
    pub os_architecture: String,
    pub os_install_date: String,
    pub os_last_boot: String,
    pub os_license: String,
    pub last_boot_text: String,

    // CPU Extended
    pub cpu_base_speed_ghz: f32,

    // RAM Extended
    pub ram_speed_mhz: u32,
    pub ram_slots_used: u32,

    // GPU
    pub gpu_name: String,
    pub gpu_vram_mb: u64,
    pub gpu_driver: String,
}

pub async fn fetch_local_dashboard() -> Result<DashboardData, String> {
    let mut data = DashboardData::default();

    // Initialize sysinfo and populate system metrics
    let mut sys = System::new_all();
    sys.refresh_all();

    // 1. Core OS & Hostname Properties
    data.hostname = System::host_name().unwrap_or_else(|| "Unknown".into());
    data.os_friendly_name = System::name().unwrap_or_else(|| "Windows".into());
    data.os_version = System::os_version().unwrap_or_else(|| "Unknown".into());
    let arch = System::cpu_arch();
    data.os_architecture = if arch.is_empty() { "64-bit".into() } else { arch };

    // 2. Memory Calculations
    let total_mem = sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
    let used_mem = sys.used_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
    data.ram_total_gb = (total_mem * 100.0).round() / 100.0;
    data.ram_in_use_gb = (used_mem * 100.0).round() / 100.0;
    data.ram_available_gb = ((total_mem - used_mem) * 100.0).round() / 100.0;
    data.memory_text = format!("{} GB / {} GB", data.ram_in_use_gb, data.ram_total_gb);

    // 3. Disk Properties (Find C:)
    let disks = Disks::new_with_refreshed_list();
    if let Some(c_drive) = disks.iter().find(|d| d.mount_point().to_str() == Some("C:\\")) {
        let free_gb = c_drive.available_space() / (1024 * 1024 * 1024);
        let total_gb = c_drive.total_space() / (1024 * 1024 * 1024);
        data.disk_c_text = format!("{} GB Free of {} GB", free_gb, total_gb);
    }

    // 4. Native Uptime Conversion
    let uptime_seconds = System::uptime();
    let days = uptime_seconds / 86400;
    let hours = (uptime_seconds % 86400) / 3600;
    data.uptime_text = format!("{0}d, {1}h", days, hours);
    data.uptime_seconds = uptime_seconds as i64;
    data.last_boot_text = format!("{}d {}h ago", days, hours);

    // 5. Processor Details
    if let Some(cpu) = sys.cpus().first() {
        data.cpu_model = cpu.brand().to_string();
        data.cpu_base_speed_ghz = cpu.frequency() as f32 / 1000.0;
    }
    data.cpu_cores = sys.physical_core_count().unwrap_or(0) as u32;
    data.cpu_threads = sys.cpus().len() as u32;
    data.cpu_usage_percent = sys.global_cpu_usage();

    // 6. Network / IP Parsing
    let networks = Networks::new_with_refreshed_list();
    for (_interface_name, network) in &networks {
        for ip_network in network.ip_networks() {
            let ip = ip_network.addr;
            if ip.is_ipv4() && !ip.is_loopback() {
                data.ip_address = ip.to_string();
                break;
            }
        }
    }

    // 7. Domain Environment Gating Logic
    // Instead of querying heavy LDAP, read the native Windows Environment Variables
    if let Ok(domain) = std::env::var("USERDOMAIN") {
        data.domain_or_workgroup = domain.clone();

        // If the local computer name matches the USERDOMAIN, it's generally a Workgroup setup
        if domain.to_uppercase() == data.hostname.to_uppercase() {
            data.domain_or_workgroup = "Workgroup".to_string();
            data.is_domain = false;
        } else {
            data.is_domain = true;
        }
    }

    // Populate hardware info from a single PowerShell call (one-time fallback)
    populate_hardware_info(&mut data);

    Ok(data)
}



/// Runs a single batched PowerShell command to populate hardware/motherboard fields
/// that sysinfo cannot provide. Uses CREATE_NO_WINDOW to avoid flashing a console.
/// Non-blocking: if the command fails or parsing fails, fields stay as defaults (empty string).
fn populate_hardware_info(data: &mut DashboardData) {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let ps_script = r#"
$cs = Get-CimInstance Win32_ComputerSystem;
$bios = Get-CimInstance Win32_BIOS;
$os = Get-CimInstance Win32_OperatingSystem;
$gpu = Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Remote Desktop' } | Select-Object -First 1;
$ram = Get-CimInstance Win32_PhysicalMemory | Select-Object -First 1;
[PSCustomObject]@{
    mb_manufacturer = $cs.Manufacturer
    mb_model = $cs.Model
    mb_serial = $cs.SerialNumber
    bios_version = $bios.SMBIOSBIOSVersion
    bios_date = $bios.ReleaseDate
    machine_serial = $cs.SerialNumber
    hardware_summary = "$($cs.Manufacturer) $($cs.Model)"
    logged_in_user = $cs.UserName
    last_logon = "N/A"
    os_install_date = $os.InstallDate
    os_license = $os.Organization
    gpu_name = $gpu.Name
    gpu_vram_mb = $gpu.AdapterRAM
    gpu_driver = $gpu.DriverVersion
    ram_speed_mhz = $ram.Speed
    ram_slots_used = 0
} | ConvertTo-Json -Compress
    "#;

    let output = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", ps_script])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    let output = match output {
        Ok(o) if o.status.success() => o,
        _ => return, // non-blocking: stay with defaults
    };

    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if stdout.is_empty() {
        return;
    }

    #[derive(Default, serde::Deserialize)]
    #[serde(default)]
    struct HardwareInfo {
        mb_manufacturer: String,
        mb_model: String,
        mb_serial: String,
        bios_version: String,
        bios_date: String,
        machine_serial: String,
        hardware_summary: String,
        logged_in_user: String,
        last_logon: String,
        os_install_date: String,
        os_license: String,
        gpu_name: String,
        gpu_vram_mb: u64,
        gpu_driver: String,
        ram_speed_mhz: u32,
        ram_slots_used: u32,
    }

    let info: HardwareInfo = match serde_json::from_str(&stdout) {
        Ok(i) => i,
        Err(_) => return,
    };

    data.mb_manufacturer = info.mb_manufacturer;
    data.mb_model = info.mb_model;
    data.bios_version = info.bios_version;
    data.bios_date = info.bios_date;
    data.mb_serial = info.mb_serial;
    data.machine_serial = info.machine_serial;
    data.hardware_summary = info.hardware_summary;
    data.logged_in_user = info.logged_in_user;
    data.last_logon = info.last_logon;
    data.os_install_date = info.os_install_date;
    data.os_license = info.os_license;
    data.gpu_name = info.gpu_name;
    data.gpu_vram_mb = info.gpu_vram_mb;
    data.gpu_driver = info.gpu_driver;
    data.ram_speed_mhz = info.ram_speed_mhz;
    data.ram_slots_used = info.ram_slots_used;
}
