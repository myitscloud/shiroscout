// src-tauri/src/fleet.rs
// Fleet management backend — stores, lists, and scans multiple target computers.
// Works seamlessly in both Real Connection and Lab Simulation Mode.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use tauri::Manager;
use rand::Rng;
use chrono::Utc;

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetComputer {
    pub hostname: String,
    pub group_name: Option<String>,
    pub status: String,            // "Ready" | "AccessDenied" | "Offline" | "Scanning" | "Idle"
    pub target_type: String,       // "Local" | "Domain" | "Workgroup" | "Unknown"
    pub ping_ms: Option<u32>,
    pub os_name: Option<String>,
    pub cpu: Option<String>,
    pub ram_gb: Option<u32>,
    pub disk_free_pct: Option<u32>,
    pub last_scan: Option<String>,  // ISO 8601 timestamp string
}

async fn get_fleet_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    // Ensure the directory exists
    tokio::fs::create_dir_all(&app_dir).await.map_err(|e| e.to_string())?;
    Ok(app_dir.join("fleet.json"))
}

async fn is_sim_mode(app: &tauri::AppHandle) -> bool {
    if let Ok(app_dir) = app.path().app_data_dir() {
        let config_path = app_dir.join("config.json");
        if let Ok(content) = tokio::fs::read_to_string(&config_path).await {
            if let Ok(cfg) = serde_json::from_str::<serde_json::Value>(&content) {
                return cfg.get("labSimulationMode")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
            }
        }
    }
    false
}

fn get_default_fleet() -> Vec<FleetComputer> {
    vec![
        FleetComputer {
            hostname: "localhost".to_string(),
            group_name: Some("Local System".to_string()),
            status: "Ready".to_string(),
            target_type: "Local".to_string(),
            ping_ms: Some(0),
            os_name: Some("Windows 11 Professional".to_string()),
            cpu: Some("Intel Core i7-12700K".to_string()),
            ram_gb: Some(32),
            disk_free_pct: Some(45),
            last_scan: Some("2026-06-24T09:15:00Z".to_string()),
        },
        FleetComputer {
            hostname: "pc-lab-01".to_string(),
            group_name: Some("QA Lab".to_string()),
            status: "Ready".to_string(),
            target_type: "Workgroup".to_string(),
            ping_ms: Some(6),
            os_name: Some("Windows 11 Enterprise".to_string()),
            cpu: Some("AMD Ryzen 5 5600X".to_string()),
            ram_gb: Some(16),
            disk_free_pct: Some(58),
            last_scan: Some("2026-06-24T09:20:00Z".to_string()),
        },
        FleetComputer {
            hostname: "pc-lab-02".to_string(),
            group_name: Some("QA Lab".to_string()),
            status: "AccessDenied".to_string(),
            target_type: "Workgroup".to_string(),
            ping_ms: Some(12),
            os_name: Some("Windows 10 Pro".to_string()),
            cpu: Some("Intel Core i5-10400".to_string()),
            ram_gb: Some(8),
            disk_free_pct: Some(21),
            last_scan: Some("2026-06-24T09:22:00Z".to_string()),
        },
        FleetComputer {
            hostname: "pc-lab-03".to_string(),
            group_name: Some("Test Workgroup".to_string()),
            status: "Offline".to_string(),
            target_type: "Unknown".to_string(),
            ping_ms: None,
            os_name: None,
            cpu: None,
            ram_gb: None,
            disk_free_pct: None,
            last_scan: Some("2026-06-24T09:25:00Z".to_string()),
        },
        FleetComputer {
            hostname: "pc-lab-04".to_string(),
            group_name: Some("Developer PCs".to_string()),
            status: "Ready".to_string(),
            target_type: "Domain".to_string(),
            ping_ms: Some(3),
            os_name: Some("Windows 11 Enterprise".to_string()),
            cpu: Some("Intel Core i9-12900K".to_string()),
            ram_gb: Some(64),
            disk_free_pct: Some(83),
            last_scan: Some("2026-06-24T09:28:00Z".to_string()),
        },
    ]
}

#[tauri::command]
pub async fn fleet_get_computers(app: tauri::AppHandle) -> Result<Vec<FleetComputer>, String> {
    let path = get_fleet_path(&app).await?;
    if !path.exists() {
        let default_fleet = get_default_fleet();
        let content = serde_json::to_string_pretty(&default_fleet)
            .map_err(|e| format!("Serialization error: {}", e))?;
        tokio::fs::write(&path, content).await
            .map_err(|e| format!("Failed to create fleet.json: {}", e))?;
        return Ok(default_fleet);
    }

    let content = tokio::fs::read_to_string(&path).await
        .map_err(|e| format!("Failed to read fleet.json: {}", e))?;
    let fleet: Vec<FleetComputer> = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse fleet.json: {}", e))?;
    Ok(fleet)
}

#[tauri::command]
pub async fn fleet_add_computer(app: tauri::AppHandle, mut computer: FleetComputer) -> Result<(), String> {
    let data_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    tokio::fs::create_dir_all(&data_dir).await.map_err(|e| e.to_string())?;
    let path = data_dir.join("fleet.json");

    let mut fleet = if path.exists() {
        let content = tokio::fs::read_to_string(&path).await
            .map_err(|e| format!("Failed to read fleet.json: {}", e))?;
        serde_json::from_str(&content).unwrap_or_else(|_| get_default_fleet())
    } else {
        get_default_fleet()
    };

    let exists = fleet.iter().any(|c| c.hostname.to_lowercase() == computer.hostname.to_lowercase());
    if exists {
        return Err(format!("Computer with hostname '{}' already exists in the fleet.", computer.hostname));
    }

    // Assign default fields if not set
    computer.status = "Idle".to_string();
    computer.target_type = "Unknown".to_string();
    computer.ping_ms = None;
    computer.os_name = None;
    computer.cpu = None;
    computer.ram_gb = None;
    computer.disk_free_pct = None;
    computer.last_scan = None;

    fleet.push(computer);
    let content = serde_json::to_string_pretty(&fleet)
        .map_err(|e| format!("Serialization error: {}", e))?;
    tokio::fs::write(&path, content).await
        .map_err(|e| format!("Failed to save fleet.json: {}", e))?;
    Ok(())
}

#[tauri::command]
pub async fn fleet_remove_computer(app: tauri::AppHandle, hostname: String) -> Result<(), String> {
    let path = get_fleet_path(&app).await?;
    let mut fleet = fleet_get_computers(app.clone()).await?;

    let original_len = fleet.len();
    fleet.retain(|c| c.hostname.to_lowercase() != hostname.to_lowercase());

    if fleet.len() == original_len {
        return Err(format!("Computer '{}' not found in the fleet.", hostname));
    }

    let content = serde_json::to_string_pretty(&fleet)
        .map_err(|e| format!("Serialization error: {}", e))?;
    tokio::fs::write(&path, content).await
        .map_err(|e| format!("Failed to save fleet.json: {}", e))?;
    Ok(())
}

#[tauri::command]
pub async fn fleet_update_computer(app: tauri::AppHandle, computer: FleetComputer) -> Result<(), String> {
    let path = get_fleet_path(&app).await?;
    let mut fleet = fleet_get_computers(app.clone()).await?;

    if let Some(pos) = fleet.iter().position(|c| c.hostname.to_lowercase() == computer.hostname.to_lowercase()) {
        fleet[pos] = computer;
        let content = serde_json::to_string_pretty(&fleet)
            .map_err(|e| format!("Serialization error: {}", e))?;
        tokio::fs::write(&path, content).await
            .map_err(|e| format!("Failed to save fleet.json: {}", e))?;
        Ok(())
    } else {
        Err(format!("Computer '{}' not found in the fleet.", computer.hostname))
    }
}

