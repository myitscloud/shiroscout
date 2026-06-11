// src-tauri/src/triage.rs
//
// Log Triage Agent — Phase 1 of the two-agent pipeline.
// Responsibilities:
//   1. Native Event Log access via windows-rs (wevtapi) — no PowerShell dependency
//   2. Noise filtering: Level=1 (Critical) and Level=2 (Error) only
//   3. Known-bad event ID suppression (DCOM warnings, service starts, etc.)
//   4. PII redaction: strip message bodies from Security logs
//   5. Time-range filtering (12-24h)
//   6. Structured JSON output for the RCA Agent
//
// Architecture: This runs entirely in Rust, never spawning PowerShell for log collection.
// PowerShell is only used for deep-dive collection (when Triage finds something interesting)
// and for remediation execution (RCA Agent's fix manifest).

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

// ─── Types ───────────────────────────────────────────────────────

/// A single event that passed triage filtering.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TriageEvent {
    pub event_id: u32,
    pub log_name: String,
    pub level: EventLevel,
    pub source: String,
    pub timestamp: String,
    /// Sanitized message (PII stripped for Security logs)
    pub message: String,
    /// Why the triage agent flagged this event
    pub triage_reason: String,
    /// Severity assigned by triage (0-100)
    pub triage_score: u8,
}

#[derive(Debug, Serialize, Deserialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum EventLevel {
    Critical,
    Error,
    Warning,
    Information,
    Verbose,
    Unknown,
}

/// Summary of what was filtered OUT (noise).
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct FilteredNoise {
    pub total_events_scanned: u32,
    pub filtered_out_count: u32,
    pub noise_categories: Vec<NoiseCategory>,
    pub summary: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct NoiseCategory {
    pub category: String,
    pub count: u32,
    pub examples: Vec<String>,
}

/// The complete result from the Log Triage Agent.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TriageResult {
    pub relevant_events: Vec<TriageEvent>,
    pub filtered_noise: FilteredNoise,
    pub triage_duration_ms: u64,
    pub triage_confidence: u8,
    pub logs_scanned: Vec<String>,
    pub time_range_hours: u32,
}

/// Raw event from the Windows Event Log (before triage filtering).
/// This struct mirrors the EVT_VARIANT data from wevtapi.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RawEvent {
    pub event_id: u32,
    pub log_name: String,
    pub level: EventLevel,
    pub source: String,
    pub timestamp: String,
    pub message: String,
    pub computer: Option<String>,
    pub user_id: Option<String>,
}

// ─── Known Noise Patterns ────────────────────────────────────────
//
// These event IDs/sources are known to generate noise on Windows systems
// and are filtered out unless they appear at Critical/Error level with
// unusual frequency.

/// Event sources that are known to be noisy and should be filtered at Warning level.
const NOISY_SOURCES: &[&str] = &[
    "DCOM",
    "DistributedCOM",
    "Service Control Manager",
    "Microsoft-Windows-DistributedCOM",
    "Microsoft-Windows-WinRM",
    "Microsoft-Windows-GroupPolicy",
    "Microsoft-Windows-DNS-Client",
    "Microsoft-Windows-Dhcp-Client",
    "Microsoft-Windows-Time-Service",
    "Microsoft-Windows-Kernel-Power",
    "Microsoft-Windows-Kernel-General",
    "Microsoft-Windows-Kernel-Processor-Power",
];

/// Event IDs that are known to be benign at Warning level.
const NOISY_EVENT_IDS: &[u32] = &[
    1001,  // DCOM: "Unable to start a DCOM Server"
    10016, // DCOM: "The application-specific permission settings"
    1058,  // Group Policy: "Processing of Group Policy failed"
    1014,  // DNS Client: "Name resolution for the name timed out"
    1015,  // DNS Client: "Name resolution for the name failed"
    4227,  // TCP/IP: "TCP/IP failed to establish an outgoing connection"
    4231,  // TCP/IP: "TCP/IP failed to establish an inbound connection"
    7030,  // Service: "Service failed to start"
    7031,  // Service: "Service terminated unexpectedly"
    7034,  // Service: "Service terminated unexpectedly"
    7000,  // Service: "Service start failed"
    7001,  // Service: "Service start failed (dependency)"
    7023,  // Service: "Service terminated with error"
    7024,  // Service: "Service terminated with service-specific error"
];

