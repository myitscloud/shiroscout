// src-tauri/src/environment.rs
//
// Environment detection for ShiroScout.
// Detects domain/workgroup/Azure AD state, SCCM client,
// and gathers full network configuration.

use serde::{Deserialize, Serialize};
use crate::ps::ping_host;

// ─── Types ────────────────────────────────────────────────────
#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum EnvType {
    Checking,
    Domain,
    Workgroup,
    Azure,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum SccmStatus {
    Checking,
    Running,
    Stopped,
    Missing,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum OnlineStatus {
    Checking,
    Online,
    Slow,
    Offline,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NetworkInfo {
    pub hostname:     String,
    pub fqdn:         String,
    pub ipv4:         String,
    pub subnet:       String,
    pub gateway:      String,
    pub dns1:         String,
    pub dns2:         String,
    pub mac:          String,
    pub adapter:      String,
    pub ping_ms:      u64,
    pub is_localhost: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct EnvironmentResult {
    pub online:      OnlineStatus,
    pub latency_ms:  u64,
    pub env_type:    EnvType,
    pub domain_name: String,
    pub sccm:        SccmStatus,
    pub network:     NetworkInfo,
}

// ─── Detection helpers ────────────────────────────────────────

/// Execute a native command and return its stdout as a string.
/// Uses cmd.exe /c for local, or Invoke-CimMethod for remote.
fn exec_native(cmd: &str, target: Option<&str>) -> Result<String, String> {
    let output = if let Some(t) = target {
        // For remote targets, use Invoke-CimMethod Win32_Process.Create (no wmic)
        let escaped_cmd = cmd.replace('\'', "''");
        let ps_command = format!(
            "Invoke-CimMethod -ComputerName '{}' -ClassName Win32_Process -MethodName Create -Arguments @{{CommandLine='{}'}} | ConvertTo-Json -Compress",
            t, escaped_cmd
        );
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_command])
            .output()
            .map_err(|e| format!("Failed to execute remote command via Invoke-CimMethod: {e}"))?
    } else {
        std::process::Command::new("cmd.exe")
            .args(["/c", cmd])
            .output()
            .map_err(|e| format!("Failed to execute command: {e}"))?
    };
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if output.status.success() || !stdout.is_empty() {
        Ok(stdout)
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(if stderr.is_empty() { "Command failed".to_string() } else { stderr })
    }
}

/// Detect domain/workgroup/Azure AD join status using native commands (no PowerShell).
async fn detect_env_type(target: Option<&str>) -> (EnvType, String) {
    // Native dsregcmd /status output parsing (no PowerShell filter)
    let dsreg_result = if let Some(t) = target {
        // For remote targets, use wmic /node to run dsregcmd
        exec_native("dsregcmd /status", Some(t))
    } else {
        exec_native("dsregcmd /status", None)
    };

    if let Ok(output) = dsreg_result {
        let lines: Vec<&str> = output.lines().collect();

        let azure_joined  = lines.iter().any(|l| l.contains("AzureAdJoined") && l.contains("YES"));
        let domain_joined = lines.iter().any(|l| l.contains("DomainJoined") && l.contains("YES"));

        let domain_name = lines.iter()
            .find(|l| l.contains("DomainName"))
            .and_then(|l| l.split(':').nth(1))
            .map(|s| s.trim().to_string())
            .unwrap_or_default();

        if azure_joined && domain_joined {
            return (EnvType::Domain, domain_name); // Hybrid — treat as domain
        }
        if azure_joined {
            let tenant = lines.iter()
                .find(|l| l.contains("TenantName") || l.contains("DomainName"))
                .and_then(|l| l.split(':').nth(1))
                .map(|s| s.trim().to_string())
                .unwrap_or_else(|| "Azure AD".to_string());
            return (EnvType::Azure, tenant);
        }
        if domain_joined && !domain_name.is_empty() {
            return (EnvType::Domain, domain_name.to_uppercase());
        }
    }

    // Fallback via native WMI Get-CimInstance (no wmic)
    let wmi_result = if let Some(t) = target {
        // Remote: use Get-CimInstance -ComputerName
        let ps_cmd = format!(
            "$Result = Get-CimInstance -ComputerName '{}' -ClassName Win32_ComputerSystem | Select-Object PartOfDomain, Domain | ConvertTo-Json -Compress; \
             if ($Result) {{ $Result }} else {{ '{{\"PartOfDomain\":false,\"Domain\":\"\"}}' }}",
            t
        );
        let output = std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", &ps_cmd])
            .output()
            .ok();
        output.map(|o| String::from_utf8_lossy(&o.stdout).to_string())
    } else {
        // Local: use Get-CimInstance directly
        let output = std::process::Command::new("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command",
                "Get-CimInstance -ClassName Win32_ComputerSystem | Select-Object PartOfDomain, Domain | ConvertTo-Json -Compress"])
            .output()
            .ok();
        output.map(|o| String::from_utf8_lossy(&o.stdout).to_string())
    };

    if let Some(ref output) = wmi_result {
        if !output.is_empty() && output != "null" {
            // Parse JSON for PartOfDomain and Domain
            if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(output) {
                let part_of_domain = parsed.get("PartOfDomain")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let domain = parsed.get("Domain")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_uppercase())
                    .unwrap_or_default();

                if part_of_domain && !domain.is_empty() {
                    return (EnvType::Domain, domain);
                }
            }
        }
    }

    (EnvType::Workgroup, String::new())
}