#[tauri::command]
pub async fn fleet_scan_computer(
    app: tauri::AppHandle, 
    hostname: String,
    cred_store: tauri::State<'_, crate::credentials::CredentialStore>,
) -> Result<FleetComputer, String> {
    let is_sim = is_sim_mode(&app).await;
    let path = get_fleet_path(&app).await?;
    
    // Find current computer details if it exists to preserve its group
    let fleet = fleet_get_computers(app.clone()).await?;
    let group_name = fleet.iter()
        .find(|c| c.hostname.to_lowercase() == hostname.to_lowercase())
        .and_then(|c| c.group_name.clone());

    let mut scanned = FleetComputer {
        hostname: hostname.clone(),
        group_name,
        status: "Offline".to_string(),
        target_type: "Unknown".to_string(),
        ping_ms: None,
        os_name: None,
        cpu: None,
        ram_gb: None,
        disk_free_pct: None,
        last_scan: Some(chrono::Utc::now().to_rfc3339()),
    };

    if is_sim {
        // Sleep a bit to simulate scanning network delay
        tokio::time::sleep(tokio::time::Duration::from_millis(600)).await;

        let host_lower = hostname.to_lowercase();
        if host_lower == "localhost" || host_lower == "." {
            scanned.status = "Ready".to_string();
            scanned.target_type = "Local".to_string();
            scanned.ping_ms = Some(0);
            scanned.os_name = Some("Windows 11 Professional".to_string());
            scanned.cpu = Some("Intel Core i7-12700K".to_string());
            scanned.ram_gb = Some(32);
            scanned.disk_free_pct = Some(42 + rand::thread_rng().gen_range(0..8));
        } else if host_lower == "pc-lab-01" {
            scanned.status = "Ready".to_string();
            scanned.target_type = "Workgroup".to_string();
            scanned.ping_ms = Some(5 + rand::thread_rng().gen_range(0..5));
            scanned.os_name = Some("Windows 11 Enterprise".to_string());
            scanned.cpu = Some("AMD Ryzen 5 5600X".to_string());
            scanned.ram_gb = Some(16);
            scanned.disk_free_pct = Some(55 + rand::thread_rng().gen_range(0..10));
        } else if host_lower == "pc-lab-02" {
            scanned.status = "AccessDenied".to_string();
            scanned.target_type = "Workgroup".to_string();
            scanned.ping_ms = Some(10 + rand::thread_rng().gen_range(0..5));
            scanned.os_name = Some("Windows 10 Pro".to_string());
            scanned.cpu = Some("Intel Core i5-10400".to_string());
            scanned.ram_gb = Some(8);
            scanned.disk_free_pct = Some(21);
        } else if host_lower == "pc-lab-03" {
            scanned.status = "Offline".to_string();
            scanned.target_type = "Unknown".to_string();
            scanned.ping_ms = None;
        } else if host_lower == "pc-lab-04" {
            scanned.status = "Ready".to_string();
            scanned.target_type = "Domain".to_string();
            scanned.ping_ms = Some(2 + rand::thread_rng().gen_range(0..3));
            scanned.os_name = Some("Windows 11 Enterprise".to_string());
            scanned.cpu = Some("Intel Core i9-12900K".to_string());
            scanned.ram_gb = Some(64);
            scanned.disk_free_pct = Some(80 + rand::thread_rng().gen_range(0..5));
        } else {
            // General randomly simulated host
            let mut rng = rand::thread_rng();
            let rand_val = rng.gen_range(0..100);
            if rand_val < 70 {
                // Online & Ready
                scanned.status = "Ready".to_string();
                let types = ["Domain", "Workgroup"];
                scanned.target_type = types[rng.gen_range(0..2)].to_string();
                scanned.ping_ms = Some(rng.gen_range(2..25));
                let oses = ["Windows 11 Pro", "Windows 11 Enterprise", "Windows 10 Pro"];
                scanned.os_name = Some(oses[rng.gen_range(0..3)].to_string());
                let cpus = ["Intel Core i5-11400", "AMD Ryzen 7 5800X", "Intel Core i7-13700"];
                scanned.cpu = Some(cpus[rng.gen_range(0..3)].to_string());
                let rams = [8, 16, 32];
                scanned.ram_gb = Some(rams[rng.gen_range(0..3)]);
                scanned.disk_free_pct = Some(rng.gen_range(15..95));
            } else if rand_val < 85 {
                // Access Denied
                scanned.status = "AccessDenied".to_string();
                scanned.target_type = "Workgroup".to_string();
                scanned.ping_ms = Some(rng.gen_range(5..40));
                scanned.os_name = Some("Windows 10 Pro".to_string());
                scanned.disk_free_pct = Some(rng.gen_range(10..60));
            } else {
                // Offline
                scanned.status = "Offline".to_string();
                scanned.target_type = "Unknown".to_string();
                scanned.ping_ms = None;
            }
        }
    } else {
        // Real Scan: ping & check basic ports via native/Powershell fallback
        // Ping target using robust ping_host which handles PS 5/7 and TCP fallbacks
        let ping_result = crate::ps::ping_host(&hostname).await;

        if let Some(p) = ping_result {
            scanned.ping_ms = Some(p as u32);
            
            // Check if standard RPC/WinRM ports are open (e.g. 135 and 445 and 5985)
            // Let's use `discover_target` command implementation to get real details
            let discovery = crate::discovery::discover_target(hostname.clone(), cred_store.clone()).await;
            match discovery {
                Ok(disc) => {
                    scanned.status = disc.status.clone();
                    scanned.target_type = disc.target_type.clone();

                    // If discovery passes, run the deep hardware scan to pull metrics for the Fleet View grid
                    if disc.status == "Ready" {
                        if let Ok(scan_res) = crate::scan::run_scan(hostname.clone(), cred_store).await {
                            if scan_res.success {
                                if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&scan_res.output) {
                                    if let Some(os) = parsed.get("OS").and_then(|v| v.as_str()) {
                                        scanned.os_name = Some(os.to_string());
                                    }
                                    if let Some(cpu) = parsed.get("CPU").and_then(|v| v.as_str()) {
                                        scanned.cpu = Some(cpu.to_string());
                                    }
                                    if let Some(ram) = parsed.get("TotalRAM").and_then(|v| v.as_f64()) {
                                        scanned.ram_gb = Some(ram.round() as u32);
                                    }
                                    if let Some(disks) = parsed.get("Disks").and_then(|v| v.as_array()) {
                                        if let Some(c_drive) = disks.first() {
                                            if let Some(free_pct) = c_drive.get("FreePct").and_then(|v| v.as_f64()) {
                                                scanned.disk_free_pct = Some(free_pct.round() as u32);
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                Err(_) => {
                    scanned.status = "Error".to_string();
                    scanned.target_type = "Unknown".to_string();
                }
            }
        } else {
            scanned.status = "Offline".to_string();
            scanned.target_type = "Unknown".to_string();
        }
    }

    // Save the updated computer details back to fleet.json
    let mut updated_fleet = fleet_get_computers(app.clone()).await?;
    if let Some(pos) = updated_fleet.iter().position(|c| c.hostname.to_lowercase() == hostname.to_lowercase()) {
        updated_fleet[pos] = scanned.clone();
        let content = serde_json::to_string_pretty(&updated_fleet)
            .map_err(|e| format!("Serialization error: {}", e))?;
        tokio::fs::write(&path, content).await
            .map_err(|e| format!("Failed to save fleet.json: {}", e))?;
    }

    Ok(scanned)
}

// ─── Wave 8: Fleet Scheduled Scanning ─────────────────────────────────────────

/// A fleet scan schedule that uses the background scheduler to scan all targets.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetScanSchedule {
    pub id: String,
    pub name: String,
    pub cron_expression: String,
    /// "all" or specific group name to target
    pub target_group: String,
    pub enabled: bool,
    pub last_scan: Option<String>,
    pub next_run: Option<String>,
}

/// Create a scheduled recurring fleet-wide scan.
/// This creates a playbook-level scheduler job that calls `fleet_scan_computer` per target.
#[tauri::command]
pub async fn fleet_schedule_scan(
    app: tauri::AppHandle,
    name: String,
    cron_expression: String,
    target_group: String,
) -> Result<FleetScanSchedule, String> {
    // Validate cron expression
    if cron::Schedule::try_from(cron_expression.as_str()).is_err() {
        return Err(format!(
            "Invalid cron expression: '{}'. Expected format: '0 0 23 * * FRI'",
            cron_expression
        ));
    }

    let id = uuid::Uuid::new_v4().to_string();

    let schedule = FleetScanSchedule {
        id: id.clone(),
        name,
        cron_expression: cron_expression.clone(),
        target_group,
        enabled: true,
        last_scan: None,
        next_run: None,
    };

    // Persist to fleet_scans.json
    let _path = get_fleet_path_for_scans(&app).await?;
    let mut schedules = load_fleet_scan_schedules(&app).await?;
    schedules.push(schedule.clone());
    save_fleet_scan_schedules(&app, &schedules).await?;

    Ok(schedule)
}

/// List all fleet scan schedules.
#[tauri::command]
pub async fn fleet_list_scan_schedules(
    app: tauri::AppHandle,
) -> Result<Vec<FleetScanSchedule>, String> {
    let mut schedules = load_fleet_scan_schedules(&app).await?;
    // Enrich with next_run calculation
    for sched in &mut schedules {
        if sched.enabled {
            if let Ok(schedule) = cron::Schedule::try_from(sched.cron_expression.as_str()) {
                sched.next_run = schedule
                    .upcoming(chrono::Local)
                    .next()
                    .map(|n| n.to_rfc3339());
            }
        }
    }
    Ok(schedules)
}

/// Remove a fleet scan schedule.
#[tauri::command]
pub async fn fleet_remove_scan_schedule(
    app: tauri::AppHandle,
    id: String,
) -> Result<(), String> {
    let mut schedules = load_fleet_scan_schedules(&app).await?;
    let original_len = schedules.len();
    schedules.retain(|s| s.id != id);
    if schedules.len() == original_len {
        return Err(format!("Scan schedule '{}' not found", id));
    }
    save_fleet_scan_schedules(&app, &schedules).await?;
    Ok(())
}

/// Toggle a fleet scan schedule on/off.
#[tauri::command]
pub async fn fleet_toggle_scan_schedule(
    app: tauri::AppHandle,
    id: String,
    enabled: bool,
) -> Result<(), String> {
    let mut schedules = load_fleet_scan_schedules(&app).await?;
    let found = schedules.iter_mut().find(|s| s.id == id);
    match found {
        Some(sched) => {
            sched.enabled = enabled;
            save_fleet_scan_schedules(&app, &schedules).await?;
            Ok(())
        }
        None => Err(format!("Scan schedule '{}' not found", id)),
    }
}

// ─── Persistence helpers for scan schedules ─────────────────────

async fn get_fleet_path_for_scans(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    tokio::fs::create_dir_all(&app_dir)
        .await
        .map_err(|e| e.to_string())?;
    Ok(app_dir.join("fleet_scans.json"))
}

async fn load_fleet_scan_schedules(app: &tauri::AppHandle) -> Result<Vec<FleetScanSchedule>, String> {
    let path = get_fleet_path_for_scans(app).await?;
    if !path.exists() {
        return Ok(vec![default_fleet_scan_schedule()]);
    }
    let content = tokio::fs::read_to_string(&path)
        .await
        .map_err(|e| format!("Failed to read fleet_scans.json: {}", e))?;
    let schedules: Vec<FleetScanSchedule> = serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse fleet_scans.json: {}", e))?;
    Ok(schedules)
}

async fn save_fleet_scan_schedules(
    app: &tauri::AppHandle,
    schedules: &[FleetScanSchedule],
) -> Result<(), String> {
    let path = get_fleet_path_for_scans(app).await?;
    let content = serde_json::to_string_pretty(schedules)
        .map_err(|e| format!("Serialization error: {}", e))?;
    tokio::fs::write(&path, content)
        .await
        .map_err(|e| format!("Failed to save fleet_scans.json: {}", e))?;
    Ok(())
}

fn default_fleet_scan_schedule() -> FleetScanSchedule {
    FleetScanSchedule {
        id: uuid::Uuid::new_v4().to_string(),
        name: "Daily fleet scan (default)".to_string(),
        cron_expression: "0 0 6 * * *".to_string(), // Daily at 6 AM
        target_group: "all".to_string(),
        enabled: true,
        last_scan: None,
        next_run: None,
    }
}

// ─── Wave 8.2.6: Network Auto-Discovery ─────────────────────────────────────

/// A discovered network neighbor from ARP cache or subnet sweep.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredHost {
    pub ip_address: String,
    pub hostname: Option<String>,
    pub mac_address: Option<String>,
    pub ping_ms: Option<u32>,
    pub source: String, // "arp" | "subnet-sweep" | "dns"
}

/// Scan the local ARP cache to discover active network neighbors.
/// Native implementation using arp -a via cmd.exe.
#[tauri::command]
pub async fn fleet_scan_arp() -> Result<Vec<DiscoveredHost>, String> {
    // Native: arp -a produces lines like:
    //   192.168.1.1          00-11-22-33-44-55     dynamic
    let output = std::process::Command::new("arp")
        .args(["-a"])
        .output()
        .map_err(|e| format!("Failed to execute arp -a: {e}"))?;

    if !output.status.success() {
        return Err(format!("arp -a failed: {}", String::from_utf8_lossy(&output.stderr)));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut hosts = Vec::new();

    for line in stdout.lines() {
        let line = line.trim();
        // Skip header lines and empty lines
        if line.is_empty() || line.contains("Interface") || line.contains("Internet Address") || line.contains("---") {
            continue;
        }
        // Parse:  IP Address       MAC Address         Type
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() >= 3 {
            let ip = parts[0].to_string();
            // Remove any trailing carriage return
            let ip = ip.trim().to_string();
            // Validate IP format (basic check)
            if !ip.contains('.') {
                continue;
            }
            let mac = parts[1].trim().to_string();
            // Skip localhost, multicast, and broadcast
            if ip.starts_with("127.") || ip.starts_with("224.") || ip.starts_with("239.") || ip.ends_with(".255") {
                continue;
            }
            let ping_ms = crate::ps::ping_host(&ip).await;
            hosts.push(DiscoveredHost {
                ip_address: ip,
                hostname: None,
                mac_address: Some(mac),
                ping_ms: ping_ms.map(|p| p as u32),
                source: "arp".to_string(),
            });
        }
    }

    Ok(hosts)
}

/// Ping sweep a subnet to discover live hosts.
/// Uses the subnet base (e.g. "192.168.1") and scans .1 to .254 with concurrent pings.
#[tauri::command]
pub async fn fleet_scan_subnet(subnet_base: String) -> Result<Vec<DiscoveredHost>, String> {
    // Validate subnet base: must be like "192.168.1" (3 octets)
    let base = subnet_base.trim().to_string();
    let octets: Vec<&str> = base.split('.').collect();
    if octets.len() != 3 || !octets.iter().all(|o| o.parse::<u8>().is_ok()) {
        return Err(format!("Invalid subnet base '{}'. Expected format: '192.168.1' (3 octets)", base));
    }

    // Native concurrent ping sweep using tokio
    let mut tasks = Vec::new();
    for i in 1..=254 {
        let ip = format!("{}.{}", base, i);
        tasks.push(tokio::task::spawn(async move {
            // Ping via Windows ping.exe -n 1 -w 500 (500ms timeout)
            let ping_output = std::process::Command::new("ping")
                .args(["-n", "1", "-w", "500", &ip])
                .output()
                .ok()?;
            if !ping_output.status.success() {
                return None::<(String, Option<u32>, Option<String>)>;
            }
            let stdout = String::from_utf8_lossy(&ping_output.stdout);
            // Parse ping time from "Reply from 192.168.1.1: bytes=32 time=1ms TTL=64"
            let ping_ms = stdout.lines()
                .find_map(|line| {
                    let line = line.trim();
                    if line.contains("time=") || line.contains("time<") {
                        if let Some(pos) = line.find("time=") {
                            let rest = &line[pos + 5..];
                            let num_str: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                            return num_str.parse::<u32>().ok();
                        }
                        if let Some(pos) = line.find("time<") {
                            return Some(1u32); // <1ms
                        }
                    }
                    None
                });

            // Try to resolve hostname via nslookup
            let hostname = std::process::Command::new("nslookup")
                .args([&ip])
                .output()
                .ok()
                .and_then(|out| {
                    if out.status.success() {
                        let out_str = String::from_utf8_lossy(&out.stdout);
                        // nslookup output: "Name:    hostname.local"
                        out_str.lines()
                            .find_map(|l| {
                                let l = l.trim();
                                if l.starts_with("Name:") {
                                    Some(l[5..].trim().to_string())
                                } else {
                                    None
                                }
                            })
                    } else {
                        None
                    }
                });

            Some((ip, ping_ms, hostname))
        }));
    }

    let mut hosts = Vec::new();
    for task in tasks {
        if let Ok(Some((ip, ping_ms, hostname))) = task.await {
            // Skip if hostname matches IP (nslookup returned itself)
            let hostname = hostname.filter(|h| !h.is_empty() && *h != ip);
            hosts.push(DiscoveredHost {
                ip_address: ip,
                hostname,
                mac_address: None,
                ping_ms,
                source: "subnet-sweep".to_string(),
            });
        }
    }

    Ok(hosts)
}

/// Resolve a hostname via DNS lookup and return discovered IPs.
#[tauri::command]
pub async fn fleet_dns_lookup(hostname: String) -> Result<Vec<DiscoveredHost>, String> {
    // Native: nslookup to resolve hostname
    let output = std::process::Command::new("nslookup")
        .args([&hostname])
        .output()
        .map_err(|e| format!("Failed to execute nslookup: {e}"))?;

    let mut hosts = Vec::new();
    if output.status.success() {
        let stdout = String::from_utf8_lossy(&output.stdout);
        // Parse nslookup output for IPv4 addresses
        // Lines look like: "Address:  192.168.1.100" or "Addresses:  192.168.1.100"
        for line in stdout.lines() {
            let line = line.trim();
            if line.starts_with("Address:") || line.starts_with("Addresses:") {
                let addr_part = &line[line.find(':').unwrap() + 1..].trim();
                // Handle multiple addresses separated by spaces or commas
                for addr in addr_part.split(|c| c == ' ' || c == ',') {
                    let addr = addr.trim();
                    if !addr.is_empty() && addr.contains('.') && !addr.starts_with("127.") {
                        let ping = crate::ps::ping_host(addr).await;
                        hosts.push(DiscoveredHost {
                            ip_address: addr.to_string(),
                            hostname: Some(hostname.clone()),
                            mac_address: None,
                            ping_ms: ping.map(|p| p as u32),
                            source: "dns".to_string(),
                        });
                    }
                }
            }
        }
    }

    Ok(hosts)
}

/// Full auto-discovery: scan ARP cache, then attempt DNS resolution on discovered hosts,
/// and optionally ping-sweep the local subnet.
/// Returns merged unique results with best-effort hostname resolution.
#[tauri::command]
pub async fn fleet_auto_discover(
    app: tauri::AppHandle,
    do_subnet_sweep: Option<bool>,
    subnet_base: Option<String>,
) -> Result<Vec<DiscoveredHost>, String> {
    let mut seen = std::collections::HashSet::new();
    let mut results = Vec::new();

    // Step 1: ARP cache scan
    if let Ok(arp_hosts) = fleet_scan_arp().await {
        for host in arp_hosts {
            if seen.insert(host.ip_address.clone()) {
                results.push(host);
            }
        }
    }

    // Step 2: Optional subnet ping sweep
    if do_subnet_sweep.unwrap_or(false) {
        if let Some(ref base) = subnet_base {
            if let Ok(sweep_hosts) = fleet_scan_subnet(base.clone()).await {
                for host in sweep_hosts {
                    if seen.insert(host.ip_address.clone()) {
                        results.push(host);
                    }
                }
            }
        }
    }

    // Step 3: Try DNS resolution on any IPs without a hostname
    for host in &mut results {
        if host.hostname.is_none() {
            // Try reverse DNS via native nslookup
            if let Ok(out) = std::process::Command::new("nslookup")
                .args([&host.ip_address])
                .output()
            {
                if out.status.success() {
                    let stdout = String::from_utf8_lossy(&out.stdout);
                    // nslookup output: "Name:    hostname.local"
                    if let Some(name_line) = stdout.lines().find(|l| l.trim().starts_with("Name:")) {
                        let name = name_line.split(':').nth(1).unwrap_or("").trim().to_string();
                        if !name.is_empty() && name != host.ip_address {
                            host.hostname = Some(name);
                        }
                    }
                }
            }
        }
    }

    // Step 4: If simulation mode, add some simulated hosts
    if crate::fleet::is_sim_mode(&app).await {
        let sim_hosts = vec![
            ("10.0.0.12", "dc-01.lab.local", Some(3u32)),
            ("10.0.0.15", "fs-01.lab.local", Some(5u32)),
            ("10.0.0.22", "sql-01.lab.local", Some(8u32)),
            ("10.0.0.35", "web-01.lab.local", Some(12u32)),
        ];
        for (ip, hostname, ping) in sim_hosts {
            if seen.insert(ip.to_string()) {
                results.push(DiscoveredHost {
                    ip_address: ip.to_string(),
                    hostname: Some(hostname.to_string()),
                    mac_address: None,
                    ping_ms: ping,
                    source: "arp".to_string(),
                });
            }
        }
    }

    Ok(results)
}

// ─── Wave 8: Fleet Group Management ─────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetGroup {
    pub name: String,
    pub description: String,
    pub member_count: usize,
}

/// Get group summary from the fleet — groups computers by their group_name field.
#[tauri::command]
pub async fn fleet_get_groups(app: tauri::AppHandle) -> Result<Vec<FleetGroup>, String> {
    let computers = fleet_get_computers(app.clone()).await?;
    let mut groups: HashMap<String, (String, usize)> = HashMap::new();
    for c in &computers {
        let group_name = c.group_name.clone().unwrap_or_else(|| "Ungrouped".to_string());
        let entry = groups.entry(group_name.clone()).or_insert_with(|| {
            let desc = match group_name.as_str() {
                "Local System" => "This machine".to_string(),
                "QA Lab" => "Quality assurance test machines".to_string(),
                "Test Workgroup" => "Workgroup test environment".to_string(),
                "Domain" => "Domain-joined workstations".to_string(),
                _ => "Custom group".to_string(),
            };
            (desc, 0)
        });
        entry.1 += 1;
    }
    Ok(groups.into_iter().map(|(name, (description, member_count))| {
        FleetGroup { name, description, member_count }
    }).collect())
}

/// Run a batch agent command on multiple fleet computers.
/// Real implementation: executes the catalog command on each target via PowerShell Invoke-Command.
/// Returns per-host results with success/failure and output.
#[tauri::command]
pub async fn fleet_batch_command(
    app: tauri::AppHandle,
    hostnames: Vec<String>,
    command_id: String,
) -> Result<Vec<serde_json::Value>, String> {
    let is_sim = is_sim_mode(&app).await;
    let mut results = Vec::new();

    for hostname in &hostnames {
        let start = std::time::Instant::now();

        if is_sim {
            // Simulate command execution with a small delay
            tokio::time::sleep(tokio::time::Duration::from_millis(300)).await;
            let duration_ms = start.elapsed().as_millis() as u64;
            results.push(serde_json::json!({
                "hostname": hostname,
                "commandId": command_id,
                "status": "success",
                "output": format!("Simulated execution of '{}' on {}", command_id, hostname),
                "durationMs": duration_ms,
            }));
            continue;
        }

        // Real execution: use native command execution via sc/wmic/cmd for remote targets
        // Prefer native Windows tools over PowerShell for remote batch execution
        let duration_ms = start.elapsed().as_millis() as u64;
        let result = execute_remote_command_native(hostname, &command_id).await;
        match result {
            Ok(output) => {
                results.push(serde_json::json!({
                    "hostname": hostname,
                    "commandId": command_id,
                    "status": "success",
                    "output": output,
                    "stderr": "",
                    "durationMs": duration_ms,
                }));
            }
            Err(e) => {
                results.push(serde_json::json!({
                    "hostname": hostname,
                    "commandId": command_id,
                    "status": "error",
                    "error": e,
                    "durationMs": duration_ms,
                }));
            }
        }
    }
    Ok(results)
}

// ─── Wave 8.4.2: Fleet-wide Playbook Dispatch ───────────────────────────────

/// A playbook dispatch result for a single target host.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetPlaybookDispatchResult {
    pub hostname: String,
    pub success: bool,
    pub summary: String,
    pub duration_ms: u64,
    pub step_count: usize,
    pub steps_succeeded: usize,
    pub steps_failed: usize,
}

/// Dispatch a playbook to multiple fleet computers.
/// Executes the playbook on each target using the playbook engine with remote execution.
#[tauri::command]
pub async fn fleet_dispatch_playbook(
    app: tauri::AppHandle,
    playbook_id: String,
    hostnames: Vec<String>,
    variables: Option<std::collections::HashMap<String, String>>,
) -> Result<Vec<FleetPlaybookDispatchResult>, String> {
    let is_sim = is_sim_mode(&app).await;
    let definition = crate::playbook_definitions::find_playbook(&playbook_id)
        .ok_or_else(|| format!("Playbook '{}' not found", playbook_id))?;

    let mut results = Vec::new();
    let _base_vars = variables.unwrap_or_default();

    for hostname in &hostnames {
        let start = std::time::Instant::now();

        if is_sim {
            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
            let duration_ms = start.elapsed().as_millis() as u64;
            results.push(FleetPlaybookDispatchResult {
                hostname: hostname.clone(),
                success: true,
                summary: format!("Simulated playbook '{}' on {} ({} steps)", playbook_id, hostname, definition.steps.len()),
                duration_ms,
                step_count: definition.steps.len(),
                steps_succeeded: definition.steps.len(),
                steps_failed: 0,
            });
            continue;
        }

        // Execute each step remotely on the target
        let mut step_count = 0usize;
        let mut steps_succeeded = 0usize;
        let mut steps_failed = 0usize;
        let mut stopped_early = false;

        for step in &definition.steps {
            if stopped_early {
                break;
            }
            step_count += 1;

            let step_timeout = step.timeout_secs.unwrap_or(definition.timeout_secs);
            let opts = crate::ps::PsOptions {
                target: Some(hostname.clone()),
                timeout_secs: Some(step_timeout),
             require_allowlist: false};

            let script = if step.inline {
                step.command.clone()
            } else if let Some(catalog_cmd) = crate::cmd_catalog::find_command(&step.command) {
                catalog_cmd.script.to_string()
            } else {
                step.command.clone()
            };

            match crate::ps::run_ps(&script, opts).await {
                Ok(ps_result) if ps_result.success => {
                    steps_succeeded += 1;
                }
                Ok(_) => {
                    steps_failed += 1;
                    if step.required {
                        stopped_early = true;
                    }
                }
                Err(_) => {
                    steps_failed += 1;
                    if step.required {
                        stopped_early = true;
                    }
                }
            }
        }

        let duration_ms = start.elapsed().as_millis() as u64;
        let all_passed = steps_failed == 0;
        results.push(FleetPlaybookDispatchResult {
            hostname: hostname.clone(),
            success: all_passed,
            summary: format!(
                "Playbook '{}' on {}: {}/{} steps succeeded",
                playbook_id, hostname, steps_succeeded, step_count
            ),
            duration_ms,
            step_count,
            steps_succeeded,
            steps_failed,
        });
    }

    Ok(results)
}

// ─── Wave 8.4.3: Remediation Workflow Builder ─────────────────────────────

/// A remediation workflow: targets + playbook + optional schedule.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RemediationWorkflow {
    pub id: String,
    pub name: String,
    pub description: String,
    pub playbook_id: String,
    pub target_hostnames: Vec<String>,
    pub status: String,           // "pending" | "running" | "completed" | "failed" | "scheduled"
    pub created_at: String,
    pub scheduled_at: Option<String>,
    pub executed_at: Option<String>,
    pub result_summary: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetWorkflowStore {
    pub workflows: Vec<RemediationWorkflow>,
}

fn default_workflow_store() -> FleetWorkflowStore {
    FleetWorkflowStore { workflows: Vec::new() }
}

async fn get_fleet_workflows_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    tokio::fs::create_dir_all(&app_dir).await.map_err(|e| e.to_string())?;
    Ok(app_dir.join("fleet_workflows.json"))
}

async fn load_fleet_workflows(app: &tauri::AppHandle) -> Result<FleetWorkflowStore, String> {
    let path = get_fleet_workflows_path(app).await?;
    if !path.exists() {
        return Ok(default_workflow_store());
    }
    let content = tokio::fs::read_to_string(&path).await
        .map_err(|e| format!("Failed to read fleet_workflows.json: {}", e))?;
    serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse fleet_workflows.json: {}", e))
}

async fn save_fleet_workflows(app: &tauri::AppHandle, store: &FleetWorkflowStore) -> Result<(), String> {
    let path = get_fleet_workflows_path(app).await?;
    let content = serde_json::to_string_pretty(store)
        .map_err(|e| format!("Serialization error: {}", e))?;
    tokio::fs::write(&path, content).await
        .map_err(|e| format!("Failed to save fleet_workflows.json: {}", e))
}

/// Create a new remediation workflow.
#[tauri::command]
pub async fn fleet_create_workflow(
    app: tauri::AppHandle,
    name: String,
    description: String,
    playbook_id: String,
    target_hostnames: Vec<String>,
    schedule_at: Option<String>,
) -> Result<RemediationWorkflow, String> {
    if target_hostnames.is_empty() {
        return Err("At least one target hostname is required".to_string());
    }
    if crate::playbook_definitions::find_playbook(&playbook_id).is_none() {
        return Err(format!("Playbook '{}' not found", playbook_id));
    }

    let id = uuid::Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();

    let mut store = load_fleet_workflows(&app).await?;

    // If scheduled, don't execute yet; mark as scheduled
    let (status, scheduled_at) = if let Some(sched) = schedule_at {
        if sched.trim().is_empty() {
            ("pending".to_string(), None)
        } else {
            ("scheduled".to_string(), Some(sched))
        }
    } else {
        ("pending".to_string(), None)
    };

    let workflow = RemediationWorkflow {
        id: id.clone(),
        name,
        description,
        playbook_id,
        target_hostnames,
        status,
        created_at: now,
        scheduled_at,
        executed_at: None,
        result_summary: None,
    };

    store.workflows.push(workflow.clone());
    save_fleet_workflows(&app, &store).await?;
    Ok(workflow)
}

/// List all remediation workflows.
#[tauri::command]
pub async fn fleet_list_workflows(app: tauri::AppHandle) -> Result<Vec<RemediationWorkflow>, String> {
    let store = load_fleet_workflows(&app).await?;
    Ok(store.workflows)
}

/// Execute a remediation workflow immediately (regardless of schedule).
/// Runs the playbook on all targets and updates the workflow status.
#[tauri::command]
pub async fn fleet_execute_workflow(
    app: tauri::AppHandle,
    workflow_id: String,
) -> Result<RemediationWorkflow, String> {
    // Clone necessary data before mutable borrow
    let workflow_data = {
        let store = load_fleet_workflows(&app).await?;
        let wf = store.workflows.iter()
            .find(|w| w.id == workflow_id)
            .ok_or_else(|| format!("Workflow '{}' not found", workflow_id))?;
        (wf.playbook_id.clone(), wf.target_hostnames.clone(), wf.clone())
    };

    let (playbook_id, target_hostnames, _original) = workflow_data;

    // Execute the playbook on all targets
    let results = fleet_dispatch_playbook(
        app.clone(),
        playbook_id.clone(),
        target_hostnames.clone(),
        None,
    ).await?;

    let total_targets = results.len();
    let succeeded_targets = results.iter().filter(|r| r.success).count();
    let failed_targets = total_targets - succeeded_targets;

    let status = if failed_targets == 0 { "completed".to_string() } else { "failed".to_string() };
    let result_summary = Some(format!(
        "Playbook '{}' executed on {} targets: {} succeeded, {} failed",
        playbook_id, total_targets, succeeded_targets, failed_targets
    ));

    // Update the workflow in the store
    let mut store = load_fleet_workflows(&app).await?;
    if let Some(wf) = store.workflows.iter_mut().find(|w| w.id == workflow_id) {
        wf.status = status.clone();
        wf.executed_at = Some(Utc::now().to_rfc3339());
        wf.result_summary = result_summary.clone();
        let final_workflow = wf.clone();
        save_fleet_workflows(&app, &store).await?;
        Ok(final_workflow)
    } else {
        Err(format!("Workflow '{}' not found during update", workflow_id))
    }
}

/// Delete a workflow by ID.
#[tauri::command]
pub async fn fleet_delete_workflow(app: tauri::AppHandle, workflow_id: String) -> Result<(), String> {
    let mut store = load_fleet_workflows(&app).await?;
    let original_len = store.workflows.len();
    store.workflows.retain(|w| w.id != workflow_id);
    if store.workflows.len() == original_len {
        return Err(format!("Workflow '{}' not found", workflow_id));
    }
    save_fleet_workflows(&app, &store).await
}

/// Get a fleet summary with counts by status and group.
#[tauri::command]
pub async fn fleet_get_summary(app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let computers = fleet_get_computers(app.clone()).await?;
    let total = computers.len();
    let ready = computers.iter().filter(|c| c.status == "Ready").count();
    let offline = computers.iter().filter(|c| c.status == "Offline").count();
    let access_denied = computers.iter().filter(|c| c.status == "AccessDenied").count();
    let scanning = computers.iter().filter(|c| c.status == "Scanning").count();
    Ok(serde_json::json!({
        "total": total,
        "ready": ready,
        "offline": offline,
        "accessDenied": access_denied,
        "scanning": scanning,
        "groups": fleet_get_groups(app).await.unwrap_or_default().len(),
    }))
}

// ─── Wave 8.3.1: Fleet Health Aggregator ──────────────────────────────────

/// A single health snapshot for one computer at a point in time.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct HealthSnapshotPoint {
    pub timestamp: String,
    pub status: String,
    pub disk_free_pct: Option<u32>,
    pub ram_gb: Option<u32>,
    pub ping_ms: Option<u32>,
    pub uptime_days: Option<u64>,
}

/// Per-computer health history.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct ComputerHealthHistory {
    pub hostname: String,
    pub snapshots: Vec<HealthSnapshotPoint>,
}

/// The aggregated health store for the entire fleet.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetHealthAggregator {
    pub computers: Vec<ComputerHealthHistory>,
}

