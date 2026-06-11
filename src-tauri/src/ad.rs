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

/// Wrap a string in PowerShell single-quote literals, escaping any embedded
/// single quotes by doubling them (`'` → `''`).
fn shell_escape_single(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

// ─── Tauri Commands ───────────────────────────────────────────

/// Search Active Directory for users matching a query string.
/// Searches by SamAccountName, Name, and EmailAddress.
/// Returns up to `limit` results (default 50).
#[tauri::command]
pub async fn ad_search_users(
    query: String,
    limit: Option<usize>,
) -> Result<Vec<ADUserRecord>, String> {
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
    };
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
    state: tauri::State<'_, AppState>,
    sam_account: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    validate_sam(&sam_account)?;
    let escaped = shell_escape_single(&sam_account);
    let cmd = format!("Unlock-ADAccount -Identity {escaped} -ErrorAction Stop");

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(15),
    };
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
    state: tauri::State<'_, AppState>,
    sam_account: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    validate_sam(&sam_account)?;
    let escaped = shell_escape_single(&sam_account);
    let cmd = format!("Enable-ADAccount -Identity {escaped} -ErrorAction Stop");

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(15),
    };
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
    state: tauri::State<'_, AppState>,
    sam_account: String,
) -> Result<(), String> {
    check_authorized(&state)?;
    validate_sam(&sam_account)?;
    let escaped = shell_escape_single(&sam_account);
    let cmd = format!("Disable-ADAccount -Identity {escaped} -ErrorAction Stop");

    let opts = PsOptions {
        target: None,
        timeout_secs: Some(15),
    };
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
    state: tauri::State<'_, AppState>,
    sam_account: String,
    new_password: String,
) -> Result<(), String> {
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
    };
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
    sam_account: String,
) -> Result<String, String> {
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
    };
    let result = ps::run_ps(&cmd, opts).await.map_err(|e| e.message)?;
    if !result.success {
        return Err(format!(
            "Failed to get properties for AD user '{}': {}",
            sam_account, result.stderr
        ));
    }
    Ok(result.stdout.trim().to_string())
}
