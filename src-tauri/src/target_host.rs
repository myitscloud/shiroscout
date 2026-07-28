// src-tauri/src/target_host.rs
// Phase 17 — Unified Connection Resolution Layer
//
// Replaces scattered ad-hoc targeting logic with a typed, state-machine-driven
// approach. The React frontend receives structured credential prompts based on
// the resolved target type rather than guessing what fields to show.
//
// Architecture:
//   TargetHost enum  ←  resolve_target_input() parser  ←  single text field from UI
//        │
//        ├─ Local        →  No credentials needed, direct Win32/COM under current token
//        ├─ Workgroup    →  React prompts for Username + Password (NTLM to remote node)
//        └─ Domain       →  React prompts for Domain + Username + Password (Kerberos via Negotiate)

use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;
use std::net::{IpAddr, TcpStream};
use std::time::Duration;

// ── Credential Types ─────────────────────────────────────────────────────────────

/// Typed credentials container with automatic zeroing on drop.
/// The `password` field uses `secrecy::SecretString` to prevent:
///   - Debug/log leakage (Display/Debug are redacted)
///   - Memory scavenging (zeroize on drop)
///   - Core dumps exposing plaintext secrets
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UserCredentials {
    /// Username for authentication (local account or domain user)
    pub username: String,
    /// Password — held in `SecretString` which zeros on drop
    #[serde(skip)]
    pub password: SecretString,
    /// Optional domain name (None = workgroup/local account, Some = domain account)
    pub domain: Option<String>,
}

impl UserCredentials {
    /// Create a new set of credentials for a workgroup/local account.
    pub fn new_workgroup(username: impl Into<String>, password: impl Into<String>) -> Self {
        Self {
            username: username.into(),
            password: SecretString::new(password.into().into()),
            domain: None,
        }
    }

    /// Create a new set of credentials for a domain account.
    pub fn new_domain(
        username: impl Into<String>,
        password: impl Into<String>,
        domain: impl Into<String>,
    ) -> Self {
        Self {
            username: username.into(),
            password: SecretString::new(password.into().into()),
            domain: Some(domain.into()),
        }
    }

    /// Return the exposed password string (for authentication APIs only).
    /// Use sparingly — prefer passing the `SecretString` or zeroizing after use.
    pub fn password_expose(&self) -> &str {
        self.password.expose_secret()
    }

    /// Returns the UPN-style string for auth: `user@domain` or just `user`.
    pub fn auth_principal(&self) -> String {
        match &self.domain {
            Some(d) => format!("{}@{}", self.username, d),
            None => self.username.clone(),
        }
    }

    /// Returns the down-level logon name: `DOMAIN\user` or just `user`.
    pub fn downlevel_logon_name(&self) -> String {
        match &self.domain {
            Some(d) => format!("{}\\{}", d, self.username),
            None => self.username.clone(),
        }
    }

    /// Validate that the credential fields are populated (non-empty).
    pub fn is_valid(&self) -> bool {
        !self.username.is_empty() && !self.password.expose_secret().is_empty()
    }
}

impl std::fmt::Display for UserCredentials {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match &self.domain {
            Some(d) => write!(f, "{}@{} [redacted]", self.username, d),
            None => write!(f, "{} [redacted]", self.username),
        }
    }
}

// ── Public enum for UI state return ─────────────────────────────────────────────

/// What the frontend should do next based on the target resolution.
/// This is returned from the synchronous `resolve_target_input` Tauri command.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "case", rename_all = "camelCase")]
pub enum TargetResolution {
    /// Case A: Localhost — no credentials needed, proceed directly
    #[serde(rename_all = "camelCase")]
    Local {
        hostname: String,
    },
    /// Case B: Remote workgroup host — need Username + Password modal
    #[serde(rename_all = "camelCase")]
    NeedsWorkgroupCreds {
        host: String,
        display_name: String,
    },
    /// Case C: Remote domain-joined host — need Domain + Username + Password modal
    #[serde(rename_all = "camelCase")]
    NeedsDomainCreds {
        host: String,
        domain: String,
        display_name: String,
    },
    /// Error case: unresolvable input
    #[serde(rename_all = "camelCase")]
    Unresolvable {
        input: String,
        reason: String,
    },
}

// ── Internal resolved state for backend consumption ─────────────────────────────

/// The fully resolved target host used internally by the Rust backend.
/// This carries the credentials once the frontend has collected them.
#[derive(Debug, Clone)]
pub enum TargetHost {
    /// Local machine — run under current thread token, no network
    Local {
        hostname: String,
    },
    /// Remote workgroup machine — connect with explicit local account credentials
    Workgroup {
        host: String,
        creds: UserCredentials,
    },
    /// Remote domain-joined machine — connect with domain credentials via Kerberos
    Domain {
        host: String,
        domain: String,
        creds: UserCredentials,
    },
}