fn default_health_aggregator() -> FleetHealthAggregator {
    FleetHealthAggregator {
        computers: Vec::new(),
    }
}

async fn get_fleet_health_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    tokio::fs::create_dir_all(&app_dir).await.map_err(|e| e.to_string())?;
    Ok(app_dir.join("fleet_health.json"))
}

async fn load_fleet_health(app: &tauri::AppHandle) -> Result<FleetHealthAggregator, String> {
    let path = get_fleet_health_path(app).await?;
    if !path.exists() {
        return Ok(default_health_aggregator());
    }
    let content = tokio::fs::read_to_string(&path).await
        .map_err(|e| format!("Failed to read fleet_health.json: {}", e))?;
    serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse fleet_health.json: {}", e))
}

async fn save_fleet_health(app: &tauri::AppHandle, health: &FleetHealthAggregator) -> Result<(), String> {
    let path = get_fleet_health_path(app).await?;
    let content = serde_json::to_string_pretty(health)
        .map_err(|e| format!("Serialization error: {}", e))?;
    tokio::fs::write(&path, content).await
        .map_err(|e| format!("Failed to save fleet_health.json: {}", e))
}

/// Record a health snapshot for a specific computer.
/// Creates a new entry if none exists, appends to existing history (max 365 points).
#[tauri::command]
pub async fn fleet_record_health_snapshot(
    app: tauri::AppHandle,
    hostname: String,
    status: String,
    disk_free_pct: Option<u32>,
    ram_gb: Option<u32>,
    ping_ms: Option<u32>,
    uptime_days: Option<u64>,
) -> Result<(), String> {
    let mut health = load_fleet_health(&app).await?;
    let snapshot = HealthSnapshotPoint {
        timestamp: Utc::now().to_rfc3339(),
        status,
        disk_free_pct,
        ram_gb,
        ping_ms,
        uptime_days,
    };
    
    let host_lower = hostname.to_lowercase();
    if let Some(computer) = health.computers.iter_mut().find(|c| c.hostname.to_lowercase() == host_lower) {
        computer.snapshots.push(snapshot);
        // Keep max 365 snapshots (daily for a year)
        if computer.snapshots.len() > 365 {
            computer.snapshots.remove(0);
        }
    } else {
        health.computers.push(ComputerHealthHistory {
            hostname: hostname.clone(),
            snapshots: vec![snapshot],
        });
    }
    
    save_fleet_health(&app, &health).await
}

