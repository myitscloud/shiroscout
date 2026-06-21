// src-tauri/src/backend/ad_ldap.rs
//
// Active Directory integration via ldap3 crate — no RSAT required.
// Phase 4: Wire into AD user management commands.
#![allow(dead_code)]
// Direct LDAP/LDAPS to Domain Controllers on ports 389/636.
//
// NOTE: Full ldap3 API integration deferred to Phase 4 of the native Rust
// transition. Current stubs reserve the module structure for when we
// replace the PowerShell Get-ADUser backend.

use secrecy::SecretString;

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

/// Search for AD users matching a query string.
/// Phase 4: Replace with real ldap3 crate usage.
pub fn search_users(
    _domain_controller: &str,
    _base_dn: &str,
    _username: &str,
    _password: &SecretString,
    _query: &str,
    _limit: usize,
) -> Result<Vec<ADUserRecord>, String> {
    Err("ad_ldap::search_users: ldap3 integration pending (Phase 4)".to_string())
}

/// Unlock an AD user account.
/// Phase 4: Replace with real ldap3 crate usage.
pub fn unlock_user(
    _domain_controller: &str,
    _bind_dn: &str,
    _password: &SecretString,
    _user_dn: &str,
) -> Result<(), String> {
    Err("ad_ldap::unlock_user: ldap3 integration pending (Phase 4)".to_string())
}
