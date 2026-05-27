// src-tauri/src/environment.rs
//
// Environment detection for ShiroScout.
// Detects domain/workgroup/Azure AD state, SCCM client,
// and gathers full network configuration.

use serde::{Deserialize, Serialize};
use crate::ps::{run_local, run_remote, ping_host};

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

/// Detect domain/workgroup/Azure AD join status.
async fn detect_env_type(target: Option<&str>) -> (EnvType, String) {
    // dsregcmd /status gives the most reliable domain detection
    let dsreg_cmd = "dsregcmd /status 2>$null | Select-String -Pattern 'DomainJoined|AzureAdJoined|DomainName' | ForEach-Object { $_.Line.Trim() }";

    let result = match target {
        Some(t) => run_remote(dsreg_cmd, t, 15).await,
        None    => run_local(dsreg_cmd, 15).await,
    };

    if let Ok(r) = result {
        let output = r.stdout.to_lowercase();
        let lines: Vec<&str> = r.stdout.lines().collect();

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
            // Get tenant name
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

        // Fallback: check Win32_ComputerSystem
        let _ = output; // suppress unused warning
    }

    // Fallback via WMI
    let wmi_cmd = "Get-CimInstance Win32_ComputerSystem | Select-Object -ExpandProperty PartOfDomain";
    let wmi_result = match target {
        Some(t) => run_remote(wmi_cmd, t, 10).await,
        None    => run_local(wmi_cmd, 10).await,
    };

    if let Ok(r) = wmi_result {
        if r.stdout.trim().to_lowercase() == "true" {
            // Get domain name
            let domain_cmd = "Get-CimInstance Win32_ComputerSystem | Select-Object -ExpandProperty Domain";
            let domain_result = match target {
                Some(t) => run_remote(domain_cmd, t, 10).await,
                None    => run_local(domain_cmd, 10).await,
            };
            let domain = domain_result
                .map(|r| r.stdout.trim().to_uppercase())
                .unwrap_or_default();
            return (EnvType::Domain, domain);
        }
    }

    (EnvType::Workgroup, String::new())
}

/// Detect SCCM client (CcmExec) status.
async fn detect_sccm(target: Option<&str>) -> SccmStatus {
    let cmd = "Get-Service -Name CcmExec -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Status";
    let result = match target {
        Some(t) => run_remote(cmd, t, 10).await,
        None    => run_local(cmd, 10).await,
    };

    match result {
        Ok(r) => {
            let status = r.stdout.trim().to_lowercase();
            if status.is_empty() || !r.success {
                SccmStatus::Missing
            } else if status.contains("running") {
                SccmStatus::Running
            } else {
                // Stopped, StartPending, StopPending, etc.
                SccmStatus::Stopped
            }
        }
        Err(_) => SccmStatus::Missing,
    }
}

/// Gather full network configuration (ipconfig equivalent).
async fn gather_network_info(hostname: &str, is_localhost: bool, ping_ms: u64) -> NetworkInfo {
    // Use the default route to identify the primary adapter — reliable on Hyper-V
    // with multiple virtual/physical NICs where Select-First-1 picks the wrong one.
    let cmd = r#"
$route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
    Where-Object { $_.NextHop -ne '0.0.0.0' } |
    Sort-Object { $_.RouteMetric + $_.InterfaceMetric } |
    Select-Object -First 1

$adapter = if ($route) {
    Get-NetIPConfiguration -InterfaceIndex $route.InterfaceIndex -ErrorAction SilentlyContinue
} else {
    Get-NetIPConfiguration |
        Where-Object { $_.IPv4DefaultGateway -ne $null } |
        Where-Object { $_.InterfaceAlias -notmatch 'Hyper-V|VMware|vEthernet|Loopback|Pseudo|Tunnel' } |
        Select-Object -First 1
}
if (-not $adapter) {
    $adapter = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null } | Select-Object -First 1
}

$netAdapter = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceIndex -eq $adapter.InterfaceIndex } | Select-Object -First 1
$dns = $adapter.DNSServer | Where-Object { $_.AddressFamily -eq 2 } | Select-Object -ExpandProperty ServerAddresses
$speed = if ($netAdapter.LinkSpeed -ge 1GB) { "$([math]::Round($netAdapter.LinkSpeed/1GB,0)) Gbps" } elseif ($netAdapter.LinkSpeed -ge 1MB) { "$([math]::Round($netAdapter.LinkSpeed/1MB,0)) Mbps" } else { "Unknown" }
$fqdn = try { [System.Net.Dns]::GetHostEntry($env:COMPUTERNAME).HostName } catch { "$env:COMPUTERNAME" }

[PSCustomObject]@{
    IPv4    = ($adapter.IPv4Address | Select-Object -First 1).IPAddress
    Prefix  = ($adapter.IPv4Address | Select-Object -First 1).PrefixLength
    Gateway = ($adapter.IPv4DefaultGateway | Select-Object -First 1).NextHop
    DNS1    = if ($dns.Count -gt 0) { $dns[0] } else { "" }
    DNS2    = if ($dns.Count -gt 1) { $dns[1] } else { "" }
    MAC     = $netAdapter.MacAddress
    Adapter = "$($netAdapter.Name) ($speed)"
    FQDN    = $fqdn
} | ConvertTo-Json -Compress
"#;

    let result = if is_localhost {
        run_local(cmd, 15).await
    } else {
        run_remote(cmd, hostname, 15).await
    };

    match result {
        Ok(r) if r.success && !r.stdout.is_empty() => {
            // Parse JSON output
            if let Ok(json) = serde_json::from_str::<serde_json::Value>(&r.stdout) {
                let prefix = json["Prefix"].as_i64().unwrap_or(24);
                // Convert prefix length to subnet mask
                let subnet = prefix_to_mask(prefix as u8);

                return NetworkInfo {
                    hostname:     hostname.to_string(),
                    fqdn:         json["FQDN"].as_str().unwrap_or(hostname).to_string(),
                    ipv4:         json["IPv4"].as_str().unwrap_or("").to_string(),
                    subnet:       format!("/{} ({})", prefix, subnet),
                    gateway:      json["Gateway"].as_str().unwrap_or("").to_string(),
                    dns1:         json["DNS1"].as_str().unwrap_or("").to_string(),
                    dns2:         json["DNS2"].as_str().unwrap_or("").to_string(),
                    mac:          json["MAC"].as_str().unwrap_or("").to_string(),
                    adapter:      json["Adapter"].as_str().unwrap_or("Unknown").to_string(),
                    ping_ms,
                    is_localhost,
                };
            }
        }
        _ => {}
    }

    // Return empty info on failure
    NetworkInfo {
        hostname:     hostname.to_string(),
        fqdn:         hostname.to_string(),
        ipv4:         String::new(),
        subnet:       String::new(),
        gateway:      String::new(),
        dns1:         String::new(),
        dns2:         String::new(),
        mac:          String::new(),
        adapter:      String::new(),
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
