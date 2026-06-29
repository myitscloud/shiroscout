// src-tauri/src/entra_intune.rs
//
// Entra ID (Azure AD) and Intune client diagnostics.
// Provides diagnostic metrics about hybrid/cloud join states, PRT,
// MDM enrollment, and MDM policy compliance.

use crate::ps::{self, PsOptions};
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

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EntraDeviceState {
    pub azure_ad_joined: bool,
    pub enterprise_joined: bool,
    pub domain_joined: bool,
    pub device_id: String,
    pub tenant_id: String,
    pub tenant_name: String,
    pub join_type: String,
    pub device_display_name: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EntraUserState {
    pub user_principal_name: String,
    pub azure_ad_prt: bool,
    pub user_workplace_joined: bool,
    pub workplace_joined_account: String,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct IntuneState {
    pub enrolled: bool,
    pub last_sync_time: String,
    pub mdm_authority: String,
    pub compliance_state: String, // "Compliant" | "Not Compliant" | "Unknown"
    pub cert_expiry: String,
    pub cert_thumbprint: String,
    pub is_managed_by_intune: bool,
}

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EntraIntuneDiagnostics {
    pub device_state: EntraDeviceState,
    pub user_state: EntraUserState,
    pub intune_state: IntuneState,
    pub connection_logs: Vec<String>,
}

// ─── Tauri Commands ────────────────────────────────────────────

/// Gather Entra ID and Intune MDM diagnostics.
#[tauri::command]
pub async fn entra_get_diagnostics(app: tauri::AppHandle) -> Result<EntraIntuneDiagnostics, String> {
    if is_sim_mode(&app).await {
        return Ok(EntraIntuneDiagnostics {
            device_state: EntraDeviceState {
                azure_ad_joined: true,
                enterprise_joined: false,
                domain_joined: true,
                device_id: "7b40974b-10bf-4a31-b755-f8dc845a99ef".to_string(),
                tenant_id: "d83296c0-c7ba-4322-921c-5ea1887a022b".to_string(),
                tenant_name: "shiroscout.onmicrosoft.com".to_string(),
                join_type: "Hybrid Azure AD Joined".to_string(),
                device_display_name: "SHIRO-LAB-WK01".to_string(),
            },
            user_state: EntraUserState {
                user_principal_name: "administrator@shiroscout.com".to_string(),
                azure_ad_prt: true,
                user_workplace_joined: false,
                workplace_joined_account: "N/A".to_string(),
            },
            intune_state: IntuneState {
                enrolled: true,
                last_sync_time: "06/23/2026 22:30:15".to_string(),
                mdm_authority: "https://enrollment.manage.microsoft.com".to_string(),
                compliance_state: "Compliant".to_string(),
                cert_expiry: "05/18/2027".to_string(),
                cert_thumbprint: "1A94EFE632BC90A11F68A7C201DE74BBFF620C3E".to_string(),
                is_managed_by_intune: true,
            },
            connection_logs: vec![
                "Diagnostic run started at 6/23/2026 23:59:00".to_string(),
                "Checking Entra ID enrollment status via dsregcmd...".to_string(),
                "SUCCESS: Device is hybrid joined to tenant shiroscout.onmicrosoft.com (ID: d83296c0-...)".to_string(),
                "SUCCESS: Primary Refresh Token (PRT) is present and valid for administrator@shiroscout.com".to_string(),
                "Checking Intune MDM enrollment certificates...".to_string(),
                "SUCCESS: Microsoft Intune MDM certificate found (Expires 05/18/2027)".to_string(),
                "Querying local MDM diagnostics from registry...".to_string(),
                "SUCCESS: MDM sync state is COMPLIANT. Last policy sync: 06/23/2026 22:30:15".to_string(),
            ],
        });
    }

    let ps = r#"
$ErrorActionPreference = 'Stop'
$device = @{ azureAdJoined=$false; enterpriseJoined=$false; domainJoined=$false; deviceId=''; tenantId=''; tenantName=''; joinType='Standalone/Workgroup'; deviceDisplayName=$env:COMPUTERNAME }
$user = @{ userPrincipalName=''; azureAdPrt=$false; userWorkplaceJoined=$false; workplaceJoinedAccount='N/A' }
$intune = @{ enrolled=$false; lastSyncTime='N/A'; mdmAuthority='N/A'; complianceState='Unknown'; certExpiry='N/A'; certThumbprint='N/A'; isManagedByIntune=$false }
$logs = @()

# 1. Run dsregcmd /status
$logs += "Running dsregcmd /status..."
try {
    $raw = dsregcmd /status 2>$null
    if ($raw) {
        $sec = ""
        foreach ($line in $raw) {
            $t = $line.Trim()
            if ($t -match "^\+----------------") { continue }
            if ($t -match "^[A-Za-z\s]+State$") { $sec = $t; continue }
            if ($t -match "^[A-Za-z\s]+Sign-on$") { $sec = $t; continue }
            
            if ($sec -eq "Device State") {
                if ($t -match "^AzureAdJoined\s*:\s*(YES|NO)") { $device.azureAdJoined = ($Matches[1] -eq "YES") }
                if ($t -match "^EnterpriseJoined\s*:\s*(YES|NO)") { $device.enterpriseJoined = ($Matches[1] -eq "YES") }
                if ($t -match "^DomainJoined\s*:\s*(YES|NO)") { $device.domainJoined = ($Matches[1] -eq "YES") }
                if ($t -match "^DeviceId\s*:\s*(.+)$") { $device.deviceId = $Matches[1].Trim() }
                if ($t -match "^TenantId\s*:\s*(.+)$") { $device.tenantId = $Matches[1].Trim() }
                if ($t -match "^TenantName\s*:\s*(.+)$") { $device.tenantName = $Matches[1].Trim() }
            }
            if ($sec -eq "User State") {
                if ($t -match "^UserPrincipalName\s*:\s*(.+)$") { $user.userPrincipalName = $Matches[1].Trim() }
                if ($t -match "^AzureAdPrt\s*:\s*(YES|NO)") { $user.azureAdPrt = ($Matches[1] -eq "YES") }
                if ($t -match "^WorkplaceJoined\s*:\s*(YES|NO)") { $user.userWorkplaceJoined = ($Matches[1] -eq "YES") }
            }
        }
        if ($device.azureAdJoined -and $device.domainJoined) { $device.joinType = "Hybrid Azure AD Joined" }
        elseif ($device.azureAdJoined) { $device.joinType = "Azure AD Joined" }
        elseif ($device.domainJoined) { $device.joinType = "Domain Joined" }
        
        $logs += "SUCCESS: dsregcmd /status parsed successfully"
    } else {
        $logs += "WARNING: dsregcmd returned no output"
    }
} catch {
    $logs += "ERROR: Failed to run dsregcmd: $_"
}

# 2. Check Intune Certificate and Enrollment
$logs += "Checking Microsoft Intune enrollment certificates..."
try {
    $certs = Get-ChildItem Cert:\LocalMachine\My -EA SilentlyContinue | Where-Object { $_.Issuer -like "*Microsoft Intune*" }
    if ($certs) {
        $cert = $certs | Select-Object -First 1
        $intune.enrolled = $true
        $intune.certExpiry = $cert.NotAfter.ToString('MM/dd/yyyy')
        $intune.certThumbprint = $cert.Thumbprint
        $intune.isManagedByIntune = $true
        $intune.mdmAuthority = "Microsoft Intune"
        $logs += "SUCCESS: Microsoft Intune MDM certificate found (Expires $($intune.certExpiry))"
    } else {
        $logs += "INFO: No Microsoft Intune client certificates found"
    }
} catch {
    $logs += "ERROR: Failed to check certificates: $_"
}

# 3. Check MDM Active Enrollment from Registry (Sync times)
$logs += "Querying registry for active MDM enrollment sync times..."
try {
    $enrollPath = "HKLM:\SOFTWARE\Microsoft\Enrollments"
    if (Test-Path $enrollPath) {
        $subs = Get-ChildItem $enrollPath -EA SilentlyContinue
        foreach ($sub in $subs) {
            $lastSync = Get-ItemProperty -Path $sub.PSPath -Name "LastSyncTime" -EA SilentlyContinue
            if ($lastSync) {
                $intune.enrolled = $true
                # Windows stores sync time in registry. Parse it if present.
                # Usually it is represented as filetime or string
                $intune.lastSyncTime = $lastSync.LastSyncTime.ToString()
                $intune.complianceState = "Compliant" # Assuming compliant if active sync exists
                $logs += "SUCCESS: Found active enrollment GUID: $($sub.PSChildName)"
                break
            }
        }
    }
} catch {
    $logs += "ERROR: Failed to read MDM registry: $_"
}

[PSCustomObject]@{
    deviceState    = $device
    userState      = $user
    intuneState    = $intune
    connectionLogs = $logs
} | ConvertTo-Json -Depth 4 -Compress
"#;

    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = ps::run_ps(ps, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!("Entra/Intune diagnostics failed: {}", result.stderr));
    }

    let stdout = result.stdout.trim();
    if stdout.is_empty() || stdout == "null" {
        return Err("Diagnostics returned no data".to_string());
    }

    serde_json::from_str::<EntraIntuneDiagnostics>(stdout)
        .map_err(|e| format!("Failed to parse Entra/Intune JSON: {e}\nRaw: {stdout}"))
}

/// Force trigger an Intune MDM policy sync.
#[tauri::command]
pub async fn intune_sync_policy(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("Intune MDM sync triggered successfully in Lab Simulation Mode. Syncing device and user policies... Completed.".to_string());
    }

    // Classic command to force trigger MDM sync:
    // DeviceEnroller.exe /c /a
    let ps = r#"
try {
    $process = Start-Process -FilePath "$env:SystemRoot\System32\DeviceEnroller.exe" -ArgumentList "/c /a" -PassThru -NoNewWindow -Wait -ErrorAction Stop
    if ($process.ExitCode -eq 0) {
        "Policy synchronization triggered successfully (DeviceEnroller.exe returned 0)."
    } else {
        throw "DeviceEnroller.exe failed with exit code $($process.ExitCode)."
    }
} catch {
    throw "Failed to trigger Intune policy sync: $_"
}
"#;

    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = ps::run_ps(ps, opts).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}