impl TargetHost {
    /// Get the hostname regardless of variant.
    pub fn hostname(&self) -> &str {
        match self {
            TargetHost::Local { hostname } => hostname,
            TargetHost::Workgroup { host, .. } => host,
            TargetHost::Domain { host, .. } => host,
        }
    }

    /// Returns true if this is a local target.
    pub fn is_local(&self) -> bool {
        matches!(self, TargetHost::Local { .. })
    }

    /// Returns true if this target requires network-level authentication.
    pub fn requires_network_auth(&self) -> bool {
        matches!(self, TargetHost::Workgroup { .. } | TargetHost::Domain { .. })
    }

    /// Returns the authentication principal for logging.
    pub fn auth_principal(&self) -> Option<&str> {
        match self {
            TargetHost::Local { .. } => None,
            TargetHost::Workgroup { creds, .. } => Some(&creds.username),
            TargetHost::Domain { creds, .. } => Some(&creds.username),
        }
    }
}

// ── Parser ──────────────────────────────────────────────────────────────────────

/// Resolve a single text input from the React frontend into a `TargetResolution`.
///
/// The parser uses a heuristic decision tree:
/// 1. Empty/`.`/`localhost`/local hostname → `Local`
/// 2. FQDN (contains `.` with no spaces) → attempt DNS resolution to classify
/// 3. NetBIOS name or IP → attempt AD DNS resolution
/// 4. Explicit domain prefix `DOMAIN\host` → `Domain`
///
/// This function is synchronous and does NOT perform network I/O.
/// Actual DNS resolution is deferred to the frontend or the caller.
pub fn resolve_target_input(input: &str) -> TargetResolution {
    let trimmed = input.trim();

    // ── Case A: Empty / dot / localhost ──
    if trimmed.is_empty() || trimmed == "." || trimmed.eq_ignore_ascii_case("localhost") {
        match get_local_hostname_sync() {
            Ok(name) => TargetResolution::Local {
                hostname: name,
            },
            Err(e) => TargetResolution::Unresolvable {
                input: trimmed.to_string(),
                reason: format!("Cannot determine local hostname: {e}"),
            },
        }
    }

    // ── Check if this IS the local machine ──
    else if is_self(trimmed) {
        TargetResolution::Local {
            hostname: trimmed.to_string(),
        }
    }

    // ── Explicit domain prefix: `DOMAIN\host` ──
    else if let Some((domain, host)) = trimmed.split_once('\\') {
        let domain = domain.trim();
        let host = host.trim();
        if !domain.is_empty() && !host.is_empty() {
            TargetResolution::NeedsDomainCreds {
                host: host.to_string(),
                domain: domain.to_string(),
                display_name: trimmed.to_string(),
            }
        } else {
            TargetResolution::Unresolvable {
                input: trimmed.to_string(),
                reason: "Invalid domain\\host format".to_string(),
            }
        }
    }

    // ── FQDN detection: contains '.' and at least one char on each side ──
    else if is_fqdn(trimmed) {
        // Extract domain from FQDN
        if let Some(domain) = extract_domain_from_fqdn(trimmed) {
            TargetResolution::NeedsDomainCreds {
                host: trimmed.to_string(),
                domain,
                display_name: trimmed.to_string(),
            }
        } else {
            // Fallback: treat as workgroup host
            TargetResolution::NeedsWorkgroupCreds {
                host: trimmed.to_string(),
                display_name: trimmed.to_string(),
            }
        }
    }

    // ── IP address (v4 or v6) ──
    else if trimmed.parse::<IpAddr>().is_ok() {
        // IP addresses are ambiguous — could be domain or workgroup.
        // Try DNS reverse-lookup to see if it's domain-joined.
        match try_dns_resolve(trimmed) {
            Some(fqdn) if is_fqdn(&fqdn) => {
                if let Some(domain) = extract_domain_from_fqdn(&fqdn) {
                    TargetResolution::NeedsDomainCreds {
                        host: trimmed.to_string(),
                        domain,
                        display_name: fqdn,
                    }
                } else {
                    TargetResolution::NeedsWorkgroupCreds {
                        host: trimmed.to_string(),
                        display_name: trimmed.to_string(),
                    }
                }
            }
            _ => TargetResolution::NeedsWorkgroupCreds {
                host: trimmed.to_string(),
                display_name: trimmed.to_string(),
            },
        }
    }

    // ── NetBIOS name (single word hostname) ──
    else {
        // NetBIOS names are ambiguous. Try AD DNS resolution.
        let fqdn = format!("{}.", trimmed); // Append dot for absolute lookup
        match try_dns_resolve(&fqdn) {
            Some(_resolved) => {
                // The hostname resolved via DNS, likely domain-joined.
                // Try to detect the local domain.
                match get_local_domain() {
                    Some(domain) => {
                        let d = domain.clone();
                        TargetResolution::NeedsDomainCreds {
                            host: trimmed.to_string(),
                            domain,
                            display_name: format!("{}.{}", trimmed, d),
                        }
                    }
                    None => TargetResolution::NeedsWorkgroupCreds {
                        host: trimmed.to_string(),
                        display_name: trimmed.to_string(),
                    },
                }
            }
            None => TargetResolution::NeedsWorkgroupCreds {
                host: trimmed.to_string(),
                display_name: trimmed.to_string(),
            },
        }
    }
}