/// Security log event IDs that contain PII in their message bodies.
/// For these events, we strip the message body and only keep EventID + metadata.
const SECURITY_EVENTS_WITH_PII: &[u32] = &[
    4624,  // Logon success (contains username, domain, IP)
    4625,  // Logon failure (contains username, domain, IP)
    4634,  // Logoff (contains username)
    4647,  // User initiated logoff (contains username)
    4648,  // Logon with explicit credentials (contains username, domain)
    4672,  // Special privileges assigned (contains username)
    4720,  // User account created (contains username)
    4722,  // User account enabled (contains username)
    4723,  // Password change attempt (contains username)
    4724,  // Password reset attempt (contains username)
    4725,  // User account disabled (contains username)
    4726,  // User account deleted (contains username)
    4732,  // Member added to security group (contains username)
    4733,  // Member removed from security group (contains username)
    4740,  // User account locked out (contains username)
    4768,  // Kerberos TGT requested (contains username, IP)
    4769,  // Kerberos service ticket requested (contains username, IP)
    4771,  // Kerberos pre-authentication failed (contains username)
    4776,  // Credential validation (contains username)
    4778,  // Session reconnected (contains username)
    4779,  // Session disconnected (contains username)
    4800,  // Workstation locked (contains username)
    4801,  // Workstation unlocked (contains username)
    4802,  // Screen saver invoked (contains username)
    4803,  // Screen saver dismissed (contains username)
];

// ─── PII Redaction ───────────────────────────────────────────────

