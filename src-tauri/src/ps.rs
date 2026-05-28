// src-tauri/src/ps.rs
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use tokio::time::timeout;

// ─── Hostname validation ──────────────────────────────────────────────────────

/// Maximum length for a fully-qualified domain name (RFC 1035).
const MAX_HOSTNAME_LEN: usize = 253;

/// Validate a hostname or IP address before it is interpolated into any
/// PowerShell command.  Only characters from `[a-zA-Z0-9\-.]` are permitted,
/// which covers plain hostnames, NetBIOS names, FQDNs, and dotted IPv4
/// addresses.  IPv6 addresses are not supported via this path.
///
/// Returns `Ok(())` on a valid hostname, or `Err(String)` with a human-readable
/// reason for rejection.
///
/// # Security note
/// This function is the primary injection-prevention gate.  Any hostname that
/// passes here is safe to embed inside a single-quoted PowerShell string
/// because none of the accepted characters have special meaning inside `'…'`.
pub fn validate_hostname(host: &str) -> Result<(), String> {
    if host.is_empty() {
        return Err("Hostname must not be empty".to_string());
    }
    if host.len() > MAX_HOSTNAME_LEN {
        return Err(format!(
            "Hostname exceeds maximum length of {} characters",
            MAX_HOSTNAME_LEN
        ));
    }
    // Reject path-traversal sequences regardless of other chars.
    if host.contains("../") || host.contains("..\\") {
        return Err("Hostname must not contain path traversal sequences".to_string());
    }
    // Allow only: letters, digits, hyphens, dots.
    if let Some(bad) = host
        .chars()
        .find(|c| !matches!(c, 'a'..='z' | 'A'..='Z' | '0'..='9' | '-' | '.'))
    {
        return Err(format!("Hostname contains invalid character: '{bad}'"));
    }
    Ok(())
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PsResult {
    pub stdout: String,
    pub stderr: String,
    pub exit_code: i32,
    pub success: bool,
    pub duration_ms: u64,
    pub command: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PsError {
    pub message: String,
    pub command: String,
}

/// Options for PowerShell execution.
/// `run_as` and `elevated` have been removed — they were dead code (issue #11).
/// Deserialize removed — PsOptions is only constructed from Rust, never from JSON (issue #26).
#[derive(Debug, Clone)]
pub struct PsOptions {
    pub target: Option<String>,
    pub timeout_secs: Option<u64>,
}

impl Default for PsOptions {
    fn default() -> Self {
        Self {
            target: None,
            timeout_secs: Some(60),
        }
    }
}

pub async fn run_local(cmd: &str, timeout_secs: u64) -> Result<PsResult, PsError> {
    let start = std::time::Instant::now();
    let mut child = Command::new("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            cmd,
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| PsError {
            message: format!("Failed to spawn PowerShell: {}", e),
            command: cmd.to_string(),
        })?;

    let result = timeout(Duration::from_secs(timeout_secs), async {
        let mut stdout_buf = Vec::new();
        let mut stderr_buf = Vec::new();
        if let Some(mut s) = child.stdout.take() {
            s.read_to_end(&mut stdout_buf).await.ok();
        }
        if let Some(mut s) = child.stderr.take() {
            s.read_to_end(&mut stderr_buf).await.ok();
        }
        let status = child.wait().await;
        (stdout_buf, stderr_buf, status)
    })
    .await;

    let duration_ms = start.elapsed().as_millis() as u64;
    match result {
        Ok((out, err, status)) => {
            let exit_code = status.map(|s| s.code().unwrap_or(-1)).unwrap_or(-1);
            Ok(PsResult {
                stdout: String::from_utf8_lossy(&out).trim().to_string(),
                stderr: String::from_utf8_lossy(&err).trim().to_string(),
                exit_code,
                success: exit_code == 0,
                duration_ms,
                command: cmd.to_string(),
            })
        }
        Err(_) => Err(PsError {
            message: format!("Timed out after {}s", timeout_secs),
            command: cmd.to_string(),
        }),
    }
}

pub async fn run_remote(cmd: &str, target: &str, timeout_secs: u64) -> Result<PsResult, PsError> {
    // Validate before interpolating target into the PS command string.
    validate_hostname(target).map_err(|e| PsError {
        message: format!("Invalid hostname: {e}"),
        command: cmd.to_string(),
    })?;
    let remote_cmd = format!(
        "Invoke-Command -ComputerName '{}' -ScriptBlock {{ {} }} -ErrorAction Stop",
        target, cmd
    );
    run_local(&remote_cmd, timeout_secs).await
}

pub async fn run_ps(cmd: &str, opts: PsOptions) -> Result<PsResult, PsError> {
    let timeout_secs = opts.timeout_secs.unwrap_or(60);
    match &opts.target {
        None => run_local(cmd, timeout_secs).await,
        Some(t) if t == "localhost" || t == "127.0.0.1" || t.is_empty() => {
            run_local(cmd, timeout_secs).await
        }
        Some(target) => run_remote(cmd, target, timeout_secs).await,
    }
}

/// Ping a host and return latency in ms. Returns None if unreachable.
/// Tries ICMP first; falls back to TCP/445 (SMB) when ICMP is blocked by a firewall.
///
/// Returns `None` immediately without spawning PowerShell if `host` fails
/// `validate_hostname()`.
pub async fn ping_host(host: &str) -> Option<u64> {
    // Security gate: never reach PowerShell with a malicious hostname.
    if validate_hostname(host).is_err() {
        return None;
    }
    let cmd = format!(
        r#"try {{
    $ping = New-Object System.Net.NetworkInformation.Ping
    $result = $ping.Send('{host}', 2000)
    if ($result.Status -eq 'Success') {{
        $result.RoundtripTime
    }} else {{
        # ICMP blocked — TCP fallback on port 445 (SMB, always open on Windows)
        $sw = [System.Diagnostics.Stopwatch]::StartNew()
        $tcp = New-Object System.Net.Sockets.TcpClient
        try {{
            $task = $tcp.ConnectAsync('{host}', 445)
            if ($task.Wait(2000)) {{ [long]$sw.ElapsedMilliseconds }} else {{ -1 }}
        }} catch {{ -1 }} finally {{ $tcp.Close() }}
    }}
}} catch {{ -1 }}"#,
        host = host
    );
    let result = run_local(&cmd, 8).await.ok()?;
    let out = result.stdout.trim().to_string();
    match out.parse::<i64>() {
        Ok(ms) if ms >= 0 => Some(ms.max(1) as u64),
        _ => None,
    }
}

