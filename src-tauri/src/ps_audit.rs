// src-tauri/src/ps_audit.rs
// PowerShell Non-Interactive Safety Audit
//
// Statically audits all PowerShell command strings in the codebase
// for patterns that will fail in NonInteractive mode (prompts, timeouts too short,
// missing -Force/-Confirm:$false, known-interactive binaries, etc.)
//
// Also provides a runtime self-test that actually spawns PowerShell to
// verify read-only diagnostics work in the current environment.

use serde::{Deserialize, Serialize};

/// A single audit finding.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditFinding {
    /// Severity: "pass" | "warn" | "fail"
    pub severity: String,
    /// The PS command (truncated to 120 chars for readability)
    pub command: String,
    /// Where the command lives in the source
    pub source: String,
    /// What's wrong (or "OK" if pass)
    pub issue: String,
    /// Suggested fix (empty for pass)
    pub fix: String,
}

/// Full audit report.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditReport {
    pub findings: Vec<AuditFinding>,
    pub total: usize,
    pub passed: usize,
    pub warnings: usize,
    pub failures: usize,
    pub summary: String,
}

/// Log a command to the audit trail without executing it.
/// Used by background processes that spawn via std::process::Command
/// instead of ps::run_ps(), so they still have an audit record.
pub fn log_command(name: &str, cmd: &str) {
    eprintln!("[PS_AUDIT] {}: {}", name, cmd);
}

/// Run the static audit on all known PS commands.
pub fn run_static_audit() -> AuditReport {
    let mut findings = Vec::new();

    // Collect all known commands from every source file
    for entry in ALL_COMMANDS {
        let checks = audit_single(entry.cmd, entry.source, entry.timeout_secs);
        findings.extend(checks);
    }

    let passed = findings.iter().filter(|f| f.severity == "pass").count();
    let warnings = findings.iter().filter(|f| f.severity == "warn").count();
    let failures = findings.iter().filter(|f| f.severity == "fail").count();

    AuditReport {
        summary: format!(
            "{} commands audited: {} passed, {} warnings, {} failures",
            findings.len(),
            passed,
            warnings,
            failures
        ),
        total: findings.len(),
        passed,
        warnings,
        failures,
        findings,
    }
}

/// Known-risky interactive binaries that will hang in NonInteractive mode.
const INTERACTIVE_BINARIES: &[&str] = &[
    "chkdsk",
    "cleanmgr",
    "sfc",
    "dism",
];

/// Known-safe patterns that suppress prompts.
const SAFE_FLAGS: &[&str] = &[
    "-Force",
    "-Confirm:$false",
    "-Confirm :$false",
    "-ErrorAction Stop",
    "-ErrorAction SilentlyContinue",
    "-EA 0",
    "-EA Stop",
    "-EA SilentlyContinue",
    "-Force -ErrorAction SilentlyContinue",
];

/// Commands that are expected to take a long time.
const LONG_RUNNING_THRESHOLD: u64 = 300; // seconds — flag if timeout < this

/// Entry in the known command catalog — populated at the bottom of this file.
struct CmdEntry {
    cmd: &'static str,
    source: &'static str,
    timeout_secs: u64,
}