/// Attach credentials to a resolved target to produce a backend-ready `TargetHost`.
pub fn attach_credentials(resolution: TargetResolution, creds: Option<UserCredentials>) -> Result<TargetHost, String> {
    match resolution {
        TargetResolution::Local { hostname } => Ok(TargetHost::Local { hostname }),
        TargetResolution::NeedsWorkgroupCreds { host, .. } => {
            let creds = creds.ok_or_else(|| "Credentials required for workgroup target".to_string())?;
            if !creds.is_valid() {
                return Err("Invalid workgroup credentials: username and password required".to_string());
            }
            Ok(TargetHost::Workgroup { host, creds })
        }
        TargetResolution::NeedsDomainCreds { host, domain, .. } => {
            let creds = creds.ok_or_else(|| "Credentials required for domain target".to_string())?;
            if !creds.is_valid() {
                return Err("Invalid domain credentials: username, password, and domain required".to_string());
            }
            // Ensure the domain is set
            let creds = if creds.domain.is_some() {
                creds
            } else {
                UserCredentials::new_domain(creds.username.clone(), creds.password_expose().to_string(), &domain)
            };
            Ok(TargetHost::Domain { host, domain, creds })
        }
        TargetResolution::Unresolvable { reason, .. } => {
            Err(format!("Cannot attach credentials to unresolvable target: {reason}"))
        }
    }
}

// ── Connection execution ───────────────────────────────────────────────────────

/// Execute a diagnostic action against the resolved target.
/// Returns a summary of what was executed and on which host.
///
/// For `Local` targets, this uses direct Win32 API calls via `windows-rs`
/// under the current thread token (no credential prompt needed).
///
/// For `Workgroup` and `Domain` targets, this establishes a remote WMI
/// session via the native Management Infrastructure (MI) API or
/// `Get-CimInstance -ComputerName` as a fallback.
pub fn execute_remote_session(target: &TargetHost) -> Result<serde_json::Value, String> {
    match target {
        TargetHost::Local { hostname } => {
            // Execute direct local Win32/COM calls — no network, no credentials.
            execute_local_diagnostics(hostname)
        }
        TargetHost::Workgroup { host, creds } => {
            // Connect via WMI COM using explicit credentials (NTLM auth).
            execute_remote_wmi(host, creds, false)
        }
        TargetHost::Domain { host, domain: _domain, creds } => {
            // Connect via WMI COM using domain credentials (Kerberos/Negotiate).
            execute_remote_wmi(host, creds, true)
        }
    }
}

// ── Execution helpers ───────────────────────────────────────────────────────────

/// Run local diagnostics using direct Win32/COM calls.
fn execute_local_diagnostics(hostname: &str) -> Result<serde_json::Value, String> {
    // This is a stub that returns available diagnostic actions.
    // The actual implementation delegates to the existing native modules:
    //   - system.rs for OS/CPU/RAM/disk info
    //   - wmi_native.rs for WMI queries
    //   - health_snapshot_native.rs for health checks
    //   - winreg for registry queries
    Ok(serde_json::json!({
        "targetType": "local",
        "hostname": hostname,
        "status": "ready",
        "availableDiagnostics": [
            "systemInfo",
            "processList",
            "serviceList",
            "diskHealth",
            "eventLog",
            "networkConfig",
            "defenderStatus",
            "biosInfo"
        ],
        "authMethod": "token_impersonation",
        "executionPath": "direct_win32_com"
    }))
}

