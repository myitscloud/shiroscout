// src-tauri/src/gp.rs
//
// Group Policy management — Tauri commands for GPUpdate, GPResult,
// domain trust diagnostics, and GPO analysis.
// All commands use the PowerShell bridge (ps.rs) for execution.

use crate::ps::{self, shell_escape_single, PsOptions};
use tauri::Manager;

// Helper to check if Lab Simulation Mode is enabled in config
async fn is_sim_mode(app: &tauri::AppHandle) -> bool {
    if let Ok(app_dir) = app.path().app_data_dir() {
        let config_path = app_dir.join("config.json");
        if let Ok(cfg) = crate::load_config_from_path(&config_path).await {
            return cfg.lab_simulation_mode.unwrap_or(false);
        }
    }
    false
}

// ─── GPO Result ────────────────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct GpoResult {
    pub name: String,
    pub applied: bool,
    pub details: String,
}

// ─── GPResult summary ──────────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct GpResultSummary {
    pub computer_name: String,
    pub domain: String,
    pub site: String,
    pub applied_gpos: Vec<GpoResult>,
    pub denied_gpos: Vec<GpoResult>,
    pub last_gp_update: String,
}

// ─── Domain trust status ───────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct DomainTrustStatus {
    pub secure_channel_ok: bool,
    pub domain_name: String,
    pub dc_name: String,
    pub trust_type: String,
}

// ─── Tauri Commands ────────────────────────────────────────────