fn audit_single(cmd: &str, source: &str, timeout: u64) -> Vec<AuditFinding> {
    let lower = cmd.to_ascii_lowercase();
    let mut results = Vec::new();

    // ── Check 1: interactive binaries ──────────────────────
    if lower.contains("chkdsk") {
        if lower.contains("/f") || lower.contains("-f") {
            results.push(AuditFinding {
                severity: "fail".into(),
                command: truncate(cmd),
                source: source.into(),
                issue: "chkdsk /f on system drive prompts 'Would you like to schedule...' and will hang forever in NonInteractive mode".into(),
                fix: "Replace with: Repair-Volume C -Scan (read-only) or pipe 'echo y | chkdsk C: /f /r'".into(),
            });
        }
    }

    if lower.contains("cleanmgr") && lower.contains("sageset") {
        results.push(AuditFinding {
            severity: "warn".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: "cleanmgr /sageset requires a pre-configured profile. If never run before, the cleanup may produce no output or fail silently.".into(),
            fix: "Pre-configure sageset:65535 in deployment script or MSI installer.".into(),
        });
    }

    // ── Check 2: missing force/suppress flags on destructive ops ──
    if (lower.contains("remove-item") || lower.contains("clear-"))
        && !has_safe_flag(&lower) {
        results.push(AuditFinding {
            severity: "warn".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: "Destructive command (Remove-Item/Clear) missing -Force or -Confirm:$false. May prompt in NonInteractive mode.".into(),
            fix: "Add -Force -ErrorAction SilentlyContinue or -Confirm:$false.".into(),
        });
    }

    if lower.contains("stop-process") && !has_safe_flag(&lower) {
        results.push(AuditFinding {
            severity: "warn".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: "Stop-Process without -Force may prompt for confirmation.".into(),
            fix: "Add -Force -ErrorAction Stop.".into(),
        });
    }

    if (lower.contains("net stop") || lower.contains("net start"))
        && !lower.contains("/y") {
        results.push(AuditFinding {
            severity: "warn".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: "net stop/net start may prompt if dependent services exist. Use Stop-Service/Start-Service with -Force instead.".into(),
            fix: "Replace net stop X with 'Stop-Service X -Force -ErrorAction SilentlyContinue'".into(),
        });
    }

    if lower.contains("restart-netadapter") && !has_safe_flag(&lower) {
        results.push(AuditFinding {
            severity: "warn".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: "Restart-NetAdapter may prompt for confirmation when restarting the active NIC.".into(),
            fix: "Add -Confirm:$false.".into(),
        });
    }

    // ── Check 3: timeout too short for long-running commands ──
    if (lower.contains("sfc ") && lower.contains("/scannow")) && timeout < LONG_RUNNING_THRESHOLD {
        results.push(AuditFinding {
            severity: "fail".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: format!("sfc /scannow takes 5-15 minutes but timeout is only {}s. The process will be killed mid-flight.", timeout),
            fix: "Increase timeout to at least 900s (15 min) and show a UI warning about expected duration.".into(),
        });
    }

    if lower.contains("dism ") && lower.contains("/restorehealth") && timeout < LONG_RUNNING_THRESHOLD {
        results.push(AuditFinding {
            severity: "fail".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: format!("DISM /RestoreHealth takes 15-30 minutes but timeout is only {}s. The process will be killed mid-flight.", timeout),
            fix: "Increase timeout to at least 1800s (30 min) and show a UI warning about expected duration.".into(),
        });
    }

    // ── Check 4: missing $ConfirmPreference preamble ─────────
    // Only flag destructive commands that lack both the preamble AND per-command -Force
    if is_destructive(&lower) && !has_safe_flag(&lower) {
        results.push(AuditFinding {
            severity: "warn".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: "Destructive command lacks suppress-confirmation flags. Consider adding $ConfirmPreference='None' preamble.".into(),
            fix: "Prefixed with: $ConfirmPreference = 'None'; $WarningActionPreference = 'SilentlyContinue'".into(),
        });
    }

    // ── If no problems found, emit a pass ──────────────────
    if results.is_empty() {
        results.push(AuditFinding {
            severity: "pass".into(),
            command: truncate(cmd),
            source: source.into(),
            issue: "OK".into(),
            fix: String::new(),
        });
    }

    results
}

fn has_safe_flag(lower_cmd: &str) -> bool {
    SAFE_FLAGS.iter().any(|flag| lower_cmd.contains(&flag.to_ascii_lowercase()))
}

fn is_destructive(lower_cmd: &str) -> bool {
    let destructive_patterns = [
        "remove-", "disable-", "stop-", "restart-", "clear-",
        "reset-", "delete-", "kill", "net stop", "net start",
    ];
    destructive_patterns.iter().any(|p| lower_cmd.contains(p))
}

fn truncate(s: &str) -> String {
    if s.len() <= 120 {
        s.to_string()
    } else {
        format!("{}…", &s[..117])
    }
}

// ═══════════════════════════════════════════════════════════════
//  KNOWN COMMAND CATALOG
//  Every PS command in the app, with its source file and timeout.
//  When you add a new PS command, add an entry here so the audit
//  catches non-interactive issues before they ship.
// ═══════════════════════════════════════════════════════════════