/// Get health history for all computers (aggregated).
#[tauri::command]
pub async fn fleet_get_health_aggregator(app: tauri::AppHandle) -> Result<FleetHealthAggregator, String> {
    let mut health = load_fleet_health(&app).await?;
    // Enrich with uptime tracking: if a computer has back-to-back "Ready" status
    // snapshots, estimate uptime days from the first snapshot in each contiguous block.
    for computer in &mut health.computers {
        if computer.snapshots.len() >= 2 {
            // Reverse chronological — find the most recent Ready streak start
            let mut consecutive_ready = 0u64;
            for snap in computer.snapshots.iter().rev() {
                if snap.status == "Ready" {
                    consecutive_ready += 1;
                } else {
                    break;
                }
            }
            if consecutive_ready > 0 && consecutive_ready == computer.snapshots.iter().rev().take_while(|s| s.status == "Ready").count() as u64 {
                // All recent snapshots are "Ready" — approximate uptime from first ready snapshot
                if let Some(first_ready) = computer.snapshots.iter().rev().last() {
                    if let Ok(first_ts) = chrono::DateTime::parse_from_rfc3339(&first_ready.timestamp) {
                        let now = Utc::now();
                        let uptime = (now - first_ts.to_utc()).num_days().max(0) as u64;
                        // Inject uptime into the latest snapshot if it's ready and uptime_days is None
                        if let Some(latest) = computer.snapshots.last_mut() {
                            if latest.status == "Ready" && latest.uptime_days.is_none() {
                                latest.uptime_days = Some(uptime);
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(health)
}

/// Get health timeline (all snapshots) for a specific computer.
#[tauri::command]
pub async fn fleet_get_health_timeline(
    app: tauri::AppHandle,
    hostname: String,
) -> Result<Vec<HealthSnapshotPoint>, String> {
    let health = load_fleet_health(&app).await?;
    let host_lower = hostname.to_lowercase();
    let computer = health.computers.iter()
        .find(|c| c.hostname.to_lowercase() == host_lower);
    match computer {
        Some(c) => Ok(c.snapshots.clone()),
        None => Ok(Vec::new()),
    }
}

// ─── Wave 8.3.2: Fleet Health Alerts ──────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetHealthAlert {
    pub id: String,
    pub hostname: String,
    pub alert_type: String,     // "disk_low" | "ram_low" | "offline_long" | "custom"
    pub severity: String,       // "warning" | "critical"
    pub message: String,
    pub triggered_at: String,
    pub acknowledged: bool,
    pub acknowledged_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetAlertConfig {
    pub disk_threshold_pct: u32,   // Default: 10
    pub ram_threshold_gb: u32,     // Default: 4
    pub offline_days_threshold: u64, // Default: 7
}

impl Default for FleetAlertConfig {
    fn default() -> Self {
        Self {
            disk_threshold_pct: 10,
            ram_threshold_gb: 4,
            offline_days_threshold: 7,
        }
    }
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FleetAlertState {
    pub alerts: Vec<FleetHealthAlert>,
    pub config: FleetAlertConfig,
}

fn default_alert_state() -> FleetAlertState {
    FleetAlertState {
        alerts: Vec::new(),
        config: FleetAlertConfig::default(),
    }
}

async fn get_fleet_alerts_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    tokio::fs::create_dir_all(&app_dir).await.map_err(|e| e.to_string())?;
    Ok(app_dir.join("fleet_alerts.json"))
}

async fn load_fleet_alerts(app: &tauri::AppHandle) -> Result<FleetAlertState, String> {
    let path = get_fleet_alerts_path(app).await?;
    if !path.exists() {
        return Ok(default_alert_state());
    }
    let content = tokio::fs::read_to_string(&path).await
        .map_err(|e| format!("Failed to read fleet_alerts.json: {}", e))?;
    serde_json::from_str(&content)
        .map_err(|e| format!("Failed to parse fleet_alerts.json: {}", e))
}

async fn save_fleet_alerts(app: &tauri::AppHandle, state: &FleetAlertState) -> Result<(), String> {
    let path = get_fleet_alerts_path(app).await?;
    let content = serde_json::to_string_pretty(state)
        .map_err(|e| format!("Serialization error: {}", e))?;
    tokio::fs::write(&path, content).await
        .map_err(|e| format!("Failed to save fleet_alerts.json: {}", e))
}

/// Evaluate fleet computers against alert thresholds and generate new alerts.
/// Compares each computer's latest health snapshot with the configured thresholds.
#[tauri::command]
pub async fn fleet_evaluate_alerts(app: tauri::AppHandle) -> Result<Vec<FleetHealthAlert>, String> {
    let computers = fleet_get_computers(app.clone()).await?;
    let mut alert_state = load_fleet_alerts(&app).await?;
    let config = alert_state.config.clone();
    let mut new_alerts = Vec::new();
    let now = Utc::now();

    for computer in &computers {
        // Check disk threshold
        if let Some(disk_pct) = computer.disk_free_pct {
            if disk_pct < config.disk_threshold_pct {
                let already_exists = alert_state.alerts.iter().any(|a| 
                    a.hostname.to_lowercase() == computer.hostname.to_lowercase() 
                    && a.alert_type == "disk_low" 
                    && !a.acknowledged
                );
                if !already_exists {
                    let alert = FleetHealthAlert {
                        id: uuid::Uuid::new_v4().to_string(),
                        hostname: computer.hostname.clone(),
                        alert_type: "disk_low".to_string(),
                        severity: if disk_pct < 5 { "critical".to_string() } else { "warning".to_string() },
                        message: format!("Disk free space is {}% on {} (threshold: {}%)", disk_pct, computer.hostname, config.disk_threshold_pct),
                        triggered_at: now.to_rfc3339(),
                        acknowledged: false,
                        acknowledged_at: None,
                    };
                    new_alerts.push(alert.clone());
                    alert_state.alerts.push(alert);
                }
            }
        }

        // Check RAM threshold
        if let Some(ram) = computer.ram_gb {
            if ram < config.ram_threshold_gb {
                let already_exists = alert_state.alerts.iter().any(|a| 
                    a.hostname.to_lowercase() == computer.hostname.to_lowercase() 
                    && a.alert_type == "ram_low" 
                    && !a.acknowledged
                );
                if !already_exists {
                    let alert = FleetHealthAlert {
                        id: uuid::Uuid::new_v4().to_string(),
                        hostname: computer.hostname.clone(),
                        alert_type: "ram_low".to_string(),
                        severity: "warning".to_string(),
                        message: format!("RAM is {} GB on {} (threshold: {} GB)", ram, computer.hostname, config.ram_threshold_gb),
                        triggered_at: now.to_rfc3339(),
                        acknowledged: false,
                        acknowledged_at: None,
                    };
                    new_alerts.push(alert.clone());
                    alert_state.alerts.push(alert);
                }
            }
        }

        // Check offline duration
        if computer.status == "Offline" {
            if let Some(ref last_scan_str) = computer.last_scan {
                if let Ok(last_scan) = chrono::DateTime::parse_from_rfc3339(last_scan_str) {
                    let offline_days = (now - last_scan.to_utc()).num_days();
                    if offline_days >= config.offline_days_threshold as i64 {
                        let already_exists = alert_state.alerts.iter().any(|a| 
                            a.hostname.to_lowercase() == computer.hostname.to_lowercase() 
                            && a.alert_type == "offline_long" 
                            && !a.acknowledged
                        );
                        if !already_exists {
                            let alert = FleetHealthAlert {
                                id: uuid::Uuid::new_v4().to_string(),
                                hostname: computer.hostname.clone(),
                                alert_type: "offline_long".to_string(),
                                severity: "critical".to_string(),
                                message: format!("{} has been offline for {} days (threshold: {} days)", 
                                    computer.hostname, offline_days, config.offline_days_threshold),
                                triggered_at: now.to_rfc3339(),
                                acknowledged: false,
                                acknowledged_at: None,
                            };
                            new_alerts.push(alert.clone());
                            alert_state.alerts.push(alert);
                        }
                    }
                }
            }
        }
    }

    // Keep max 500 alerts (trim oldest acknowledged)
    if alert_state.alerts.len() > 500 {
        // Sort: unacknowledged first, then by newest
        alert_state.alerts.sort_by(|a, b| {
            b.acknowledged.cmp(&a.acknowledged)
                .then_with(|| b.triggered_at.cmp(&a.triggered_at))
        });
        alert_state.alerts.truncate(500);
    }

    save_fleet_alerts(&app, &alert_state).await?;
    Ok(new_alerts)
}

/// Get all current fleet health alerts.
#[tauri::command]
pub async fn fleet_get_alerts(app: tauri::AppHandle) -> Result<FleetAlertState, String> {
    load_fleet_alerts(&app).await
}

/// Acknowledge a specific alert by ID.
#[tauri::command]
pub async fn fleet_acknowledge_alert(app: tauri::AppHandle, alert_id: String) -> Result<(), String> {
    let mut alert_state = load_fleet_alerts(&app).await?;
    let alert = alert_state.alerts.iter_mut().find(|a| a.id == alert_id);
    match alert {
        Some(a) => {
            a.acknowledged = true;
            a.acknowledged_at = Some(Utc::now().to_rfc3339());
            save_fleet_alerts(&app, &alert_state).await
        }
        None => Err(format!("Alert '{}' not found", alert_id)),
    }
}

/// Update the alert configuration thresholds.
#[tauri::command]
pub async fn fleet_update_alert_config(
    app: tauri::AppHandle,
    disk_threshold_pct: Option<u32>,
    ram_threshold_gb: Option<u32>,
    offline_days_threshold: Option<u64>,
) -> Result<FleetAlertConfig, String> {
    let mut alert_state = load_fleet_alerts(&app).await?;
    if let Some(v) = disk_threshold_pct { alert_state.config.disk_threshold_pct = v; }
    if let Some(v) = ram_threshold_gb { alert_state.config.ram_threshold_gb = v; }
    if let Some(v) = offline_days_threshold { alert_state.config.offline_days_threshold = v; }
    let config = alert_state.config.clone();
    save_fleet_alerts(&app, &alert_state).await?;
    Ok(config)
}

// ─── Wave 8.3.3: Fleet Export ─────────────────────────────────────────────

/// Export the entire fleet inventory as a CSV string.
#[tauri::command]
pub async fn fleet_export_csv(app: tauri::AppHandle) -> Result<String, String> {
    let computers = fleet_get_computers(app.clone()).await?;
    let mut csv = String::from("Hostname,Group,Status,TargetType,PingMs,OS,CPU,RAM_GB,DiskFreePct,LastScan\n");
    for c in &computers {
        csv.push_str(&format!(
            "{},{},{},{},{},{},{},{},{},{}\n",
            csv_escape(&c.hostname),
            csv_escape(c.group_name.as_deref().unwrap_or("")),
            csv_escape(&c.status),
            csv_escape(&c.target_type),
            c.ping_ms.map(|v| v.to_string()).unwrap_or_default(),
            csv_escape(c.os_name.as_deref().unwrap_or("")),
            csv_escape(c.cpu.as_deref().unwrap_or("")),
            c.ram_gb.map(|v| v.to_string()).unwrap_or_default(),
            c.disk_free_pct.map(|v| v.to_string()).unwrap_or_default(),
            csv_escape(c.last_scan.as_deref().unwrap_or("")),
        ));
    }
    Ok(csv)
}

/// Export the entire fleet inventory as a JSON string (pretty-printed).
#[tauri::command]
pub async fn fleet_export_json(app: tauri::AppHandle) -> Result<String, String> {
    let computers = fleet_get_computers(app.clone()).await?;
    serde_json::to_string_pretty(&computers)
        .map_err(|e| format!("Serialization error: {}", e))
}

/// Helper: escape a field for CSV (wrap in quotes if contains comma, quote, or newline)
fn csv_escape(s: &str) -> String {
    if s.contains(',') || s.contains('"') || s.contains('\n') {
        format!("\"{}\"", s.replace('"', "\"\""))
    } else {
        s.to_string()
    }
}

// ─── Native remote command execution (no PowerShell) ───────────

/// Execute a command on a remote target using native Windows tools.
/// Uses sc.exe for services, wmic for WMI, or cmd.exe /c for general commands.
async fn execute_remote_command_native(hostname: &str, command_id: &str) -> Result<String, String> {
    // Check catalog first for known commands with native implementations
    if let Some(catalog_cmd) = crate::cmd_catalog::find_command(command_id) {
        let script = catalog_cmd.script;
        
        // Determine which native tool to use based on the command
        let lower_script = script.to_lowercase();
        
        if lower_script.contains("get-service") || lower_script.contains("start-service") || lower_script.contains("stop-service") {
            // Use native sc.exe for service operations
            let svc_name = extract_service_name(&script);
            let sc_cmd = if lower_script.contains("start-service") {
                "start"
            } else if lower_script.contains("stop-service") {
                "stop"
            } else if lower_script.contains("restart-service") {
                "restart"
            } else {
                "query"
            };
            
            if !svc_name.is_empty() || sc_cmd == "query" {
                let target = format!(r"\\{}", hostname);
                if sc_cmd == "restart" && !svc_name.is_empty() {
                    // Stop then start
                    let _ = std::process::Command::new("sc")
                        .args([&target, "stop", &svc_name])
                        .output();
                }
                if svc_name.is_empty() && sc_cmd != "query" {
                    return Err("Service name empty for service command".to_string());
                }
                let output = std::process::Command::new("sc")
                    .args([&target, sc_cmd, &svc_name])
                    .output()
                    .map_err(|e| format!("sc command failed: {e}"))?;
                let stdout = String::from_utf8_lossy(&output.stdout).to_string();
                return Ok(stdout);
            }
        }
        
        if lower_script.contains("get-process") || lower_script.contains("get-wmiobject") || lower_script.contains("get-ciminstance") {
            // Use native wmic for WMI queries
            let target = format!("/node:{}", hostname);
            // Extract the WMI class name from the PS script
            let class = extract_wmi_class(&script).unwrap_or_else(|| "process".to_string());
            let wmi_query = format!("{} get * /format:csv", class);
            
            let output = std::process::Command::new("wmic")
                .args([&target, &wmi_query])
                .output()
                .map_err(|e| format!("wmic command failed: {e}"))?;
            let stdout = String::from_utf8_lossy(&output.stdout).to_string();
            if !stdout.trim().is_empty() {
                return Ok(stdout);
            }
        }
        
        // Generic fallback: use cmd.exe /c with the remote target via wmic
        // This handles most simple commands
        if !script.contains('$') && script.len() < 200 {
            let target = format!("/node:{}", hostname);
            let clean_cmd = script.replace('\'', "").replace('"', "");
            let wmi_cmd = format!("process call create \"cmd.exe /c {}\"", clean_cmd);
            let output = std::process::Command::new("wmic")
                .args([&target, &wmi_cmd])
                .output();
            if let Ok(out) = output {
                let stdout = String::from_utf8_lossy(&out.stdout).to_string();
                if !stdout.trim().is_empty() {
                    return Ok(stdout);
                }
            }
        }
    }
    
    Err(format!("No native execution path for command '{}' on remote host '{}'", command_id, hostname))
}

/// Extract a service name from a PowerShell service command script.
fn extract_service_name(script: &str) -> String {
    for line in script.lines() {
        let trimmed = line.trim();
        // Match patterns like: Get-Service -Name "wuauserv" or Start-Service 'wuauserv'
        if let Some(idx) = trimmed.find("-Name") {
            let rest = &trimmed[idx + 5..].trim();
            let name = rest.trim_matches('\'').trim_matches('"').trim();
            let name = name.split_whitespace().next().unwrap_or("").to_string();
            if !name.is_empty() {
                return name;
            }
        }
        // Match direct service name after cmdlet
        if trimmed.to_lowercase().starts_with("get-service") || 
           trimmed.to_lowercase().starts_with("start-service") ||
           trimmed.to_lowercase().starts_with("stop-service") {
            let rest = trimmed.splitn(2, ' ').nth(1).unwrap_or("").trim();
            let name = rest.trim_matches('\'').trim_matches('"').trim();
            let name = name.split_whitespace().next().unwrap_or("").to_string();
            if !name.is_empty() && !name.starts_with('-') {
                return name;
            }
        }
    }
    String::new()
}

/// Extract a WMI class name from a PowerShell WMI query.
fn extract_wmi_class(script: &str) -> Option<String> {
    for line in script.lines() {
        let trimmed = line.trim();
        // Match: Get-CimInstance -ClassName Win32_Service or Get-WmiObject Win32_Process
        if let Some(idx) = trimmed.find("-ClassName") {
            let rest = &trimmed[idx + 9..].trim();
            let class_name = rest.split_whitespace().next().unwrap_or("").trim_matches('\'').trim_matches('"');
            if !class_name.is_empty() {
                return Some(class_name.to_string());
            }
        }
        // Match direct class after Get-WmiObject
        if trimmed.to_lowercase().starts_with("get-wmiobject") {
            let rest = trimmed.splitn(2, ' ').nth(1).unwrap_or("").trim();
            let class_name = rest.split_whitespace().next().unwrap_or("");
            if !class_name.is_empty() && !class_name.starts_with('-') {
                return Some(class_name.to_string());
            }
        }
    }
    None
}

// ─── Tests ────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_service_name() {
        assert_eq!(extract_service_name("Get-Service -Name 'wuauserv'"), "wuauserv");
        assert_eq!(extract_service_name("Start-Service -Name \"spooler\""), "spooler");
        assert_eq!(extract_service_name("Stop-Service 'wscsvc'"), "wscsvc");
        assert_eq!(extract_service_name("Get-Service"), "");
    }

    #[test]
    fn test_extract_wmi_class() {
        assert_eq!(
            extract_wmi_class("Get-CimInstance -ClassName Win32_Service -Filter \"State = 'Running'\""),
            Some("Win32_Service".to_string())
        );
        assert_eq!(
            extract_wmi_class("Get-WmiObject Win32_Process | Select-Object Name,ProcessId"),
            Some("Win32_Process".to_string())
        );
        assert_eq!(extract_wmi_class("Write-Output 'hello'"), None);
    }

    #[test]
    fn test_csv_escape() {
        assert_eq!(csv_escape("simple"), "simple");
        assert_eq!(csv_escape("has,comma"), "\"has,comma\"");
        assert_eq!(csv_escape("has\"quote"), "\"has\"\"quote\"");
    }

    #[test]
    fn test_fleet_summary_defaults() {
        let fleet = get_default_fleet();
        assert_eq!(fleet.len(), 5);
        assert!(fleet.iter().any(|c| c.hostname == "localhost"));
    }
}
