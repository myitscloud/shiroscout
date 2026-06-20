// src-tauri/src/credentials.rs
// In-memory credential store. One credential per target hostname.
// Passwords are held in memory only — never written to disk or logs.
// Future: encrypt with DPAPI when persisting.

use std::collections::HashMap;
use std::sync::Mutex;
use tauri::State;

#[derive(Clone)]
pub struct Credential {
    pub username: String,
    pub password: String, // In-memory only; will use DPAPI for disk persistence later
}

pub struct CredentialStore {
    store: Mutex<HashMap<String, Credential>>,
}

impl CredentialStore {
    pub fn new() -> Self {
        Self {
            store: Mutex::new(HashMap::new()),
        }
    }

    pub fn set(&self, target: &str, username: &str, password: &str) {
        let mut map = self.store.lock().unwrap();
        map.insert(
            target.to_lowercase(),
            Credential {
                username: username.to_string(),
                password: password.to_string(),
            },
        );
    }

    pub fn get(&self, target: &str) -> Option<Credential> {
        let map = self.store.lock().unwrap();
        map.get(&target.to_lowercase()).cloned()
    }

    pub fn remove(&self, target: &str) {
        let mut map = self.store.lock().unwrap();
        map.remove(&target.to_lowercase());
    }

    pub fn has_creds(&self, target: &str) -> bool {
        let map = self.store.lock().unwrap();
        map.contains_key(&target.to_lowercase())
    }

    pub fn list_targets(&self) -> Vec<String> {
        let map = self.store.lock().unwrap();
        map.keys().cloned().collect()
    }
}

#[tauri::command]
pub fn store_credential(
    target: String,
    username: String,
    password: String,
    store: State<'_, CredentialStore>,
) {
    store.set(&target, &username, &password);
}

#[tauri::command]
pub fn get_credential_username(
    target: String,
    store: State<'_, CredentialStore>,
) -> Result<Option<String>, String> {
    Ok(store.get(&target).map(|c| c.username))
}

#[tauri::command]
pub fn clear_credential(
    target: String,
    store: State<'_, CredentialStore>,
) {
    store.remove(&target);
}

#[tauri::command]
pub fn has_credential(
    target: String,
    store: State<'_, CredentialStore>,
) -> bool {
    store.has_creds(&target)
}

#[tauri::command]
pub fn list_credential_targets(
    store: State<'_, CredentialStore>,
) -> Vec<String> {
    store.list_targets()
}