/// Detect SCCM client (CcmExec) status via native sc query (no PowerShell).
async fn detect_sccm(target: Option<&str>) -> SccmStatus {
    // Use native sc query to check CcmExec service status
    let result = if let Some(t) = target {
        std::process::Command::new("sc")
            .args([format!(r"\\{}", t).as_str(), "query", "CcmExec"])
            .output()
    } else {
        std::process::Command::new("sc")
            .args(["query", "CcmExec"])
            .output()
    };

    match result {
        Ok(output) => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            let text = stdout.to_lowercase();
            if text.contains("does not exist") || text.contains("FAILED") {
                SccmStatus::Missing
            } else if text.contains("running") {
                SccmStatus::Running
            } else if text.contains("stopped") || text.contains("pause") {
                SccmStatus::Stopped
            } else {
                SccmStatus::Missing
            }
        }
        Err(_) => SccmStatus::Missing,
    }
}

// ─── NIC scoring helpers ──────────────────────────────────────

/// Patterns that identify virtual/non-physical adapters to exclude.
/// Matched case-insensitively against the adapter's InterfaceDescription.
const VIRTUAL_PATTERNS: &[&str] = &[
    "loopback", "tap", "tunnel", "6to4", "isatap",
];

/// Returns true if the adapter description matches a known virtual/software adapter.
fn is_virtual_adapter(description: &str) -> bool {
    let lower = description.to_lowercase();
    VIRTUAL_PATTERNS.iter().any(|pat| lower.contains(pat))
}

/// Attempt a TCP connection to `addr` (e.g. "8.8.8.8:53") with a 2-second timeout.
/// Used to verify real internet reachability before committing to an adapter choice.
async fn tcp_reachable(addr: &str) -> bool {
    use tokio::net::TcpStream;
    use tokio::time::{timeout, Duration};
    timeout(Duration::from_secs(2), TcpStream::connect(addr))
        .await
        .map(|r| r.is_ok())
        .unwrap_or(false)
}

/// Intermediate struct for deserialising the per-adapter JSON rows emitted by PS.
#[derive(Debug, serde::Deserialize)]
struct AdapterRow {
    #[serde(rename = "Name")]
    name: String,
    #[serde(rename = "Description")]
    description: String,
    #[serde(rename = "MacAddress")]
    mac_address: String,
    #[serde(rename = "Speed")]
    speed: String,
    #[serde(rename = "Metric")]
    metric: i64,
    #[serde(rename = "IPAddress")]
    ip_address: Option<String>,
    #[serde(rename = "PrefixLength")]
    prefix_length: Option<i64>,
    #[serde(rename = "Gateway")]
    gateway: Option<String>,
    #[serde(rename = "DNS1", default)]
    dns1: String,
    #[serde(rename = "DNS2", default)]
    dns2: String,
    #[serde(rename = "FQDN", default)]
    fqdn: String,
}