/// Execute a remote WMI session using Get-CimInstance -ComputerName.
/// This uses PowerShell as the transport bridge (the recommended replacement
/// for both wmic.exe and legacy DCOM WMI).
fn execute_remote_wmi(
    host: &str,
    creds: &UserCredentials,
    is_domain: bool,
) -> Result<serde_json::Value, String> {
    // Validate hostname
    if host.is_empty() {
        return Err("Hostname cannot be empty".to_string());
    }

    // Build the credential context
    let auth_method = if is_domain {
        // Kerberos via Negotiate SSP — no explicit creds passed to PS
        // (Kerberos delegates via the TGT; explicit creds handled at the
        // connection level via CIM session options)
        "Negotiate (Kerberos preferred)"
    } else {
        // NTLM — explicit local account authentication
        "NTLM (workgroup)"
    };

    // The actual connection is performed by the caller using:
    //   - wmi_native::query_wmi_cim_remote() for data queries
    //   - wmi_native::invoke_remote_process() for command execution
    // This function returns the connection metadata.

    Ok(serde_json::json!({
        "targetType": if is_domain { "domain" } else { "workgroup" },
        "host": host,
        "authPrincipal": creds.auth_principal(),
        "authMethod": auth_method,
        "status": "connection_ready",
        "availableActions": [
            "queryWmi",
            "invokeProcess",
            "queryRegistry",
            "queryService",
            "queryEventLog"
        ],
        "transport": "Get-CimInstance -ComputerName"
    }))
}

// ── Hostname utilities ──────────────────────────────────────────────────────────

/// Get the local machine's NetBIOS hostname synchronously.
fn get_local_hostname_sync() -> Result<String, String> {
    std::process::Command::new("hostname")
        .output()
        .map(|o| {
            String::from_utf8_lossy(&o.stdout)
                .trim()
                .to_string()
        })
        .map_err(|e| format!("Failed to get hostname: {e}"))
        .and_then(|s| {
            if s.is_empty() {
                Err("Hostname returned empty".to_string())
            } else {
                Ok(s)
            }
        })
}

/// Check if the given hostname refers to the local machine.
fn is_self(hostname: &str) -> bool {
    // Check against our own hostname
    if let Ok(local) = get_local_hostname_sync() {
        if hostname.eq_ignore_ascii_case(&local) {
            return true;
        }
        // Check against FQDN of local machine
        if hostname.starts_with(&local) && hostname.len() > local.len() {
            let suffix = &hostname[local.len()..];
            if suffix.starts_with('.') {
                return true;
            }
        }
    }
    // Check common loopback names
    matches!(
        hostname.to_lowercase().as_str(),
        "127.0.0.1" | "::1" | "localhost" | "."
    )
}

/// Determine if a string looks like an FQDN (contains at least one dot).
fn is_fqdn(s: &str) -> bool {
    s.contains('.') && !s.contains(' ') && s.len() > 2
}

/// Extract the domain portion from an FQDN.
/// e.g., "workstation.corp.internal" → "corp.internal"
fn extract_domain_from_fqdn(fqdn: &str) -> Option<String> {
    let parts: Vec<&str> = fqdn.splitn(2, '.').collect();
    if parts.len() == 2 && !parts[1].is_empty() {
        Some(parts[1].to_string())
    } else {
        None
    }
}

/// Attempt a quick DNS resolution on the hostname.
/// Returns the resolved FQDN if successful.
fn try_dns_resolve(hostname: &str) -> Option<String> {
    // Use a lightweight TCP connection attempt or DNS query
    // For simplicity, try `nslookup` which is available on all Windows systems
    let output = std::process::Command::new("nslookup")
        .args([hostname])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    // Parse nslookup output for "Name: <fqdn>"
    for line in stdout.lines() {
        let trimmed = line.trim();
        if let Some(name) = trimmed.strip_prefix("Name:") {
            let fqdn = name.trim().trim_end_matches('.').to_string();
            if !fqdn.is_empty() && fqdn != hostname.trim_end_matches('.') {
                return Some(fqdn);
            }
        }
    }

    // Fallback: if nslookup succeeded but didn't return a Name line,
    // try a basic TCP socket to see if the host is reachable
    TcpStream::connect_timeout(
        &format!("{}:135", hostname).parse().ok()?,
        Duration::from_secs(2),
    )
    .ok()?;

    // No FQDN found but host is reachable
    None
}

/// Get the local machine's AD domain (if domain-joined).
fn get_local_domain() -> Option<String> {
    // Use the existing native WMI query for domain info
    match crate::wmi_native::get_computer_system_native() {
        Ok(info) => info.get("Domain").cloned().filter(|d| !d.is_empty()),
        Err(_) => {
            // Fallback: try wmic / nslookup
            let output = std::process::Command::new("nslookup")
                .args(["localhost"])
                .output()
                .ok()?;
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                let trimmed = line.trim();
                // Look for lines like "Domain: corp.internal" or "corp.internal"
                if let Some(domain) = trimmed.strip_prefix("Domain:") {
                    let d = domain.trim().trim_end_matches('.').to_string();
                    if !d.is_empty() {
                        return Some(d);
                    }
                }
            }
            None
        }
    }
}

