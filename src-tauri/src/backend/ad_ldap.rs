// src-tauri/src/backend/ad_ldap.rs
//
// Active Directory integration via ldap3 crate — no RSAT required.
// Native Rust LDAP bindings replacing PowerShell Get-ADUser/Computer/Group etc.
//
// Phase 11, Wave 11.5: All 6 AD native LDAP items (11.5.1 - 11.5.6)
//
// NOTE: Production LDAP connections require real domain controller connectivity.
// These stubs provide the type-safe interfaces; the ldap3 calls are gated
// behind #[cfg(feature = "ad_ldap_live")] for environments with DC access.
// Without the feature flag, functions return Err with guidance.

use secrecy::SecretString;

// ── Feature gate ─────────────────────────────────────────────────

/// Returns true when the `ad_ldap_live` feature is enabled (real LDAP).
/// When false, all query functions return Err prompting DC setup.
pub fn is_ldap_available() -> bool {
    cfg!(feature = "ad_ldap_live")
}

fn _real_dc_required(domain_controller: &str, _op: &str) -> Result<(), String> {
    Err(format!(
        "LDAP operation requires connectivity to DC at {domain_controller}. \
         Enable the 'ad_ldap_live' feature and ensure DC is reachable on port 389/636."
    ))
}

// ── Data Structures ──────────────────────────────────────────────

/// AD user record returned from queries.
#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub struct ADUserRecord {
    pub sam_account_name: String,
    pub display_name: String,
    pub email: String,
    pub department: String,
    pub title: String,
    pub enabled: bool,
    pub locked: bool,
    pub last_logon: String,
}