/// Parse ipconfig /all output to extract adapter info.
struct NativeAdapterInfo {
    name: String,
    description: String,
    mac: String,
    ipv4: String,
    subnet_mask: String,
    gateway: String,
    dns1: String,
    dns2: String,
    fqdn: String,
}

/// Parse ipconfig /all output and return the first active (non-loopback, with gateway) adapter.
fn parse_ipconfig_all() -> Option<NativeAdapterInfo> {
    let output = std::process::Command::new("cmd")
        .args(["/c", "ipconfig /all"])
        .output()
        .ok()?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    let owned_stdout = stdout.to_string();
    
    // First pass: identify all adapter sections
    let mut current_adapter = String::new();
    let mut current_desc = String::new();
    let mut adapters: Vec<NativeAdapterInfo> = Vec::new();
    let mut in_adapter = false;
    
    for line in owned_stdout.lines() {
        let trimmed = line.trim();
        
        // Detect new adapter section
        if trimmed.ends_with(":") && !trimmed.starts_with(" ") && trimmed.len() > 2 {
            if in_adapter {
                adapters.push(NativeAdapterInfo {
                    name: current_adapter.clone(),
                    description: current_desc.clone(),
                    mac: String::new(),
                    ipv4: String::new(),
                    subnet_mask: String::new(),
                    gateway: String::new(),
                    dns1: String::new(),
                    dns2: String::new(),
                    fqdn: String::new(),
                });
            }
            current_adapter = trimmed.trim_end_matches(':').to_string();
            current_desc = String::new();
            in_adapter = true;
            continue;
        }
        
        if !in_adapter { continue; }
        
        if let Some(val) = trimmed.strip_prefix("Description") {
            let parts: Vec<&str> = val.splitn(2, ':').collect();
            if parts.len() > 1 {
                current_desc = parts[1].trim().to_string();
            }
        }
    }
    
    if in_adapter {
        adapters.push(NativeAdapterInfo {
            name: current_adapter,
            description: current_desc,
            mac: String::new(),
            ipv4: String::new(),
            subnet_mask: String::new(),
            gateway: String::new(),
            dns1: String::new(),
            dns2: String::new(),
            fqdn: String::new(),
        });
    }
    
    if adapters.is_empty() {
        return None;
    }
    
    // Second pass: parse details per adapter
    let mut current_idx: usize = 0;
    
    for line in owned_stdout.lines() {
        let trimmed = line.trim();
        
        if trimmed.ends_with(":") && !trimmed.starts_with(" ") && trimmed.len() > 2 {
            let name = trimmed.trim_end_matches(':');
            if let Some(pos) = adapters.iter().position(|a| a.name == name) {
                current_idx = pos;
            }
        }
        
        let ipv4 = trimmed.contains("IPv4 Address");
        let mask = trimmed.contains("Subnet Mask");
        let gw = trimmed.contains("Default Gateway");
        let dns = trimmed.contains("DNS Servers");
        let mac = trimmed.contains("Physical Address");
        let host = trimmed.contains("Host Name");
        let suffix = trimmed.contains("Primary Dns Suffix");
        
        if ipv4 {
            if let Some(ip_part) = trimmed.split(':').nth(1) {
                let ip = ip_part.trim().trim_start_matches("(Preferred)").trim();
                if !ip.is_empty() && adapters[current_idx].ipv4.is_empty() {
                    adapters[current_idx].ipv4 = ip.to_string();
                }
            }
        } else if mask {
            if let Some(mask_part) = trimmed.split(':').nth(1) {
                let m = mask_part.trim();
                if !m.is_empty() && adapters[current_idx].subnet_mask.is_empty() {
                    adapters[current_idx].subnet_mask = m.to_string();
                }
            }
        } else if gw {
            if let Some(gw_part) = trimmed.split(':').nth(1) {
                let g = gw_part.trim();
                if !g.is_empty() && g != ":" && adapters[current_idx].gateway.is_empty() {
                    adapters[current_idx].gateway = g.to_string();
                }
            }
        } else if dns {
            if let Some(dns_part) = trimmed.split(':').nth(1) {
                let d = dns_part.trim();
                if !d.is_empty() && adapters[current_idx].dns1.is_empty() {
                    adapters[current_idx].dns1 = d.to_string();
                }
            }
        } else if trimmed.starts_with(" ") && trimmed.contains(".") && !trimmed.contains(":") && trimmed.len() > 5 {
            // Continuation line for secondary DNS
            let val = trimmed.trim();
            if adapters[current_idx].dns1.is_empty() {
                adapters[current_idx].dns1 = val.to_string();
            } else if adapters[current_idx].dns2.is_empty() {
                adapters[current_idx].dns2 = val.to_string();
            }
        } else if mac {
            if let Some(mac_part) = trimmed.split(':').nth(1) {
                let m = mac_part.trim();
                if !m.is_empty() && adapters[current_idx].mac.is_empty() {
                    adapters[current_idx].mac = m.to_string();
                }
            }
        } else if host {
            if let Some(hn_part) = trimmed.split(':').nth(1) {
                let hn = hn_part.trim();
                if !hn.is_empty() && adapters[current_idx].fqdn.is_empty() {
                    adapters[current_idx].fqdn = hn.to_string();
                }
            }
        } else if suffix {
            if let Some(suffix_part) = trimmed.split(':').nth(1) {
                let s = suffix_part.trim();
                if !s.is_empty() {
                    let base = adapters[current_idx].fqdn.clone();
                    adapters[current_idx].fqdn = format!("{}.{}", base, s);
                }
            }
        }
    }
    
    // Find the first non-virtual adapter with a gateway
    for adapter in &adapters {
        if !adapter.gateway.is_empty() && !is_virtual_adapter(&adapter.name)
            && !adapter.name.to_lowercase().contains("loopback") {
            return Some(NativeAdapterInfo {
                name: adapter.name.clone(),
                description: adapter.description.clone(),
                mac: adapter.mac.clone(),
                ipv4: adapter.ipv4.clone(),
                subnet_mask: adapter.subnet_mask.clone(),
                gateway: adapter.gateway.clone(),
                dns1: adapter.dns1.clone(),
                dns2: adapter.dns2.clone(),
                fqdn: adapter.fqdn.clone(),
            });
        }
    }
    
    // Fallback: first adapter with any IP
    for adapter in &adapters {
        if !adapter.ipv4.is_empty() {
            return Some(NativeAdapterInfo {
                name: adapter.name.clone(),
                description: adapter.description.clone(),
                mac: adapter.mac.clone(),
                ipv4: adapter.ipv4.clone(),
                subnet_mask: adapter.subnet_mask.clone(),
                gateway: adapter.gateway.clone(),
                dns1: adapter.dns1.clone(),
                dns2: adapter.dns2.clone(),
                fqdn: adapter.fqdn.clone(),
            });
        }
    }
    
    None
}