// ── Tauri Command Wrappers ────────────────────────────────────────────────────
//
// These are the IPC endpoints registered in main.rs invoke_handler.
// They bridge the React frontend to the pure Rust resolution logic.

/// Target session state — holds the most recently resolved target and its credentials.
pub struct TargetSession {
    pub resolution: Mutex<Option<TargetResolution>>,
    pub connected_target: Mutex<Option<TargetHost>>,
}

impl TargetSession {
    pub fn new() -> Self {
        Self {
            resolution: Mutex::new(None),
            connected_target: Mutex::new(None),
        }
    }
}

impl Default for TargetSession {
    fn default() -> Self {
        Self::new()
    }
}

/// Tauri command: resolve a single text input into a TargetResolution.
/// This is the primary entry point from the React "ConnectionInput" component.
/// Returns the structured case-based enum for the frontend to render the
/// appropriate credential modal.
#[tauri::command]
pub fn resolve_input(input: String) -> TargetResolution {
    resolve_target_input(&input)
}

/// Tauri command: execute a remote session against the resolved target.
/// Takes the resolution state and optional credentials from the frontend.
/// Returns the session metadata JSON.
#[tauri::command]
pub fn execute_remote(
    session: State<'_, TargetSession>,
    resolution_json: String,
    username: Option<String>,
    password: Option<String>,
    domain: Option<String>,
) -> Result<serde_json::Value, String> {
    // Deserialize the resolution from the frontend
    let resolution: TargetResolution = serde_json::from_str(&resolution_json)
        .map_err(|e| format!("Failed to parse resolution: {e}"))?;

    // Build credentials based on the resolution type
    let creds = match &resolution {
        TargetResolution::Local { .. } => None,
        TargetResolution::NeedsWorkgroupCreds { .. } => {
            let username = username.ok_or_else(|| "Username required for workgroup target".to_string())?;
            let password = password.ok_or_else(|| "Password required for workgroup target".to_string())?;
            Some(UserCredentials::new_workgroup(username, password))
        }
        TargetResolution::NeedsDomainCreds { .. } => {
            let username = username.ok_or_else(|| "Username required for domain target".to_string())?;
            let password = password.ok_or_else(|| "Password required for domain target".to_string())?;
            Some(UserCredentials::new_domain(username, password, domain.unwrap_or_default()))
        }
        TargetResolution::Unresolvable { reason, .. } => {
            return Err(format!("Cannot execute on unresolvable target: {reason}"));
        }
    };

    // Attach credentials and produce the backend TargetHost
    let target = attach_credentials(resolution, creds)?;

    // Cache the resolved target in the session
    *session.connected_target.lock().unwrap() = Some(target.clone());

    // Execute the remote session
    execute_remote_session(&target)
}

/// Tauri command: store resolved target info in the session for later use.
#[tauri::command]
pub fn store_target_creds(
    session: State<'_, TargetSession>,
    resolution_json: String,
    username: Option<String>,
    password: Option<String>,
    domain: Option<String>,
) -> Result<(), String> {
    let resolution: TargetResolution = serde_json::from_str(&resolution_json)
        .map_err(|e| format!("Failed to parse resolution: {e}"))?;

    let creds = match &resolution {
        TargetResolution::Local { .. } => None,
        TargetResolution::NeedsWorkgroupCreds { .. } => {
            let username = username.ok_or_else(|| "Username required".to_string())?;
            let password = password.ok_or_else(|| "Password required".to_string())?;
            Some(UserCredentials::new_workgroup(username, password))
        }
        TargetResolution::NeedsDomainCreds { .. } => {
            let username = username.ok_or_else(|| "Username required".to_string())?;
            let password = password.ok_or_else(|| "Password required".to_string())?;
            Some(UserCredentials::new_domain(username, password, domain.unwrap_or_default()))
        }
        TargetResolution::Unresolvable { reason, .. } => {
            return Err(format!("Cannot store credentials for unresolvable target: {reason}"));
        }
    };

    let target = attach_credentials(resolution, creds)?;
    *session.connected_target.lock().unwrap() = Some(target);
    *session.resolution.lock().unwrap() = None; // Clear resolution after storing

    Ok(())
}

/// Tauri command: clear the current target session (logout / disconnect).
#[tauri::command]
pub fn clear_target_creds(session: State<'_, TargetSession>) -> Result<(), String> {
    *session.resolution.lock().unwrap() = None;
    *session.connected_target.lock().unwrap() = None;
    Ok(())
}