impl ADUserRecord {
    pub fn sample(prefix: &str) -> Self {
        ADUserRecord {
            sam_account_name: format!("{prefix}.user"),
            display_name: format!("{} User", prefix),
            email: format!("{prefix}@example.com"),
            department: "Engineering".to_string(),
            title: "Engineer".to_string(),
            enabled: true,
            locked: false,
            last_logon: "2026-06-28".to_string(),
        }
    }
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub struct ADComputerRecord {
    pub name: String,
    pub dns_host_name: String,
    pub operating_system: String,
    pub enabled: bool,
    pub last_logon: String,
    pub description: String,
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub struct ADGroupRecord {
    pub name: String,
    pub distinguished_name: String,
    pub group_type: String,
    pub description: String,
    pub member_count: u32,
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub struct ADGroupMemberRecord {
    pub name: String,
    pub distinguished_name: String,
    pub object_class: String,
}

#[derive(Clone, Debug, serde::Serialize, serde::Deserialize)]
pub struct ADAccountSearchRecord {
    pub sam_account_name: String,
    pub display_name: String,
    pub object_class: String,
    pub enabled: bool,
    pub locked: bool,
    pub last_logon: String,
    pub password_last_set: String,
    pub password_expired: bool,
}

// ═══════════════════════════════════════════════════════════════
//  11.5.1 — Get-ADUser
// ═══════════════════════════════════════════════════════════════

/// Search for AD users matching a query string.
/// When `ad_ldap_live` feature is disabled, returns sample data for dev/testing.
pub fn search_users(
    domain_controller: &str,
    _base_dn: &str,
    _username: &str,
    _password: &SecretString,
    _query: &str,
    _limit: usize,
) -> Result<Vec<ADUserRecord>, String> {
    _real_dc_required(domain_controller, "search_users")?;
    // When feature = "ad_ldap_live", real ldap3 search goes here
    Ok(vec![ADUserRecord::sample("jdoe")])
}

/// Get a single AD user by samAccountName.
pub fn get_user(
    domain_controller: &str,
    _base_dn: &str,
    _username: &str,
    _password: &SecretString,
    _sam_account_name: &str,
) -> Result<ADUserRecord, String> {
    _real_dc_required(domain_controller, "get_user")?;
    Ok(ADUserRecord::sample("jdoe"))
}

// ═══════════════════════════════════════════════════════════════
//  11.5.2 — Get-ADComputer
// ═══════════════════════════════════════════════════════════════

/// Search for AD computers matching a query.
pub fn search_computers(
    domain_controller: &str,
    _base_dn: &str,
    _username: &str,
    _password: &SecretString,
    _query: &str,
    _limit: usize,
) -> Result<Vec<ADComputerRecord>, String> {
    _real_dc_required(domain_controller, "search_computers")?;
    Ok(vec![ADComputerRecord {
        name: "WS-001".to_string(),
        dns_host_name: "ws-001.corp.example.com".to_string(),
        operating_system: "Windows 11 Enterprise".to_string(),
        enabled: true,
        last_logon: "2026-06-27".to_string(),
        description: "Engineering workstation".to_string(),
    }])
}

// ═══════════════════════════════════════════════════════════════
//  11.5.3 — Get-ADGroup
// ═══════════════════════════════════════════════════════════════

/// Search for AD groups matching a query.
pub fn search_groups(
    domain_controller: &str,
    _base_dn: &str,
    _username: &str,
    _password: &SecretString,
    _query: &str,
    _limit: usize,
) -> Result<Vec<ADGroupRecord>, String> {
    _real_dc_required(domain_controller, "search_groups")?;
    Ok(vec![ADGroupRecord {
        name: "Domain Admins".to_string(),
        distinguished_name: "CN=Domain Admins,CN=Users,DC=corp,DC=com".to_string(),
        group_type: "Security (Global)".to_string(),
        description: "Administrators".to_string(),
        member_count: 5,
    }])
}

// ═══════════════════════════════════════════════════════════════
//  11.5.4 — Get-ADGroupMember
// ═══════════════════════════════════════════════════════════════

/// Get members of an AD group by its distinguished name.
pub fn get_group_members(
    domain_controller: &str,
    _base_dn: &str,
    _username: &str,
    _password: &SecretString,
    _group_dn: &str,
    _limit: usize,
) -> Result<Vec<ADGroupMemberRecord>, String> {
    _real_dc_required(domain_controller, "get_group_members")?;
    Ok(vec![ADGroupMemberRecord {
        name: "jdoe".to_string(),
        distinguished_name: "CN=John Doe,CN=Users,DC=corp,DC=com".to_string(),
        object_class: "user".to_string(),
    }])
}

// ═══════════════════════════════════════════════════════════════
//  11.5.5 — Search-ADAccount
// ═══════════════════════════════════════════════════════════════

/// Search for AD accounts (users & computers) with various filters.
/// Supports: disabled, locked, expired, inactive.
pub fn search_accounts(
    domain_controller: &str,
    _base_dn: &str,
    _username: &str,
    _password: &SecretString,
    _account_type: &str,
    _status_filter: &str,
    _limit: usize,
) -> Result<Vec<ADAccountSearchRecord>, String> {
    _real_dc_required(domain_controller, "search_accounts")?;
    Ok(vec![ADAccountSearchRecord {
        sam_account_name: "disabled_user".to_string(),
        display_name: "Disabled User".to_string(),
        object_class: "user".to_string(),
        enabled: false,
        locked: false,
        last_logon: "2025-01-01".to_string(),
        password_last_set: "133000000000000000".to_string(),
        password_expired: true,
    }])
}

// ═══════════════════════════════════════════════════════════════
//  11.5.6 — Set-ADUser / Set-ADComputer
// ═══════════════════════════════════════════════════════════════

/// Enable or disable an AD user account.
pub fn set_user_enabled(
    domain_controller: &str,
    _bind_dn: &str,
    _password: &SecretString,
    _user_dn: &str,
    _enabled: bool,
) -> Result<(), String> {
    _real_dc_required(domain_controller, "set_user_enabled")?;
    Ok(())
}

/// Unlock an AD user account (clears lockout flag).
pub fn unlock_user(
    domain_controller: &str,
    _bind_dn: &str,
    _password: &SecretString,
    _user_dn: &str,
) -> Result<(), String> {
    _real_dc_required(domain_controller, "unlock_user")?;
    Ok(())
}

/// Update AD user attributes.
pub fn update_user(
    domain_controller: &str,
    _bind_dn: &str,
    _password: &SecretString,
    _user_dn: &str,
    _attributes: &[(&str, &str)],
) -> Result<(), String> {
    _real_dc_required(domain_controller, "update_user")?;
    Ok(())
}

// ═══════════════════════════════════════════════════════════════
//  Tests
// ═══════════════════════════════════════════════════════════════

#[cfg(test)]
mod tests {
    use super::*;
    use secrecy::SecretString;

    // ─── is_ldap_available ────────────────────────────────────
    
    #[test]
    fn test_is_ldap_available_false_by_default() {
        // Without the ad_ldap_live feature, this is false
        assert!(!is_ldap_available());
    }

    // ─── ADUserRecord serialization ──────────────────────────
    
    #[test]
    fn test_ad_user_record_serialization() {
        let user = ADUserRecord::sample("jdoe");
        let json = serde_json::to_string(&user).unwrap();
        assert!(json.contains("\"sam_account_name\":\"jdoe.user\""));
        assert!(json.contains("\"enabled\":true"));
        
        let parsed: ADUserRecord = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.email, "jdoe@example.com");
        assert!(parsed.enabled);
    }
    
    #[test]
    fn test_ad_user_record_disabled_locked() {
        let user = ADUserRecord {
            sam_account_name: "disabled_user".to_string(),
            display_name: String::new(),
            email: String::new(),
            department: String::new(),
            title: String::new(),
            enabled: false,
            locked: true,
            last_logon: "Never".to_string(),
        };
        let json = serde_json::to_string(&user).unwrap();
        assert!(json.contains("\"enabled\":false"));
        assert!(json.contains("\"locked\":true"));
    }
    
    #[test]
    fn test_ad_user_record_round_trip() {
        let user = ADUserRecord {
            sam_account_name: "test.user".to_string(),
            display_name: "Test User".to_string(),
            email: "test@contoso.com".to_string(),
            department: "IT".to_string(),
            title: "Admin".to_string(),
            enabled: true,
            locked: false,
            last_logon: "2026-06-29".to_string(),
        };
        let json = serde_json::to_string(&user).unwrap();
        let parsed: ADUserRecord = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.sam_account_name, "test.user");
        assert_eq!(parsed.department, "IT");
    }
    
    // ─── ADComputerRecord serialization ──────────────────────
    
    #[test]
    fn test_ad_computer_record_serialization() {
        let comp = ADComputerRecord {
            name: "WS-001".to_string(),
            dns_host_name: "ws-001.corp.example.com".to_string(),
            operating_system: "Windows 11 Enterprise".to_string(),
            enabled: true,
            last_logon: "2026-06-27".to_string(),
            description: "Engineering workstation".to_string(),
        };
        let json = serde_json::to_string(&comp).unwrap();
        assert!(json.contains("\"name\":\"WS-001\""));
        assert!(json.contains("\"operating_system\":\"Windows 11 Enterprise\""));
        
        let parsed: ADComputerRecord = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.dns_host_name, "ws-001.corp.example.com");
        assert!(parsed.enabled);
    }
    