/// Run gpupdate with optional target and flags.
/// target: "computer" | "user" | null (both)
/// boot: whether to add /boot flag
#[tauri::command]
pub async fn gp_run_update(
    target: Option<String>,
    boot: Option<bool>,
) -> Result<String, String> {
    let mut cmd = String::from("gpupdate");
    if let Some(t) = target {
        let t_lower = t.to_lowercase();
        if t_lower == "computer" || t_lower == "user" {
            cmd.push_str(&format!(" /target:{}", t_lower));
        }
    }
    if boot.unwrap_or(false) {
        cmd.push_str(" /force /boot");
    } else {
        cmd.push_str(" /force");
    }

    let result = ps::run_ps(&cmd, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Run gpresult /r and parse the output into a structured summary.
#[tauri::command]
pub async fn gp_get_result() -> Result<GpResultSummary, String> {
    let ps = r#"
$raw = gpresult /r 2>$null
if (-not $raw) { Write-Output "ERROR: gpresult returned no output"; exit 1 }

$lines = $raw -split "`r?`n"
$computerName = ""
$domain = ""
$site = ""
$applied = @()
$denied = @()
$section = "header"
$lastUpdate = ""

foreach ($line in $lines) {
    $t = $line.Trim()
    if ($t -eq "") { continue }

    if ($t -match "^OS Name:\s+(.+)$") { $computerName = $matches[1]; continue }
    if ($t -match "^Computer Name:\s+(.+)$") { $computerName = $matches[1]; continue }
    if ($t -match "^User Name:\s+(.+)$") { continue }
    if ($t -match "^DC Name:\s+(.+)$") { continue }

    if ($t -match "^The (computer|user) was successfully updated") {
        $lastUpdate = $t
        continue
    }

    if ($t -eq "The following GPOs were applied:") { $section = "applied"; continue }
    if ($t -eq "The following GPOs were not applied because they were filtered out:") { $section = "denied"; continue }
    if ($t -match "^The (user|computer) is a part of the following security groups") { $section = "groups"; continue }

    if ($section -eq "header") {
        if ($t -match "^RSOP data for (.+?) on (.+?):") {
            $computerName = $matches[2]
            continue
        }
        if ($t -match "^Site Name:\s+(.+)$") { $site = $matches[1]; continue }
        continue
    }

    if ($section -eq "applied" -and $t -match "^\s{2,}(.+)$") {
        $applied += @{ name = $matches[1].Trim(); applied = $true; details = "Applied" }
        continue
    }

    if ($section -eq "denied" -and $t -match "^\s{2,}(.+)$") {
        $denied += @{ name = $matches[1].Trim(); applied = $false; details = "Filtered out" }
        continue
    }
}

# Extract domain from computer name or environment
$domain = (Get-CimInstance Win32_ComputerSystem).Domain

[PSCustomObject]@{
    computerName = $computerName
    domain = $domain
    site = $site
    appliedGpos = $applied
    deniedGpos = $denied
    lastGpUpdate = $lastUpdate
} | ConvertTo-Json -Depth 5 -Compress
"#;

    let result = ps::run_ps(ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(result.stderr.trim().to_string());
    }

    let stdout = result.stdout.trim();
    if stdout.is_empty() || stdout == "null" {
        return Err("gpresult returned no data".to_string());
    }

    serde_json::from_str::<GpResultSummary>(stdout)
        .map_err(|e| format!("Failed to parse gpresult output: {}", e))
}

/// Run gpresult /h to generate an HTML report and return the path.
#[tauri::command]
pub async fn gp_get_html_report() -> Result<String, String> {
    let report_path = std::path::PathBuf::from("C:\\ShiroScout_Logs\\gp-reports\\ShiroScout_GPReport.html");
    let escaped_path = report_path.to_string_lossy().replace('\\', "\\\\");

    let ps = format!(
        "gpresult /h {} /f; if (Test-Path '{}') {{ Write-Output '{}' }} else {{ Write-Error 'Report not generated' }}",
        escaped_path,
        escaped_path.replace("\\\\", "\\"),
        report_path.to_string_lossy()
    );

    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(report_path.to_string_lossy().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Test the domain secure channel.
#[tauri::command]
pub async fn gp_test_secure_channel() -> Result<DomainTrustStatus, String> {
    let ps = r#"
$result = Test-ComputerSecureChannel -Verbose 2>&1
$ok = $LASTEXITCODE -eq 0
$domain = (Get-CimInstance Win32_ComputerSystem).Domain
$dc = ""
try { $dc = (Get-ADDomainController -Discover -EA Stop).HostName[0] } catch { $dc = "N/A" }
$trustType = "On-Prem AD"
if ($domain -match "\.onmicrosoft\.com$") { $trustType = "Azure AD" }

[PSCustomObject]@{
    secureChannelOk = $ok
    domainName = $domain
    dcName = $dc
    trustType = $trustType
} | ConvertTo-Json -Compress
"#;

    let result = ps::run_ps(ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if !result.success {
        // Even if Test-ComputerSecureChannel fails, we can still return domain info
        let fallback = DomainTrustStatus {
            secure_channel_ok: false,
            domain_name: "Unknown".to_string(),
            dc_name: "N/A".to_string(),
            trust_type: "Unknown".to_string(),
        };
        return Ok(fallback);
    }

    let stdout = result.stdout.trim();
    if stdout.is_empty() || stdout == "null" {
        return Ok(DomainTrustStatus {
            secure_channel_ok: false,
            domain_name: "Unknown".to_string(),
            dc_name: "N/A".to_string(),
            trust_type: "Unknown".to_string(),
        });
    }

    serde_json::from_str::<DomainTrustStatus>(stdout)
        .map_err(|e| format!("Failed to parse domain trust status: {}", e))
}

/// Run dcdiag test for a specific DC.
#[tauri::command]
pub async fn gp_run_dcdiag(dc_name: Option<String>) -> Result<String, String> {
    let dc = dc_name.unwrap_or_else(|| "localhost".to_string());
    let escaped_dc = shell_escape_single(&dc);
    let ps = format!("dcdiag /test:netlogons /s:{} 2>&1", escaped_dc);

    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Run nltest to list domain controllers.
#[tauri::command]
pub async fn gp_list_domain_controllers(domain_name: Option<String>) -> Result<String, String> {
    let domain = domain_name.unwrap_or_default();
    let ps = if domain.is_empty() {
        "nltest /dclist:$(Get-CimInstance Win32_ComputerSystem).Domain 2>&1".to_string()
    } else {
        format!("nltest /dclist:{} 2>&1", shell_escape_single(&domain))
    };

    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Run w32tm /resync to sync time with DC.
#[tauri::command]
pub async fn gp_sync_time() -> Result<String, String> {
    let ps = "w32tm /resync /force 2>&1".to_string();
    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Run klist to show Kerberos tickets.
#[tauri::command]
pub async fn gp_list_kerberos_tickets() -> Result<String, String> {
    let ps = "klist 2>&1".to_string();
    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Run dsregcmd /status for Azure AD / Entra ID status.
#[tauri::command]
pub async fn gp_dsregcmd_status() -> Result<String, String> {
    let ps = "dsregcmd /status 2>&1".to_string();
    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Run whoami /groups to list group memberships.
#[tauri::command]
pub async fn gp_whoami_groups() -> Result<String, String> {
    let ps = "whoami /groups /fo list 2>&1".to_string();
    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Run net config workstation for domain info.
#[tauri::command]
pub async fn gp_net_config_workstation() -> Result<String, String> {
    let ps = "net config workstation 2>&1".to_string();
    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Check GPO operational logs for errors.
#[tauri::command]
pub async fn gp_check_gpo_errors(max_events: Option<u32>) -> Result<String, String> {
    let limit = max_events.unwrap_or(20);
    let ps = format!(
        "Get-WinEvent -LogName 'Microsoft-Windows-GroupPolicy/Operational' -MaxEvents {} -EA 0 | \
         Where-Object {{ $_.LevelDisplayName -eq 'Error' }} | \
         Format-Table TimeCreated, Id, LevelDisplayName, Message -AutoSize -Wrap | Out-String -Width 4096",
        limit
    );

    let result = ps::run_ps(&ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        let output = result.stdout.trim().to_string();
        if output.is_empty() {
            Ok("No GPO errors found.".to_string())
        } else {
            Ok(output)
        }
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// List logon scripts from registry.
#[tauri::command]
pub async fn gp_list_logon_scripts() -> Result<String, String> {
    let ps = r#"
$paths = @(
    "HKCU:\Environment",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Group Policy\Scripts\Logon",
    "HKLM:\Software\Microsoft\Windows\CurrentVersion\Group Policy\Scripts\Logoff"
)
$results = @()
foreach ($p in $paths) {
    $items = Get-ItemProperty -Path $p -EA 0
    if ($items) {
        $results += "=== $p ==="
        $items.PSObject.Properties | Where-Object { $_.Name -notlike "PS*" } | ForEach-Object {
            $results += "  $($_.Name) = $($_.Value)"
        }
    }
}
if ($results.Count -eq 0) { Write-Output "No logon/logoff scripts found." }
else { $results -join "`n" }
"#;

    let result = ps::run_ps(ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Check NETLOGON and SYSVOL share availability.
#[tauri::command]
pub async fn gp_check_domain_shares() -> Result<String, String> {
    let ps = r#"
$domain = (Get-CimInstance Win32_ComputerSystem).Domain
$netlogon = "\\$domain\NETLOGON"
$sysvol = "\\$domain\SYSVOL"
$results = @()
$results += "NETLOGON: $(if (Test-Path '$netlogon') { 'ACCESSIBLE' } else { 'NOT ACCESSIBLE' })"
$results += "SYSVOL:   $(if (Test-Path '$sysvol') { 'ACCESSIBLE' } else { 'NOT ACCESSIBLE' })"
$results -join "`n"
"#;

    let result = ps::run_ps(ps, PsOptions::default()).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}
