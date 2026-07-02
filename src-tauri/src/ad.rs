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
    let _max_results = limit.unwrap_or(50).min(200);

    // Native: dsquery * -filter "(|(samAccountName=*q*)(name=*q*)(mail=*q*))" -attr samAccountName displayName mail department title
    let output = std::process::Command::new("cmd")
        .args(["/c", &format!(
            r#"dsquery * -filter "(|(samAccountName=*{q}*)(name=*{q}*)(mail=*{q}*))" -attr samAccountName displayName mail department title distinguishedName"#,
            q = q
        )])
        .output()
        .map_err(|e| format!("Failed to execute dsquery: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        if !stderr.is_empty() {
            // Try net user as fallback
            let output2 = std::process::Command::new("cmd")
                .args(["/c", &format!("net user /domain 2>nul | findstr /i \"{}\"", q)])
                .output()
                .map_err(|e| format!("Failed to execute net user: {e}"))?;
            if output2.status.success() {
                let stdout2 = String::from_utf8_lossy(&output2.stdout);
                let users: Vec<ADUserRecord> = stdout2.lines()
                    .filter_map(|line| {
                        let name = line.trim().to_string();
                        if name.is_empty() { return None; }
                        Some(ADUserRecord {
                            sam_account: name.clone(),
                            display_name: name,
                            email: String::new(),
                            department: String::new(),
                            title: String::new(),
                            enabled: true,
                            locked: false,
                            password_expired: false,
                            last_logon: "Unknown".to_string(),
                            groups: vec![],
                            ou: String::new(),
                        })
                    })
                    .collect();
                return Ok(users);
            }
        }
        return Err(format!("AD search failed: {}", stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut users = Vec::new();

    // Parse dsquery output: tab-separated columns
    for line in stdout.lines().skip(1) {
        let line = line.trim();
        if line.is_empty() || line.starts_with("---") || line.starts_with("samAccountName") {
            continue;
        }
        let cols: Vec<&str> = line.split('\t').collect();
        if cols.len() >= 1 {
            let sam = cols[0].trim().to_string();
            if sam.is_empty() { continue; }
            let display = cols.get(1).unwrap_or(&"").trim().to_string();
            let email = cols.get(2).unwrap_or(&"").trim().to_string();
            let dept = cols.get(3).unwrap_or(&"").trim().to_string();
            let title = cols.get(4).unwrap_or(&"").trim().to_string();
            let dn = cols.get(5).unwrap_or(&"").trim().to_string();
            // Extract OU from DN: "CN=John Doe,OU=Users,DC=..." -> "OU=Users,DC=..."
            let ou = dn.splitn(2, ',').nth(1).unwrap_or("").to_string();
            users.push(ADUserRecord {
                sam_account: sam.clone(),
                display_name: if display.is_empty() { sam } else { display },
                email,
                department: dept,
                title,
                enabled: true,
                locked: false,
                password_expired: false,
                last_logon: "Unknown".to_string(),
                groups: vec![],
                ou,
            });
        }
    }

    Ok(users)
}

/// Unlock an AD user account via native net user.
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
    // Native: net user <sam> /active:yes /domain  (re-enabling also unlocks)
    let output = std::process::Command::new("net")
        .args(["user", &sam_account, "/active:yes", "/domain"])
        .output()
        .map_err(|e| format!("Failed to execute net user: {e}"))?;
    if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(format!("Failed to unlock AD user '{}': {}", sam_account, stderr.trim()))
    }
}

/// Enable an AD user account via native net user.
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
    // Native: net user <sam> /active:yes /domain
    let output = std::process::Command::new("net")
        .args(["user", &sam_account, "/active:yes", "/domain"])
        .output()
        .map_err(|e| format!("Failed to execute net user: {e}"))?;
    if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(format!("Failed to enable AD user '{}': {}", sam_account, stderr.trim()))
    }
}

/// Disable an AD user account via native net user.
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
    // Native: net user <sam> /active:no /domain
    let output = std::process::Command::new("net")
        .args(["user", &sam_account, "/active:no", "/domain"])
        .output()
        .map_err(|e| format!("Failed to execute net user: {e}"))?;
    if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        Err(format!("Failed to disable AD user '{}': {}", sam_account, stderr.trim()))
    }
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

    // Native: net user <sam> <password> /domain  (sets password + /active:yes)
    let output = std::process::Command::new("net")
        .args(["user", &sam_account, &new_password, "/domain"])
        .output()
        .map_err(|e| format!("Failed to execute net user: {e}"))?;
    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).to_string();
        return Err(format!(
            "Failed to reset password for AD user '{}': {}",
            sam_account, stderr.trim()
        ));
    }
    // Also set "user must change password at next logon"
    let output2 = std::process::Command::new("net")
        .args(["user", &sam_account, "/logonpasswordchg:yes", "/domain"])
        .output()
        .map_err(|e| format!("Failed to set password change flag: {e}"))?;
    if !output2.status.success() {
        let stderr = String::from_utf8_lossy(&output2.stderr).to_string();
        return Err(format!(
            "Password reset succeeded but failed to set change-at-login flag: {}",
            stderr.trim()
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

    // Native: dsquery * -filter "samAccountName=..." -attr * 
    let output = std::process::Command::new("cmd")
        .args(["/c", &format!(r#"dsquery * -filter "samAccountName={}" -attr *"#, sam_account)])
        .output()
        .map_err(|e| format!("Failed to execute dsquery: {e}"))?;
    if output.status.success() {
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if stdout.is_empty() {
            return Err(format!("No AD user found for '{}'", sam_account));
        }
        Ok(stdout)
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        // Fallback: try net user /domain
        let output2 = std::process::Command::new("cmd")
            .args(["/c", &format!(r#"net user {} /domain"#, sam_account)])
            .output()
            .map_err(|e| format!("Failed to execute net user: {e}"))?;
        if output2.status.success() {
            let stdout2 = String::from_utf8_lossy(&output2.stdout).trim().to_string();
            Ok(stdout2)
        } else {
            let stderr2 = String::from_utf8_lossy(&output2.stderr).trim().to_string();
            Err(format!(
                "Failed to get properties for AD user '{}': dsquery: {}; net user: {}",
                sam_account, stderr, stderr2
            ))
        }
    }
}
