// src-tauri/src/ps.rs
use serde::{Deserialize, Serialize};
use std::process::Stdio;
use std::time::Duration;
use tokio::io::AsyncReadExt;
use tokio::process::Command;
use tokio::time::timeout;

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
pub async fn ping_host(host: &str) -> Option<u64> {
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
}