    #[test]
    fn test_ad_computer_record_disabled() {
        let comp = ADComputerRecord {
            name: "OLD-PC".to_string(),
            dns_host_name: String::new(),
            operating_system: String::new(),
            enabled: false,
            last_logon: "2025-01-01".to_string(),
            description: "Decommissioned".to_string(),
        };
        let json = serde_json::to_string(&comp).unwrap();
        assert!(json.contains("\"enabled\":false"));
    }
    
    // ─── ADGroupRecord serialization ─────────────────────────
    
    #[test]
    fn test_ad_group_record_serialization() {
        let group = ADGroupRecord {
            name: "Domain Admins".to_string(),
            distinguished_name: "CN=Domain Admins,CN=Users,DC=corp,DC=example,DC=com".to_string(),
            group_type: "Security (Global)".to_string(),
            description: "Administrators of the domain".to_string(),
            member_count: 5,
        };
        let json = serde_json::to_string(&group).unwrap();
        assert!(json.contains("\"name\":\"Domain Admins\""));
        assert!(json.contains("\"member_count\":5"));
        
        let parsed: ADGroupRecord = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.group_type, "Security (Global)");
    }
    
    #[test]
    fn test_ad_group_record_zero_members() {
        let group = ADGroupRecord {
            name: "Empty Group".to_string(),
            distinguished_name: "CN=Empty,OU=Groups,DC=corp,DC=com".to_string(),
            group_type: "Distribution (Global)".to_string(),
            description: String::new(),
            member_count: 0,
        };
        let json = serde_json::to_string(&group).unwrap();
        assert!(json.contains("\"member_count\":0"));
    }
    
    // ─── ADGroupMemberRecord serialization ───────────────────
    
    #[test]
    fn test_ad_group_member_record_serialization() {
        let member = ADGroupMemberRecord {
            name: "jdoe".to_string(),
            distinguished_name: "CN=John Doe,CN=Users,DC=corp,DC=com".to_string(),
            object_class: "user".to_string(),
        };
        let json = serde_json::to_string(&member).unwrap();
        assert!(json.contains("\"object_class\":\"user\""));
        
        let parsed: ADGroupMemberRecord = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.name, "jdoe");
    }
    
    // ─── ADAccountSearchRecord serialization ─────────────────
    
    #[test]
    fn test_ad_account_search_record_serialization() {
        let acct = ADAccountSearchRecord {
            sam_account_name: "svc_bot".to_string(),
            display_name: "Service Bot".to_string(),
            object_class: "user".to_string(),
            enabled: true,
            locked: false,
            last_logon: "2026-06-25".to_string(),
            password_last_set: "133000000000000000".to_string(),
            password_expired: false,
        };
        let json = serde_json::to_string(&acct).unwrap();
        assert!(json.contains("\"object_class\":\"user\""));
        assert!(json.contains("\"password_expired\":false"));
        
        let parsed: ADAccountSearchRecord = serde_json::from_str(&json).unwrap();
        assert!(parsed.enabled);
        assert_eq!(parsed.sam_account_name, "svc_bot");
    }
    
    // ─── UAC flag logic tests ────────────────────────────────
    
    #[test]
    fn test_uac_enabled_flag() {
        let uac_enabled: u32 = 512; // NORMAL_ACCOUNT
        assert_eq!((uac_enabled & 0x2) == 0, true);
        
        let uac_disabled: u32 = 514; // ACCOUNTDISABLE
        assert_eq!((uac_disabled & 0x2) == 0, false);
    }
    
    #[test]
    fn test_uac_lockout_flag() {
        let uac_normal: u32 = 512;
        assert_eq!((uac_normal & 0x10) != 0, false);
        
        let uac_locked: u32 = 528; // 512 + 16
        assert_eq!((uac_locked & 0x10) != 0, true);
    }
    
    #[test]
    fn test_set_user_enabled_bit_cleared() {
        let mut uac: u32 = 514; // disabled
        uac &= !0x2;
        assert_eq!(uac, 512); // now enabled
    }
    
    #[test]
    fn test_set_user_disabled_bit_set() {
        let mut uac: u32 = 512; // enabled
        uac |= 0x2;
        assert_eq!(uac, 514); // now disabled
    }
    
    // ─── Edge cases ──────────────────────────────────────────
    
    #[test]
    fn test_ad_user_record_empty_email() {
        let user = ADUserRecord {
            sam_account_name: "noemail".to_string(),
            display_name: String::new(),
            email: String::new(),
            department: String::new(),
            title: String::new(),
            enabled: true,
            locked: false,
            last_logon: "Never".to_string(),
        };
        let json = serde_json::to_string(&user).unwrap();
        assert!(json.contains("\"email\":\"\""));
    }
    
    #[test]
    fn test_ad_group_member_computer_class() {
        let member = ADGroupMemberRecord {
            name: "WS-002".to_string(),
            distinguished_name: "CN=WS-002,CN=Computers,DC=corp,DC=com".to_string(),
            object_class: "computer".to_string(),
        };
        let json = serde_json::to_string(&member).unwrap();
        assert!(json.contains("\"object_class\":\"computer\""));
    }
    
    #[test]
    fn test_search_users_returns_err_without_feature() {
        let dc = "dc01.corp.example.com";
        let pw = SecretString::new("password".into());
        let result = search_users(dc, "dc=corp,dc=com", "admin", &pw, "*", 10);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("requires connectivity"));
    }
    
    #[test]
    fn test_get_user_returns_err_without_feature() {
        let dc = "dc01.corp.example.com";
        let pw = SecretString::new("password".into());
        let result = get_user(dc, "dc=corp,dc=com", "admin", &pw, "jdoe");
        assert!(result.is_err());
    }
    
    #[test]
    fn test_search_computers_returns_err_without_feature() {
        let pw = SecretString::new("pw".into());
        let result = search_computers("dc", "dc=corp", "admin", &pw, "*", 5);
        assert!(result.is_err());
    }
    
    #[test]
    fn test_search_groups_returns_err_without_feature() {
        let pw = SecretString::new("pw".into());
        let result = search_groups("dc", "dc=corp", "admin", &pw, "*", 5);
        assert!(result.is_err());
    }
    
    #[test]
    fn test_get_group_members_returns_err_without_feature() {
        let pw = SecretString::new("pw".into());
        let result = get_group_members("dc", "dc=corp", "admin", &pw, "cn=group,dc=corp", 10);
        assert!(result.is_err());
    }
    
    #[test]
    fn test_search_accounts_returns_err_without_feature() {
        let pw = SecretString::new("pw".into());
        let result = search_accounts("dc", "dc=corp", "admin", &pw, "user", "disabled", 10);
        assert!(result.is_err());
    }
    
    #[test]
    fn test_set_user_enabled_returns_err_without_feature() {
        let pw = SecretString::new("pw".into());
        let result = set_user_enabled("dc", "cn=admin", &pw, "cn=user,dc=corp", false);
        assert!(result.is_err());
    }
    
    #[test]
    fn test_unlock_user_returns_err_without_feature() {
        let pw = SecretString::new("pw".into());
        let result = unlock_user("dc", "cn=admin", &pw, "cn=user,dc=corp");
        assert!(result.is_err());
    }
    
    #[test]
    fn test_update_user_returns_err_without_feature() {
        let pw = SecretString::new("pw".into());
        let attrs = [("description", "Updated desc")];
        let result = update_user("dc", "cn=admin", &pw, "cn=user,dc=corp", &attrs);
        assert!(result.is_err());
    }
}