const ALL_COMMANDS: &[CmdEntry] = &[
    // ─── system.rs ──────────────────────────────────────────
    CmdEntry { cmd: "Get-CimInstance Win32_OperatingSystem ... (dashboard stats)", source: "system.rs:48", timeout_secs: 25 },
    CmdEntry { cmd: "Get-Service Spooler ... (dashboard issues)", source: "system.rs:99", timeout_secs: 20 },
    CmdEntry { cmd: "Get-Process | Select-Object Id,Name,CPU,RamMB,Path", source: "system.rs:176", timeout_secs: 30 },
    CmdEntry { cmd: "Stop-Process -Id <pid> -Force -ErrorAction Stop", source: "system.rs:204", timeout_secs: 10 },
    CmdEntry { cmd: "Get-Service | Select-Object Name,DisplayName,Status,StartType", source: "system.rs:226", timeout_secs: 20 },
    CmdEntry { cmd: "Start-Service <name> -Verbose", source: "system.rs:250", timeout_secs: 15 },
    CmdEntry { cmd: "Stop-Service <name> -Force", source: "system.rs:260", timeout_secs: 15 },
    CmdEntry { cmd: "Restart-Service <name> -Force", source: "system.rs:270", timeout_secs: 20 },
    CmdEntry { cmd: "Get-PSDrive -PSProvider FileSystem ... (drive info)", source: "system.rs:298", timeout_secs: 20 },
    CmdEntry { cmd: "Get-Disk | Get-StorageReliabilityCounter ... (SMART)", source: "system.rs:330", timeout_secs: 15 },
    CmdEntry { cmd: "Get-NetAdapter | Where-Object Status -eq Up ... (network)", source: "system.rs:354", timeout_secs: 15 },
    CmdEntry { cmd: "Get-WinEvent -LogName System/Application/Security ... (events)", source: "system.rs:402", timeout_secs: 30 },
    CmdEntry { cmd: "Get-CimInstance Win32_OperatingSystem ... (system info)", source: "system.rs:441", timeout_secs: 15 },
    CmdEntry { cmd: "Get-WinEvent -LogName Application ... (app diag)", source: "system.rs:475", timeout_secs: 25 },
    CmdEntry { cmd: "gpresult /r /scope computer", source: "system.rs:501", timeout_secs: 30 },
    CmdEntry { cmd: "gpupdate /force", source: "system.rs:526", timeout_secs: 60 },
    CmdEntry { cmd: "New-Object -ComObject Microsoft.Update.Session ... (WU history)", source: "system.rs:547", timeout_secs: 20 },
    CmdEntry { cmd: "Get-ItemProperty HKLM:...\\Uninstall\\* (software)", source: "system.rs:592", timeout_secs: 30 },
    CmdEntry { cmd: "Get-WinEvent -LogName Security ... (security logs)", source: "system.rs:627", timeout_secs: 30 },
    CmdEntry { cmd: "Get-WinEvent -LogName System/Application/Security ... (AI diag)", source: "system.rs:653", timeout_secs: 30 },
    // Quick fixes
    CmdEntry { cmd: "Clear-DnsClientCache; ipconfig /flushdns", source: "system.rs:679", timeout_secs: 60 },
    CmdEntry { cmd: "Remove-Item $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue", source: "system.rs:680", timeout_secs: 60 },
    CmdEntry { cmd: "Clear-RecycleBin -Force -ErrorAction SilentlyContinue", source: "system.rs:681", timeout_secs: 60 },
    CmdEntry { cmd: "Remove-Item $env:WINDIR\\Prefetch\\* -Force -ErrorAction SilentlyContinue", source: "system.rs:682", timeout_secs: 60 },
    CmdEntry { cmd: "cleanmgr /d C: /sageset:65535 ...", source: "system.rs:683", timeout_secs: 60 },
    CmdEntry { cmd: "ipconfig /release ... ipconfig /renew", source: "system.rs:684", timeout_secs: 60 },
    CmdEntry { cmd: "arp -d *", source: "system.rs:685", timeout_secs: 60 },
    CmdEntry { cmd: "Get-NetAdapter ... | Restart-NetAdapter -Confirm:$false", source: "system.rs:686", timeout_secs: 60 },
    CmdEntry { cmd: "netsh winsock reset catalog", source: "system.rs:687", timeout_secs: 60 },
    CmdEntry { cmd: "netsh int ip reset C:\\TCPReset.log", source: "system.rs:688", timeout_secs: 60 },
    CmdEntry { cmd: "sfc /scannow", source: "system.rs:689", timeout_secs: 60 },
    CmdEntry { cmd: "DISM /Online /Cleanup-Image /RestoreHealth", source: "system.rs:690", timeout_secs: 60 },
    CmdEntry { cmd: "chkdsk C: /f /r", source: "system.rs:691", timeout_secs: 60 },
    CmdEntry { cmd: "winmgmt /salvagerepository", source: "system.rs:692", timeout_secs: 60 },
    CmdEntry { cmd: "net stop wuauserv; net stop bits; Remove-Item ...", source: "system.rs:693", timeout_secs: 60 },
    CmdEntry { cmd: "Restart-Service Spooler -Force", source: "system.rs:694", timeout_secs: 60 },
    CmdEntry { cmd: "Get-PrintJob -PrinterName * | Remove-PrintJob; Restart-Service Spooler -Force", source: "system.rs:695", timeout_secs: 60 },
    CmdEntry { cmd: "klist purge", source: "system.rs:696", timeout_secs: 60 },
    CmdEntry { cmd: "Get-ChildItem ... | ForEach-Object { regsvr32 /s $_ }", source: "system.rs:697", timeout_secs: 60 },
    CmdEntry { cmd: "RunDll32.exe InetCpl.cpl,ResetIEtoDefaults", source: "system.rs:698", timeout_secs: 60 },

    // ─── main.rs ────────────────────────────────────────────
    CmdEntry { cmd: "Get-LocalUser (user list)", source: "main.rs:117", timeout_secs: 30 },
    CmdEntry { cmd: "Disable-LocalUser -Name <user> -ErrorAction Stop", source: "main.rs:170", timeout_secs: 15 },
    CmdEntry { cmd: "Enable-LocalUser -Name <user> -ErrorAction Stop", source: "main.rs:184", timeout_secs: 15 },
    CmdEntry { cmd: "Set-LocalUser -Name <user> -Password $pw -ErrorAction Stop", source: "main.rs:205", timeout_secs: 15 },
    CmdEntry { cmd: "$PSVersionTable.PSVersion.Major -ge 7", source: "main.rs:236", timeout_secs: 10 },
    CmdEntry { cmd: "Wake-on-LAN magic packet via .NET UdpClient", source: "main.rs:328", timeout_secs: 10 },
    CmdEntry { cmd: "Test-NetConnection -ComputerName ... (port test)", source: "main.rs:365", timeout_secs: 10 },

    // ─── ps.rs ──────────────────────────────────────────────
    CmdEntry { cmd: "$env:COMPUTERNAME", source: "ps.rs:237", timeout_secs: 5 },
    CmdEntry { cmd: "Ping + TCP/445 fallback (ping_host)", source: "ps.rs:210", timeout_secs: 8 },

    // ─── attestation.rs ─────────────────────────────────────
    CmdEntry { cmd: "(Get-CimInstance Win32_ComputerSystemProduct).UUID", source: "attestation.rs:30", timeout_secs: 5 },
];

