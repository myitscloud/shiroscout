// src-tauri/src/auth_commands.rs
// Tauri commands for authentication (C-7)

use crate::auth;
use crate::AppState;

#[tauri::command]
pub async fn auth_login(
    state: tauri::State<'_, AppState>,
    password: String,
) -> Result<bool, String> {
    // Verify against vault master password
    let vault = state.vault.lock().map_err(|e| format!("Lock error: {e}"))?;
    let stored = vault.get_secret("master_password");
    if let Some(ref expected) = stored {
        if password == *expected {
            auth::start_session();
            return Ok(true);
        }
    }
    // If no master password is set, allow login
    if stored.is_none() {
        auth::start_session();
        return Ok(true);
    }
    Ok(false)
}

#[tauri::command]
pub async fn auth_logout() -> Result<(), String> {
    auth::end_session();
    Ok(())
}

#[tauri::command]
pub async fn auth_status() -> Result<bool, String> {
    Ok(auth::is_authenticated())
}

#[tauri::command]
pub async fn auth_check(permission: String) -> Result<(), String> {
    let perm = auth::Permission::from_category(&permission);
    auth::guard_command(&perm)
}