// src-tauri/src/ad.rs
//
// Active Directory user management Tauri commands.
// These commands run Get-ADUser / Set-ADAccountPassword / etc. via the
// PowerShell bridge (ps.rs). All user-supplied values are shell-escaped
// to prevent injection.
//
// Domain-gated: the frontend should only call these when
// env.envType === "domain".

use crate::ps::{self, PsOptions};
use crate::AppState;
use crate::check_authorized;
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

// ─── AD User record ───────────────────────────────────────────

#[derive(Debug, serde::Serialize, serde::Deserialize, Clone)]
pub struct ADUserRecord {
    pub sam_account:      String,
    pub display_name:     String,
    pub email:            String,
    pub department:       String,
    pub title:            String,
    pub enabled:          bool,
    pub locked:           bool,
    pub password_expired: bool,
    pub last_logon:       String,
    pub groups:           Vec<String>,
    pub ou:               String,
}

// ─── Helpers ──────────────────────────────────────────────────

use crate::ps::shell_escape_single;

/// Validate a SAM account name: only `[a-zA-Z0-9._-]`, max 20 chars, non-empty.
fn validate_sam(sam: &str) -> Result<(), String> {
    if sam.is_empty() {
        return Err("SAM account name must not be empty".to_string());
    }
    if sam.len() > 20 {
        return Err(format!(
            "SAM account name too long ({} chars, max 20)",
            sam.len()
        ));
    }
    let valid = sam
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-');
    if !valid {
        return Err(format!(
            "SAM account name '{}' contains invalid characters (only letters, digits, '.', '_', '-' allowed)",
            sam
        ));
    }
    Ok(())
}

// ─── Tauri Commands ───────────────────────────────────────────

