// dashboard_native.rs — Ultra-fast, zero-PowerShell dashboard data
//
// Uses sysinfo + Networks for ALL metrics in a single flat struct.
// No PowerShell fallback. No nested types. One call, <1ms.

use serde::Serialize;
use sysinfo::{Disks, Networks, System};

#[derive(Serialize, Default)]
pub struct DashboardData {
    // Top Bar Metric Row
    pub memory_text: String,       // e.g., "4.2 GB / 16.0 GB"
    pub disk_c_text: String,       // e.g., "120 GB Free of 500 GB"
    pub uptime_text: String,       // e.g., "2 days, 4 hours"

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
}

pub async fn fetch_local_dashboard() -> Result<DashboardData, String> {
    let mut data = DashboardData::default();

    // Initialize sysinfo and populate system metrics
    let mut sys = System::new_all();
    sys.refresh_all();

    // 1. Core OS & Hostname Properties
    data.hostname = System::host_name().unwrap_or_else(|| "Unknown".into());
    data.os_friendly_name = System::name().unwrap_or_else(|| "Windows".into());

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
    data.uptime_text = format!("{}d, {}h", days, hours);

    // 5. Processor Details
    if let Some(cpu) = sys.cpus().first() {
        data.cpu_model = cpu.brand().to_string();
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

    // TODO: Fallback to a minor WMI/Registry call for BIOS Motherboard values if desired

    Ok(data)
}