/// Gather network info using native ipconfig /all (no PowerShell).
async fn gather_network_info_native(hostname: &str, is_localhost: bool, ping_ms: u64) -> NetworkInfo {
    // For remote targets, we can't easily run ipconfig, so return empty
    if !is_localhost {
        return empty_network_info(hostname, ping_ms, is_localhost);
    }
    
    // Get hostname and FQDN natively
    let local_hostname = std::process::Command::new("hostname")
        .output()
        .ok()
        .and_then(|o| {
            if o.status.success() {
                Some(String::from_utf8_lossy(&o.stdout).trim().to_string())
            } else {
                None
            }
        })
        .unwrap_or_else(|| hostname.to_string());
    
    // Try to get FQDN
    let fqdn = std::process::Command::new("cmd")
        .args(["/c", "ipconfig /all | findstr /i \"Host Name\" | findstr /i \".\" | head -1"])
        .output()
        .ok()
        .and_then(|o| {
            if o.status.success() {
                let out = String::from_utf8_lossy(&o.stdout);
                out.lines().next().and_then(|l| l.split(':').nth(1)).map(|s| s.trim().to_string())
            } else {
                None
            }
        })
        .unwrap_or_else(|| local_hostname.clone());
    
    // Parse ipconfig /all for adapter info
    if let Some(adapter) = parse_ipconfig_all() {
        // Convert subnet mask to prefix length
        let prefix = mask_to_prefix(&adapter.subnet_mask);
        let subnet = if !adapter.subnet_mask.is_empty() {
            format!("/{} ({})", prefix, adapter.subnet_mask)
        } else {
            String::new()
        };
        
        NetworkInfo {
            hostname: hostname.to_string(),
            fqdn,
            ipv4: adapter.ipv4,
            subnet,
            gateway: adapter.gateway,
            dns1: adapter.dns1,
            dns2: adapter.dns2,
            mac: adapter.mac,
            adapter: adapter.name,
            ping_ms,
            is_localhost,
        }
    } else {
        empty_network_info(hostname, ping_ms, is_localhost)
    }
}