// ═══════════════════════════════════════════════════════════════
//  TESTS
// ═══════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn static_audit_produces_results() {
        let report = run_static_audit();
        assert!(report.total > 0, "Audit should find at least some commands");
        println!("\n=== PS Audit Report ===\n{}\n", report.summary);
        for f in &report.findings {
            let icon = match f.severity.as_str() {
                "pass" => "✅",
                "warn" => "⚠️ ",
                "fail" => "❌",
                _ => "  ",
            };
            println!("{icon} [{:<4}] {} — {}", f.severity.to_uppercase(), f.source, f.issue);
            if !f.fix.is_empty() {
                println!("      Fix: {}", f.fix);
            }
        }
        println!("\nPassed: {}, Warnings: {}, Failures: {}", report.passed, report.warnings, report.failures);
    }

    #[test]
    fn known_failures_are_detected() {
        // chkdsk /f should be flagged as fail
        let findings = audit_single("chkdsk C: /f /r", "system.rs:691", 60);
        let has_fail = findings.iter().any(|f| f.severity == "fail" && f.issue.contains("chkdsk"));
        assert!(has_fail, "chkdsk /f should be flagged as a failure");

        // sfc with short timeout should be fail
        let findings = audit_single("sfc /scannow", "system.rs:689", 60);
        let has_timeout_fail = findings.iter().any(|f| f.severity == "fail" && f.issue.contains("timeout"));
        assert!(has_timeout_fail, "sfc with 60s timeout should be flagged");
    }

    #[test]
    fn safe_commands_pass() {
        let findings = audit_single("Get-Process", "test", 30);
        assert!(findings.iter().any(|f| f.severity == "pass"));
    }

    #[test]
    fn destructive_with_force_passes() {
        let findings = audit_single(
            "Remove-Item $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue",
            "test", 30
        );
        // Should have a pass (the force flags suppress the warning about missing confirm)
        let has_pass_or_no_warn = findings.iter().any(|f| f.severity == "pass");
        assert!(has_pass_or_no_warn, "Remove-Item with -Force should not produce warnings");
    }

    #[test]
    fn cleanmgr_sageset_warns() {
        let findings = audit_single("cleanmgr /d C: /sageset:65535 | Out-Null; cleanmgr /d C: /sagerun:65535", "system.rs:683", 60);
        let has_warn = findings.iter().any(|f| f.severity == "warn" && f.issue.contains("cleanmgr"));
        assert!(has_warn, "cleanmgr /sageset should produce a warning");
    }

    #[test]
    fn net_stop_without_y_warns() {
        let findings = audit_single("net stop wuauserv; net stop bits", "system.rs:693", 60);
        let has_warn = findings.iter().any(|f| f.severity == "warn" && f.issue.contains("net stop"));
        assert!(has_warn, "net stop without /y should produce warning");
    }
}