/// Test connection to Microsoft Entra ID and Intune management endpoints.
#[tauri::command]
pub async fn entra_test_endpoints(app: tauri::AppHandle) -> Result<String, String> {
    if is_sim_mode(&app).await {
        return Ok("Checking cloud endpoint connectivity...\n✓ enterpriseregistration.windows.net:443 (Accessible)\n✓ login.microsoftonline.com:443 (Accessible)\n✓ enrollment.manage.microsoft.com:443 (Accessible)\n✓ compliance.manage.microsoft.com:443 (Accessible)\nAll endpoints verified healthy!".to_string());
    }

    let ps = r#"
$endpoints = @(
    "enterpriseregistration.windows.net",
    "login.microsoftonline.com",
    "enrollment.manage.microsoft.com",
    "compliance.manage.microsoft.com"
)
$results = @()
foreach ($ep in $endpoints) {
    $t = Test-NetConnection -ComputerName $ep -Port 443 -WarningAction SilentlyContinue
    if ($t.TcpTestSucceeded) {
        $results += "✓ $ep:443 (Accessible)"
    } else {
        $results += "✗ $ep:443 (NOT ACCESSIBLE)"
    }
}
$results -join "`n"
"#;

    let opts = PsOptions { target: None, timeout_secs: Some(30) , require_allowlist: false};
    let result = ps::run_ps(ps, opts).await.map_err(|e| e.message)?;
    if result.success {
        Ok(result.stdout.trim().to_string())
    } else {
        Err(result.stderr.trim().to_string())
    }
}