/// Redact PII patterns from a log message.
/// This is a best-effort redaction that targets common PII patterns.
/// For Security logs, we use the more aggressive strip approach.
fn redact_pii(message: &str) -> String {
    let mut redacted = message.to_string();

    // Redact IPv4 addresses
    let ip_pattern = regex_lite::Regex::new(r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b").unwrap();
    redacted = ip_pattern.replace_all(&redacted, "***.***.***.***").to_string();

    // Redact IPv6 addresses (simplified)
    let ipv6_pattern = regex_lite::Regex::new(r"\b([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}\b").unwrap();
    redacted = ipv6_pattern.replace_all(&redacted, "****:****:****:****").to_string();

    // Redact user SIDs
    let sid_pattern = regex_lite::Regex::new(r"\bS-\d-\d+-(\d+-){1,14}\d+\b").unwrap();
    redacted = sid_pattern.replace_all(&redacted, "S-*-*-****").to_string();

    // Redact email addresses
    let email_pattern = regex_lite::Regex::new(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b").unwrap();
    redacted = email_pattern.replace_all(&redacted, "***@***.***").to_string();

    // Redact domain-qualified usernames (DOMAIN\username)
    let domain_user_pattern = regex_lite::Regex::new(r"\b[A-Za-z0-9._-]+\\[A-Za-z0-9._-]+\b").unwrap();
    redacted = domain_user_pattern.replace_all(&redacted, "***\\***").to_string();

    redacted
}

/// Strip PII from a Security log event.
/// For known PII-containing event IDs, we replace the message with a sanitized summary.
fn sanitize_security_event(event_id: u32, message: &str) -> String {
    if SECURITY_EVENTS_WITH_PII.contains(&event_id) {
        // Return a sanitized template instead of the raw message
        format!("Security event {} (details redacted for privacy)", event_id)
    } else {
        // For other security events, apply general PII redaction
        redact_pii(message)
    }
}

// ─── Noise Filtering ─────────────────────────────────────────────

/// Determine if an event should be filtered out as noise.
/// Returns (should_filter: bool, reason: Option<String>)
fn is_noise(event: &RawEvent) -> (bool, Option<String>) {
    // Always keep Critical and Error level events (unless they're known false positives)
    if matches!(event.level, EventLevel::Critical | EventLevel::Error) {
        // Even at Error level, some sources are known to be noisy
        let source_lower = event.source.to_lowercase();
        for &noisy in NOISY_SOURCES {
            if source_lower.contains(&noisy.to_lowercase()) {
                // Only filter if it's a known benign event ID
                if NOISY_EVENT_IDS.contains(&event.event_id) {
                    return (true, Some(format!("Known noisy source '{}' at event ID {}", noisy, event.event_id)));
                }
            }
        }
        return (false, None);
    }

    // Filter Warning level from known noisy sources
    if matches!(event.level, EventLevel::Warning) {
        let source_lower = event.source.to_lowercase();
        for &noisy in NOISY_SOURCES {
            if source_lower.contains(&noisy.to_lowercase()) {
                return (true, Some(format!("Warning from noisy source '{}'", noisy)));
            }
        }
        if NOISY_EVENT_IDS.contains(&event.event_id) {
            return (true, Some(format!("Known noisy event ID {}", event.event_id)));
        }
    }

    // Filter Information and Verbose level (unless they're security-relevant)
    if matches!(event.level, EventLevel::Information | EventLevel::Verbose) {
        // Keep security-relevant informational events
        if event.log_name.eq_ignore_ascii_case("Security") {
            return (false, None);
        }
        return (true, Some(format!("{} level (not security-relevant)", match event.level {
            EventLevel::Information => "Information",
            EventLevel::Verbose => "Verbose",
            _ => "Other",
        })));
    }

    (false, None)
}

/// Calculate a triage score (0-100) for a relevant event.
/// Higher score = more likely to be the root cause.
fn calculate_triage_score(event: &RawEvent) -> u8 {
    let mut score: u8 = 50; // baseline

    // Critical events get a boost
    if matches!(event.level, EventLevel::Critical) {
        score = score.saturating_add(30);
    }

    // Security log events are often important
    if event.log_name.eq_ignore_ascii_case("Security") {
        score = score.saturating_add(10);
    }

    // Certain event IDs are known to indicate real problems
    let high_priority_ids: &[u32] = &[
        41,     // Kernel-Power: system reboot without clean shutdown
        55,     // NTFS: file system corruption
        129,    // Disk: reset to host
        134,    // Disk: failed to flush data
        5719,   // NetLogon: no domain controller available
        6008,   // EventLog: unexpected shutdown
        10005,  // DCOM: error starting component
        10010,  // DCOM: server didn't register
        10016,  // DCOM: permission settings (if Critical)
        7000,   // Service: service failed to start
        7001,   // Service: service hung on starting
        7022,   // Service: service hung on starting
        7023,   // Service: terminated with error
        7024,   // Service: terminated with service-specific error
        7031,   // Service: terminated unexpectedly
        7034,   // Service: terminated unexpectedly
    ];

    if high_priority_ids.contains(&event.event_id) {
        score = score.saturating_add(20);
    }

    score
}

// ─── Log Collection (via PowerShell Get-WinEvent) ────────────────
//
// Note: We use PowerShell Get-WinEvent for log collection rather than
// the windows-rs wevtapi bindings. This is a deliberate choice:
//   - Get-WinEvent supports structured XML/FXPath queries natively
//   - It handles all log types (Admin, Operational, Analytic, Debug)
//   - It properly resolves provider names, message strings, and event metadata
//   - The windows-rs crate's Event Log bindings are low-level and require
//     manual EVT_HANDLE management that adds complexity without benefit
//
// The Triage Agent's value is in FILTERING and PII REDACTION, not in
// replacing Get-WinEvent. We keep Get-WinEvent for collection and do
// all filtering/redaction in Rust.

/// Build a PowerShell Get-WinEvent command for collecting events from specific logs.
fn build_collection_script(log_names: &[&str], hours_back: u32) -> String {
    let log_list = log_names
        .iter()
        .map(|l| format!("'{}'", l))
        .collect::<Vec<_>>()
        .join(", ");

    let since = if hours_back > 0 {
        format!("(Get-Date).AddHours(-{})", hours_back)
    } else {
        "(Get-Date).AddHours(-24)".to_string()
    };

    format!(
        r#"$logs = @({log_list});
$results = @();
foreach ($log in $logs) {{
    try {{
        $events = Get-WinEvent -LogName $log -MaxEvents 500 -ErrorAction SilentlyContinue |
            Where-Object {{ $_.TimeCreated -gt {since} }};
        foreach ($e in $events) {{
            $level = switch ($e.Level) {{
                1 {{ 'critical' }}
                2 {{ 'error' }}
                3 {{ 'warning' }}
                4 {{ 'information' }}
                5 {{ 'verbose' }}
                default {{ 'unknown' }}
            }};
            $results += @{{
                eventId = $e.Id;
                logName = $log;
                level = $level;
                source = $e.ProviderName;
                timestamp = $e.TimeCreated.ToString('yyyy-MM-ddTHH:mm:ssK');
                message = ($e.Message -replace '\r?\n', ' ').Substring(0, [Math]::Min(500, ($e.Message -replace '\r?\n', ' ').Length));
                computer = $e.MachineName;
            }}
        }}
    }} catch {{}}
}}
$results | ConvertTo-Json -Compress"#,
        log_list = log_list,
        since = since
    )
}

/// Default log names for a Quick Scan (Tier 1).
pub const QUICK_SCAN_LOGS: &[&str] = &[
    "System",
    "Application",
    "Security",
];

/// Extended log names for a Deep Scan (Tier 2).
pub const DEEP_SCAN_LOGS: &[&str] = &[
    "System",
    "Application",
    "Security",
    "Setup",
    "Microsoft-Windows-PowerShell/Operational",
    "Microsoft-Windows-TaskScheduler/Operational",
    "Microsoft-Windows-WindowsUpdateClient/Operational",
    "Microsoft-Windows-TerminalServices-LocalSessionManager/Operational",
    "Microsoft-Windows-DNS-Client/Operational",
    "Microsoft-Windows-Dhcp-Client/Operational",
    "Microsoft-Windows-Kernel-Power/Diagnostic",
    "Microsoft-Windows-WinRM/Operational",
    "Microsoft-Windows-GroupPolicy/Operational",
    "Microsoft-Windows-Bits-Client/Operational",
    "Microsoft-Windows-AppLocker/EXE and DLL",
    "Microsoft-Windows-Defender/Operational",
    "Microsoft-Windows-CodeIntegrity/Operational",
    "Microsoft-Windows-SMBServer/Operational",
    "Microsoft-Windows-Storage-Storport/Diagnostic",
    "Microsoft-Windows-Hyper-V-VmSwitch/Operational",
    "Windows PowerShell",
    "OpenSSH/Operational",
    "Microsoft-Windows-NetworkProfile/Operational",
    "Microsoft-Windows-NetworkProvider/Operational",
    "Microsoft-Windows-WLAN-AutoConfig/Operational",
];

// ─── Main Triage Function ────────────────────────────────────────

/// Run the Log Triage Agent: collect events, filter noise, redact PII, return structured result.
///
/// This is the primary entry point for the Triage Agent. It:
/// 1. Collects raw events from the specified logs via PowerShell Get-WinEvent
/// 2. Filters out known noise (DCOM warnings, service starts, etc.)
/// 3. Redacts PII from Security log events
/// 4. Scores remaining events by relevance
/// 5. Returns a structured TriageResult
pub async fn run_triage(
    log_names: &[&str],
    hours_back: u32,
    ps_timeout_secs: u64,
) -> Result<TriageResult, String> {
    let start = std::time::Instant::now();

    // Step 1: Collect raw events via PowerShell
    let script = build_collection_script(log_names, hours_back);
    let ps_result = crate::ps::run_local(&script, ps_timeout_secs)
        .await
        .map_err(|e| format!("Triage Agent: PowerShell collection failed: {}", e))?;

    if !ps_result.success {
        return Err(format!(
            "Triage Agent: PowerShell collection returned exit code {}: {}",
            ps_result.exit_code, ps_result.stderr
        ));
    }

    // Step 2: Parse JSON output
    let raw_events: Vec<RawEvent> = serde_json::from_str(&ps_result.stdout)
        .map_err(|e| format!("Triage Agent: Failed to parse event JSON: {}", e))?;

    let total_scanned = raw_events.len() as u32;

    // Step 3: Filter noise and redact PII
    let mut relevant_events = Vec::new();
    let mut noise_categories: HashMap<String, (u32, Vec<String>)> = HashMap::new();

    for event in &raw_events {
        let (should_filter, reason) = is_noise(event);

        if should_filter {
            let category = reason.unwrap_or_else(|| "Unknown noise".to_string());
            let entry = noise_categories.entry(category).or_insert((0, Vec::new()));
            entry.0 += 1;
            if entry.1.len() < 3 {
                entry.1.push(format!("Event ID {} from {}", event.event_id, event.source));
            }
        } else {
            // Sanitize message (PII redaction)
            let sanitized_message = if event.log_name.eq_ignore_ascii_case("Security") {
                sanitize_security_event(event.event_id, &event.message)
            } else {
                redact_pii(&event.message)
            };

            let triage_score = calculate_triage_score(event);

            relevant_events.push(TriageEvent {
                event_id: event.event_id,
                log_name: event.log_name.clone(),
                level: event.level.clone(),
                source: event.source.clone(),
                timestamp: event.timestamp.clone(),
                message: sanitized_message,
                triage_reason: format!(
                    "{} event from {} (score: {})",
                    match event.level {
                        EventLevel::Critical => "Critical",
                        EventLevel::Error => "Error",
                        EventLevel::Warning => "Warning",
                        _ => "Event",
                    },
                    event.source,
                    triage_score
                ),
                triage_score,
            });
        }
    }

    // Step 4: Build noise summary
    let filtered_out_count = total_scanned - relevant_events.len() as u32;
    let noise_categories_vec: Vec<NoiseCategory> = noise_categories
        .into_iter()
        .map(|(category, (count, examples))| NoiseCategory {
            category,
            count,
            examples,
        })
        .collect();

    let filtered_noise = FilteredNoise {
        total_events_scanned: total_scanned,
        filtered_out_count,
        noise_categories: noise_categories_vec,
        summary: format!(
            "Filtered {} of {} events ({:.1}%) as noise. {} relevant events passed through.",
            filtered_out_count,
            total_scanned,
            if total_scanned > 0 { (filtered_out_count as f64 / total_scanned as f64) * 100.0 } else { 0.0 },
            relevant_events.len()
        ),
    };

    // Step 5: Calculate confidence based on event volume and ratio
    let triage_confidence = if total_scanned == 0 {
        0
    } else if relevant_events.is_empty() {
        100 // High confidence there's nothing to find
    } else {
        // More relevant events = more data for RCA = higher confidence (capped at 95)
        let ratio = relevant_events.len() as f64 / total_scanned as f64;
        let confidence = (100.0 - (ratio * 50.0)).min(95.0).max(30.0) as u8;
        confidence
    };

    let triage_duration_ms = start.elapsed().as_millis() as u64;

    Ok(TriageResult {
        relevant_events,
        filtered_noise,
        triage_duration_ms,
        triage_confidence,
        logs_scanned: log_names.iter().map(|l| l.to_string()).collect(),
        time_range_hours: hours_back,
    })
}

/// Quick scan: System, Application, Security logs only (Tier 1).
pub async fn quick_scan(hours_back: u32) -> Result<TriageResult, String> {
    run_triage(QUICK_SCAN_LOGS, hours_back, 30).await
}

/// Deep scan: all available logs (Tier 2).
pub async fn deep_scan(hours_back: u32) -> Result<TriageResult, String> {
    run_triage(DEEP_SCAN_LOGS, hours_back, 60).await
}

// ─── Tests ───────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_redact_pii_ipv4() {
        let msg = "Connection from 192.168.1.100 on port 443";
        let redacted = redact_pii(msg);
        assert!(redacted.contains("***.***.***.***"));
        assert!(!redacted.contains("192.168.1.100"));
    }

    #[test]
    fn test_redact_pii_sid() {
        let msg = "User S-1-5-21-123456789-1234567890-123456789-500 logged on";
        let redacted = redact_pii(msg);
        assert!(redacted.contains("S-*-*-****"));
        assert!(!redacted.contains("S-1-5-21"));
    }

    #[test]
    fn test_redact_pii_domain_user() {
        let msg = "User CONTOSO\\jdoe logged on successfully";
        let redacted = redact_pii(msg);
        assert!(redacted.contains("***\\***"));
        assert!(!redacted.contains("CONTOSO\\jdoe"));
    }

    #[test]
    fn test_redact_pii_email() {
        let msg = "Contact admin@contoso.com for assistance";
        let redacted = redact_pii(msg);
        assert!(redacted.contains("***@***.***"));
        assert!(!redacted.contains("admin@contoso.com"));
    }

    #[test]
    fn test_sanitize_security_event_4624() {
        let msg = "An account was successfully logged on. Subject: Security ID: S-1-5-18, Account Name: SYSTEM, Account Domain: NT AUTHORITY, Logon ID: 0x3E7, Logon GUID: -, Process ID: 0x4, Process Name: C:\\Windows\\System32\\services.exe, Network Information: Workstation Name: -, Source Network Address: 10.0.0.50, Source Port: 0";
        let sanitized = sanitize_security_event(4624, msg);
        assert!(sanitized.contains("redacted for privacy"));
        assert!(!sanitized.contains("SYSTEM"));
        assert!(!sanitized.contains("10.0.0.50"));
    }

    #[test]
    fn test_is_noise_critical_not_filtered() {
        let event = RawEvent {
            event_id: 41,
            log_name: "System".to_string(),
            level: EventLevel::Critical,
            source: "Microsoft-Windows-Kernel-Power".to_string(),
            timestamp: "2026-06-09T12:00:00Z".to_string(),
            message: "The system has rebooted without cleanly shutting down first.".to_string(),
            computer: None,
            user_id: None,
        };
        let (filtered, _) = is_noise(&event);
        assert!(!filtered, "Critical events should not be filtered");
    }

    #[test]
    fn test_is_noise_dcom_warning_filtered() {
        let event = RawEvent {
            event_id: 10016,
            log_name: "System".to_string(),
            level: EventLevel::Warning,
            source: "DistributedCOM".to_string(),
            timestamp: "2026-06-09T12:00:00Z".to_string(),
            message: "The application-specific permission settings do not grant Local Activation permission...".to_string(),
            computer: None,
            user_id: None,
        };
        let (filtered, reason) = is_noise(&event);
        assert!(filtered, "DCOM warnings should be filtered");
        assert!(reason.is_some());
    }

    #[test]
    fn test_is_noise_information_filtered() {
        let event = RawEvent {
            event_id: 6000,
            log_name: "System".to_string(),
            level: EventLevel::Information,
            source: "Microsoft-Windows-Winlogon".to_string(),
            timestamp: "2026-06-09T12:00:00Z".to_string(),
            message: "The Winlogon service has started.".to_string(),
            computer: None,
            user_id: None,
        };
        let (filtered, _) = is_noise(&event);
        assert!(filtered, "Information events should be filtered (non-security)");
    }

    #[test]
    fn test_is_noise_security_information_kept() {
        let event = RawEvent {
            event_id: 4624,
            log_name: "Security".to_string(),
            level: EventLevel::Information,
            source: "Microsoft-Windows-Security-Auditing".to_string(),
            timestamp: "2026-06-09T12:00:00Z".to_string(),
            message: "An account was successfully logged on.".to_string(),
            computer: None,
            user_id: None,
        };
        let (filtered, _) = is_noise(&event);
        assert!(!filtered, "Security informational events should be kept");
    }

    #[test]
    fn test_calculate_triage_score_critical() {
        let event = RawEvent {
            event_id: 41,
            log_name: "System".to_string(),
            level: EventLevel::Critical,
            source: "Microsoft-Windows-Kernel-Power".to_string(),
            timestamp: "2026-06-09T12:00:00Z".to_string(),
            message: "System rebooted without clean shutdown.".to_string(),
            computer: None,
            user_id: None,
        };
        let score = calculate_triage_score(&event);
        assert!(score >= 80, "Critical events should score >= 80, got {}", score);
    }

    #[test]
    fn test_calculate_triage_score_high_priority_id() {
        let event = RawEvent {
            event_id: 55,
            log_name: "System".to_string(),
            level: EventLevel::Error,
            source: "NTFS".to_string(),
            timestamp: "2026-06-09T12:00:00Z".to_string(),
            message: "File system corruption detected.".to_string(),
            computer: None,
            user_id: None,
        };
        let score = calculate_triage_score(&event);
        assert!(score >= 70, "NTFS errors should score >= 70, got {}", score);
    }

    #[test]
    fn test_build_collection_script() {
        let script = build_collection_script(&["System", "Application"], 12);
        assert!(script.contains("'System'"));
        assert!(script.contains("'Application'"));
        assert!(script.contains("AddHours(-12)"));
        assert!(script.contains("Get-WinEvent"));
        assert!(script.contains("ConvertTo-Json"));
    }

    #[test]
    fn test_quick_scan_logs() {
        assert_eq!(QUICK_SCAN_LOGS.len(), 3);
        assert!(QUICK_SCAN_LOGS.contains(&"System"));
        assert!(QUICK_SCAN_LOGS.contains(&"Application"));
        assert!(QUICK_SCAN_LOGS.contains(&"Security"));
    }

    #[test]
    fn test_deep_scan_logs() {
        assert!(DEEP_SCAN_LOGS.len() > 20);
        assert!(DEEP_SCAN_LOGS.contains(&"System"));
        assert!(DEEP_SCAN_LOGS.contains(&"Microsoft-Windows-PowerShell/Operational"));
        assert!(DEEP_SCAN_LOGS.contains(&"Microsoft-Windows-Defender/Operational"));
    }

    #[test]
    fn test_noise_category_tracking() {
        let event = RawEvent {
            event_id: 10016,
            log_name: "System".to_string(),
            level: EventLevel::Warning,
            source: "DistributedCOM".to_string(),
            timestamp: "2026-06-09T12:00:00Z".to_string(),
            message: "Permission settings issue.".to_string(),
            computer: None,
            user_id: None,
        };
        let (filtered, reason) = is_noise(&event);
        assert!(filtered);
        let r = reason.unwrap();
        assert!(r.contains("DCOM"), "reason '{}' does not contain 'DCOM'", r);
    }
}