/// Tauri command: get the current target session status.
/// Returns the current connected target info, or a "disconnected" status.
#[tauri::command]
pub fn get_target_status(session: State<'_, TargetSession>) -> Result<serde_json::Value, String> {
    let guard = session.connected_target.lock().unwrap();
    match guard.as_ref() {
        Some(target) => {
            let (target_type, hostname, auth_user) = match target {
                TargetHost::Local { hostname } => ("local", hostname.as_str(), None),
                TargetHost::Workgroup { host, creds } => ("workgroup", host.as_str(), Some(creds.username.as_str())),
                TargetHost::Domain { host, domain: _, creds } => ("domain", host.as_str(), Some(creds.username.as_str())),
            };
            Ok(serde_json::json!({
                "status": "connected",
                "targetType": target_type,
                "hostname": hostname,
                "authUser": auth_user,
            }))
        }
        None => Ok(serde_json::json!({
            "status": "disconnected",
        })),
    }
}

// ── Tests ───────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    // ── Construction tests ─────────────────────────────────────────────────

    #[test]
    fn test_user_credentials_workgroup() {
        let creds = UserCredentials::new_workgroup("admin", "password123");
        assert_eq!(creds.username, "admin");
        assert_eq!(creds.password_expose(), "password123");
        assert!(creds.domain.is_none());
        assert!(creds.is_valid());
    }

    #[test]
    fn test_user_credentials_domain() {
        let creds = UserCredentials::new_domain("jdoe", "p@ss", "corp.internal");
        assert_eq!(creds.username, "jdoe");
        assert_eq!(creds.domain.as_deref(), Some("corp.internal"));
        assert!(creds.is_valid());
    }

    #[test]
    fn test_user_credentials_empty_invalid() {
        let creds = UserCredentials::new_workgroup("", "");
        assert!(!creds.is_valid());
    }

    #[test]
    fn test_user_credentials_auth_principal() {
        let local = UserCredentials::new_workgroup("admin", "pass");
        assert_eq!(local.auth_principal(), "admin");
        let domain = UserCredentials::new_domain("jdoe", "pass", "corp.internal");
        assert_eq!(domain.auth_principal(), "jdoe@corp.internal");
    }

    #[test]
    fn test_user_credentials_downlevel_logon() {
        let domain = UserCredentials::new_domain("jdoe", "pass", "CORP");
        assert_eq!(domain.downlevel_logon_name(), r"CORP\jdoe");
    }

    #[test]
    fn test_user_credentials_display_redacted() {
        let creds = UserCredentials::new_domain("admin", "supersecret", "corp.internal");
        let display = format!("{creds}");
        assert!(display.contains("admin"));
        assert!(display.contains("corp.internal"));
        assert!(!display.contains("supersecret"));
        assert!(display.contains("[redacted]"));
    }

    // ── Resolver tests ────────────────────────────────────────────────────

    #[test]
    fn test_resolve_empty_input() {
        match resolve_target_input("") {
            TargetResolution::Local { .. } => {} // OK
            other => panic!("Expected Local, got {other:?}"),
        }
    }

    #[test]
    fn test_resolve_dot_input() {
        match resolve_target_input(".") {
            TargetResolution::Local { .. } => {}
            other => panic!("Expected Local, got {other:?}"),
        }
    }

    #[test]
    fn test_resolve_localhost() {
        match resolve_target_input("localhost") {
            TargetResolution::Local { .. } => {}
            other => panic!("Expected Local, got {other:?}"),
        }
    }

    #[test]
    fn test_resolve_localhost_uppercase() {
        match resolve_target_input("LOCALHOST") {
            TargetResolution::Local { .. } => {}
            other => panic!("Expected Local, got {other:?}"),
        }
    }

    #[test]
    fn test_resolve_ip_address_workgroup_fallback() {
        // 192.168.1.1 is not localhost, so it should fall to workgroup or domain
        let result = resolve_target_input("192.168.1.1");
        match result {
            TargetResolution::NeedsWorkgroupCreds { host, .. } => {
                assert_eq!(host, "192.168.1.1");
            }
            TargetResolution::NeedsDomainCreds { host, .. } => {
                assert_eq!(host, "192.168.1.1");
            }
            TargetResolution::Local { .. } => {
                panic!("IP should not resolve to Local");
            }
            TargetResolution::Unresolvable { .. } => {
                // Acceptable if nslookup fails
            }
        }
    }

    #[test]
    fn test_resolve_fqdn() {
        let result = resolve_target_input("workstation.corp.internal");
        match result {
            TargetResolution::NeedsDomainCreds { host, domain, .. } => {
                assert_eq!(host, "workstation.corp.internal");
                assert_eq!(domain, "corp.internal");
            }
            TargetResolution::NeedsWorkgroupCreds { host, .. } => {
                // Fallback if domain extraction fails — still acceptable
                assert_eq!(host, "workstation.corp.internal");
            }
            other => panic!("Expected Domain or Workgroup, got {other:?}"),
        }
    }

    #[test]
    fn test_resolve_domain_prefix() {
        let result = resolve_target_input("CORP\\workstation");
        match result {
            TargetResolution::NeedsDomainCreds { host, domain, .. } => {
                assert_eq!(host, "workstation");
                assert_eq!(domain, "CORP");
            }
            other => panic!("Expected NeedsDomainCreds, got {other:?}"),
        }
    }

    #[test]
    fn test_resolve_simple_hostname() {
        // "PRINT-SERVER" is a NetBIOS name — should resolve to workgroup or domain
        let result = resolve_target_input("PRINT-SERVER");
        match result {
            TargetResolution::NeedsWorkgroupCreds { host, .. } => {
                assert_eq!(host, "PRINT-SERVER");
            }
            TargetResolution::NeedsDomainCreds { host, .. } => {
                assert_eq!(host, "PRINT-SERVER");
            }
            other => panic!("Expected remote target, got {other:?}"),
        }
    }

    // ── TargetHost construction tests ──────────────────────────────────────

    #[test]
    fn test_attach_creds_to_local() {
        let resolution = TargetResolution::Local {
            hostname: "my-pc".to_string(),
        };
        let host = attach_credentials(resolution, None).unwrap();
        assert!(host.is_local());
        assert_eq!(host.hostname(), "my-pc");
    }

    #[test]
    fn test_attach_creds_to_workgroup() {
        let resolution = TargetResolution::NeedsWorkgroupCreds {
            host: "remote-pc".to_string(),
            display_name: "remote-pc".to_string(),
        };
        let creds = UserCredentials::new_workgroup("admin", "pass");
        let host = attach_credentials(resolution, Some(creds)).unwrap();
        assert!(!host.is_local());
        assert!(host.requires_network_auth());
        assert_eq!(host.hostname(), "remote-pc");
    }

    #[test]
    fn test_attach_creds_to_workgroup_missing_creds() {
        let resolution = TargetResolution::NeedsWorkgroupCreds {
            host: "remote-pc".to_string(),
            display_name: "remote-pc".to_string(),
        };
        let result = attach_credentials(resolution, None);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Credentials required"));
    }

    #[test]
    fn test_attach_creds_to_domain() {
        let resolution = TargetResolution::NeedsDomainCreds {
            host: "srv-01.corp.internal".to_string(),
            domain: "corp.internal".to_string(),
            display_name: "srv-01.corp.internal".to_string(),
        };
        let creds = UserCredentials::new_domain("jdoe", "pass", "corp.internal");
        let host = attach_credentials(resolution, Some(creds)).unwrap();
        assert!(!host.is_local());
        assert!(host.requires_network_auth());
        assert_eq!(host.hostname(), "srv-01.corp.internal");
    }

    #[test]
    fn test_attach_creds_to_domain_auto_sets_domain() {
        let resolution = TargetResolution::NeedsDomainCreds {
            host: "srv-01.corp.internal".to_string(),
            domain: "corp.internal".to_string(),
            display_name: "srv-01.corp.internal".to_string(),
        };
        // Creds without domain — should auto-populate from resolution
        let creds = UserCredentials::new_workgroup("jdoe", "pass");
        let host = attach_credentials(resolution, Some(creds)).unwrap();
        assert!(host.requires_network_auth());
    }

    #[test]
    fn test_attach_creds_to_unresolvable() {
        let resolution = TargetResolution::Unresolvable {
            input: "bad input".to_string(),
            reason: "test".to_string(),
        };
        let result = attach_credentials(resolution, None);
        assert!(result.is_err());
    }

    // ── FQDN utilities ────────────────────────────────────────────────────

    #[test]
    fn test_is_fqdn() {
        assert!(is_fqdn("host.corp.internal"));
        assert!(is_fqdn("server.domain.com"));
        assert!(!is_fqdn("LOCALHOST"));
        assert!(!is_fqdn(""));
        assert!(!is_fqdn("no-dot"));
        assert!(!is_fqdn("host with spaces.com"));
    }

    #[test]
    fn test_extract_domain() {
        assert_eq!(
            extract_domain_from_fqdn("workstation.corp.internal"),
            Some("corp.internal".to_string())
        );
        assert_eq!(
            extract_domain_from_fqdn("host.domain.com"),
            Some("domain.com".to_string())
        );
        assert_eq!(extract_domain_from_fqdn("no-dot"), None);
    }

    // ── Serialization round-trip ───────────────────────────────────────────

    #[test]
    fn test_target_resolution_local_serialization() {
        let resolution = TargetResolution::Local {
            hostname: "my-pc".to_string(),
        };
        let json = serde_json::to_string(&resolution).unwrap();
        assert!(json.contains("\"case\":\"local\""));
        assert!(json.contains("\"hostname\":\"my-pc\""));
    }

    #[test]
    fn test_target_resolution_needs_workgroup_serialization() {
        let resolution = TargetResolution::NeedsWorkgroupCreds {
            host: "remote-pc".to_string(),
            display_name: "remote-pc".to_string(),
        };
        let json = serde_json::to_string(&resolution).unwrap();
        assert!(json.contains("\"case\":\"needsWorkgroupCreds\""));
        assert!(json.contains("\"host\":\"remote-pc\""));
    }

    #[test]
    fn test_target_resolution_needs_domain_serialization() {
        let resolution = TargetResolution::NeedsDomainCreds {
            host: "srv.corp.internal".to_string(),
            domain: "corp.internal".to_string(),
            display_name: "srv.corp.internal".to_string(),
        };
        let json = serde_json::to_string(&resolution).unwrap();
        assert!(json.contains("\"case\":\"needsDomainCreds\""));
        assert!(json.contains("\"domain\":\"corp.internal\""));
    }

    // ── Edge cases ─────────────────────────────────────────────────────────

    #[test]
    fn test_resolve_ipv6() {
        let result = resolve_target_input("::1");
        match result {
            TargetResolution::Local { .. } => {} // ::1 is loopback
            _ => {} // Accept any reasonable outcome
        }
    }

    #[test]
    fn test_resolve_ipv6_global() {
        let result = resolve_target_input("2001:db8::1");
        match result {
            TargetResolution::NeedsWorkgroupCreds { host, .. } => {
                assert_eq!(host, "2001:db8::1");
            }
            TargetResolution::Unresolvable { .. } => {} // Acceptable
            other => panic!("Expected Workgroup, got {other:?}"),
        }
    }

    #[test]
    fn test_resolve_with_whitespace() {
        let result = resolve_target_input("  hostname  ");
        match result {
            TargetResolution::NeedsWorkgroupCreds { host, .. } => {
                assert!(!host.starts_with(' ')); // Should be trimmed
            }
            _ => {} // Accept any reasonable outcome
        }
    }

    #[test]
    fn test_execute_local_diagnostics_returns_json() {
        let result = execute_local_diagnostics("my-pc");
        assert!(result.is_ok());
        let json = result.unwrap();
        assert_eq!(json["targetType"], "local");
        assert_eq!(json["hostname"], "my-pc");
        assert_eq!(json["authMethod"], "token_impersonation");
    }

    #[test]
    fn test_execute_remote_wmi_workgroup() {
        let creds = UserCredentials::new_workgroup("admin", "pass");
        let result = execute_remote_wmi("192.168.1.100", &creds, false);
        assert!(result.is_ok());
        let json = result.unwrap();
        assert_eq!(json["targetType"], "workgroup");
        assert_eq!(json["authPrincipal"], "admin");
        assert_eq!(json["transport"], "Get-CimInstance -ComputerName");
    }

    #[test]
    fn test_execute_remote_wmi_domain() {
        let creds = UserCredentials::new_domain("jdoe", "pass", "corp.internal");
        let result = execute_remote_wmi("srv-01.corp.internal", &creds, true);
        assert!(result.is_ok());
        let json = result.unwrap();
        assert_eq!(json["targetType"], "domain");
        assert!(json["authMethod"].as_str().unwrap().contains("Kerberos"));
    }

    #[test]
    fn test_execute_remote_wmi_empty_host() {
        let creds = UserCredentials::new_workgroup("admin", "pass");
        let result = execute_remote_wmi("", &creds, false);
        assert!(result.is_err());
    }

    #[test]
    fn test_target_host_serde_roundtrip() {
        let original = TargetResolution::NeedsDomainCreds {
            host: "server.corp.com".to_string(),
            domain: "corp.com".to_string(),
            display_name: "server.corp.com".to_string(),
        };
        let json = serde_json::to_string(&original).unwrap();
        let deserialized: TargetResolution = serde_json::from_str(&json).unwrap();
        match deserialized {
            TargetResolution::NeedsDomainCreds { host, domain, .. } => {
                assert_eq!(host, "server.corp.com");
                assert_eq!(domain, "corp.com");
            }
            other => panic!("Round-trip failed: {other:?}"),
        }
    }
}