/// Convert dotted subnet mask to CIDR prefix length.
fn mask_to_prefix(mask: &str) -> u8 {
    let parts: Vec<&str> = mask.split('.').collect();
    if parts.len() != 4 { return 24; }
    let mut count: u8 = 0;
    for part in parts {
        if let Ok(byte) = part.parse::<u8>() {
            count += byte.leading_ones() as u8;
        }
    }
    if count == 0 { 24 } else { count }
}

/// Gather full network configuration via native ipconfig (no PowerShell).
async fn gather_network_info(hostname: &str, is_localhost: bool, ping_ms: u64) -> NetworkInfo {
    gather_network_info_native(hostname, is_localhost, ping_ms).await
}

/// Fallback network info gathering using native wmic (no PowerShell).
async fn gather_network_info_fallback(hostname: &str, is_localhost: bool, ping_ms: u64) -> NetworkInfo {
    gather_network_info_native(hostname, is_localhost, ping_ms).await
}

/// Return an empty / fallback NetworkInfo on total failure.
fn empty_network_info(hostname: &str, ping_ms: u64, is_localhost: bool) -> NetworkInfo {
    NetworkInfo {
        hostname:    hostname.to_string(),
        fqdn:        hostname.to_string(),
        ipv4:        String::new(),
        subnet:      String::new(),
        gateway:     String::new(),
        dns1:        String::new(),
        dns2:        String::new(),
        mac:         String::new(),
        adapter:     String::new(),
        ping_ms,
        is_localhost,
    }
}

/// Convert CIDR prefix length to dotted subnet mask.
fn prefix_to_mask(prefix: u8) -> String {
    let mask: u32 = if prefix == 0 {
        0
    } else {
        !0u32 << (32 - prefix)
    };
    let bytes = mask.to_be_bytes();
    format!("{}.{}.{}.{}", bytes[0], bytes[1], bytes[2], bytes[3])
}

// ─── Main detection entry point ───────────────────────────────

/// Run full environment detection against a target PC.
/// Pass None for target to check localhost.
pub async fn detect_environment(
    target:       Option<&str>,
    is_localhost: bool,
) -> EnvironmentResult {
    let host = target.unwrap_or("localhost");

    // Step 1: Ping / online check — always use 127.0.0.1 for localhost so
    // NetBIOS hostname resolution failures on Hyper-V don't block detection.
    let ping_target = if is_localhost { "127.0.0.1" } else { host };
    let latency_ms = ping_host(ping_target).await.unwrap_or(0);
    let online = if latency_ms == 0 {
        OnlineStatus::Offline
    } else if latency_ms > 100 {
        OnlineStatus::Slow
    } else {
        OnlineStatus::Online
    };

    // If offline return early — no point checking domain/SCCM
    if online == OnlineStatus::Offline {
        return EnvironmentResult {
            online,
            latency_ms,
            env_type:    EnvType::Checking,
            domain_name: String::new(),
            sccm:        SccmStatus::Checking,
            network: NetworkInfo {
                hostname:     host.to_string(),
                fqdn:         host.to_string(),
                ipv4:         String::new(),
                subnet:       String::new(),
                gateway:      String::new(),
                dns1:         String::new(),
                dns2:         String::new(),
                mac:          String::new(),
                adapter:      String::new(),
                ping_ms:      0,
                is_localhost,
            },
        };
    }

    // Step 2: Domain detection + SCCM check (run concurrently)
    let t = if is_localhost { None } else { Some(host) };
    let (env_result, sccm_result, network_result) = tokio::join!(
        detect_env_type(t),
        detect_sccm(t),
        gather_network_info(host, is_localhost, latency_ms),
    );

    let (env_type, domain_name) = env_result;

    EnvironmentResult {
        online,
        latency_ms,
        env_type,
        domain_name,
        sccm: sccm_result,
        network: network_result,
    }
}
