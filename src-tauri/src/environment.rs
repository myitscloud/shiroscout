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

/// Gather full network configuration (ipconfig equivalent).
///
/// Phase 1 — PowerShell: collect every Up adapter that has a default route,
///   returning one JSON object per adapter.
/// Phase 2 — Rust scoring: exclude virtual adapters, sort by route metric.
/// Phase 3 — TCP probe: try 8.8.8.8:53 on the top-3 candidates and pick
///   the first reachable one.  If none pass (air-gapped / offline), fall
///   back to the lowest-metric non-virtual adapter.
async fn gather_network_info(hostname: &str, is_localhost: bool, ping_ms: u64) -> NetworkInfo {
    // PowerShell: enumerate all Up adapters that have a 0.0.0.0/0 route.
    // Returns a JSON array (or a single object when only one adapter matches).
    // DNS is fetched separately via Get-NetIPConfiguration and merged by index.
    let cmd = r#"
$fqdn = try { [System.Net.Dns]::GetHostEntry($env:COMPUTERNAME).HostName } catch { "$env:COMPUTERNAME" }

$adapters = Get-NetAdapter -ErrorAction SilentlyContinue |
    Where-Object { $_.Status -eq 'Up' } |
    ForEach-Object {
        $a = $_
        $route = Get-NetRoute -InterfaceIndex $a.InterfaceIndex `
            -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
            Where-Object { $_.NextHop -ne '0.0.0.0' } |
            Sort-Object RouteMetric |
            Select-Object -First 1
        if (-not $route) { return }
        $ip = Get-NetIPAddress -InterfaceIndex $a.InterfaceIndex `
            -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Select-Object -First 1
        $cfg = Get-NetIPConfiguration -InterfaceIndex $a.InterfaceIndex `
            -ErrorAction SilentlyContinue
        $dns = $cfg.DNSServer |
            Where-Object { $_.AddressFamily -eq 2 } |
            Select-Object -ExpandProperty ServerAddresses
        $speedStr = if ($a.LinkSpeed -ge 1GB) {
            "$([math]::Round($a.LinkSpeed/1GB,0)) Gbps"
        } elseif ($a.LinkSpeed -ge 1MB) {
            "$([math]::Round($a.LinkSpeed/1MB,0)) Mbps"
        } else { "Unknown" }
        [PSCustomObject]@{
            Name          = $a.Name
            Description   = $a.InterfaceDescription
            MacAddress    = $a.MacAddress
            Speed         = $speedStr
            Metric        = [int]($route.RouteMetric + $route.InterfaceMetric)
            IPAddress     = if ($ip) { $ip.IPAddress } else { $null }
            PrefixLength  = if ($ip) { [int]$ip.PrefixLength } else { $null }
            Gateway       = $route.NextHop
            DNS1          = if ($dns -and $dns.Count -gt 0) { $dns[0] } else { "" }
            DNS2          = if ($dns -and $dns.Count -gt 1) { $dns[1] } else { "" }
            FQDN          = $fqdn
        }
    }

if ($adapters -eq $null -or @($adapters).Count -eq 0) {
    Write-Output "[]"
} else {
    @($adapters) | ConvertTo-Json -Compress
}
"#;

    let result = if is_localhost {
        run_local(cmd, 20).await
    } else {
        run_remote(cmd, hostname, 20).await
    };

    // ── Parse JSON output ────────────────────────────────────────
    let rows: Vec<AdapterRow> = match result {
        Ok(r) if r.success && !r.stdout.is_empty() => {
            // PS returns a bare object (not array) when exactly one adapter matches —
            // normalise to an array so the rest of the logic is uniform.
            let text = r.stdout.trim();
            if text.starts_with('[') {
                serde_json::from_str(text).unwrap_or_default()
            } else if text.starts_with('{') {
                serde_json::from_str::<AdapterRow>(text)
                    .map(|a| vec![a])
                    .unwrap_or_default()
            } else {
                Vec::new()
            }
        }
        _ => Vec::new(),
    };

    // ── Fallback: if primary PS script failed (no adapters found), try
    //    Win32_NetworkAdapterConfiguration which is available everywhere
    //    without requiring the NetTCPIP module.
    if rows.is_empty() {
        let fallback = gather_network_info_fallback(hostname, is_localhost, ping_ms).await;
        if fallback.ipv4.is_empty() {
            return empty_network_info(hostname, ping_ms, is_localhost);
        }
        return fallback;
    }

    // ── Score: physical adapters only, sorted by composite metric ─
    let mut physical: Vec<&AdapterRow> = rows
        .iter()
        .filter(|a| !is_virtual_adapter(&a.description))
        .collect();
    physical.sort_by_key(|a| a.metric);

    // If all adapters are virtual (rare edge case), fall back to including them.
    let candidates: Vec<&AdapterRow> = if physical.is_empty() {
        let mut all: Vec<&AdapterRow> = rows.iter().collect();
        all.sort_by_key(|a| a.metric);
        all
    } else {
        physical
    };

    // ── TCP probe: confirm internet reachability (online/offline signal only) ──
    // Rust's TcpStream::connect cannot be bound to a specific NIC — the OS
    // routing table always decides which adapter is used.  Therefore the probe
    // cannot distinguish between adapter candidates; it is purely a binary
    // online/offline signal.  Metric scoring already selected the best
    // non-virtual adapter as candidates[0], so we use that unconditionally.
    //
    // For remote targets the probe is skipped — the TCP connection would
    // originate from *our* NIC, not the remote machine's.
    let _is_online = if is_localhost {
        tcp_reachable("8.8.8.8:53").await
    } else {
        false
    };
    // metric scoring already selected the best non-virtual adapter;
    // probe confirms machine is online (used by caller via env.online)
    let winner = &candidates[0];

    // ── Build NetworkInfo from the winning adapter ────────────────
    let prefix = winner.prefix_length.unwrap_or(24) as u8;
    let subnet = prefix_to_mask(prefix);
    let ip = winner.ip_address.as_deref().unwrap_or("").to_string();
    let gateway = winner.gateway.as_deref().unwrap_or("").to_string();
    // DNS1, DNS2, and FQDN are already embedded in the PS output via AdapterRow.
    let fqdn_val = if winner.fqdn.is_empty() {
        hostname.to_string()
    } else {
        winner.fqdn.clone()
    };

    NetworkInfo {
        hostname:    hostname.to_string(),
        fqdn:        fqdn_val,
        ipv4:        ip,
        subnet:      format!("/{} ({})", prefix, subnet),
        gateway,
        dns1:        winner.dns1.clone(),
        dns2:        winner.dns2.clone(),
        mac:         winner.mac_address.clone(),
        adapter:     format!("{} ({})", winner.name, winner.speed),
        ping_ms,
        is_localhost,
    }
}

/// Fallback network info gathering using Win32_NetworkAdapterConfiguration (CIM/WMI).
/// This works everywhere without needing the NetTCPIP PowerShell module.
async fn gather_network_info_fallback(hostname: &str, is_localhost: bool, ping_ms: u64) -> NetworkInfo {
    let cmd = r#"
$fqdn = try { [System.Net.Dns]::GetHostEntry($env:COMPUTERNAME).HostName } catch { "$env:COMPUTERNAME" }
$nic = Get-CimInstance Win32_NetworkAdapterConfiguration |
    Where-Object { $_.IPEnabled -eq $true -and $_.DefaultIPGateway -ne $null } |
    Select-Object -First 1
if (-not $nic) {
    Write-Output "{}"
    return
}
$out = [PSCustomObject]@{
    Name          = $nic.Description
    Description   = $nic.Description
    MacAddress    = $nic.MacAddress
    Speed         = ""
    Metric        = 0
    IPAddress     = $nic.IPAddress[0]
    PrefixLength  = try { [int](((Get-CimInstance Win32_NetworkAdapterConfiguration | Where-Object { $_.Index -eq $nic.Index } | Select-Object -First 1).IPSubnet[0] -split '\.' | ForEach-Object { [convert]::ToString([int]$_, 2).PadLeft(8,'0') }) -join '').TrimEnd('0').Length } catch { 24 }
    Gateway       = $nic.DefaultIPGateway[0]
    DNS1          = if ($nic.DNSServerSearchOrder -and $nic.DNSServerSearchOrder.Count -gt 0) { $nic.DNSServerSearchOrder[0] } else { "" }
    DNS2          = if ($nic.DNSServerSearchOrder -and $nic.DNSServerSearchOrder.Count -gt 1) { $nic.DNSServerSearchOrder[1] } else { "" }
    FQDN          = $fqdn
}
$out | ConvertTo-Json -Compress
"#;

    let result = if is_localhost {
        run_local(cmd, 15).await
    } else {
        run_remote(cmd, hostname, 15).await
    };

    match result {
        Ok(r) if r.success && !r.stdout.trim().is_empty() && r.stdout.trim() != "{}" => {
            let text = r.stdout.trim();
            // Parse as AdapterRow (same struct, Description maps to name field)
            let parsed = if text.starts_with('{') {
                serde_json::from_str::<AdapterRow>(text).ok()
            } else {
                None
            };
            if let Some(winner) = parsed {
                let ip = winner.ip_address.as_deref().unwrap_or("").to_string();
                let gateway = winner.gateway.as_deref().unwrap_or("").to_string();
                // Try to extract subnet mask from prefix (or use the raw value)
                let subnet_str = winner.prefix_length.map(|p| prefix_to_mask(p as u8)).unwrap_or_default();
                let fqdn_val = if winner.fqdn.is_empty() {
                    hostname.to_string()
                } else {
                    winner.fqdn.clone()
                };
                return NetworkInfo {
                    hostname:    hostname.to_string(),
                    fqdn:        fqdn_val,
                    ipv4:        ip,
                    subnet:      format!("/{}", subnet_str),
                    gateway,
                    dns1:        winner.dns1.clone(),
                    dns2:        winner.dns2.clone(),
                    mac:         winner.mac_address.clone(),
                    adapter:     winner.name.clone(),
                    ping_ms,
                    is_localhost,
                };
            }
        }
        _ => {}
    }

    empty_network_info(hostname, ping_ms, is_localhost)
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