pub async fn get_local_hostname() -> String {
    match run_local("$env:COMPUTERNAME", 5).await {
        Ok(r) if r.success && !r.stdout.is_empty() => r.stdout.trim().to_string(),
        _ => "LOCALHOST".to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // ── PsOptions struct tests ────────────────────────────────────

    #[test]
    fn ps_options_explicit_timeout() {
        let opts = PsOptions {
            target: None,
            timeout_secs: Some(30),
        };
        assert_eq!(opts.timeout_secs, Some(30));
        assert!(opts.target.is_none());
    }

    #[test]
    fn ps_options_none_fields_allowed() {
        // PsOptions is only constructed from Rust (not JSON), so both fields can be None.
        let opts = PsOptions {
            target: None,
            timeout_secs: None,
        };
        assert!(opts.target.is_none());
        assert!(opts.timeout_secs.is_none());
    }

    #[test]
    fn ps_options_default_timeout_is_60() {
        // Default impl sets timeout_secs to Some(60), target to None (issue #26).
        let opts = PsOptions::default();
        assert_eq!(opts.timeout_secs, Some(60));
        assert!(opts.target.is_none());
    }

    #[test]
    fn ps_options_with_target() {
        let opts = PsOptions {
            target: Some("REMOTEPC01".to_string()),
            timeout_secs: Some(15),
        };
        assert_eq!(opts.target, Some("REMOTEPC01".to_string()));
        assert_eq!(opts.timeout_secs, Some(15));
    }

    #[test]
    fn ps_options_clone_is_independent() {
        let opts = PsOptions {
            target: Some("HOST-A".to_string()),
            timeout_secs: Some(45),
        };
        let cloned = opts.clone();
        assert_eq!(cloned.target, opts.target);
        assert_eq!(cloned.timeout_secs, opts.timeout_secs);
    }

    // ── PsResult / PsError field tests ───────────────────────────

    #[test]
    fn ps_result_success_flag_reflects_zero_exit_code() {
        let r = PsResult {
            stdout: "output".to_string(),
            stderr: String::new(),
            exit_code: 0,
            success: true,
            duration_ms: 50,
            command: "echo test".to_string(),
        };
        assert!(r.success);
        assert_eq!(r.exit_code, 0);
    }

    #[test]
    fn ps_result_failure_flag_reflects_nonzero_exit() {
        let r = PsResult {
            stdout: String::new(),
            stderr: "Access denied".to_string(),
            exit_code: 1,
            success: false,
            duration_ms: 10,
            command: "Get-Item C:\\secret".to_string(),
        };
        assert!(!r.success);
        assert_ne!(r.exit_code, 0);
    }

    #[test]
    fn ps_error_fields_are_accessible() {
        let err = PsError {
            message: "Timed out after 30s".to_string(),
            command: "Get-Process".to_string(),
        };
        assert!(err.message.contains("Timed out"));
        assert_eq!(err.command, "Get-Process");
    }

    #[test]
    fn ps_result_clone_is_independent() {
        let r = PsResult {
            stdout: "hello".to_string(),
            stderr: String::new(),
            exit_code: 0,
            success: true,
            duration_ms: 100,
            command: "Write-Host hello".to_string(),
        };
        let cloned = r.clone();
        assert_eq!(cloned.stdout, r.stdout);
        assert_eq!(cloned.exit_code, r.exit_code);
    }

    // ═══════════════════════════════════════════════════════════════
    //  Issue #71 — validate_hostname() security tests
    // ═══════════════════════════════════════════════════════════════

    // ── Acceptance cases ─────────────────────────────────────────

    #[test]
    fn validate_hostname_accepts_plain_netbios() {
        assert!(validate_hostname("WORKSTATION-01").is_ok());
    }

    #[test]
    fn validate_hostname_accepts_dotted_ipv4() {
        assert!(validate_hostname("192.168.1.100").is_ok());
    }

    #[test]
    fn validate_hostname_accepts_fqdn() {
        assert!(validate_hostname("server.domain.local").is_ok());
    }

    #[test]
    fn validate_hostname_accepts_single_label() {
        assert!(validate_hostname("localhost").is_ok());
    }

    #[test]
    fn validate_hostname_accepts_uppercase() {
        assert!(validate_hostname("FILESERVER01").is_ok());
    }

    #[test]
    fn validate_hostname_accepts_253_chars() {
        // Exactly at the limit — must be accepted.
        let host = "a".repeat(MAX_HOSTNAME_LEN);
        assert!(validate_hostname(&host).is_ok());
    }

    // ── Rejection: empty / length ─────────────────────────────────

    #[test]
    fn validate_hostname_rejects_empty_string() {
        assert!(validate_hostname("").is_err());
    }

    #[test]
    fn validate_hostname_rejects_over_253_chars() {
        let host = "a".repeat(MAX_HOSTNAME_LEN + 1);
        let result = validate_hostname(&host);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("exceeds maximum length"));
    }

    // ── Rejection: shell injection characters ────────────────────

    /// A helper so each injection char gets its own descriptive test
    /// without code duplication.
    fn assert_injection_char_rejected(c: char) {
        let host = format!("host{c}evil");
        let result = validate_hostname(&host);
        assert!(
            result.is_err(),
            "Expected validate_hostname to reject hostname containing '{c}', but it was accepted"
        );
    }

    #[test]
    fn validate_hostname_rejects_semicolon() {
        assert_injection_char_rejected(';');
    }

    #[test]
    fn validate_hostname_rejects_pipe() {
        assert_injection_char_rejected('|');
    }

    #[test]
    fn validate_hostname_rejects_ampersand() {
        assert_injection_char_rejected('&');
    }

    #[test]
    fn validate_hostname_rejects_greater_than() {
        assert_injection_char_rejected('>');
    }

    #[test]
    fn validate_hostname_rejects_less_than() {
        assert_injection_char_rejected('<');
    }

    #[test]
    fn validate_hostname_rejects_backtick() {
        assert_injection_char_rejected('`');
    }

    #[test]
    fn validate_hostname_rejects_single_quote() {
        assert_injection_char_rejected('\'');
    }

    #[test]
    fn validate_hostname_rejects_double_quote() {
        assert_injection_char_rejected('"');
    }

    #[test]
    fn validate_hostname_rejects_dollar_sign() {
        assert_injection_char_rejected('$');
    }

    #[test]
    fn validate_hostname_rejects_open_paren() {
        assert_injection_char_rejected('(');
    }

    #[test]
    fn validate_hostname_rejects_close_paren() {
        assert_injection_char_rejected(')');
    }

    #[test]
    fn validate_hostname_rejects_open_brace() {
        assert_injection_char_rejected('{');
    }

    #[test]
    fn validate_hostname_rejects_close_brace() {
        assert_injection_char_rejected('}');
    }

    #[test]
    fn validate_hostname_rejects_open_bracket() {
        assert_injection_char_rejected('[');
    }

    #[test]
    fn validate_hostname_rejects_close_bracket() {
        assert_injection_char_rejected(']');
    }

    #[test]
    fn validate_hostname_rejects_backslash() {
        assert_injection_char_rejected('\\');
    }

    #[test]
    fn validate_hostname_rejects_space() {
        assert_injection_char_rejected(' ');
    }

    #[test]
    fn validate_hostname_rejects_newline() {
        assert_injection_char_rejected('\n');
    }

    #[test]
    fn validate_hostname_rejects_carriage_return() {
        assert_injection_char_rejected('\r');
    }

    #[test]
    fn validate_hostname_rejects_null_byte() {
        assert_injection_char_rejected('\0');
    }

    #[test]
    fn validate_hostname_rejects_at_sign() {
        assert_injection_char_rejected('@');
    }

    #[test]
    fn validate_hostname_rejects_exclamation() {
        assert_injection_char_rejected('!');
    }

    // ── Rejection: path traversal ────────────────────────────────

    #[test]
    fn validate_hostname_rejects_forward_path_traversal() {
        let result = validate_hostname("../etc/passwd");
        assert!(result.is_err());
        // The slash itself is the rejected character (path traversal check fires first).
        assert!(
            result.as_ref().unwrap_err().contains("path traversal")
                || result.as_ref().unwrap_err().contains("invalid character"),
            "unexpected error: {:?}",
            result
        );
    }

    #[test]
    fn validate_hostname_rejects_backslash_path_traversal() {
        // Contains backslash — rejected by the char allowlist.
        assert!(validate_hostname(r"..\Windows\system32").is_err());
    }

    // ── Rejection: realistic injection payloads ───────────────────

    #[test]
    fn validate_hostname_rejects_rm_rf_injection() {
        assert!(validate_hostname("server;rm -rf /").is_err());
    }

    #[test]
    fn validate_hostname_rejects_ps_variable_injection() {
        assert!(validate_hostname("host$env:USERNAME").is_err());
    }

    #[test]
    fn validate_hostname_rejects_ps_subexpression() {
        assert!(validate_hostname("host$(whoami)").is_err());
    }

    #[test]
    fn validate_hostname_rejects_backtick_escape() {
        // PowerShell backtick is used as an escape/line-continuation character.
        assert!(validate_hostname("host`nmalicious").is_err());
    }

    #[test]
    fn validate_hostname_rejects_pipe_chain() {
        assert!(validate_hostname("host|Invoke-Expression evil").is_err());
    }

    // ═══════════════════════════════════════════════════════════════
    //  Issue #72 — ping_host() validates hostname before PS execution
    // ═══════════════════════════════════════════════════════════════

    /// ping_host must return None (not spawn PS) when hostname is invalid.
    /// These are synchronous-friendly via tokio::runtime — no network needed.

    #[tokio::test]
    async fn ping_host_returns_none_for_semicolon_injection() {
        // Would be "server;Stop-Computer -Force" if it reached PS — must not.
        let result = ping_host("server;Stop-Computer -Force").await;
        assert!(
            result.is_none(),
            "ping_host should reject injected hostname"
        );
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_pipe_injection() {
        let result = ping_host("host|Invoke-Expression payload").await;
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_ampersand_injection() {
        let result = ping_host("host&net user hacker /add").await;
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_backtick_injection() {
        let result = ping_host("host`nmalicious").await;
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_dollar_sign_injection() {
        let result = ping_host("host$env:USERNAME").await;
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_empty_string() {
        let result = ping_host("").await;
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_path_traversal() {
        let result = ping_host("../evil").await;
        assert!(result.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_oversized_hostname() {
        let host = "a".repeat(MAX_HOSTNAME_LEN + 1);
        let result = ping_host(&host).await;
        assert!(result.is_none());
    }
}