/// Search Active Directory for users matching a query string.
/// Searches by SamAccountName, Name, and EmailAddress.
/// Returns up to `limit` results (default 50).
#[tauri::command]
pub async fn ad_search_users(
    app: tauri::AppHandle,
    query: String,
    limit: Option<usize>,
) -> Result<Vec<ADUserRecord>, String> {
    if is_sim_mode(&app).await {
        let mut mock_users = vec![
            ADUserRecord {
                sam_account: "john.doe".to_string(),
                display_name: "John Doe".to_string(),
                email: "john.doe@lab.shiroscout.com".to_string(),
                department: "IT Support".to_string(),
                title: "L1 Support Technician".to_string(),
                enabled: true,
                locked: false,
                password_expired: false,
                last_logon: "06/23 10:15".to_string(),
                groups: vec!["Domain Users".to_string(), "IT-Staff".to_string()],
                ou: "OU=Users,OU=IT,DC=lab,DC=shiroscout,DC=com".to_string(),
            },
            ADUserRecord {
                sam_account: "jane.smith".to_string(),
                display_name: "Jane Smith".to_string(),
                email: "jane.smith@lab.shiroscout.com".to_string(),
                department: "Human Resources".to_string(),
                title: "HR Specialist".to_string(),
                enabled: true,
                locked: true,
                password_expired: false,
                last_logon: "06/22 14:30".to_string(),
                groups: vec!["Domain Users".to_string(), "HR-Staff".to_string()],
                ou: "OU=Users,OU=HR,DC=lab,DC=shiroscout,DC=com".to_string(),
            },
            ADUserRecord {
                sam_account: "admin.wayne".to_string(),
                display_name: "Wayne Admin".to_string(),
                email: "wayne@lab.shiroscout.com".to_string(),
                department: "Enterprise Security".to_string(),
                title: "Domain Administrator".to_string(),
                enabled: true,
                locked: false,
                password_expired: true,
                last_logon: "06/23 08:05".to_string(),
                groups: vec!["Domain Users".to_string(), "Domain Admins".to_string()],
                ou: "OU=Admins,DC=lab,DC=shiroscout,DC=com".to_string(),
            },
            ADUserRecord {
                sam_account: "disabled.user".to_string(),
                display_name: "Disabled User".to_string(),
                email: "disabled@lab.shiroscout.com".to_string(),
                department: "Operations".to_string(),
                title: "Operations Associate".to_string(),
                enabled: false,
                locked: false,
                password_expired: false,
                last_logon: "Never".to_string(),
                groups: vec!["Domain Users".to_string()],
                ou: "OU=Users,OU=Operations,DC=lab,DC=shiroscout,DC=com".to_string(),
            },
        ];
        
        let q = query.to_lowercase();
        if !q.is_empty() {
            mock_users.retain(|u| {
                u.sam_account.to_lowercase().contains(&q)
                    || u.display_name.to_lowercase().contains(&q)
                    || u.email.to_lowercase().contains(&q)
            });
        }
        
        return Ok(mock_users);
    }

    if query.trim().is_empty() {
        return Err("Search query must not be empty".to_string());
    }

    let q = query.trim().replace('\'', "");
    let max_results = limit.unwrap_or(50).min(200);
    let escaped_q = shell_escape_single(&q);

    let cmd = format!(
        r#"$ErrorActionPreference = 'Stop'
try {{
  $users = Get-ADUser -Filter "SamAccountName -like *{q} -or Name -like *{q} -or EmailAddress -like *{q}" `
    -Properties DisplayName,Department,Title,Enabled,LockedOut,PasswordExpired,LastLogonDate,EmailAddress,MemberOf |
    Select-Object -First {limit}
  $result = $users | ForEach-Object {{
    $groups = @()
    try {{ $groups = $_.MemberOf | ForEach-Object {{ (Get-ADGroup $_).Name }} }} catch {{}}
    $ou = $_.DistinguishedName -replace '^CN=[^,]+,',''
    [PSCustomObject]{{
      samAccount      = $_.SamAccountName
      displayName     = if($_.DisplayName){{$_.DisplayName}}else{{$_.SamAccountName}}
      email           = if($_.EmailAddress){{$_.EmailAddress}}else{{""}}
      department      = if($_.Department){{$_.Department}}else{{""}}
      title           = if($_.Title){{$_.Title}}else{{""}}
      enabled         = [bool]$_.Enabled
      locked          = [bool]$_.LockedOut
      passwordExpired = [bool]$_.PasswordExpired
      lastLogon       = if($_.LastLogonDate){{$_.LastLogonDate.ToString('MM/dd HH:mm')}}else{{'Never'}}
      groups          = $groups
      ou              = $ou
    }}
  }}
  if (-not $result) {{ Write-Output '[]'; return }}
  $result | ConvertTo-Json -Depth 3 -Compress
}} catch {{ Write-Error $_.Exception.Message }}"#,
        q = escaped_q,
        limit = max_results,
    );

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(30),
     require_allowlist: false};
    let result = ps::run_ps(&cmd, opts).await.map_err(|e| e.message)?;

    if !result.success {
        return Err(format!("AD search failed: {}", result.stderr));
    }

    let trimmed = result.stdout.trim();
    if trimmed.is_empty() || trimmed == "[]" {
        return Ok(vec![]);
    }

    // PowerShell may return a single object (not array) when only one result.
    let json_str = if trimmed.starts_with('[') {
        trimmed.to_string()
    } else {
        format!("[{}]", trimmed)
    };

    // Parse the raw PS output into our intermediate format
    // Fields are camelCase to match PowerShell ConvertTo-Json output
    #[derive(serde::Deserialize)]
    #[allow(non_snake_case)]
    struct RawADUser {
        samAccount:      String,
        displayName:     String,
        email:           String,
        department:      String,
        title:           String,
        enabled:         bool,
        locked:          bool,
        passwordExpired: bool,
        lastLogon:       String,
        groups:          Vec<String>,
        ou:              String,
    }

    let raw: Vec<RawADUser> = serde_json::from_str(&json_str)
        .map_err(|e| format!("Failed to parse AD search results: {e}\nRaw: {trimmed}"))?;

    Ok(raw
        .into_iter()
        .map(|u| ADUserRecord {
            sam_account:      u.samAccount,
            display_name:     u.displayName,
            email:            u.email,
            department:       u.department,
            title:            u.title,
            enabled:          u.enabled,
            locked:           u.locked,
            password_expired: u.passwordExpired,
            last_logon:       u.lastLogon,
            groups:           u.groups,
            ou:               u.ou,
        })
        .collect())
}

/// Unlock an AD user account.
#[tauri::command]
pub async fn ad_unlock_user(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    sam_account: String,
) -> Result<(), String> {
    if is_sim_mode(&app).await {
        return Ok(());
    }
    check_authorized(&state)?;
    validate_sam(&sam_account)?;
    let escaped = shell_escape_single(&sam_account);
    let cmd = format!("Unlock-ADAccount -Identity {escaped} -ErrorAction Stop");

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(15),
     require_allowlist: false};
    let result = ps::run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!(
            "Failed to unlock AD user '{}': {}",
            sam_account, result.stderr
        ));
    }
    Ok(())
}

/// Enable an AD user account.
#[tauri::command]
pub async fn ad_enable_user(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    sam_account: String,
) -> Result<(), String> {
    if is_sim_mode(&app).await {
        return Ok(());
    }
    check_authorized(&state)?;
    validate_sam(&sam_account)?;
    let escaped = shell_escape_single(&sam_account);
    let cmd = format!("Enable-ADAccount -Identity {escaped} -ErrorAction Stop");

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(15),
     require_allowlist: false};
    let result = ps::run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!(
            "Failed to enable AD user '{}': {}",
            sam_account, result.stderr
        ));
    }
    Ok(())
}

/// Disable an AD user account.
#[tauri::command]
pub async fn ad_disable_user(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    sam_account: String,
) -> Result<(), String> {
    if is_sim_mode(&app).await {
        return Ok(());
    }
    check_authorized(&state)?;
    validate_sam(&sam_account)?;
    let escaped = shell_escape_single(&sam_account);
    let cmd = format!("Disable-ADAccount -Identity {escaped} -ErrorAction Stop");

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(15),
     require_allowlist: false};
    let result = ps::run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!(
            "Failed to disable AD user '{}': {}",
            sam_account, result.stderr
        ));
    }
    Ok(())
}

/// Reset an AD user's password.
/// The new password is set to `new_password` and the user is forced to change
/// it at next logon.
#[tauri::command]
pub async fn ad_reset_password(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    sam_account: String,
    new_password: String,
) -> Result<(), String> {
    if is_sim_mode(&app).await {
        return Ok(());
    }
    check_authorized(&state)?;
    validate_sam(&sam_account)?;
    if new_password.is_empty() {
        return Err("Password must not be empty".to_string());
    }
    if new_password.len() < 8 {
        return Err("Password must be at least 8 characters".to_string());
    }

    let escaped_user = shell_escape_single(&sam_account);
    let escaped_pw = shell_escape_single(&new_password);

    let cmd = format!(
        "$pw = ConvertTo-SecureString -String {escaped_pw} -AsPlainText -Force; \
         Set-ADAccountPassword -Identity {escaped_user} -Reset -NewPassword $pw -ErrorAction Stop; \
         Set-ADUser -Identity {escaped_user} -ChangePasswordAtLogon $true -ErrorAction Stop"
    );

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(15),
     require_allowlist: false};
    let result = ps::run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!(
            "Failed to reset password for AD user '{}': {}",
            sam_account, result.stderr
        ));
    }
    Ok(())
}

/// Get detailed properties for a single AD user.
/// Returns a formatted string with all non-empty properties.
#[tauri::command]
pub async fn ad_get_user_properties(
    app: tauri::AppHandle,
    sam_account: String,
) -> Result<String, String> {
    if is_sim_mode(&app).await {
        let sam_lower = sam_account.to_lowercase();
        let props = match sam_lower.as_str() {
            "john.doe" => vec![
                "DistinguishedName: CN=John Doe,OU=Users,OU=IT,DC=lab,DC=shiroscout,DC=com",
                "SamAccountName: john.doe",
                "DisplayName: John Doe",
                "EmailAddress: john.doe@lab.shiroscout.com",
                "Department: IT Support",
                "Title: L1 Support Technician",
                "Enabled: True",
                "LockedOut: False",
                "PasswordExpired: False",
                "LastLogonDate: 06/23/2026 10:15:22",
                "MemberOf: CN=Domain Users,CN=Users,DC=lab,DC=shiroscout,DC=com; CN=IT-Staff,OU=Groups,DC=lab,DC=shiroscout,DC=com",
            ],
            "jane.smith" => vec![
                "DistinguishedName: CN=Jane Smith,OU=Users,OU=HR,DC=lab,DC=shiroscout,DC=com",
                "SamAccountName: jane.smith",
                "DisplayName: Jane Smith",
                "EmailAddress: jane.smith@lab.shiroscout.com",
                "Department: Human Resources",
                "Title: HR Specialist",
                "Enabled: True",
                "LockedOut: True",
                "PasswordExpired: False",
                "LastLogonDate: 06/22/2026 14:30:45",
                "MemberOf: CN=Domain Users,CN=Users,DC=lab,DC=shiroscout,DC=com; CN=HR-Staff,OU=Groups,DC=lab,DC=shiroscout,DC=com",
            ],
            "admin.wayne" => vec![
                "DistinguishedName: CN=Wayne Admin,OU=Admins,DC=lab,DC=shiroscout,DC=com",
                "SamAccountName: admin.wayne",
                "DisplayName: Wayne Admin",
                "EmailAddress: wayne@lab.shiroscout.com",
                "Department: Enterprise Security",
                "Title: Domain Administrator",
                "Enabled: True",
                "LockedOut: False",
                "PasswordExpired: True",
                "LastLogonDate: 06/23/2026 08:05:11",
                "MemberOf: CN=Domain Users,CN=Users,DC=lab,DC=shiroscout,DC=com; CN=Domain Admins,CN=Users,DC=lab,DC=shiroscout,DC=com",
            ],
            "disabled.user" => vec![
                "DistinguishedName: CN=Disabled User,OU=Users,OU=Operations,DC=lab,DC=shiroscout,DC=com",
                "SamAccountName: disabled.user",
                "DisplayName: Disabled User",
                "EmailAddress: disabled@lab.shiroscout.com",
                "Department: Operations",
                "Title: Operations Associate",
                "Enabled: False",
                "LockedOut: False",
                "PasswordExpired: False",
                "LastLogonDate: Never",
                "MemberOf: CN=Domain Users,CN=Users,DC=lab,DC=shiroscout,DC=com",
            ],
            _ => vec![
                "SamAccountName: unknown",
                "DisplayName: Unknown Simulated User",
                "Enabled: True",
            ],
        };
        return Ok(props.join("\n"));
    }
    validate_sam(&sam_account)?;
    let escaped = shell_escape_single(&sam_account);

    let cmd = format!(
        r#"$ErrorActionPreference = 'Stop'
try {{
  $u = Get-ADUser -Identity {escaped} -Properties * -ErrorAction Stop
  $props = @()
  $u.PSObject.Properties | Where-Object {{ $_.Value -ne $null -and $_.Value -ne '' }} | Sort-Object Name | ForEach-Object {{
    $val = if ($_.Value -is [System.Collections.ICollection]) {{ ($_.Value -join ', ') }} else {{ $_.Value.ToString() }}
    $props += "$($_.Name): $val"
  }}
  Write-Output ($props -join "`n")
}} catch {{ Write-Error $_.Exception.Message }}"#
    );

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(15),
     require_allowlist: false};
    let result = ps::run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!(
            "Failed to get properties for AD user '{}': {}",
            sam_account, result.stderr
        ));
    }
    Ok(result.stdout.trim().to_string())
}
